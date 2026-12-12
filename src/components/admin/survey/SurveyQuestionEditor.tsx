import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from "lucide-react";
import type { ShowOp, SurveyQuestion, SurveyQuestionType } from "../../../lib/surveyApi";

const input = "w-full rounded-lg border border-mist-200 bg-surface px-3 py-2 text-sm text-ink-700 focus:outline-none disabled:opacity-60";
const btn = "inline-flex items-center gap-1.5 rounded-lg border border-mist-200 px-2.5 py-1.5 text-xs font-semibold text-ink-700 hover:bg-mist-50 disabled:opacity-40";

const TYPE_LABEL: Record<SurveyQuestionType, string> = {
  section: "Section heading",
  short_text: "Short answer",
  long_text: "Paragraph (suggestion box)",
  single_choice: "Multiple choice (pick one)",
  dropdown: "Drop-down list",
  multi_choice: "Checkboxes (pick many)",
  yes_no: "Yes / No",
  rating: "Star rating",
  scale: "Scale with labels (e.g. 1 to 5)",
};
const ADD_ORDER: SurveyQuestionType[] = ["section", "dropdown", "single_choice", "multi_choice", "scale", "rating", "yes_no", "short_text", "long_text"];

const newId = () => "q" + Math.random().toString(16).slice(2, 10);

function blankQuestion(type: SurveyQuestionType): SurveyQuestion {
  const q: SurveyQuestion = { id: newId(), type, text: "", help: null, show_if: null };
  if (type !== "section") q.required = false;
  if (type === "single_choice" || type === "dropdown" || type === "multi_choice") { q.options = ["", ""]; q.allow_other = false; }
  if (type === "rating" || type === "scale") q.max = 5;
  if (type === "scale") { q.low_label = ""; q.high_label = ""; }
  return q;
}

const hasChoices = (t: SurveyQuestionType) => t === "single_choice" || t === "dropdown" || t === "multi_choice";

/** The value picker for "only show this if the answer to an earlier question is ...". */
function Condition({ q, earlier, set, disabled }: { q: SurveyQuestion; earlier: SurveyQuestion[]; set: (p: Partial<SurveyQuestion>) => void; disabled: boolean }) {
  const cond = q.show_if;
  const usable = earlier.filter((e) => e.type !== "section" && e.type !== "short_text" && e.type !== "long_text");
  if (usable.length === 0) return null;
  const target = usable.find((e) => e.id === cond?.question_id);
  const ops: { v: ShowOp; label: string }[] = !target
    ? []
    : target.type === "rating" || target.type === "scale"
      ? [{ v: "lte", label: "is at most" }, { v: "gte", label: "is at least" }, { v: "answered", label: "is answered" }]
      : [{ v: "equals", label: "is" }, { v: "not_equals", label: "is not" }, { v: "answered", label: "is answered" }];
  const values = !target ? [] : target.type === "yes_no" ? ["yes", "no"] : hasChoices(target.type) ? [...(target.options ?? []).filter((o) => o.trim()), ...(target.allow_other ? ["Other"] : [])] : [];
  return (
    <div className="mt-3 rounded-lg bg-mist-50 p-3 text-xs text-ink-600">
      <label className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">Guided:</span>
        <span>show this question only when</span>
        <select aria-label="Depends on question" className="rounded-md border border-mist-200 bg-surface px-2 py-1" disabled={disabled} value={cond?.question_id ?? ""}
          onChange={(e) => {
            const t = usable.find((u) => u.id === e.target.value);
            set({ show_if: t ? { question_id: t.id, op: t.type === "rating" || t.type === "scale" ? "lte" : "equals", value: t.type === "rating" || t.type === "scale" ? 2 : t.type === "yes_no" ? "yes" : (t.options ?? [""])[0] } : null });
          }}>
          <option value="">(always show it)</option>
          {usable.map((u) => <option key={u.id} value={u.id}>{u.text.trim() ? u.text.slice(0, 60) : "(untitled question)"}</option>)}
        </select>
        {target && (
          <>
            <select aria-label="Condition" className="rounded-md border border-mist-200 bg-surface px-2 py-1" disabled={disabled} value={cond?.op} onChange={(e) => set({ show_if: { ...cond!, op: e.target.value as ShowOp } })}>
              {ops.map((o) => <option key={o.v} value={o.v}>{o.label}</option>)}
            </select>
            {cond?.op !== "answered" && (values.length > 0 ? (
              <select aria-label="Answer" className="rounded-md border border-mist-200 bg-surface px-2 py-1" disabled={disabled} value={String(cond?.value ?? "")} onChange={(e) => set({ show_if: { ...cond!, value: e.target.value } })}>
                {values.map((v) => <option key={v} value={v}>{v === "yes" ? "Yes" : v === "no" ? "No" : v}</option>)}
              </select>
            ) : (
              <input aria-label="Score" type="number" min={1} max={10} className="w-16 rounded-md border border-mist-200 bg-surface px-2 py-1" disabled={disabled} value={cond?.value ?? ""} onChange={(e) => set({ show_if: { ...cond!, value: e.target.value === "" ? null : Number(e.target.value) } })} />
            ))}
          </>
        )}
      </label>
    </div>
  );
}

export default function SurveyQuestionEditor({ questions, onChange, disabled }: { questions: SurveyQuestion[]; onChange: (q: SurveyQuestion[]) => void; disabled: boolean }) {
  const patch = (i: number, p: Partial<SurveyQuestion>) => onChange(questions.map((q, j) => (j === i ? { ...q, ...p } : q)));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= questions.length) return;
    const next = [...questions];
    [next[i], next[j]] = [next[j], next[i]];
    // a question can only depend on one that comes before it, so a moved question that now points forward becomes "always show"
    const order = new Map(next.map((q, k) => [q.id, k]));
    onChange(next.map((q, k) => (q.show_if && (order.get(q.show_if.question_id) ?? 99) >= k ? { ...q, show_if: null } : q)));
  };
  const remove = (i: number) => {
    const gone = questions[i].id;
    onChange(questions.filter((_, j) => j !== i).map((q) => (q.show_if?.question_id === gone ? { ...q, show_if: null } : q)));
  };
  let running = 0;
  const numbers = questions.map((q) => (q.type === "section" ? 0 : ++running));
  return (
    <div className="space-y-3">
      {questions.length === 0 && <p className="rounded-2xl border border-dashed border-mist-300 p-6 text-center text-sm text-ink-500">No questions yet. Add the first one below.</p>}
      {questions.map((q, i) => {
        const isSection = q.type === "section";
        const number = numbers[i];
        return (
          <section key={q.id} aria-label={isSection ? `Section ${i + 1}` : `Question ${number}`} className={`rounded-2xl border p-4 ${isSection ? "border-ember-200 bg-mist-50" : "border-mist-200 bg-surface"}`}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-ink-500">{isSection ? "Section" : `Question ${number}`} <span className="font-normal">· {TYPE_LABEL[q.type]}</span></span>
              {!disabled && (
                <span className="flex gap-1.5">
                  <button type="button" className={btn} aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={13} /></button>
                  <button type="button" className={btn} aria-label="Move down" disabled={i === questions.length - 1} onClick={() => move(i, 1)}><ArrowDown size={13} /></button>
                  <button type="button" className={btn} aria-label="Duplicate" onClick={() => onChange([...questions.slice(0, i + 1), { ...q, id: newId(), show_if: null }, ...questions.slice(i + 1)])}><Copy size={13} /></button>
                  <button type="button" className={`${btn} text-red-600`} aria-label="Remove" onClick={() => remove(i)}><Trash2 size={13} /></button>
                </span>
              )}
            </div>
            <div className="space-y-3">
              <input aria-label={isSection ? "Section title" : "Question"} placeholder={isSection ? "Section title, e.g. About you" : "Type the question"} className={`${input} font-semibold`} maxLength={500} value={q.text} disabled={disabled} onChange={(e) => patch(i, { text: e.target.value })} />
              <input aria-label="Help text" placeholder="Help text under the question (optional)" className={input} maxLength={500} value={q.help ?? ""} disabled={disabled} onChange={(e) => patch(i, { help: e.target.value || null })} />
              {hasChoices(q.type) && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-xs text-ink-500">
                    Answer choices (one per line)
                    <textarea className={`${input} mt-1`} rows={5} disabled={disabled} value={(q.options ?? []).join("\n")} onChange={(e) => patch(i, { options: e.target.value.split("\n") })} />
                  </label>
                  <div className="space-y-2 text-xs text-ink-600">
                    <label className="flex items-center gap-2"><input type="checkbox" disabled={disabled} checked={!!q.allow_other} onChange={(e) => patch(i, { allow_other: e.target.checked })} /> Add an "Other (please say)" choice</label>
                    <p className="text-ink-500">Leave a line empty to skip it. Needs at least two choices.</p>
                  </div>
                </div>
              )}
              {(q.type === "rating" || q.type === "scale") && (
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="text-xs text-ink-500">
                    Highest score
                    <select className={`${input} mt-1`} disabled={disabled} value={q.max ?? 5} onChange={(e) => patch(i, { max: Number(e.target.value) })}>
                      {[3, 4, 5, 6, 7, 8, 9, 10].map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </label>
                  {q.type === "scale" && (
                    <>
                      <label className="text-xs text-ink-500">Label for 1<input className={`${input} mt-1`} maxLength={40} placeholder="e.g. Very dissatisfied" disabled={disabled} value={q.low_label ?? ""} onChange={(e) => patch(i, { low_label: e.target.value })} /></label>
                      <label className="text-xs text-ink-500">Label for the highest<input className={`${input} mt-1`} maxLength={40} placeholder="e.g. Very satisfied" disabled={disabled} value={q.high_label ?? ""} onChange={(e) => patch(i, { high_label: e.target.value })} /></label>
                    </>
                  )}
                </div>
              )}
              {!isSection && (
                <label className="flex items-center gap-2 text-xs text-ink-600"><input type="checkbox" disabled={disabled} checked={!!q.required} onChange={(e) => patch(i, { required: e.target.checked })} /> Required</label>
              )}
            </div>
            <Condition q={q} earlier={questions.slice(0, i)} set={(p) => patch(i, p)} disabled={disabled} />
          </section>
        );
      })}
      {!disabled && (
        <div className="rounded-2xl border border-dashed border-mist-300 p-3">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-ink-600"><Plus size={13} /> Add</p>
          <div className="flex flex-wrap gap-2">
            {ADD_ORDER.map((t) => <button key={t} type="button" className={btn} disabled={questions.length >= 60} onClick={() => onChange([...questions, blankQuestion(t)])}>{TYPE_LABEL[t]}</button>)}
          </div>
        </div>
      )}
    </div>
  );
}
