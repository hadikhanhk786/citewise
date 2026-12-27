import { apiClient } from './axios';
import {
  type NoteSource, type PdfSource, type ChatSession, type ChatMessage,
  type AdminUser, type DashboardKPI, type ActivityItem,
} from './types';

export interface DashboardData {
  kpis: DashboardKPI[];
  activity: ActivityItem[];
  usageTrend: { date: string; queries: number; latency: number }[];
}

export interface InsightsQueryDay { date: string; count: number }
export interface InsightsAuditEntry { id: string; action: string; user: string; details: string; timestamp: string }
export interface InsightsData {
  queriesPerDay: InsightsQueryDay[];
  avgLatency: number;
  costEstimate: string;
  noAnswerRate: number;
  retrievalQuality: number;
  thumbsUp: number;
  thumbsDown: number;
  auditLog: InsightsAuditEntry[];
}

/* Raw shapes returned by the API (only fields the UI reads) */
interface ApiSource {
  id: string; title: string; type: string; status?: string; createdAt?: string; updatedAt?: string;
  errorReason?: string | null; errorCode?: string | null;
  pdfDocument?: { filename?: string; pageCount?: number | null } | null;
}
interface ApiCitation { sourceType: string; title: string; page?: number; heading?: string; snippet?: string }
interface ApiMessage { id: string; sender: string; content: string; createdAt: string; citations?: ApiCitation[] }
interface ApiSession { id: string; title: string; createdAt: string }
interface UploadResult { id?: string; [key: string]: unknown }

/* ===== Invites (ADMIN only) ===== */
export const createInviteLink = async (email: string, days: number): Promise<string> => {
  const { data } = await apiClient.post<{ link: string }>('/auth/invites', { email, days });
  return data.link;
};

/* ===== Training library (ADMIN only) ===== */
export interface LibraryItem { sourceId: string; title: string; url: string; chunks: number; addedAt: string | null }

export const fetchLibrary = async (): Promise<LibraryItem[]> => {
  const { data } = await apiClient.get<LibraryItem[]>('/library');
  return data;
};

export const addLibraryItem = async (input: { url?: string; file?: File; title?: string }): Promise<void> => {
  const formData = new FormData();
  formData.append('title', input.title ?? '');
  if (input.file) formData.append('file', input.file);
  else formData.append('url', input.url ?? '');
  await apiClient.post('/library', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
};

export const deleteLibraryItem = async (sourceId: string): Promise<void> => {
  await apiClient.delete(`/library/${encodeURIComponent(sourceId)}`);
};

/* ===== Health ===== */
export const fetchHealth = async (): Promise<{ status: 'healthy' | 'degraded' | 'down' }> => {
  try {
    const { data } = await apiClient.get('/health');
    // The API reports degraded when the database or the RAG service is down.
    return { status: data.status === 'ok' ? 'healthy' : 'degraded' };
  } catch {
    // The API itself is unreachable.
    return { status: 'down' };
  }
};

/* ===== Dashboard ===== */
export const fetchDashboard = async (): Promise<DashboardData> => {
  const workspaceId = localStorage.getItem('workspaceId');
  const { data } = await apiClient.get(`/analytics/dashboard?workspaceId=${workspaceId}`);
  return data;
};

/* ===== Sources ===== */
export const fetchPdfSources = async (): Promise<PdfSource[]> => {
  const workspaceId = localStorage.getItem('workspaceId');
  const { data } = await apiClient.get(`/sources?workspaceId=${workspaceId}`);
  return (data as ApiSource[]).filter((s) => s.type === 'PDF').map((s) => ({
    id: s.id,
    title: s.title,
    filename: s.pdfDocument?.filename || s.title,
    pageCount: s.pdfDocument?.pageCount ?? undefined,
    addedAt: (s.createdAt || '').split('T')[0],
    status: (s.status || 'INDEXING').toLowerCase() as PdfSource['status'],
    errorReason: s.errorReason ?? undefined,
    errorCode: s.errorCode ?? undefined,
  }));
};

export const uploadPdf = async (file: File): Promise<UploadResult> => {
  const workspaceId = localStorage.getItem('workspaceId');
  const formData = new FormData();
  formData.append('file', file);
  if (workspaceId) formData.append('workspaceId', workspaceId);
  const { data } = await apiClient.post('/sources/pdf', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
};

export const fetchNoteSources = async (): Promise<NoteSource[]> => {
  // Not implemented in backend fully ( NotesCollection model exists but no detailed logic)
  const workspaceId = localStorage.getItem('workspaceId');
  const { data } = await apiClient.get(`/sources?workspaceId=${workspaceId}`);
  return (data as ApiSource[]).filter((s) => s.type === 'NOTES').map((s) => ({
      id: s.id,
      title: s.title,
      folder: 'General',
      tag: 'Note',
      updatedAt: s.updatedAt || s.createdAt || '',
      // the API says READY; the notes table badge expects 'synced'
      status: s.status === 'READY' ? 'synced' : ((s.status || 'INDEXING').toLowerCase() as NoteSource['status']),
  }));
};

export const uploadNotes = async (file: File): Promise<UploadResult> => {
  const workspaceId = localStorage.getItem('workspaceId');
  const formData = new FormData();
  formData.append('file', file);
  if (workspaceId) formData.append('workspaceId', workspaceId);
  const { data } = await apiClient.post('/sources/notes/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
};

export const syncNotes = async (): Promise<{ synced: number }> => {
  const workspaceId = localStorage.getItem('workspaceId');
  const { data } = await apiClient.post(`/sources/sync-notes?workspaceId=${workspaceId}`);
  return data;
};

export const deleteSource = async (id: string): Promise<void> => {
  const workspaceId = localStorage.getItem('workspaceId');
  await apiClient.delete(`/sources/${id}?workspaceId=${workspaceId}`);
};

/* ===== Chat ===== */
export const fetchChatSessions = async (): Promise<ChatSession[]> => {
  const workspaceId = localStorage.getItem('workspaceId');
  const { data } = await apiClient.get(`/chat/sessions?workspaceId=${workspaceId}`);
  return (data as ApiSession[]).map((s) => ({
      id: s.id,
      title: s.title,
      updatedAt: s.createdAt.split('T')[0], // Should be updatedAt
      messageCount: 0, // Backend might need to return count
      lastMessage: '', // Adding placeholder for TS type satisfaction
  }));
};

export const deleteChatSession = async (id: string): Promise<void> => {
  await apiClient.delete(`/chat/sessions/${id}`);
};

export const renameChatSession = async (id: string, title: string): Promise<void> => {
  await apiClient.patch(`/chat/sessions/${id}`, { title });
};

export const createChatSession = async (title: string = 'New Chat'): Promise<ChatSession> => {
  const workspaceId = localStorage.getItem('workspaceId');
  const { data } = await apiClient.post('/chat/sessions', {
      workspaceId,
      title,
  });
  return {
      id: data.id,
      title: data.title,
      updatedAt: data.createdAt.split('T')[0],
      messageCount: 0, // Backend might need to return count
      lastMessage: '', // Adding placeholder for TS type satisfaction
  };
};

// Failed answers are stored with an `{ error: true, code }` marker instead of real citations.
const mapCitations = (list?: (ApiCitation & { error?: boolean })[]) =>
  (list || []).filter((c) => !c.error).map(mapCitation);

const mapCitation = (c: ApiCitation) => {
  let type: 'pdf' | 'note';
  if (c.sourceType === 'PDF') type = 'pdf';
  else type = 'note';
  return {
    type,
    title: c.title,
    page: c.page,
    heading: c.heading,
    chunkText: c.snippet ?? '',
  };
};

export const fetchChatMessages = async (sessionId: string): Promise<ChatMessage[]> => {
  const { data } = await apiClient.get(`/chat/sessions/${sessionId}/messages`);
  return (data as ApiMessage[]).map((m) => ({
      id: m.id,
      role: m.sender === 'USER' ? 'user' : 'assistant',
      content: m.content,
      timestamp: new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      citations: mapCitations(m.citations),
  }));
};

export const sendChatMessage = async (
  sessionId: string,
  message: string,
  mode: string,
  strictSources: boolean = false,
  sourceIds?: string[],
  webSearch: boolean = false,
): Promise<ChatMessage> => {
    const { data } = await apiClient.post(`/chat/sessions/${sessionId}/messages`, {
        content: message,
        mode: mode.toUpperCase(),
        strictSources,
        webSearch,
        ...(sourceIds && sourceIds.length > 0 ? { sourceIds } : {}),
    });
    
    // Map response to match ChatMessage type
    // Backend returns { userMessage, assistantMessage }
    // But frontend expects the *response* message usually?
    // Wait, useMutation returns the result.
    // If we want to optimistically update, we need both.
    // But here we rely on invalidateQueries to fetch messages again.
    // So return value isn't critical for rendering, but helps debugging.
    return {
        id: data.assistantMessage.id,
        role: 'assistant',
        content: data.assistantMessage.content,
        timestamp: new Date(data.assistantMessage.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        citations: mapCitations(data.assistantMessage.citations),
    };
};

/* ===== Insights & Admin ===== */
export const fetchInsights = async (): Promise<InsightsData> => {
  const workspaceId = localStorage.getItem('workspaceId');
  const { data } = await apiClient.get(`/analytics/insights?workspaceId=${workspaceId}`);
  return data;
};

export const fetchAdminUsers = async (): Promise<AdminUser[]> => {
  const { data } = await apiClient.get('/auth/users');
  return data;
};

