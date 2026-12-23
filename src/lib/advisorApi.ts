import { adminGet, adminPost, adminDelete } from "./adminApi";

const BASE = "/api/admin/advisor";

export type AdvisorLink = { label: string; to: string };
export type AdvisorMessage = { id: string; role: "user" | "assistant"; content: string; links?: AdvisorLink[]; created_at: string | null };
export type AdvisorChatSummary = { id: string; title: string; updated_at: string | null };
export type AdvisorNote = { id: string; note: string };

export const advisorStatus = () => adminGet<{ enabled: boolean }>(`${BASE}/status`);
export const advisorChats = () => adminGet<{ items: AdvisorChatSummary[] }>(`${BASE}/conversations`);
export const advisorChat = (id: string) => adminGet<{ id: string; title: string; messages: AdvisorMessage[] }>(`${BASE}/conversations/${id}`);
export const advisorDeleteChat = (id: string) => adminDelete<void>(`${BASE}/conversations/${id}`);
export const advisorSend = (message: string, conversationId: string | null) =>
  adminPost<{ conversation_id: string; title: string; reply: string; links: AdvisorLink[]; go: boolean }>(`${BASE}/chat`, { message, conversation_id: conversationId });
export const advisorNotes = () => adminGet<{ items: AdvisorNote[] }>(`${BASE}/memory`);
export const advisorForget = (id: string) => adminDelete<void>(`${BASE}/memory/${id}`);
export const advisorForgetAll = () => adminDelete<void>(`${BASE}/memory`);
