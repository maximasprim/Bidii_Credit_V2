import { useEffect, useState } from "react";
import { AlertCircle, BellRing, Check, Download, Lock } from "lucide-react";
import { downloadSurveyCsv, remindSurvey, surveyParticipation, surveyResults, type Participation, type QuestionResult, type SurveyQuestion, type SurveyResults } from "../../../lib/surveyApi";

const card = "rounded-2xl border border-mist-200 bg-surface p-4 sm:p-5";

function Bars({ rows, total }: { rows: { label: string; count: number }[]; total: number }) {
  return (
    <ul className="space-y-1.5">
      {rows.map((r) => (
        <li key={r.label} className="text-xs text-ink-700">
          <div className="flex justify-between gap-3"><span>{r.label === "yes" ? "Yes" : r.label === "no" ? "No" : r.label}</span><span className="text-ink-500">{r.count} · {total ? Math.round((100 * r.count) / total) : 0}%</span></div>
          <div className="mt-0.5 h-2 overflow-hidden rounded-full bg-mist-100"><div className="h-full rounded-full" style={{ width: `${total ? (100 * r.count) / total : 0}%`, background: "var(--color-ember-500)" }} /></div>
        </li>
      ))}
    </ul>
  );
}

function One({ r }: { r: QuestionResult }) {
  return (
    <section className={card} aria-label={r.text}>
      <h3 className="text-sm font-semibold text-ink-900">{r.text}</h3>
      <p className="mb-3 text-xs text-ink-500">{r.answered} answered</p>
      {r.counts && <Bars rows={r.counts} total={r.answered} />}
      {r.other_answers && r.other_answers.length > 0 && (
        <div className="mt-3"><p className="text-xs font-semibold text-ink-600">"Other" answers</p><ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-ink-700">{r.other_answers.map((o, i) => <li key={i}>{o}</li>)}</ul></div>
      )}
      {r.distribution && (
        <div>
          <p className="mb-2 text-2xl font-bold text-ink-900">{r.average ?? "-"}<span className="ml-1 text-sm font-normal text-ink-500">average out of {r.max}</span></p>
          <Bars rows={r.distribution.map((d) => ({ label: String(d.score), count: d.count }))} total={r.answered} />
        </div>
      )}
      {r.answers && (
        r.answers.length === 0 ? <p className="text-xs text-ink-500">No written answers.</p> : (
          <ul className="space-y-2">
            {r.answers.map((a, i) => (
              <li key={i} className="whitespace-pre-line rounded-lg bg-mist-50 p-2.5 text-sm text-ink-700">{a.text}{a.name && <span className="mt-1 block text-xs text-ink-400">{a.name}</span>}</li>
            ))}
          </ul>
        )
      )}
    </section>
  );
}

export default function SurveyResultsView({ surveyId, questions, refreshKey }: { surveyId: string; questions: SurveyQuestion[]; refreshKey: number }) {
  const [res, setRes] = useState<SurveyResults | null>(null);
  const [part, setPart] = useState<Participation | null>(null);
  const [again, setAgain] = useState(0);
  const [action, setAction] = useState<{ ok: boolean; text: string } | null>(null);
  const [working, setWorking] = useState(false);
  const [by, setBy] = useState("");
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([surveyResults(surveyId, by || undefined), surveyParticipation(surveyId)])
      .then(([r, p]) => { if (!cancelled) { setRes(r); setPart(p); setErr(null); } })
      .catch((e) => { if (!cancelled) setErr(e instanceof Error ? e.message : "Couldn't load results."); });
    return () => { cancelled = true; };
  }, [surveyId, by, refreshKey, again]);

  if (err) return <div role="alert" className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-600"><AlertCircle size={16} /> {err}</div>;
  if (!res) return <p className="text-sm text-ink-500">Loading…</p>;
  const pct = res.invited ? Math.round((100 * res.submitted) / res.invited) : 0;
  const groupers = questions.filter((q) => q.type === "dropdown" || q.type === "single_choice");
  const waiting = (part?.items ?? []).filter((p) => !p.done);
  async function remind() {
    if (!window.confirm(`Send a reminder to the ${waiting.length} ${waiting.length === 1 ? "person" : "people"} who haven't answered? They get a bell notification, and an email if they have one.`)) return;
    setWorking(true);
    setAction(null);
    try {
      const r = await remindSurvey(surveyId);
      setAction({ ok: true, text: `Reminder sent to ${r.reminded} ${r.reminded === 1 ? "person" : "people"}${r.emailed ? `, ${r.emailed} by email` : ""}.` });
      setAgain((n) => n + 1);
    } catch (e) {
      setAction({ ok: false, text: e instanceof Error ? e.message : "Couldn't send reminders." });
    } finally {
      setWorking(false);
    }
  }
  async function exportCsv() {
    setWorking(true);
    setAction(null);
    try {
      await downloadSurveyCsv(surveyId, by || undefined);
    } catch (e) {
      setAction({ ok: false, text: e instanceof Error ? e.message : "Couldn't export." });
    } finally {
      setWorking(false);
    }
  }
  return (
    <div className="space-y-4">
      <section className={card}>
        <p className="text-sm font-semibold text-ink-900">{res.submitted} of {res.invited} have answered ({pct}%)</p>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-mist-100"><div className="h-full rounded-full bg-green-600" style={{ width: `${pct}%` }} /></div>
        {waiting.length > 0 && (
          <details className="mt-3 text-xs text-ink-600">
            <summary className="cursor-pointer font-semibold">Who hasn't answered yet ({waiting.length})</summary>
            <p className="mt-1">{waiting.map((p) => p.name).join(", ")}</p>
          </details>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {part?.can_remind && waiting.length > 0 && <button type="button" disabled={working} onClick={() => void remind()} className="inline-flex items-center gap-1.5 rounded-lg border border-mist-200 px-3 py-1.5 text-xs font-semibold text-ink-700 hover:bg-mist-50 disabled:opacity-50"><BellRing size={13} /> Remind {waiting.length} {waiting.length === 1 ? "person" : "people"}</button>}
          {part && !part.can_remind && part.last_reminded_at && res.status === "open" && <span className="text-xs text-ink-500">Reminded {new Date(part.last_reminded_at).toLocaleDateString()}. You can remind again tomorrow.</span>}
          {part?.can_remind && !part.email_configured && waiting.length > 0 && <span className="text-xs text-ink-500">Email isn't set up, so reminders go to the bell only.</span>}
          {!res.hidden && <button type="button" disabled={working} onClick={() => void exportCsv()} className="inline-flex items-center gap-1.5 rounded-lg border border-mist-200 px-3 py-1.5 text-xs font-semibold text-ink-700 hover:bg-mist-50 disabled:opacity-50"><Download size={13} /> Export CSV</button>}
        </div>
        {action && <p role="status" className={`mt-2 flex items-center gap-1.5 text-xs ${action.ok ? "text-green-700" : "text-red-600"}`}>{action.ok ? <Check size={13} /> : <AlertCircle size={13} />} {action.text}</p>}
        <p className="mt-3 flex items-start gap-1.5 text-xs text-ink-500"><Lock size={12} className="mt-0.5 shrink-0" /> {res.anonymous ? "This survey is anonymous. You can see who has answered, never what they said." : "This survey records names with answers."}</p>
      </section>
      {res.hidden ? (
        <p role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{res.message}</p>
      ) : (
        <>
          {groupers.length > 0 && (
            <label className="block text-xs text-ink-500">
              Compare groups by
              <select className="ml-2 rounded-lg border border-mist-200 bg-surface px-2 py-1.5 text-sm text-ink-700" value={by} onChange={(e) => setBy(e.target.value)}>
                <option value="">(no comparison)</option>
                {groupers.map((q) => <option key={q.id} value={q.id}>{q.text.slice(0, 60)}</option>)}
              </select>
            </label>
          )}
          {res.breakdown && (
            <section className={`${card} overflow-x-auto`}>
              <h3 className="mb-2 text-sm font-semibold text-ink-900">By {res.breakdown.by.text}</h3>
              <table className="w-full min-w-[480px] text-left text-sm">
                <caption className="sr-only">Results by group</caption>
                <thead><tr className="text-xs text-ink-500"><th scope="col" className="py-1.5 pr-3">Question</th>{res.breakdown.labels.map((l) => <th key={l} scope="col" className="py-1.5 pr-3">{l}</th>)}</tr></thead>
                <tbody>
                  {res.breakdown.measures.map((m) => (
                    <tr key={m.id} className="border-t border-mist-200 text-ink-700">
                      <td className="py-1.5 pr-3">{m.text}</td>
                      {res.breakdown!.labels.map((l) => {
                        const c = m.cells[l];
                        return <td key={l} className="py-1.5 pr-3">{!c ? "-" : c.hidden ? <span title={`Fewer than ${res.min_group} people, so not shown`} className="text-xs text-ink-400">hidden</span> : m.type === "yes_no" ? `${c.yes_pct}% yes (${c.n})` : `${c.average} (${c.n})`}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 text-xs text-ink-500">Groups smaller than {res.min_group} people are hidden so nobody can be picked out.</p>
            </section>
          )}
          {(res.questions ?? []).map((q) => <One key={q.id} r={q} />)}
        </>
      )}
    </div>
  );
}
