import { useState } from "react";
import { AlertCircle, Star } from "lucide-react";
import { isShown, type SurveyAnswer, type SurveyAnswers, type SurveyQuestion } from "../../../lib/surveyApi";

const field = "w-full rounded-lg border border-mist-200 bg-surface px-3 py-2 text-sm text-ink-700 focus:outline-none";
const OTHER = "__other__";
type Opt = string | { other: string };

function Rating({ q, value, onChange }: { q: SurveyQuestion; value: number | undefined; onChange: (n: number) => void }) {
  const top = q.max ?? 5;
  return (
    <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={q.text}>
      {Array.from({ length: top }, (_, i) => i + 1).map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} of ${top}`} onClick={() => onChange(n)} className="flex flex-col items-center gap-0.5 rounded-lg p-1.5 text-xs text-ink-500 hover:bg-mist-100">
          <Star size={26} className={value !== undefined && n <= value ? "fill-amber-400 text-amber-500" : "text-ink-400"} />
          {n}
        </button>
      ))}
    </div>
  );
}

function Scale({ q, value, onChange }: { q: SurveyQuestion; value: number | undefined; onChange: (n: number) => void }) {
  const top = q.max ?? 5;
  return (
    <div>
      <div className="flex items-end gap-2 sm:gap-3" role="radiogroup" aria-label={q.text}>
        {q.low_label && <span className="hidden max-w-[110px] text-right text-xs text-ink-500 sm:block">{q.low_label}</span>}
        <div className="flex flex-wrap gap-1.5 sm:gap-3">
          {Array.from({ length: top }, (_, i) => i + 1).map((n) => (
            <label key={n} className="flex cursor-pointer flex-col items-center gap-1 text-xs text-ink-600">
              {n}
              <input type="radio" name={q.id} className="h-4 w-4" checked={value === n} onChange={() => onChange(n)} />
            </label>
          ))}
        </div>
        {q.high_label && <span className="hidden max-w-[110px] text-xs text-ink-500 sm:block">{q.high_label}</span>}
      </div>
      {(q.low_label || q.high_label) && (
        <p className="mt-1 flex justify-between text-xs text-ink-500 sm:hidden"><span>1 = {q.low_label}</span><span>{top} = {q.high_label}</span></p>
      )}
    </div>
  );
}

function Choice({ q, value, onChange }: { q: SurveyQuestion; value: SurveyAnswer | undefined; onChange: (v: SurveyAnswer | undefined) => void }) {
  const opts = q.options ?? [];
  const isMulti = q.type === "multi_choice";
  const picked: Opt[] = Array.isArray(value) ? value : value === undefined || typeof value === "number" ? [] : [value];
  const other = picked.find((p): p is { other: string } => typeof p === "object");
  const [otherOn, setOtherOn] = useState(!!other);
  const names = new Set(picked.filter((p): p is string => typeof p === "string"));

  const setMulti = (items: Opt[]) => onChange(items);
  if (q.type === "dropdown") {
    return (
      <div className="space-y-2">
        <select aria-label={q.text} className={`${field} sm:max-w-sm`} value={other || otherOn ? OTHER : typeof value === "string" ? value : ""} onChange={(e) => {
          if (e.target.value === OTHER) { setOtherOn(true); onChange({ other: other?.other ?? "" }); } else { setOtherOn(false); onChange(e.target.value || undefined); }
        }}>
          <option value="">Choose…</option>
          {opts.map((o) => <option key={o} value={o}>{o}</option>)}
          {q.allow_other && <option value={OTHER}>Other (please say)</option>}
        </select>
        {otherOn && <input aria-label="Your answer" className={`${field} sm:max-w-sm`} maxLength={200} placeholder="Please say" value={other?.other ?? ""} onChange={(e) => onChange({ other: e.target.value })} />}
      </div>
    );
  }
  return (
    <div className="space-y-1.5">
      {opts.map((o) => (
        <label key={o} className="flex cursor-pointer items-center gap-2 text-sm text-ink-700">
          <input type={isMulti ? "checkbox" : "radio"} name={q.id} checked={names.has(o)} onChange={() => {
            if (isMulti) setMulti(names.has(o) ? picked.filter((p) => p !== o) : [...picked, o]);
            else { setOtherOn(false); onChange(o); }
          }} />
          {o}
        </label>
      ))}
      {q.allow_other && (
        <div className="space-y-1.5">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-700">
            <input type={isMulti ? "checkbox" : "radio"} name={q.id} checked={otherOn} onChange={() => {
              if (isMulti) { if (otherOn) { setOtherOn(false); setMulti(picked.filter((p) => typeof p === "string")); } else { setOtherOn(true); setMulti([...picked, { other: "" }]); } }
              else { setOtherOn(true); onChange({ other: "" }); }
            }} />
            Other (please say)
          </label>
          {otherOn && (
            <input aria-label="Your answer" className={`${field} sm:max-w-sm`} maxLength={200} placeholder="Please say" value={other?.other ?? ""}
              onChange={(e) => (isMulti ? setMulti([...picked.filter((p) => typeof p === "string"), { other: e.target.value }]) : onChange({ other: e.target.value }))} />
          )}
        </div>
      )}
    </div>
  );
}

function blank(v: SurveyAnswer | undefined): boolean {
  if (v === undefined || v === "") return true;
  if (Array.isArray(v)) return v.length === 0 || (v.length === 1 && typeof v[0] === "object" && !v[0].other.trim());
  if (typeof v === "object") return !v.other.trim();
  return false;
}

/**
 * The guided questionnaire staff fill in. Questions with a condition appear only when an earlier answer matches.
 * `practice` (used for the builder's Preview) shows everything exactly as staff will see it but sends nothing.
 */
export default function SurveyForm({ questions, onSubmit, practice = false }: { questions: SurveyQuestion[]; onSubmit?: (a: SurveyAnswers) => Promise<void>; practice?: boolean }) {
  const [answers, setAnswers] = useState<SurveyAnswers>({});
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const set = (id: string, v: SurveyAnswer | undefined) =>
    setAnswers((a) => {
      const n = { ...a };
      if (v === undefined || (Array.isArray(v) && v.length === 0)) delete n[id];
      else n[id] = v;
      return n;
    });

  const shown = questions.filter((q) => isShown(q, answers));
  const answerable = shown.filter((q) => q.type !== "section");

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const missing = answerable.filter((q) => q.required && blank(answers[q.id])).map((q) => `Please answer: ${q.text}`);
    setErrors(missing);
    if (missing.length > 0) { document.getElementById("survey-errors")?.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    if (practice || !onSubmit) return;
    const clean: SurveyAnswers = {};
    for (const q of answerable) if (!blank(answers[q.id])) clean[q.id] = answers[q.id];
    setBusy(true);
    try { await onSubmit(clean); } catch (x) { setErrors([x instanceof Error ? x.message : "Couldn't send your answers."]); } finally { setBusy(false); }
  }

  const numbers = new Map(answerable.map((q, i) => [q.id, i + 1]));
  return (
    <form onSubmit={(e) => void send(e)} className="space-y-4" noValidate>
      {shown.map((q) => {
        if (q.type === "section") {
          return (
            <div key={q.id} className="pt-3">
              <h2 className="font-display text-base font-bold text-ink-900">{q.text}</h2>
              {q.help && <p className="text-xs text-ink-500">{q.help}</p>}
            </div>
          );
        }
        const v = answers[q.id];
        return (
          <fieldset key={q.id} className="rounded-2xl border border-mist-200 bg-surface p-4 sm:p-5">
            <legend className="sr-only">{q.text}</legend>
            <p className="text-sm font-semibold text-ink-900">
              <span className="mr-1.5 text-ink-400">{numbers.get(q.id)}.</span>{q.text}{q.required && <span className="ml-1 text-red-600" aria-label="required">*</span>}
            </p>
            {q.help && <p className="mt-0.5 text-xs text-ink-500">{q.help}</p>}
            <div className="mt-3">
              {q.type === "short_text" && <input aria-label={q.text} className={field} maxLength={300} value={typeof v === "string" ? v : ""} onChange={(e) => set(q.id, e.target.value)} />}
              {q.type === "long_text" && <textarea aria-label={q.text} className={field} rows={4} maxLength={2000} value={typeof v === "string" ? v : ""} onChange={(e) => set(q.id, e.target.value)} />}
              {q.type === "yes_no" && (
                <div className="flex gap-5">
                  {["yes", "no"].map((o) => (
                    <label key={o} className="flex cursor-pointer items-center gap-2 text-sm text-ink-700">
                      <input type="radio" name={q.id} checked={v === o} onChange={() => set(q.id, o)} /> {o === "yes" ? "Yes" : "No"}
                    </label>
                  ))}
                </div>
              )}
              {q.type === "rating" && <Rating q={q} value={typeof v === "number" ? v : undefined} onChange={(x) => set(q.id, x)} />}
              {q.type === "scale" && <Scale q={q} value={typeof v === "number" ? v : undefined} onChange={(x) => set(q.id, x)} />}
              {(q.type === "single_choice" || q.type === "dropdown" || q.type === "multi_choice") && <Choice q={q} value={v} onChange={(x) => set(q.id, x)} />}
            </div>
          </fieldset>
        );
      })}
      <div id="survey-errors" aria-live="polite">
        {errors.length > 0 && (
          <ul role="alert" className="space-y-1 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-600">
            {errors.map((m) => <li key={m} className="flex gap-1.5"><AlertCircle size={14} className="mt-0.5 shrink-0" /> {m}</li>)}
          </ul>
        )}
      </div>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={busy} className="rounded-lg px-5 py-2 text-sm font-semibold text-white disabled:opacity-50" style={{ background: "var(--color-ink-900)" }}>
          {practice ? "Submit (practice - nothing is sent)" : busy ? "Sending…" : "Submit"}
        </button>
      </div>
    </form>
  );
}
