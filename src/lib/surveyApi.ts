import { adminDelete, adminDownloadFile, adminGet, adminPost, adminPut } from "./adminApi";

const S = "/api/admin/performance/surveys";

export type SurveyQuestionType = "section" | "short_text" | "long_text" | "single_choice" | "dropdown" | "multi_choice" | "yes_no" | "rating" | "scale";
export type ShowOp = "equals" | "not_equals" | "gte" | "lte" | "answered";

export interface SurveyQuestion {
  id: string;
  type: SurveyQuestionType;
  text: string;
  help?: string | null;
  required?: boolean;
  options?: string[];
  allow_other?: boolean;
  max?: number;
  low_label?: string | null;
  high_label?: string | null;
  show_if?: { question_id: string; op: ShowOp; value?: string | number | null } | null;
}

export interface SurveyAudience {
  all: boolean;
  unit_ids: string[];
  region_ids: string[];
  role_ids: string[];
  profile_ids: string[];
  exclude_profile_ids: string[];
}

export type SurveyState = "draft" | "open" | "closed";
export interface SurveySummary {
  id: string; title: string; topic: string | null; status: SurveyState; anonymous: boolean; closes_on: string | null;
  questions: number; created_at: string | null; invited: number; submitted: number;
}
export interface SurveyFull extends SurveySummary {
  stored_status: SurveyState; description: string | null; min_group: number; audience: SurveyAudience; survey_questions: SurveyQuestion[]; locked: boolean;
}
export interface SurveyInput {
  title: string; topic: string | null; description: string | null; anonymous: boolean; min_group: number; closes_on: string | null;
  audience: SurveyAudience; questions: SurveyQuestion[];
}
export interface AudiencePreview { count: number; without_login: number; empty: boolean; sample: string[] }

export type SurveyAnswer = string | number | { other: string } | Array<string | { other: string }>;
export type SurveyAnswers = Record<string, SurveyAnswer>;

export interface MySurvey { id: string; title: string; topic: string | null; closes_on: string | null; anonymous: boolean; status: SurveyState; mine: "pending" | "submitted"; questions: number }
export interface SurveyToTake {
  id: string; title: string; topic: string | null; description: string | null; anonymous: boolean; privacy_note: string; closes_on: string | null; survey_questions: SurveyQuestion[];
}

export interface QuestionResult {
  id: string; type: SurveyQuestionType; text: string; answered: number;
  answers?: { text: string; name?: string }[];
  counts?: { label: string; count: number }[];
  other_answers?: string[];
  max?: number; average?: number | null; distribution?: { score: number; count: number }[];
}
export interface BreakdownCell { n: number; average?: number; yes_pct?: number; hidden?: boolean }
export interface SurveyResults {
  responses: number; invited: number; submitted: number; anonymous: boolean; min_group: number; status: SurveyState; hidden: boolean; message?: string;
  questions?: QuestionResult[];
  breakdown?: { by: { id: string; text: string }; labels: string[]; measures: { id: string; text: string; type: string; max: number | null; cells: Record<string, BreakdownCell | null> }[] };
}

export const emptyAudience = (): SurveyAudience => ({ all: false, unit_ids: [], region_ids: [], role_ids: [], profile_ids: [], exclude_profile_ids: [] });

const id = encodeURIComponent;
export const listSurveys = () => adminGet<{ items: SurveySummary[] }>(S);
export const getSurvey = (sid: string) => adminGet<SurveyFull>(`${S}/${id(sid)}`);
export const createSurvey = (body: Partial<SurveyInput> & { title: string }) => adminPost<SurveyFull>(S, body);
export const updateSurvey = (sid: string, body: SurveyInput) => adminPut<SurveyFull>(`${S}/${id(sid)}`, body);
export const deleteSurvey = (sid: string) => adminDelete<{ message: string }>(`${S}/${id(sid)}`);
export const duplicateSurvey = (sid: string) => adminPost<SurveyFull>(`${S}/${id(sid)}/duplicate`, {});
export const setSurveyStatus = (sid: string, to: "open" | "closed") => adminPost<SurveyFull>(`${S}/${id(sid)}/status`, { to });
export const syncSurvey = (sid: string) => adminPost<{ added: number; invited: number; submitted: number }>(`${S}/${id(sid)}/sync`, {});
export const previewAudience = (audience: SurveyAudience) => adminPost<AudiencePreview>(`${S}/audience-preview`, { audience });
export interface Participation { items: { name: string; done: boolean }[]; invited: number; submitted: number; last_reminded_at: string | null; can_remind: boolean; email_configured: boolean }
export const surveyParticipation = (sid: string) => adminGet<Participation>(`${S}/${id(sid)}/participation`);
export const remindSurvey = (sid: string) => adminPost<{ reminded: number; emailed: number; email_configured: boolean }>(`${S}/${id(sid)}/remind`, {});
export const downloadSurveyCsv = (sid: string, breakdownBy?: string) => adminDownloadFile(`${S}/${id(sid)}/results.csv${breakdownBy ? `?breakdown_by=${id(breakdownBy)}` : ""}`, "survey-results.csv");

export interface SurveyTemplateInfo { id: string; name: string; description: string | null; topic: string | null; questions: number; builtin: boolean; edited: boolean }
export interface SurveyTemplateFull extends SurveyTemplateInfo { intro: string | null; template_questions: SurveyQuestion[] }
export interface SurveyTemplateInput { name: string; description: string | null; topic: string | null; intro: string | null; questions: SurveyQuestion[] }
export const listSurveyTemplates = () => adminGet<{ items: SurveyTemplateInfo[] }>(`${S}/templates`);
export const createFromTemplate = (templateId: string, title: string) => adminPost<SurveyFull>(`${S}/from-template`, { template_id: templateId, title });
export const saveSurveyTemplate = (sid: string, name: string) => adminPost<{ id: string; message: string }>(`${S}/${id(sid)}/save-template`, { name });
export const deleteSurveyTemplate = (tid: string) => adminDelete<{ message: string }>(`${S}/templates/${id(tid)}`);
export const mySurveysWaiting = () => adminGet<{ waiting: number }>(`${S}/mine/count`);
export const surveyResults = (sid: string, breakdownBy?: string) => adminGet<SurveyResults>(`${S}/${id(sid)}/results${breakdownBy ? `?breakdown_by=${id(breakdownBy)}` : ""}`);
export const mySurveys = () => adminGet<{ items: MySurvey[]; waiting: number }>(`${S}/mine`);
export const mySurvey = (sid: string) => adminGet<SurveyToTake>(`${S}/mine/${id(sid)}`);
export const submitMySurvey = (sid: string, answers: SurveyAnswers) => adminPost<{ message: string }>(`${S}/mine/${id(sid)}/submit`, { answers });

/** Whether a question is on screen for the answers so far (the same rule the server applies). */
export function isShown(q: SurveyQuestion, answers: SurveyAnswers): boolean {
  const c = q.show_if;
  if (!c) return true;
  const got = answers[c.question_id];
  if (c.op === "answered") return got !== undefined && got !== "" && !(Array.isArray(got) && got.length === 0);
  if (got === undefined) return false;
  if (c.op === "gte" || c.op === "lte") return c.op === "gte" ? Number(got) >= Number(c.value) : Number(got) <= Number(c.value);
  const items = Array.isArray(got) ? got : [got];
  const hit = items.some((i) => (typeof i === "object" ? "Other" : String(i)) === String(c.value));
  return c.op === "equals" ? hit : !hit;
}
export const getSurveyTemplate = (tid: string) => adminGet<SurveyTemplateFull>(`${S}/templates/${id(tid)}`);
export const updateSurveyTemplate = (tid: string, body: SurveyTemplateInput) => adminPut<SurveyTemplateFull>(`${S}/templates/${id(tid)}`, body);
