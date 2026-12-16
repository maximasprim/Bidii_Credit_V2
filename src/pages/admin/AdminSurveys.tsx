import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertCircle, ClipboardList, Lock, Plus } from "lucide-react";
import { createFromTemplate, createSurvey, deleteSurveyTemplate, listSurveyTemplates, listSurveys, type SurveySummary, type SurveyTemplateInfo } from "../../lib/surveyApi";
import SurveySubnav from "../../components/admin/survey/SurveySubnav";
import { usePageMeta } from "../../lib/usePageMeta";

const STATUS_STYLE = { draft: "bg-mist-100 text-ink-600", open: "bg-green-100 text-green-800", closed: "bg-slate-200 text-slate-700" } as const;
const msg = (e: unknown) => (e instanceof Error ? e.message : "That didn't work.");

export default function AdminSurveys() {
  usePageMeta("Surveys");
  const navigate = useNavigate();
  const [items, setItems] = useState<SurveySummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [templates, setTemplates] = useState<SurveyTemplateInfo[]>([]);
  const [tpl, setTpl] = useState("");

  useEffect(() => {
    let cancelled = false;
    // Both lists load together and nothing is drawn until both are here, so the page appears in one go.
    Promise.all([listSurveys(), listSurveyTemplates().catch(() => ({ items: [] as SurveyTemplateInfo[] }))])
      .then(([r, t]) => { if (!cancelled) { setTemplates(t.items); setItems(r.items); } })
      .catch((e) => { if (!cancelled) setError(msg(e)); });
    return () => { cancelled = true; };
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (title.trim().length < 3) return;
    setBusy(true);
    try {
      const s = tpl ? await createFromTemplate(tpl, title.trim()) : await createSurvey({ title: title.trim(), audience: { all: false, unit_ids: [], region_ids: [], role_ids: [], profile_ids: [], exclude_profile_ids: [] } });
      navigate(`/admin/performance/surveys/${s.id}`);
    } catch (x) {
      setError(msg(x));
      setBusy(false);
    }
  }

  if (!items && !error) return <p className="text-sm text-ink-500">Loading…</p>;

  return (
    <div className="space-y-2">
      <SurveySubnav />
      <div>
        <h1 className="font-display text-lg font-bold" style={{ color: "var(--color-ink-900)" }}>Surveys</h1>
        <p className="text-sm text-ink-500">Build a guided questionnaire, choose who answers, and read the results. Surveys never affect anyone's score. (Feedback about one person is under the Colleague feedback tab.)</p>
      </div>
      <form onSubmit={(e) => void create(e)} className="flex flex-wrap items-end gap-2 rounded-2xl border border-mist-200 bg-surface p-4">
        <label className="min-w-[240px] flex-1 text-xs text-ink-500">
          New survey title
          <input className="mt-1 w-full rounded-lg border border-mist-200 bg-surface px-3 py-2 text-sm text-ink-700 focus:outline-none" maxLength={150} placeholder="e.g. Bidii Employee Survey 2026" value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="min-w-[200px] text-xs text-ink-500">
          Start from
          <select className="mt-1 w-full rounded-lg border border-mist-200 bg-surface px-3 py-2 text-sm text-ink-700 focus:outline-none" value={tpl} onChange={(e) => setTpl(e.target.value)}>
            <option value="">Blank survey</option>
            {templates.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.questions} questions)</option>)}
          </select>
        </label>
        <button disabled={busy || title.trim().length < 3} className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" style={{ background: "var(--color-ink-900)" }}><Plus size={14} /> Create</button>
      </form>
      {tpl && (() => { const t = templates.find((x) => x.id === tpl); return t ? (
        <p className="-mt-2 flex flex-wrap items-center gap-x-3 text-xs text-ink-500">
          <span>{t.description ?? "Your saved template."}{t.edited ? " (edited)" : ""} You can change everything before opening it.</span>
          <Link to={`/admin/performance/surveys/templates/${encodeURIComponent(t.id)}`} className="font-semibold text-ink-700 underline">Edit this template</Link>
          {!t.builtin && <button type="button" className="font-semibold text-red-600" onClick={() => { if (window.confirm(`Delete the template "${t.name}"? Surveys already made from it are not affected.`)) void deleteSurveyTemplate(t.id).then(() => { setTemplates((l) => l.filter((x) => x.id !== t.id)); setTpl(""); }).catch((x) => setError(msg(x))); }}>Delete this template</button>}
        </p>) : null; })()}
      {error && <div role="alert" className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-600"><AlertCircle size={16} /> {error}</div>}
      {!items ? null : items.length === 0 ? (
        <p className="flex items-center gap-2 rounded-2xl border border-mist-200 bg-surface p-5 text-sm text-ink-500"><ClipboardList size={16} /> No surveys yet. Create the first one above.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((s) => (
            <li key={s.id}>
              <Link to={`/admin/performance/surveys/${s.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-mist-200 bg-surface p-4 hover:bg-mist-50">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink-900">{s.title}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-ink-500">
                    {s.topic && <span>{s.topic}</span>}
                    <span>{s.questions} question{s.questions === 1 ? "" : "s"}</span>
                    {s.anonymous && <span className="inline-flex items-center gap-1"><Lock size={11} /> Anonymous</span>}
                    {s.closes_on && <span>Closes {s.closes_on}</span>}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs text-ink-600">
                  {s.status !== "draft" && <span>{s.submitted} of {s.invited} answered</span>}
                  <span className={`rounded-full px-2.5 py-0.5 font-semibold capitalize ${STATUS_STYLE[s.status]}`}>{s.status}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
