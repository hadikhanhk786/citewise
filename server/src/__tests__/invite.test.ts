import request from 'supertest';
import { app } from '../app';
import { createInvite, inviteMatches } from '../lib/invite';
import { prisma } from '../lib/prisma';
import jwt from 'jsonwebtoken';

jest.mock('jsonwebtoken', () => ({ verify: jest.fn() }));

jest.mock('../clients/aiClient', () => ({ aiClient: { get: jest.fn(), post: jest.fn() } }));
jest.mock('../lib/prisma', () => ({
  prisma: { user: { findUnique: jest.fn(), findMany: jest.fn() }, $transaction: jest.fn() },
}));

describe('invite tokens', () => {
  const now = Date.UTC(2026, 10, 26);

  it('accepts the invited email (case-insensitive) before expiry', () => {
    const token = createInvite('Friend@Example.com', 7, now);
    expect(inviteMatches(token, 'friend@example.com', now + 1000)).toBe(true);
  });

  it('rejects another email, an expired invite and a tampered token', () => {
    const token = createInvite('friend@example.com', 7, now);
    expect(inviteMatches(token, 'someone@example.com', now)).toBe(false);
    expect(inviteMatches(token, 'friend@example.com', now + 8 * 86_400_000)).toBe(false);
    const [payload, sig] = token.split('.');
    const forged = Buffer.from(JSON.stringify({ e: 'friend@example.com', x: now * 2 })).toString('base64url');
    expect(inviteMatches(`${forged}.${sig}`, 'friend@example.com', now)).toBe(false);
    expect(inviteMatches(payload, 'friend@example.com', now)).toBe(false);
  });
});

describe('POST /api/auth/register is invite-only', () => {
  const body = { email: 'new@example.com', password: 'longpassword', name: 'New User' };

  it('rejects sign-up without an invite (validation)', async () => {
    const res = await request(app).post('/api/auth/register').send(body);
    expect(res.status).toBe(422);
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('rejects an invite issued for someone else', async () => {
    const res = await request(app).post('/api/auth/register')
      .send({ ...body, invite: createInvite('other@example.com') });
    expect(res.status).toBe(403);
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });
});

describe('POST /api/auth/invites (admin only)', () => {
  const asRole = (role: string) => {
    (jwt.verify as jest.Mock).mockReturnValue({ userId: 'u1', role });
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({ id: 'u1', email: 'a@example.com', role });
  };
  const send = (body: object) => request(app).post('/api/auth/invites').set('Authorization', 'Bearer t').send(body);

  it('403 for a non-admin', async () => {
    asRole('MEMBER');
    expect((await send({ email: 'f@example.com' })).status).toBe(403);
  });

  it('422 for a bad email', async () => {
    asRole('ADMIN');
    expect((await send({ email: 'nope' })).status).toBe(422);
  });

  it('422 for days outside 1-90', async () => {
    asRole('ADMIN');
    expect((await send({ email: 'f@example.com', days: 0 })).status).toBe(422);
    expect((await send({ email: 'f@example.com', days: 91 })).status).toBe(422);
  });

  it('401 without a token', async () => {
    const res = await request(app).post('/api/auth/invites').send({ email: 'f@example.com' });
    expect(res.status).toBe(401);
  });

  it('returns a link whose token verifies for that email', async () => {
    asRole('ADMIN');
    const res = await send({ email: 'Friend@Example.com', days: 3 });
    expect(res.status).toBe(201);
    const url = new URL(res.body.link);
    expect(url.searchParams.get('email')).toBe('friend@example.com');
    expect(inviteMatches(url.searchParams.get('invite')!, 'friend@example.com')).toBe(true);
  });
});

describe('GET /api/auth/users (admin only)', () => {
  const get = () => request(app).get('/api/auth/users').set('Authorization', 'Bearer t');
  const asRole = (role: string) => {
    (jwt.verify as jest.Mock).mockReturnValue({ userId: 'u1', role });
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({ id: 'u1', email: 'a@example.com', role });
  };

  it('403 for a non-admin', async () => {
    asRole('MEMBER');
    expect((await get()).status).toBe(403);
  });

  it('lists members without password hashes', async () => {
    asRole('ADMIN');
    (prisma.user.findMany as jest.Mock).mockResolvedValue([
      { id: 'u1', name: 'Ann Lee', email: 'a@example.com', role: 'ADMIN', createdAt: new Date('2026-01-02T10:00:00Z') },
    ]);
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      expect.objectContaining({ id: 'u1', role: 'admin', joined: '2026-01-02' }),
    ]);
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
  });
});
