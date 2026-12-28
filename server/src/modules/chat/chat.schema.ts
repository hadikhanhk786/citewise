import { z } from 'zod';

const CHAT_MODES = ['HYBRID', 'PDF', 'NOTES'] as const;

export const createSessionSchema = z.object({
  body: z.object({
    workspaceId: z.string().uuid(),
    mode: z.enum(CHAT_MODES).default('HYBRID'),
    title: z.string().trim().min(1).optional(),
  }),
});

export const sendMessageSchema = z.object({
  body: z.object({
    content: z.string().trim().min(1),
    mode: z.enum(CHAT_MODES).default('HYBRID'),
    strictSources: z.boolean().optional(),
    webSearch: z.boolean().optional(),
    sourceIds: z.array(z.string().uuid()).optional(),
  }),
});

export const listSessionsSchema = z.object({
  query: z.object({
    workspaceId: z.string().uuid(),
  }),
});

export const getMessagesSchema = z.object({
  params: z.object({
    id: z.string().uuid(),
  }),
});

export const deleteSessionSchema = z.object({
  params: z.object({
    id: z.string().uuid(),
  }),
});

export const renameSessionSchema = z.object({
  params: z.object({
    id: z.string().uuid(),
  }),
  body: z.object({
    title: z.string().trim().min(1).max(100),
  }),
});
