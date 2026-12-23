import request from 'supertest';
import { app } from '../app';
import { prisma } from '../lib/prisma';

jest.mock('../clients/aiClient', () => ({ aiClient: { get: jest.fn(), post: jest.fn() } }));
jest.mock('../lib/prisma', () => ({
  prisma: {
    user: { findUnique: jest.fn() },
    workspaceMember: { findUnique: jest.fn() },
    source: { count: jest.fn(), aggregate: jest.fn() },
    chatSession: { count: jest.fn() },
    chatMessage: { findMany: jest.fn() },
    auditLog: { findMany: jest.fn() },
    errorLog: { create: jest.fn() },
    $queryRaw: jest.fn(),
  },
}));
jest.mock('jsonwebtoken', () => ({
  verify: jest.fn(() => ({ userId: 'user-1', role: 'MEMBER' })),
}));

const WS = '00000000-0000-4000-a000-000000000001';
const AUTH = 'Bearer test-jwt-token';
const db = prisma as unknown as Record<string, Record<string, jest.Mock>> & { $queryRaw: jest.Mock };

describe('/api/analytics', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    db.user.findUnique.mockResolvedValue({ id: 'user-1', email: 'a@b.com', role: 'MEMBER' });
    db.workspaceMember.findUnique.mockResolvedValue({ workspaceId: WS, userId: 'user-1', role: 'MEMBER' });
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).get(`/api/analytics/dashboard?workspaceId=${WS}`);
    expect(res.status).toBe(401);
  });

  it('returns 400 when workspaceId is missing', async () => {
    const res = await request(app).get('/api/analytics/dashboard').set('Authorization', AUTH);
    expect(res.status).toBe(400);
  });

  it('returns 403 for a non-member', async () => {
    db.workspaceMember.findUnique.mockResolvedValue(null);
    const res = await request(app).get(`/api/analytics/insights?workspaceId=${WS}`).set('Authorization', AUTH);
    expect(res.status).toBe(403);
  });

  it('dashboard returns kpis built from counts', async () => {
    db.source.count.mockResolvedValueOnce(2).mockResolvedValueOnce(5);
    db.chatSession.count.mockResolvedValue(3);
    db.source.aggregate.mockResolvedValue({ _max: { lastSyncAt: null } });
    db.auditLog.findMany.mockResolvedValue([]);
    db.$queryRaw.mockResolvedValue([{ date: 'Mon', queries: BigInt(4) }]);
    const res = await request(app).get(`/api/analytics/dashboard?workspaceId=${WS}`).set('Authorization', AUTH);
    expect(res.status).toBe(200);
    expect(res.body.kpis[0]).toMatchObject({ label: 'Indexed Sources', value: '2' });
    expect(res.body.kpis[2]).toMatchObject({ label: 'Last Sync', value: 'Never' });
    expect(res.body.usageTrend).toEqual([{ date: 'Mon', queries: 4, latency: 0 }]);
  });

  it('insights computes the no-answer rate from citations', async () => {
    db.$queryRaw.mockResolvedValue([]);
    db.chatMessage.findMany.mockResolvedValue([
      { citations: [{ page: 1 }] },
      { citations: [] },
      { citations: null },
      { citations: [{ page: 2 }] },
    ]);
    db.auditLog.findMany.mockResolvedValue([]);
    const res = await request(app).get(`/api/analytics/insights?workspaceId=${WS}`).set('Authorization', AUTH);
    expect(res.status).toBe(200);
    expect(res.body.noAnswerRate).toBe(50);
    expect(res.body.retrievalQuality).toBe(50);
  });
});
