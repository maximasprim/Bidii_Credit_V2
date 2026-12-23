import { apiGet, apiPost } from "./api";

export type PublicTurn = { role: "user" | "assistant"; content: string };
export type PublicLink = { label: string; to: string };

export const publicAdvisorStatus = () => apiGet<{ enabled: boolean }>("/api/public-advisor/status");
export const publicAdvisorSend = (message: string, history: PublicTurn[]) =>
  apiPost<{ reply: string; links: PublicLink[] }>("/api/public-advisor/chat", { message, history });
