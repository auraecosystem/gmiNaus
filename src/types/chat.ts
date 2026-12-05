export type ModelModeId = 'hydrogen' | 'hydrogen-thinking' | 'flash-lite';

export interface Attachment {
  id: string;
  name: string;
  mimeType: string;
  kind: 'image' | 'text';
  /** Base64 payload (without data URL prefix) for images, or UTF-8 string for text files */
  data: string;
  /** Data URL preview for images */
  previewUrl?: string;
  size: number;
}

export interface GroundingSource {
  title: string;
  uri: string;
  domain: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  attachments?: Attachment[];
  sources?: GroundingSource[];
  searchQueries?: string[];
  modelLabel?: string;
  createdAt: number;
  error?: string;
  feedback?: 'up' | 'down' | null;
}

export interface GemPreset {
  id: string;
  name: string;
  description: string;
  systemInstruction: string;
  defaultSearch?: boolean;
}

export interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  modeId: ModelModeId;
  gemId: string | null;
  createdAt: number;
  updatedAt: number;
  isTemporary?: boolean;
}

export interface ModelModeOption {
  id: ModelModeId;
  name: string;
  tagline: string;
  model: string;
}
