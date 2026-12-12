import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlertCircle, ArrowLeft, Check, RotateCcw, Trash2 } from "lucide-react";
import SurveyQuestionEditor from "../../components/admin/survey/SurveyQuestionEditor";
import { deleteSurveyTemplate, getSurveyTemplate, updateSurveyTemplate, type SurveyTemplateFull, type SurveyTemplateInput } from "../../lib/surveyApi";
import { usePageMeta } from "../../lib/usePageMeta";

const input = "w-full rounded-lg border border-mist-200 bg-surface px-3 py-2 text-sm text-ink-700 focus:outline-none";
const card = "rounded-2xl border border-mist-200 bg-surface p-5";
const btn = "inline-flex items-center gap-1.5 rounded-lg border border-mist-200 px-3 py-2 text-sm font-semibold text-ink-700 hover:bg-mist-50 disabled:opacity-50";
const msg = (e: unknown) => (e instanceof Error ? e.message : "That didn't work.");
const toInput = (t: SurveyTemplateFull): SurveyTemplateInput => ({ name: t.name, description: t.description, topic: t.topic, intro: t.intro, questions: t.template_questions });

export default function AdminSurveyTemplate() {
  usePageMeta("Edit template");
  const { templateId = "" } = useParams();
  const navigate = useNavigate();
  const [tpl, setTpl] = useState<SurveyTemplateFull | null>(null);
  const [draft, setDraft] = useState<SurveyTemplateInput | null>(null);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getSurveyTemplate(templateId).then((t) => { if (!cancelled) { setTpl(t); setDraft(toInput(t)); } }).catch((e) => { if (!cancelled) setError(msg(e)); });
    return () => { cancelled = true; };
  }, [templateId]);

  if (error) return <div role="alert" className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-600"><AlertCircle size={16} /> {error}</div>;
  if (!tpl || !draft) return <p className="text-sm text-ink-500">Loading…</p>;

  const edit = (p: Partial<SurveyTemplateInput>) => { setDraft({ ...draft, ...p }); setDirty(true); setNote(null); };

  async function save() {
    if (!draft) return;
    setBusy(true);
    setNote(null);
    try {
      const t = await updateSurveyTemplate(templateId, draft);
      setTpl(t);
      setDraft(toInput(t));
      setDirty(false);
      setNote({ ok: true, text: "Saved. New surveys made from this template will use your version." });
    } catch (e) {
      setNote({ ok: false, text: msg(e) });
    } finally {
      setBusy(false);
    }
  }

  async function removeOrReset() {
    if (!tpl) return;
    const text = tpl.builtin ? "Restore the original version? Your changes to this template are lost. Surveys already made from it are not affected." : `Delete the template "${tpl.name}"? Surveys already made from it are not affected.`;
    if (!window.confirm(text)) return;
    setBusy(true);
    try {
      await deleteSurveyTemplate(templateId);
      if (tpl.builtin) {
        const t = await getSurveyTemplate(templateId);
        setTpl(t);
        setDraft(toInput(t));
        setDirty(false);
        setNote({ ok: true, text: "The original is back." });
      } else {
        navigate("/admin/performance/surveys");
      }
    } catch (e) {
      setNote({ ok: false, text: msg(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <Link to="/admin/performance/surveys" className="mb-1 inline-flex items-center gap-1 text-xs font-semibold text-ink-500"><ArrowLeft size={14} /> Surveys</Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-bold" style={{ color: "var(--color-ink-900)" }}>Edit template</h1>
            <p className="mt-1 text-xs text-ink-500">{tpl.builtin ? (tpl.edited ? "Built-in template, with your changes." : "Built-in template. Your changes are saved next to the original, which you can restore any time.") : "Your saved template."} Surveys already made from it are never changed.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btn} disabled={busy || !dirty} onClick={() => void save()}>Save changes</button>
            {(!tpl.builtin || tpl.edited) && <button type="button" className={`${btn} ${tpl.builtin ? "" : "text-red-600"}`} disabled={busy} onClick={() => void removeOrReset()}>{tpl.builtin ? <><RotateCcw size={14} /> Restore original</> : <><Trash2 size={14} /> Delete</>}</button>}
          </div>
        </div>
        {note && <p role="status" className={`mt-3 flex items-center gap-1.5 text-sm ${note.ok ? "text-green-700" : "text-red-600"}`}>{note.ok ? <Check size={14} /> : <AlertCircle size={14} />} {note.text}</p>}
        {dirty && <p className="mt-2 text-xs text-amber-700">You have unsaved changes.</p>}
      </div>
      <section className={card}>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs text-ink-500">Template name<input className={`${input} mt-1`} maxLength={120} value={draft.name} onChange={(e) => edit({ name: e.target.value })} /></label>
          <label className="text-xs text-ink-500">Topic (optional)<input className={`${input} mt-1`} maxLength={120} value={draft.topic ?? ""} onChange={(e) => edit({ topic: e.target.value || null })} /></label>
        </div>
        <label className="mt-3 block text-xs text-ink-500">Short description shown when choosing a template<input className={`${input} mt-1`} maxLength={300} value={draft.description ?? ""} onChange={(e) => edit({ description: e.target.value || null })} /></label>
        <label className="mt-3 block text-xs text-ink-500">Introduction staff read first<textarea className={`${input} mt-1`} rows={4} maxLength={3000} value={draft.intro ?? ""} onChange={(e) => edit({ intro: e.target.value || null })} /></label>
      </section>
      <SurveyQuestionEditor questions={draft.questions} onChange={(q) => edit({ questions: q })} disabled={false} />
    </div>
  );
}
