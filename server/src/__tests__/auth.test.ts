import request from 'supertest';
import bcrypt from 'bcryptjs';
import { app } from '../app';
import { prisma } from '../lib/prisma';
import { createInvite } from '../lib/invite';

jest.mock('../clients/aiClient', () => ({ aiClient: { get: jest.fn(), post: jest.fn() } }));
jest.mock('../lib/prisma', () => ({
  prisma: { user: { findUnique: jest.fn() }, $transaction: jest.fn() },
}));

const findUnique = prisma.user.findUnique as unknown as jest.Mock;

describe('POST /api/auth/login', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns 401 for an unknown email', async () => {
    findUnique.mockResolvedValue(null);
    const res = await request(app).post('/api/auth/login').send({ email: 'a@b.com', password: 'whatever1' });
    expect(res.status).toBe(401);
  });

  it('returns 401 for a wrong password', async () => {
    findUnique.mockResolvedValue({ id: 'u1', role: 'MEMBER', passwordHash: await bcrypt.hash('rightpass1', 4) });
    const res = await request(app).post('/api/auth/login').send({ email: 'a@b.com', password: 'wrongpass1' });
    expect(res.status).toBe(401);
  });

  it('returns a token for valid credentials', async () => {
    findUnique.mockResolvedValue({ id: 'u1', role: 'MEMBER', passwordHash: await bcrypt.hash('rightpass1', 4) });
    const res = await request(app).post('/api/auth/login').send({ email: 'a@b.com', password: 'rightpass1' });
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).toContain('token');
  });

  it('returns 422 for a malformed email', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'nope', password: 'x' });
    expect(res.status).toBe(422);
  });
});

describe('POST /api/auth/register duplicate email', () => {
  it('rejects an already registered email even with a valid invite', async () => {
    findUnique.mockResolvedValue({ id: 'u1' });
    const email = 'dup@example.com';
    const res = await request(app).post('/api/auth/register')
      .send({ email, password: 'longpassword', name: 'Dup User', invite: createInvite(email) });
    expect(res.status).toBe(400);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
