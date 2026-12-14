import { adminDelete, adminDownloadFile, adminGet, adminPost, adminPut, API_BASE_URL, getAdminToken } from "./adminApi";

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

// ---- campaigns ---------------------------------------------------------------------------------------------------------------

export type CampaignTheme = "ember" | "blue" | "green" | "purple" | "rose" | "slate";
export type CampaignState = "draft" | "scheduled" | "live" | "ended";
export interface CampaignInput {
  title: string;
  summary: string | null;
  body: string | null;
  theme: CampaignTheme;
  pinned: boolean;
  notify: boolean;
  starts_on: string | null;
  ends_on: string | null;
  audience: SurveyAudience;
  survey_id: string | null;
  link_label: string | null;
  link_url: string | null;
}
export interface CampaignMediaItem { id: string; kind: "image" | "video" | "link"; caption: string | null; winner_id: string | null; content_type: string; url?: string }
export interface CampaignWinner { id: string; name: string; award: string | null; note: string | null; round_id?: string | null; photos: CampaignMediaItem[] }
/** A month, a period or the FINAL winners of a long campaign. Staff only get announced rounds. */
export interface CampaignRound { id: string; label: string; kind: "period" | "final"; announced: boolean; winners: CampaignWinner[] }
export interface Campaign extends CampaignInput {
  media: CampaignMediaItem[];
  winners: CampaignWinner[];
  rounds: CampaignRound[];
  id: string;
  status: CampaignState;
  stored_status: "draft" | "published";
  survey_title: string | null;
  updated_at: string | null;
}
export interface MyCampaign extends Campaign {
  my_survey: { id: string; title: string; state: "todo" | "done" | "closed"; closes_on: string | null } | null;
}
export const listCampaigns = () => adminGet<{ items: Campaign[] }>(`${S}/campaigns`);
export const getCampaign = (cid: string) => adminGet<Campaign>(`${S}/campaigns/${id(cid)}`);
export const createCampaign = (body: Partial<CampaignInput> & { title: string }) => adminPost<Campaign>(`${S}/campaigns`, { theme: "ember", audience: { all: true }, ...body });
export const updateCampaign = (cid: string, body: CampaignInput) => adminPut<Campaign>(`${S}/campaigns/${id(cid)}`, body);
export const setCampaignStatus = (cid: string, to: "published" | "draft") => adminPost<Campaign & { notified: number }>(`${S}/campaigns/${id(cid)}/status`, { to });
export const deleteCampaign = (cid: string) => adminDelete<{ message: string }>(`${S}/campaigns/${id(cid)}`);
export const myCampaigns = () => adminGet<{ items: MyCampaign[] }>(`${S}/campaigns/mine`);

// ---- campaign pictures, videos, winners and poster ideas ----------------------------------------------------------------------

/** Where a campaign file is served from. It needs the sign-in header, so it is fetched as a blob (see useBlobUrl), never used as a plain src. */
export const campaignMediaPath = (cid: string, mid: string) => `${S}/campaigns/${id(cid)}/media/${id(mid)}`;

async function postRaw<T>(path: string, file: Blob, name: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}${path.includes("?") ? "&" : "?"}filename=${encodeURIComponent(name)}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${getAdminToken() ?? ""}` },
    body: file,
  });
  if (response.ok) return (await response.json()) as T;
  let detail = "Couldn't upload that file.";
  try {
    const data = (await response.json()) as { detail?: unknown };
    if (typeof data.detail === "string") detail = data.detail;
  } catch {
    // keep the generic message
  }
  throw new Error(response.status === 401 ? "Your session has expired. Please sign in again." : detail);
}

export const uploadCampaignMedia = (cid: string, file: Blob, name: string, opts: { winnerId?: string; caption?: string } = {}) => {
  const q = [opts.winnerId ? `winner_id=${id(opts.winnerId)}` : "", opts.caption ? `caption=${encodeURIComponent(opts.caption)}` : ""].filter(Boolean).join("&");
  return postRaw<CampaignMediaItem>(`${S}/campaigns/${id(cid)}/media${q ? `?${q}` : ""}`, file, name);
};
/** A short-lived link straight to the file in storage. `external` is true for a YouTube / Vimeo / Drive link. */
export const campaignMediaUrl = (cid: string, mid: string, size: "full" | "thumb" = "full") => adminGet<{ url: string; external: boolean; expires_in: number | null }>(`${S}/campaigns/${id(cid)}/media/${id(mid)}/url?size=${size}`);
export const addCampaignVideoLink = (cid: string, url: string, caption?: string) => adminPost<CampaignMediaItem>(`${S}/campaigns/${id(cid)}/media-link`, { url, caption: caption || null });
export const captionCampaignMedia = (cid: string, mid: string, caption: string | null) => adminPut<CampaignMediaItem>(`${S}/campaigns/${id(cid)}/media/${id(mid)}`, { caption });
export const deleteCampaignMedia = (cid: string, mid: string) => adminDelete<{ message: string }>(`${S}/campaigns/${id(cid)}/media/${id(mid)}`);
export interface WinnerInput { name: string; award: string | null; note: string | null; round_id?: string | null }
export const addCampaignWinner = (cid: string, w: WinnerInput) => adminPost<CampaignWinner>(`${S}/campaigns/${id(cid)}/winners`, w);
export const editCampaignWinner = (cid: string, wid: string, w: WinnerInput) => adminPut<CampaignWinner>(`${S}/campaigns/${id(cid)}/winners/${id(wid)}`, w);
export const deleteCampaignWinner = (cid: string, wid: string) => adminDelete<{ message: string }>(`${S}/campaigns/${id(cid)}/winners/${id(wid)}`);

export type PosterLayout = "bold" | "split" | "frame";
export interface PosterIdea { headline: string; tagline: string; cta: string; theme: CampaignTheme; layout: PosterLayout }
export const posterIdeas = (cid: string) => adminPost<{ source: "ai" | "rules"; ideas: PosterIdea[]; note: string | null }>(`${S}/campaigns/${id(cid)}/poster-ideas`, {});

export const addCampaignRound = (cid: string, label: string, kind: "period" | "final" = "period") => adminPost<CampaignRound>(`${S}/campaigns/${id(cid)}/rounds`, { label, kind });
export const renameCampaignRound = (cid: string, rid: string, label: string) => adminPut<CampaignRound>(`${S}/campaigns/${id(cid)}/rounds/${id(rid)}`, { label });
export const deleteCampaignRound = (cid: string, rid: string) => adminDelete<{ message: string }>(`${S}/campaigns/${id(cid)}/rounds/${id(rid)}`);
export const announceCampaignRound = (cid: string, rid: string) => adminPost<CampaignRound & { notified: number }>(`${S}/campaigns/${id(cid)}/rounds/${id(rid)}/announce`, {});
export const unannounceCampaignRound = (cid: string, rid: string) => adminPost<CampaignRound>(`${S}/campaigns/${id(cid)}/rounds/${id(rid)}/unannounce`, {});
export const reorderCampaignRounds = (cid: string, ids: string[]) => adminPut<{ ids: string[] }>(`${S}/campaigns/${id(cid)}/rounds/order`, { ids });
