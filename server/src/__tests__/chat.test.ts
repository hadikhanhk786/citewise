import request from 'supertest';
import { app } from '../app';

// ── Mocks ──────────────────────────────────────────────────────────────

jest.mock('../clients/aiClient', () => ({
  aiClient: { post: jest.fn(), get: jest.fn() },
}));

jest.mock('../lib/prisma', () => ({
  prisma: {
    chatSession: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    chatMessage: {
      create: jest.fn(),
      findMany: jest.fn(),
    },
    workspaceMember: { findUnique: jest.fn() },
    user: { findUnique: jest.fn() },
    errorLog: { create: jest.fn() },
    $queryRaw: jest.fn(),
  },
}));

jest.mock('jsonwebtoken', () => ({
  verify: jest.fn(() => ({ userId: 'user-1', role: 'MEMBER' })),
}));

import { aiClient } from '../clients/aiClient';
import { prisma } from '../lib/prisma';

// ── Helpers ────────────────────────────────────────────────────────────

const WORKSPACE_ID = '00000000-0000-4000-a000-000000000001';
const SESSION_ID = '00000000-0000-4000-a000-000000000020';
const AUTH_HEADER = 'Bearer test-jwt-token';

function authed(req: request.Test) {
  return req.set('Authorization', AUTH_HEADER);
}

function mockAuthAndWorkspace() {
  (prisma.user.findUnique as jest.Mock).mockResolvedValue({
    id: 'user-1',
    email: 'test@example.com',
    role: 'MEMBER',
  });
  (prisma.workspaceMember.findUnique as jest.Mock).mockResolvedValue({
    workspaceId: WORKSPACE_ID,
    userId: 'user-1',
    role: 'MEMBER',
  });
}

// ── Tests: Create Session ──────────────────────────────────────────────

describe('POST /api/chat/sessions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuthAndWorkspace();
  });

  it('should create a chat session and return 201', async () => {
    const mockSession = {
      id: SESSION_ID,
      workspaceId: WORKSPACE_ID,
      userId: 'user-1',
      mode: 'HYBRID',
      title: 'New Chat',
      createdAt: new Date().toISOString(),
    };

    (prisma.chatSession.create as jest.Mock).mockResolvedValue(mockSession);

    const res = await authed(
      request(app)
        .post('/api/chat/sessions')
        .send({ workspaceId: WORKSPACE_ID, mode: 'HYBRID' })
    );

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      id: SESSION_ID,
      mode: 'HYBRID',
      title: 'New Chat',
    });
  });

  it('ignores an x-workspace-id header and checks membership of the body workspaceId', async () => {
    mockAuthAndWorkspace();
    (prisma.workspaceMember.findUnique as jest.Mock).mockResolvedValue(null);

    const res = await authed(
      request(app)
        .post('/api/chat/sessions')
        .set('x-workspace-id', '00000000-0000-4000-a000-0000000000ff')
        .send({ workspaceId: WORKSPACE_ID, mode: 'HYBRID' })
    );

    expect(res.status).toBe(403);
    expect(prisma.workspaceMember.findUnique).toHaveBeenCalledWith({
      where: { workspaceId_userId: { userId: 'user-1', workspaceId: WORKSPACE_ID } },
    });
    expect(prisma.chatSession.create).not.toHaveBeenCalled();
  });

  it('should return 422 for missing workspaceId', async () => {
    const res = await authed(
      request(app)
        .post('/api/chat/sessions')
        .send({ mode: 'HYBRID' })
    );

    expect([400, 422]).toContain(res.status);
  });

  it('should return 401 without auth', async () => {
    const res = await request(app)
      .post('/api/chat/sessions')
      .send({ workspaceId: WORKSPACE_ID });

    expect(res.status).toBe(401);
  });
});

// ── Tests: List Sessions ───────────────────────────────────────────────

describe('GET /api/chat/sessions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuthAndWorkspace();
  });

  it('should return sessions for the workspace', async () => {
    const mockSessions = [
      {
        id: SESSION_ID,
        workspaceId: WORKSPACE_ID,
        userId: 'user-1',
        mode: 'HYBRID',
        title: 'Chat 1',
        createdAt: new Date().toISOString(),
      },
    ];

    (prisma.chatSession.findMany as jest.Mock).mockResolvedValue(mockSessions);

    const res = await authed(
      request(app).get(`/api/chat/sessions?workspaceId=${WORKSPACE_ID}`)
    );

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body).toHaveLength(1);
  });
});

// ── Tests: Send Message ────────────────────────────────────────────────

describe('POST /api/chat/sessions/:id/messages', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuthAndWorkspace();
  });

  it('should send a message and return user + assistant messages', async () => {
    // Mock session ownership
    (prisma.chatSession.findUnique as jest.Mock).mockResolvedValue({
      id: SESSION_ID,
      workspaceId: WORKSPACE_ID,
      userId: 'user-1',
      mode: 'HYBRID',
    });

    const userMsg = {
      id: 'msg-1',
      sessionId: SESSION_ID,
      sender: 'USER',
      content: 'What is RAG?',
      createdAt: new Date().toISOString(),
    };

    const assistantMsg = {
      id: 'msg-2',
      sessionId: SESSION_ID,
      sender: 'ASSISTANT',
      content: 'RAG stands for Retrieval Augmented Generation.',
      citations: [
        {
          sourceType: 'PDF',
          title: 'RAG Tutorial',
          sourceId: 'abc123',
          docId: 'abc123',
          snippet: 'welcome to this tutorial on building a RAG system',
        },
      ],
      createdAt: new Date().toISOString(),
    };

    let createCallCount = 0;
    (prisma.chatMessage.create as jest.Mock).mockImplementation(() => {
      createCallCount++;
      return Promise.resolve(createCallCount === 1 ? userMsg : assistantMsg);
    });

    // Mock Python RAG response
    (aiClient.post as jest.Mock).mockResolvedValue({
      data: {
        answer: 'RAG stands for Retrieval Augmented Generation.',
        citations: [
          {
            sourceType: 'PDF',
            title: 'RAG Tutorial',
            sourceId: 'abc123',
            docId: 'abc123',
            snippet: 'welcome to this tutorial on building a RAG system',
          },
        ],
      },
    });

    const res = await authed(
      request(app)
        .post(`/api/chat/sessions/${SESSION_ID}/messages`)
        .send({ content: 'What is RAG?', mode: 'HYBRID' })
    );

    expect(res.status).toBe(200);
    expect(res.body.userMessage).toBeDefined();
    expect(res.body.assistantMessage).toBeDefined();
    expect(res.body.userMessage.sender).toBe('USER');
    expect(res.body.assistantMessage.sender).toBe('ASSISTANT');
    expect(res.body.assistantMessage.citations).toHaveLength(1);
    expect(res.body.assistantMessage.citations[0].sourceType).toBe('PDF');

    // Verify Python service was called with correct payload
    expect(aiClient.post).toHaveBeenCalledWith('/rag/chat', {
      workspaceId: WORKSPACE_ID,
      mode: 'HYBRID',
      strictSources: false,
      webSearch: false,
      message: 'What is RAG?',
      topK: 6,
    });
  });

  it('passes sourceIds to the RAG service as a filter and sends the stored session workspace', async () => {
    (prisma.chatSession.findUnique as jest.Mock).mockResolvedValue({
      id: SESSION_ID,
      workspaceId: WORKSPACE_ID,
      userId: 'user-1',
      mode: 'HYBRID',
    });
    (prisma.chatMessage.create as jest.Mock).mockResolvedValue({ id: 'm', sender: 'USER' });
    (aiClient.post as jest.Mock).mockResolvedValue({ data: { answer: 'ok', citations: [] } });
    const sourceId = '00000000-0000-4000-a000-000000000030';

    const res = await authed(
      request(app)
        .post(`/api/chat/sessions/${SESSION_ID}/messages`)
        .send({ content: 'Hi', mode: 'PDF', sourceIds: [sourceId] })
    );

    expect(res.status).toBe(200);
    expect(aiClient.post).toHaveBeenCalledWith(
      '/rag/chat',
      expect.objectContaining({ workspaceId: WORKSPACE_ID, mode: 'PDF', filters: { sourceIds: [sourceId] } }),
    );
  });

  it('returns 404 and does not call the RAG service when the user left the workspace', async () => {
    (prisma.chatSession.findUnique as jest.Mock).mockResolvedValue({
      id: SESSION_ID,
      workspaceId: WORKSPACE_ID,
      userId: 'user-1',
      mode: 'HYBRID',
    });
    // auth passes (user exists) but the session's workspace membership is gone
    (prisma.workspaceMember.findUnique as jest.Mock).mockResolvedValue(null);

    const res = await authed(
      request(app)
        .post(`/api/chat/sessions/${SESSION_ID}/messages`)
        .send({ content: 'Hi', mode: 'HYBRID' })
    );

    expect(res.status).toBe(404);
    expect(prisma.chatMessage.create).not.toHaveBeenCalled();
    expect(aiClient.post).not.toHaveBeenCalled();
  });

  it('should return 422 for whitespace-only message content', async () => {
    const res = await authed(
      request(app)
        .post(`/api/chat/sessions/${SESSION_ID}/messages`)
        .send({ content: '   ', mode: 'HYBRID' })
    );

    expect(res.status).toBe(422);
    expect(aiClient.post).not.toHaveBeenCalled();
  });

  it('should return 422 for empty message content', async () => {
    const res = await authed(
      request(app)
        .post(`/api/chat/sessions/${SESSION_ID}/messages`)
        .send({ content: '', mode: 'HYBRID' })
    );

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('should reject sourceIds that are not a list of UUIDs', async () => {
    const res = await authed(
      request(app)
        .post(`/api/chat/sessions/${SESSION_ID}/messages`)
        .send({ content: 'Hello', mode: 'HYBRID', sourceIds: 'not-a-list' })
    );

    expect(res.status).toBe(422);
  });

  it('should return 404 when session does not exist', async () => {
    (prisma.chatSession.findUnique as jest.Mock).mockResolvedValue(null);

    const res = await authed(
      request(app)
        .post(`/api/chat/sessions/${SESSION_ID}/messages`)
        .send({ content: 'Hello', mode: 'HYBRID' })
    );

    expect(res.status).toBe(404);
  });

  it('should return 404 when session belongs to another user', async () => {
    (prisma.chatSession.findUnique as jest.Mock).mockResolvedValue({
      id: SESSION_ID,
      workspaceId: WORKSPACE_ID,
      userId: 'other-user',
      mode: 'HYBRID',
    });

    const res = await authed(
      request(app)
        .post(`/api/chat/sessions/${SESSION_ID}/messages`)
        .send({ content: 'Hello', mode: 'HYBRID' })
    );

    expect(res.status).toBe(404);
  });

  it('should propagate error when Python service is down', async () => {
    (prisma.chatSession.findUnique as jest.Mock).mockResolvedValue({
      id: SESSION_ID,
      workspaceId: WORKSPACE_ID,
      userId: 'user-1',
      mode: 'HYBRID',
    });

    (prisma.chatMessage.create as jest.Mock).mockResolvedValue({
      id: 'msg-1',
      sessionId: SESSION_ID,
      sender: 'USER',
      content: 'Hello',
    });

    (aiClient.post as jest.Mock).mockRejectedValue(
      Object.assign(new Error('Python service unavailable'), {
        statusCode: 502,
        name: 'AppError',
      })
    );

    const res = await authed(
      request(app)
        .post(`/api/chat/sessions/${SESSION_ID}/messages`)
        .send({ content: 'Hello', mode: 'HYBRID' })
    );

    expect(res.status).toBe(500);
  });

  it('stores an assistant fallback with an error marker (not citations) when the AI call fails', async () => {
    (prisma.chatSession.findUnique as jest.Mock).mockResolvedValue({
      id: SESSION_ID,
      workspaceId: WORKSPACE_ID,
      userId: 'user-1',
      mode: 'HYBRID',
    });
    (prisma.chatMessage.create as jest.Mock).mockResolvedValue({ id: 'msg-1' });
    (aiClient.post as jest.Mock).mockRejectedValue(new Error('boom'));

    await authed(
      request(app)
        .post(`/api/chat/sessions/${SESSION_ID}/messages`)
        .send({ content: 'Hello', mode: 'HYBRID' })
    );

    const fallback = (prisma.chatMessage.create as jest.Mock).mock.calls
      .map((c) => c[0].data)
      .find((d) => d.sender === 'ASSISTANT');
    expect(fallback).toBeDefined();
    expect(fallback.citations).toEqual([expect.objectContaining({ error: true })]);
  });
});

// ── Tests: Get Messages ────────────────────────────────────────────────

describe('GET /api/chat/sessions/:id/messages', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuthAndWorkspace();
  });

  it('should return messages for a valid session', async () => {
    (prisma.chatSession.findUnique as jest.Mock).mockResolvedValue({
      id: SESSION_ID,
      userId: 'user-1',
    });

    const mockMessages = [
      { id: 'msg-1', sender: 'USER', content: 'Hi', createdAt: '2025-01-01T00:00:00Z' },
      { id: 'msg-2', sender: 'ASSISTANT', content: 'Hello!', citations: [], createdAt: '2025-01-01T00:00:01Z' },
    ];
    (prisma.chatMessage.findMany as jest.Mock).mockResolvedValue(mockMessages);

    const res = await authed(
      request(app).get(`/api/chat/sessions/${SESSION_ID}/messages`)
    );

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body[0].sender).toBe('USER');
    expect(res.body[1].sender).toBe('ASSISTANT');
  });

  it('returns 404 and no messages when the user left the session workspace', async () => {
    (prisma.chatSession.findUnique as jest.Mock).mockResolvedValue({
      id: SESSION_ID,
      workspaceId: WORKSPACE_ID,
      userId: 'user-1',
    });
    (prisma.workspaceMember.findUnique as jest.Mock).mockResolvedValue(null);

    const res = await authed(
      request(app).get(`/api/chat/sessions/${SESSION_ID}/messages`)
    );

    expect(res.status).toBe(404);
    expect(prisma.chatMessage.findMany).not.toHaveBeenCalled();
  });

  it('should return 404 for session owned by another user', async () => {
    (prisma.chatSession.findUnique as jest.Mock).mockResolvedValue({
      id: SESSION_ID,
      userId: 'other-user',
    });

    const res = await authed(
      request(app).get(`/api/chat/sessions/${SESSION_ID}/messages`)
    );

    expect(res.status).toBe(404);
  });
});

describe('PATCH /api/chat/sessions/:id', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuthAndWorkspace();
  });

  it('renames the session', async () => {
    (prisma.chatSession.findUnique as jest.Mock).mockResolvedValue({ id: SESSION_ID, userId: 'user-1' });
    (prisma.chatSession.update as jest.Mock).mockResolvedValue({ id: SESSION_ID, title: 'Biology' });
    const res = await authed(request(app).patch(`/api/chat/sessions/${SESSION_ID}`)).send({ title: ' Biology ' });
    expect(res.status).toBe(200);
    expect(prisma.chatSession.update).toHaveBeenCalledWith({ where: { id: SESSION_ID }, data: { title: 'Biology' } });
  });

  it('returns 404 for another user\'s session', async () => {
    (prisma.chatSession.findUnique as jest.Mock).mockResolvedValue({ id: SESSION_ID, userId: 'other' });
    const res = await authed(request(app).patch(`/api/chat/sessions/${SESSION_ID}`)).send({ title: 'x' });
    expect(res.status).toBe(404);
    expect(prisma.chatSession.update).not.toHaveBeenCalled();
  });

  it('returns 422 for an empty title', async () => {
    const res = await authed(request(app).patch(`/api/chat/sessions/${SESSION_ID}`)).send({ title: '  ' });
    expect(res.status).toBe(422);
  });
});

describe('DELETE /api/chat/sessions/:id', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuthAndWorkspace();
  });

  it('deletes the user\'s own session', async () => {
    (prisma.chatSession.findUnique as jest.Mock).mockResolvedValue({ id: SESSION_ID, userId: 'user-1' });
    (prisma.chatSession.delete as jest.Mock).mockResolvedValue({});
    const res = await authed(request(app).delete(`/api/chat/sessions/${SESSION_ID}`));
    expect(res.status).toBe(204);
    expect(prisma.chatSession.delete).toHaveBeenCalledWith({ where: { id: SESSION_ID } });
  });

  it('returns 404 for another user\'s session and deletes nothing', async () => {
    (prisma.chatSession.findUnique as jest.Mock).mockResolvedValue({ id: SESSION_ID, userId: 'other' });
    const res = await authed(request(app).delete(`/api/chat/sessions/${SESSION_ID}`));
    expect(res.status).toBe(404);
    expect(prisma.chatSession.delete).not.toHaveBeenCalled();
  });
});
