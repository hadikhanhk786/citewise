/* ===== Types ===== */
export interface NoteSource {
  id: string;
  title: string;
  folder: string;
  tag: string;
  updatedAt: string;
  status: 'synced' | 'indexing' | 'error';
}

export interface PdfSource {
  id: string;
  title: string;
  filename: string;
  pageCount?: number;
  addedAt: string;
  status: 'indexing' | 'ready' | 'error';
  errorReason?: string;
  errorCode?: string;
}

export interface ChatSession {
  id: string;
  title: string;
  lastMessage: string;
  updatedAt: string;
  messageCount: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  citations?: Citation[];
  mode?: 'pdf' | 'notes' | 'hybrid';
}

export interface Citation {
  type: 'pdf' | 'note';
  title: string;
  // PDF
  page?: number;
  // Notes
  heading?: string;
  updatedAt?: string;
  // Both
  chunkText: string;
}

export interface DashboardKPI {
  label: string;
  value: string;
  change?: string;
  trend?: 'up' | 'down' | 'neutral';
}

export interface ActivityItem {
  id: string;
  type: 'indexed' | 'chat' | 'upload' | 'error';
  description: string;
  timestamp: string;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'member' | 'viewer';
  joined: string;
}
