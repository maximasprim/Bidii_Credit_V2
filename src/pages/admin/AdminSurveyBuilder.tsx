import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlertCircle, ArrowLeft, Bookmark, Check, Copy, Lock, Play, Square, Trash2 } from "lucide-react";
import SurveyAudiencePicker from "../../components/admin/survey/SurveyAudiencePicker";
import SurveyForm from "../../components/admin/survey/SurveyForm";
import SurveyQuestionEditor from "../../components/admin/survey/SurveyQuestionEditor";
import SurveyResultsView from "../../components/admin/survey/SurveyResultsView";
import { deleteSurvey, duplicateSurvey, getSurvey, saveSurveyTemplate, setSurveyStatus, syncSurvey, updateSurvey, type SurveyFull, type SurveyInput } from "../../lib/surveyApi";
import { usePageMeta } from "../../lib/usePageMeta";

const input = "w-full rounded-lg border border-mist-200 bg-surface px-3 py-2 text-sm text-ink-700 focus:outline-none disabled:opacity-60";
const card = "rounded-2xl border border-mist-200 bg-surface p-5";
const btn = "inline-flex items-center gap-1.5 rounded-lg border border-mist-200 px-3 py-2 text-sm font-semibold text-ink-700 hover:bg-mist-50 disabled:opacity-50";
const heading = { color: "var(--color-ink-900)" } as const;
const TABS = [["build", "Questions"], ["settings", "Audience & settings"], ["preview", "Preview"], ["results", "Results"]] as const;
type Tab = (typeof TABS)[number][0];
const STATUS_STYLE = { draft: "bg-mist-100 text-ink-600", open: "bg-green-100 text-green-800", closed: "bg-slate-200 text-slate-700" } as const;
const msg = (e: unknown) => (e instanceof Error ? e.message : "That didn't work.");

const toInput = (s: SurveyFull): SurveyInput => ({
  title: s.title, topic: s.topic, description: s.description, anonymous: s.anonymous, min_group: s.min_group, closes_on: s.closes_on,
  audience: { all: !!s.audience.all, unit_ids: s.audience.unit_ids ?? [], region_ids: s.audience.region_ids ?? [], role_ids: s.audience.role_ids ?? [], profile_ids: s.audience.profile_ids ?? [], exclude_profile_ids: s.audience.exclude_profile_ids ?? [] },
  questions: s.survey_questions,
});

export default function AdminSurveyBuilder() {
  usePageMeta("Survey");
  const { surveyId = "" } = useParams();
  const navigate = useNavigate();
  const [survey, setSurvey] = useState<SurveyFull | null>(null);
  const [draft, setDraft] = useState<SurveyInput | null>(null);
  const [dirty, setDirty] = useState(false);
  const [tab, setTab] = useState<Tab>("build");
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getSurvey(surveyId).then((s) => { if (!cancelled) { setSurvey(s); setDraft(toInput(s)); } }).catch((e) => { if (!cancelled) setError(msg(e)); });
    return () => { cancelled = true; };
  }, [surveyId]);

  if (error) return <div role="alert" className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-600"><AlertCircle size={16} /> {error}</div>;
  if (!survey || !draft) return <p className="text-sm text-ink-500">Loading…</p>;

  const state = survey.status;
  const locked = survey.locked;
  const edit = (p: Partial<SurveyInput>) => { setDraft({ ...draft, ...p }); setDirty(true); setNote(null); };

  async function run<T>(fn: () => Promise<T>, ok?: string): Promise<T | null> {
    setBusy(true);
    setNote(null);
    try {
      const r = await fn();
      if (ok) setNote({ ok: true, text: ok });
      return r;
    } catch (e) {
      setNote({ ok: false, text: msg(e) });
      return null;
    } finally {
      setBusy(false);
    }
  }
  const apply = (s: SurveyFull) => { setSurvey(s); setDraft(toInput(s)); setDirty(false); setRefresh((n) => n + 1); };
  const save = async () => { const s = await run(() => updateSurvey(surveyId, draft), "Saved."); if (s) apply(s); return s; };

  async function changeStatus(to: "open" | "closed") {
    if (dirty && !(await save())) return;
    if (to === "open" && state === "draft" && !window.confirm("Open this survey now? Everyone in the audience is told straight away, and the questions can't be changed once someone has answered.")) return;
    const s = await run(() => setSurveyStatus(surveyId, to), to === "open" ? "The survey is open. People have been notified." : "The survey is closed.");
    if (s) apply(s);
  }

  const canOpen = state !== "open";
  return (
    <div className="space-y-4">
      <div>
        <Link to="/admin/performance/surveys" className="mb-1 inline-flex items-center gap-1 text-xs font-semibold text-ink-500"><ArrowLeft size={14} /> Surveys</Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-bold" style={heading}>{survey.title}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-500">
              <span className={`rounded-full px-2.5 py-0.5 font-semibold capitalize ${STATUS_STYLE[state]}`}>{state}</span>
              <span>{survey.submitted} of {survey.invited} answered</span>
              {survey.anonymous && <span className="inline-flex items-center gap-1"><Lock size={11} /> Anonymous</span>}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btn} disabled={busy || !dirty} onClick={() => void save()}>Save changes</button>
            {canOpen && <button type="button" className={btn} disabled={busy} onClick={() => void changeStatus("open")}><Play size={14} /> {state === "closed" ? "Reopen" : "Open survey"}</button>}
            {state === "open" && <button type="button" className={btn} disabled={busy} onClick={() => void changeStatus("closed")}><Square size={14} /> Close survey</button>}
            {state === "open" && <button type="button" className={btn} disabled={busy || dirty} onClick={() => void run(() => syncSurvey(surveyId).then((r) => { setRefresh((n) => n + 1); setSurvey((s) => (s ? { ...s, invited: r.invited, submitted: r.submitted } : s)); return r; }), "Audience refreshed.")} title="Ask anyone who now matches the audience (people already asked are never removed)">Add new people</button>}
            <button type="button" className={btn} disabled={busy} onClick={async () => { const c = await run(() => duplicateSurvey(surveyId)); if (c) navigate(`/admin/performance/surveys/${c.id}`); }}><Copy size={14} /> Duplicate</button>
            <button type="button" className={btn} disabled={busy || dirty} title="Keep these questions so you can start a new survey from them" onClick={() => { const name = window.prompt("Name this template", survey.title); if (name && name.trim().length >= 3) void run(() => saveSurveyTemplate(surveyId, name.trim()), "Template saved. Find it when you create a new survey."); }}><Bookmark size={14} /> Save as template</button>
            <button type="button" className={`${btn} text-red-600`} disabled={busy} onClick={async () => { if (window.confirm(`Delete "${survey.title}" and all its answers? This can't be undone.`) && (await run(() => deleteSurvey(surveyId)))) navigate("/admin/performance/surveys"); }}><Trash2 size={14} /> Delete</button>
          </div>
        </div>
        {note && <p role="status" className={`mt-3 flex items-center gap-1.5 text-sm ${note.ok ? "text-green-700" : "text-red-600"}`}>{note.ok ? <Check size={14} /> : <AlertCircle size={14} />} {note.text}</p>}
        {dirty && <p className="mt-2 text-xs text-amber-700">You have unsaved changes.</p>}
      </div>

      <div role="tablist" aria-label="Survey sections" className="flex gap-1 overflow-x-auto rounded-2xl border border-mist-200 bg-surface p-1.5">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => setTab(k)} className={`whitespace-nowrap rounded-xl px-3.5 py-2 text-sm font-semibold ${tab === k ? "bg-ink-700 text-white" : "text-ink-600 hover:bg-mist-50"}`}>{label}</button>
        ))}
      </div>

      {tab === "build" && (
        <>
          {locked && <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"><Lock size={14} className="mt-0.5 shrink-0" /> People have already answered, so the questions are fixed. You can still change the title, introduction, closing date and audience. To change the questions, duplicate the survey.</p>}
          <SurveyQuestionEditor questions={draft.questions} onChange={(q) => edit({ questions: q })} disabled={locked} />
        </>
      )}

      {tab === "settings" && (
        <div className="space-y-4">
          <section className={card}>
            <h2 className="mb-4 font-display text-sm font-bold" style={heading}>About this survey</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs text-ink-500">Title<input className={`${input} mt-1`} maxLength={150} value={draft.title} onChange={(e) => edit({ title: e.target.value })} /></label>
              <label className="text-xs text-ink-500">Topic (optional)<input className={`${input} mt-1`} maxLength={120} placeholder="e.g. Engagement, Leadership, Processes" value={draft.topic ?? ""} onChange={(e) => edit({ topic: e.target.value || null })} /></label>
            </div>
            <label className="mt-3 block text-xs text-ink-500">Introduction staff read first<textarea className={`${input} mt-1`} rows={5} maxLength={3000} value={draft.description ?? ""} onChange={(e) => edit({ description: e.target.value || null })} /></label>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="text-xs text-ink-500">Closes on (optional)<input type="date" className={`${input} mt-1`} value={draft.closes_on ?? ""} onChange={(e) => edit({ closes_on: e.target.value || null })} /></label>
            </div>
          </section>
          <section className={card}>
            <h2 className="mb-1 font-display text-sm font-bold" style={heading}>Privacy</h2>
            <label className="mt-2 flex items-start gap-2 text-sm text-ink-700">
              <input type="checkbox" className="mt-1" disabled={locked} checked={draft.anonymous} onChange={(e) => edit({ anonymous: e.target.checked })} />
              <span><span className="font-semibold">Anonymous</span><span className="block text-xs text-ink-500">Answers are never linked to a name or a time. You can see who has answered, not what they said. Turn off only when you need to know who said what.</span></span>
            </label>
            {draft.anonymous && (
              <label className="mt-3 block max-w-xs text-xs text-ink-500">
                Hide results until this many people have answered
                <input type="number" min={3} max={50} className={`${input} mt-1`} disabled={locked} value={draft.min_group} onChange={(e) => edit({ min_group: Math.min(50, Math.max(3, Number(e.target.value) || 3)) })} />
                <span className="mt-1 block">Groups smaller than this are also hidden when comparing, so nobody can be picked out.</span>
              </label>
            )}
            {locked && <p className="mt-2 text-xs text-ink-500">Fixed because people have answered.</p>}
          </section>
          <section className={card}>
            <h2 className="mb-3 font-display text-sm font-bold" style={heading}>Who answers</h2>
            <SurveyAudiencePicker audience={draft.audience} onChange={(a) => edit({ audience: a })} disabled={false} />
            {state !== "draft" && <p className="mt-3 text-xs text-ink-500">People already asked stay asked. After you save, press "Add new people" at the top to ask anyone who now matches.</p>}
          </section>
        </div>
      )}

      {tab === "preview" && (
        <div className="mx-auto max-w-2xl">
          <p className="mb-3 rounded-xl bg-mist-50 p-3 text-xs text-ink-600">This is what staff will see. It is a practice run, so nothing you answer here is sent or saved. It shows your unsaved changes.</p>
          <div className="mb-4 rounded-2xl border border-mist-200 bg-surface p-5" style={{ borderTop: "4px solid var(--color-ember-500)" }}>
            <h2 className="font-display text-xl font-bold" style={heading}>{draft.title}</h2>
            {draft.topic && <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">{draft.topic}</p>}
            {draft.description && <p className="mt-3 whitespace-pre-line text-sm text-ink-600">{draft.description}</p>}
            <p className="mt-3 flex items-start gap-1.5 text-xs text-ink-500"><Lock size={13} className="mt-0.5 shrink-0" /> {draft.anonymous ? `Your answers are anonymous. They are not linked to your name, and results are only shown once at least ${draft.min_group} people have answered.` : "Your name is recorded with your answers."}</p>
          </div>
          {draft.questions.length === 0 ? <p className="text-sm text-ink-500">Add questions to see the preview.</p> : <SurveyForm key={JSON.stringify(draft.questions)} questions={draft.questions} practice />}
        </div>
      )}

      {tab === "results" && (state === "draft" ? <p className="rounded-2xl border border-mist-200 bg-surface p-5 text-sm text-ink-500">Results appear once the survey is open and people start answering.</p> : <SurveyResultsView surveyId={surveyId} questions={survey.survey_questions} refreshKey={refresh} />)}
    </div>
  );
}
