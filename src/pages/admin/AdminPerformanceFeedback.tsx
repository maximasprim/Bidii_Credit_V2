import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { BarChart3, Check, CheckCircle2, ChevronRight, Eye, Inbox, Loader2, Lock, MessageCircle, Plus, Send, ShieldCheck, UserPlus, Users, X } from "lucide-react";
import {
  f360AddSubject, f360Answer, f360Cycle, f360CreateCycle, f360Cycles, f360Decline, f360MyRequests, f360MyResults, f360Request, f360TeamResults, f360SetStatus, getStaff,
  type F360Cycle, type F360Form, type F360Progress, type F360Request, type F360Results, type StaffProfile,
} from "../../lib/performanceApi";
import { usePageMeta } from "../../lib/usePageMeta";
import ConfirmDialog from "../../components/admin/performance/ConfirmDialog";

const MOTION_CSS = `
@keyframes fb-rise { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
@keyframes fb-reveal { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: none; } }
@keyframes fb-pulse { 0%, 100% { opacity: 1; } 50% { opacity: .45; } }
.fb-rise { animation: fb-rise .45s cubic-bezier(.2,.7,.2,1) both; }
.fb-reveal { animation: fb-reveal .3s ease-out both; }
.fb-pulse { animation: fb-pulse 1.4s ease-in-out infinite; }
.fb-bar { transition: width .6s cubic-bezier(.2,.7,.2,1); }
`;

const ring = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ember-500";
const btn = `inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-mist-200 bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink-700 transition hover:bg-mist-50 disabled:cursor-not-allowed disabled:opacity-50 ${ring}`;
const primary = `inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-navy-800 px-4 py-2 text-xs font-semibold text-white transition hover:bg-navy-700 disabled:cursor-not-allowed disabled:opacity-50 ${ring}`;
const input = `rounded-lg border border-mist-200 bg-surface px-3 py-2 text-sm text-ink-900 ${ring}`;
const card = "fb-rise rounded-2xl border border-mist-200 bg-surface p-5 shadow-sm";
const heading = { color: "var(--color-ink-900)" } as const;
const REL: Record<string, string> = { self: "Yourself", manager: "Your manager", peer: "A peer", direct_report: "Someone you manage", other: "Colleague" };
const GROUP: Record<string, string> = { self: "Self", manager: "Manager", peer: "Peers", direct_report: "Direct reports", other: "Others" };
const msg = (e: unknown) => (e instanceof Error ? e.message : "That didn't work.");
const initials = (name: string | null) => (name ?? "").split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "?";

const STATUS_CHIP: Record<string, string> = {
  pending: "border-amber-200 bg-amber-50 text-amber-800",
  submitted: "border-emerald-200 bg-emerald-50 text-emerald-700",
  declined: "border-mist-200 bg-mist-50 text-ink-500",
  draft: "border-mist-200 bg-mist-50 text-ink-500",
  open: "border-emerald-200 bg-emerald-50 text-emerald-700",
  closed: "border-amber-200 bg-amber-50 text-amber-800",
  released: "border-navy-700/20 bg-navy-800 text-white",
};
const Chip = ({ s }: { s: string }) => <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold capitalize ${STATUS_CHIP[s] ?? STATUS_CHIP.draft}`}>{s}</span>;

function SectionHead({ id, icon, title, hint }: { id: string; icon: ReactNode; title: string; hint?: ReactNode }) {
  return (
    <div className="mb-4 flex items-start gap-3">
      <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-800 text-white">{icon}</span>
      <div>
        <h2 id={id} className="font-display text-base font-bold" style={heading}>{title}</h2>
        {hint && <p className="mt-0.5 max-w-3xl text-sm text-ink-500">{hint}</p>}
      </div>
    </div>
  );
}

function ErrorLine({ children }: { children: ReactNode }) {
  return <p role="alert" className="fb-reveal rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">{children}</p>;
}

const SCALE = ["Rarely", "Sometimes", "Often", "Usually", "Consistently"];

function RatingForm({ id, onDone }: { id: string; onDone: () => void }) {
  const [form, setForm] = useState<F360Form | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [strengths, setStrengths] = useState("");
  const [development, setDevelopment] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    f360Request(id).then((f) => {
      setForm(f);
      setAnswers(f.answers ?? {});
      setStrengths(f.strengths ?? "");
      setDevelopment(f.development ?? "");
    }).catch((e) => setErr(msg(e)));
  }, [id]);
  if (err && !form) return <ErrorLine>{err}</ErrorLine>;
  if (!form) return <div className="fb-pulse h-24 rounded-xl bg-mist-100" role="status" aria-label="Loading the form" />;
  const done = form.questions.filter((q) => answers[q.key]).length;
  const complete = done === form.questions.length;
  return (
    <form className="fb-reveal space-y-5 rounded-2xl border border-mist-200 bg-mist-50/60 p-4 sm:p-5" onSubmit={async (e) => {
      e.preventDefault();
      setErr(null);
      setSaving(true);
      try {
        await f360Answer(id, { answers, strengths: strengths.trim() || null, development: development.trim() || null });
        onDone();
      } catch (x) {
        setErr(msg(x));
      } finally {
        setSaving(false);
      }
    }}>
      <div>
        <h3 className="text-sm font-bold" style={heading}>Feedback for {form.subject} <span className="font-normal text-ink-500">({REL[form.relationship] ?? form.relationship})</span></h3>
        <p className="mt-1 flex items-start gap-1.5 text-xs text-ink-500"><ShieldCheck size={14} className="mt-px shrink-0 text-emerald-600" aria-hidden="true" />{form.anonymity} Rate 1 (rarely) to 5 (consistently).</p>
        <div className="mt-3 flex items-center gap-3" aria-live="polite">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-mist-200"><div className="fb-bar h-full rounded-full bg-ember-500" style={{ width: `${form.questions.length ? (done / form.questions.length) * 100 : 0}%` }} /></div>
          <span className="text-xs font-semibold text-ink-700">{done} of {form.questions.length} rated</span>
        </div>
      </div>
      {form.questions.map((q, qi) => (
        <fieldset key={q.key} className="rounded-xl border border-mist-200 bg-surface p-3.5">
          <legend className="sr-only">{q.title}</legend>
          <p className="flex items-start gap-2 text-sm font-semibold text-ink-900">
            <span aria-hidden="true" className={`mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${answers[q.key] ? "bg-emerald-100 text-emerald-700" : "bg-mist-100 text-ink-500"}`}>{answers[q.key] ? <Check size={12} /> : qi + 1}</span>
            {q.title}
          </p>
          <p className="mt-1 pl-7 text-xs text-ink-500">{q.description}</p>
          <div className="mt-3 flex flex-wrap gap-2 pl-7">
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n} className={`flex min-w-12 cursor-pointer flex-col items-center rounded-xl border px-3 py-1.5 text-sm font-semibold transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ember-500 ${answers[q.key] === n ? "border-navy-800 bg-navy-800 text-white shadow-sm" : "border-mist-200 bg-surface text-ink-700 hover:bg-mist-50"}`}>
                <input type="radio" className="sr-only" name={q.key} value={n} checked={answers[q.key] === n} onChange={() => setAnswers({ ...answers, [q.key]: n })} />
                {n}
                <span className={`text-[10px] font-normal ${answers[q.key] === n ? "text-white/80" : "text-ink-500"}`}>{n === 1 || n === 5 ? SCALE[n - 1] : "\u00a0"}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <div className="grid gap-4 md:grid-cols-2">
        <label className="block text-xs text-ink-700"><span className="mb-1 flex justify-between font-semibold"><span>What do they do well?</span><span className="font-normal text-ink-500">{strengths.length}/1000</span></span><textarea className={`${input} w-full`} rows={4} maxLength={1000} value={strengths} onChange={(e) => setStrengths(e.target.value)} /></label>
        <label className="block text-xs text-ink-700"><span className="mb-1 flex justify-between font-semibold"><span>What could they do better?</span><span className="font-normal text-ink-500">{development.length}/1000</span></span><textarea className={`${input} w-full`} rows={4} maxLength={1000} value={development} onChange={(e) => setDevelopment(e.target.value)} /></label>
      </div>
      <p className="text-xs text-ink-500">Please don't include names or details that would identify you.</p>
      {err && <ErrorLine>{err}</ErrorLine>}
      <div className="flex items-center gap-3">
        <button type="submit" className={primary} disabled={!complete || saving}>{saving ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Send size={14} aria-hidden="true" />}{form.status === "submitted" ? "Update my answers" : "Submit"}</button>
        {!complete && <span className="text-xs text-ink-500">Rate every competency to submit.</span>}
      </div>
    </form>
  );
}

function Requests({ initial }: { initial: F360Request[] | null }) {
  const seeded = useRef(initial !== null);
  const [items, setItems] = useState<F360Request[]>(initial ?? []);
  const [open, setOpen] = useState<string | null>(null);
  const [declining, setDeclining] = useState<F360Request | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(() => f360MyRequests().then((d) => setItems(d.items)).catch(() => undefined), []);
  const closeDecline = useCallback(() => setDeclining(null), []);
  useEffect(() => {
    if (seeded.current) { seeded.current = false; return; } // the page already supplied the first list
    load();
  }, [load]);
  if (items.length === 0) return null;
  const waiting = items.filter((r) => r.status === "pending").length;
  return (
    <section aria-labelledby="req-h" className={card}>
      <SectionHead id="req-h" icon={<Inbox size={18} />} title="Feedback I've been asked to give" hint={waiting ? `${waiting} waiting for you.` : "You're all caught up."} />
      {err && <div className="mb-3"><ErrorLine>{err}</ErrorLine></div>}
      <ul className="space-y-2">
        {items.map((r) => (
          <li key={r.rater_id} className={`rounded-xl border p-3 text-sm transition-colors ${r.status === "pending" ? "border-amber-200 bg-amber-50/40" : "border-mist-200"}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy-800 text-xs font-bold text-white">{initials(r.subject)}</span>
                <p>
                  <strong className="text-ink-900">{r.subject}</strong> <Chip s={r.status} />
                  <span className="block text-xs text-ink-500">{r.cycle}{REL[r.relationship] ? ` · you are rating ${REL[r.relationship].toLowerCase()}` : ""}</span>
                </p>
              </div>
              <div className="flex gap-2">
                <button type="button" className={r.status === "pending" ? primary : btn} aria-expanded={open === r.rater_id} onClick={() => setOpen(open === r.rater_id ? null : r.rater_id)}>
                  {open === r.rater_id ? <><X size={13} aria-hidden="true" /> Close</> : r.status === "submitted" ? <><Eye size={13} aria-hidden="true" /> Review my answers</> : <><MessageCircle size={13} aria-hidden="true" /> Give feedback</>}
                </button>
                {r.status === "pending" && <button type="button" className={btn} onClick={() => setDeclining(r)}>Decline</button>}
              </div>
            </div>
            {open === r.rater_id && <div className="mt-3"><RatingForm id={r.rater_id} onDone={() => { setOpen(null); load(); }} /></div>}
          </li>
        ))}
      </ul>
      {declining && (
        <ConfirmDialog title="Decline this request?" confirmLabel="Decline" danger
          onConfirm={() => { const d = declining; setDeclining(null); setErr(null); f360Decline(d.rater_id).then(load).catch((e) => setErr(msg(e))); }}
          onCancel={closeDecline}>
          <p>You won't be giving feedback on <strong>{declining.subject}</strong> for {declining.cycle}.</p>
        </ConfirmDialog>
      )}
    </section>
  );
}

const cellTone = (v: number | undefined | null) => (typeof v !== "number" ? "text-ink-500" : v >= 4 ? "bg-emerald-50 font-semibold text-emerald-700" : v >= 3 ? "bg-mist-50 font-semibold text-ink-900" : "bg-amber-50 font-semibold text-amber-800");
const fmt = (v: number | undefined | null) => (typeof v === "number" ? v.toFixed(1) : "-");

export function ResultsView({ r }: { r: F360Results }) {
  return (
    <div className="fb-reveal space-y-4 rounded-2xl border border-mist-200 bg-surface p-4 text-sm shadow-sm">
      <div>
        <h3 className="flex items-center gap-2 font-bold" style={heading}><BarChart3 size={16} className="text-ember-600" aria-hidden="true" />{r.cycle}{r.subject ? `: ${r.subject}` : ""}</h3>
        <p className="mt-1 text-xs text-ink-500">{r.note}</p>
      </div>
      <div className="overflow-x-auto rounded-xl border border-mist-200">
        <table className="w-full text-left text-xs">
          <caption className="sr-only">Average rating per competency by group, out of 5</caption>
          <thead>
            <tr className="bg-mist-50 text-[11px] uppercase tracking-wide text-ink-500">
              <th scope="col" className="px-3 py-2">Competency</th>
              {Object.keys(r.groups).map((g) => <th key={g} scope="col" className="px-3 py-2 text-center">{GROUP[g] ?? g}</th>)}
              <th scope="col" className="px-3 py-2 text-center">All others</th>
            </tr>
          </thead>
          <tbody>
            {r.questions.map((q) => (
              <tr key={q.key} className="border-t border-mist-100">
                <th scope="row" className="px-3 py-2 font-normal text-ink-900">{q.title}</th>
                {Object.entries(r.groups).map(([g, v]) => { const x = v.shown ? v.averages?.[q.key] : undefined; return <td key={g} className={`px-3 py-2 text-center tabular-nums ${cellTone(x)}`}>{v.shown ? fmt(x) : "-"}</td>; })}
                <td className={`px-3 py-2 text-center tabular-nums ${cellTone(r.overall_others?.[q.key])}`}>{r.overall_others ? fmt(r.overall_others[q.key]) : "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {Object.entries(r.groups).map(([g, v]) => (
          <div key={g} className="rounded-xl border border-mist-200 p-3">
            <h4 className="mb-2 flex items-center justify-between text-xs font-bold text-ink-700"><span>{GROUP[g] ?? g}</span><span className="rounded-full bg-mist-100 px-2 py-0.5 font-semibold text-ink-500">{v.responses} {v.responses === 1 ? "response" : "responses"}</span></h4>
            {!v.shown ? <p className="flex items-start gap-1.5 text-xs text-ink-500"><Lock size={13} className="mt-px shrink-0" aria-hidden="true" />{v.message}</p> : (
              <>
                {v.strengths && v.strengths.length > 0 && <div className="rounded-lg bg-emerald-50/60 p-2.5"><p className="text-xs font-semibold text-emerald-700">Doing well</p><ul className="mt-1 list-disc space-y-0.5 pl-5 text-ink-700">{v.strengths.map((t, i) => <li key={i}>{t}</li>)}</ul></div>}
                {v.development && v.development.length > 0 && <div className="mt-2 rounded-lg bg-amber-50/60 p-2.5"><p className="text-xs font-semibold text-amber-800">Could do better</p><ul className="mt-1 list-disc space-y-0.5 pl-5 text-ink-700">{v.development.map((t, i) => <li key={i}>{t}</li>)}</ul></div>}
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function MyResults({ initial }: { initial: F360Results[] | null }) {
  const seeded = useRef(initial !== null);
  const [items, setItems] = useState<F360Results[]>(initial ?? []);
  useEffect(() => {
    if (seeded.current) { seeded.current = false; return; }
    f360MyResults().then((d) => setItems(d.items)).catch(() => undefined);
  }, []);
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="myres-h" className={card}>
      <SectionHead id="myres-h" icon={<BarChart3 size={18} />} title="My colleague feedback results" hint="What the people around you said. Used for your development only." />
      <div className="space-y-3">{items.map((r, i) => <ResultsView key={i} r={r} />)}</div>
    </section>
  );
}

function TeamResults({ initial }: { initial: F360Results[] | null }) {
  const seeded = useRef(initial !== null);
  const [items, setItems] = useState<F360Results[]>(initial ?? []);
  useEffect(() => {
    if (seeded.current) { seeded.current = false; return; }
    f360TeamResults().then((d) => setItems(d.items)).catch(() => undefined);
  }, []);
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="teamres-h" className={card}>
      <SectionHead id="teamres-h" icon={<Users size={18} />} title="Colleague feedback results for the people I manage" />
      <div className="space-y-3">{items.map((r, i) => <ResultsView key={i} r={r} />)}</div>
    </section>
  );
}

const STEPS: F360Cycle["status"][] = ["draft", "open", "closed", "released"];

function Manage({ initialCycles, initialPeople }: { initialCycles: F360Cycle[] | null; initialPeople: StaffProfile[] | null }) {
  const seeded = useRef(initialCycles !== null);
  const [cycles, setCycles] = useState<F360Cycle[] | null>(initialCycles);
  const [name, setName] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const [detail, setDetail] = useState<(F360Cycle & { progress: F360Progress[] }) | null>(null);
  const [people, setPeople] = useState<StaffProfile[]>(initialPeople ?? []);
  const [who, setWho] = useState("");
  const [results, setResults] = useState<Record<string, F360Results>>({});
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [stepping, setStepping] = useState(false);
  const [failedSel, setFailedSel] = useState<string | null>(null);
  const closeStep = useCallback(() => setStepping(false), []);
  const loadAll = useCallback(() => f360Cycles().then((d) => setCycles(d.items)).catch(() => setCycles(null)), []);
  const loadOne = useCallback((id: string) => f360Cycle(id).then(setDetail).catch((e) => { setFailedSel(id); setErr(msg(e)); }), []);
  useEffect(() => {
    if (seeded.current) { seeded.current = false; return; } // the page already supplied the rounds and the people
    loadAll();
    getStaff().then((d) => setPeople(d.items)).catch(() => undefined);
  }, [loadAll]);
  useEffect(() => {
    if (sel) loadOne(sel);
  }, [sel, loadOne]);
  if (!cycles) return null;
  const loadingDetail = sel !== null && detail?.id !== sel && failedSel !== sel;
  const run = async (fn: () => Promise<unknown>) => {
    setErr(null);
    setBusy(true);
    try {
      await fn();
      loadAll();
      if (sel) loadOne(sel);
    } catch (e) {
      setErr(msg(e));
    } finally {
      setBusy(false);
    }
  };
  const NEXT: Record<string, "open" | "closed" | "released" | undefined> = { draft: "open", open: "closed", closed: "released" };
  const nextLabel = (s: string) => (s === "draft" ? "Open the round" : s === "open" ? "Close the round" : "Release results to the people and their managers");
  const nextWarn = (s: string) => (s === "draft" ? "People you've added will be asked for feedback." : s === "open" ? "No more answers can be given once it is closed." : "Each person and their manager will be able to see their results. This can't be taken back.");
  return (
    <section aria-labelledby="f360-h" className={card}>
      <SectionHead id="f360-h" icon={<MessageCircle size={18} />} title="Run a colleague feedback round (HR)" hint="Development only: results never affect a score, rating or improvement plan. People are asked together with their manager, direct reports and peers; small groups stay hidden." />
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim().length >= 3 && !busy) void run(async () => { await f360CreateCycle(name.trim(), 3); setName(""); }); }}>
        <label className="text-xs text-ink-700"><span className="mb-1 block font-semibold">New round</span><input className={`${input} w-72 max-w-full`} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="Branch managers 2026" /></label>
        <button type="submit" className={primary} disabled={name.trim().length < 3 || busy}><Plus size={14} aria-hidden="true" /> Create</button>
      </form>
      {err && <div className="mt-3"><ErrorLine>{err}</ErrorLine></div>}
      {cycles.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-mist-200 p-4 text-center text-sm text-ink-500">No rounds yet. Name one above and press Create.</p>
      ) : (
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {cycles.map((c) => (
            <li key={c.id}>
              <button type="button" aria-pressed={sel === c.id} aria-busy={sel === c.id && loadingDetail} onClick={() => { setErr(null); setFailedSel(null); setSel(c.id); }} className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left text-sm transition ${ring} ${sel === c.id ? "border-navy-800 bg-mist-50 shadow-sm" : "border-mist-200 hover:bg-mist-50"}`}>
                <span className="font-semibold text-ink-900">{c.name}</span>
                <span className="flex items-center gap-2"><Chip s={c.status} />{sel === c.id && loadingDetail ? <Loader2 size={14} className="animate-spin text-ink-500" aria-hidden="true" /> : <ChevronRight size={14} className="text-ink-500" aria-hidden="true" />}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {sel !== null && loadingDetail && (
        <div role="status" aria-label="Loading round" className="mt-4 space-y-3 rounded-2xl border border-mist-200 bg-mist-50/50 p-4">
          <div className="fb-pulse h-6 w-48 rounded bg-mist-200" />
          <div className="fb-pulse h-10 rounded-lg bg-mist-100" />
          <div className="fb-pulse h-24 rounded-xl bg-mist-100" />
        </div>
      )}
      {detail && detail.id === sel && (
        <div className="fb-reveal mt-4 space-y-4 rounded-2xl border border-mist-200 bg-mist-50/50 p-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-bold" style={heading}>{detail.name}</h3>
            <ol className="flex items-center gap-1 text-[11px] font-semibold" aria-label={`Round status: ${detail.status}`}>
              {STEPS.map((s, i) => {
                const at = STEPS.indexOf(detail.status);
                return (
                  <li key={s} className="flex items-center gap-1">
                    <span className={`rounded-full px-2.5 py-1 capitalize ${i === at ? "bg-navy-800 text-white" : i < at ? "bg-emerald-50 text-emerald-700" : "bg-mist-100 text-ink-500"}`} aria-current={i === at ? "step" : undefined}>{i < at && <Check size={10} className="mr-0.5 inline" aria-hidden="true" />}{s}</span>
                    {i < STEPS.length - 1 && <ChevronRight size={11} className="text-ink-500" aria-hidden="true" />}
                  </li>
                );
              })}
            </ol>
          </div>
          {(detail.status === "draft" || detail.status === "open") && (
            <div className="flex flex-wrap items-end gap-2">
              <label className="text-xs text-ink-700"><span className="mb-1 block font-semibold">Add a person</span>
                <select className={`${input} w-64 max-w-full`} value={who} onChange={(e) => setWho(e.target.value)}><option value="">Choose…</option>{people.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}</select>
              </label>
              <button type="button" className={btn} disabled={!who || busy} onClick={() => run(() => f360AddSubject(detail.id, who))}><UserPlus size={13} aria-hidden="true" /> Add with suggested raters</button>
            </div>
          )}
          {detail.progress.length === 0 ? (
            <p className="rounded-xl border border-dashed border-mist-200 bg-surface p-4 text-center text-xs text-ink-500">Nobody added to this round yet.</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-mist-200 bg-surface">
              <table className="w-full text-left text-xs">
                <caption className="sr-only">Progress per person</caption>
                <thead><tr className="bg-mist-50 text-[11px] uppercase tracking-wide text-ink-500"><th scope="col" className="px-3 py-2">Person</th><th scope="col" className="px-3 py-2">Answered</th><th scope="col" className="px-3 py-2">Still to answer</th></tr></thead>
                <tbody>{detail.progress.map((p) => {
                  const pct = p.asked ? Math.round((p.submitted / p.asked) * 100) : 0;
                  return (
                    <tr key={p.subject_id} className="border-t border-mist-100 align-top">
                      <td className="px-3 py-2.5">
                        <span className="flex items-center gap-2">
                          <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-navy-800 text-[10px] font-bold text-white">{initials(p.name)}</span>
                          <span className="font-semibold text-ink-900">{p.name}</span>
                          {detail.status === "released" && <button type="button" className={btn} onClick={() => f360ResultsFor(p.subject_id, setResults)}><Eye size={12} aria-hidden="true" /> View results</button>}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="flex items-center gap-2">
                          <span className="h-1.5 w-20 overflow-hidden rounded-full bg-mist-200"><span className={`fb-bar block h-full rounded-full ${pct === 100 ? "bg-emerald-500" : "bg-ember-500"}`} style={{ width: `${pct}%` }} /></span>
                          <span className="tabular-nums font-semibold text-ink-900">{p.submitted}/{p.asked}</span>
                        </span>
                        {p.declined ? <span className="text-ink-500">{p.declined} declined</span> : null}
                      </td>
                      <td className="px-3 py-2.5">{p.pending_raters.length === 0 ? <span className="inline-flex items-center gap-1 text-emerald-700"><CheckCircle2 size={13} aria-hidden="true" /> Complete</span> : <span className="flex flex-wrap gap-1">{p.pending_raters.map((n) => <span key={n} className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-800">{n}</span>)}</span>}</td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
          )}
          {NEXT[detail.status] && <button type="button" className={primary} disabled={busy} onClick={() => setStepping(true)}>{nextLabel(detail.status)}</button>}
          {Object.entries(results).map(([k, r]) => <ResultsView key={k} r={r} />)}
          {stepping && NEXT[detail.status] && (
            <ConfirmDialog title={`${nextLabel(detail.status)}?`} confirmLabel={detail.status === "draft" ? "Open" : detail.status === "open" ? "Close" : "Release"} danger={detail.status !== "draft"} busy={busy}
              onConfirm={() => { const to = NEXT[detail.status]!; const id = detail.id; setStepping(false); void run(() => f360SetStatus(id, to)); }}
              onCancel={closeStep}>
              <p><strong>{detail.name}</strong>: {nextWarn(detail.status)}</p>
            </ConfirmDialog>
          )}
        </div>
      )}
    </section>
  );
}

async function f360ResultsFor(id: string, set: (fn: (p: Record<string, F360Results>) => Record<string, F360Results>) => void) {
  const { f360Results } = await import("../../lib/performanceApi");
  const r = await f360Results(id);
  set((p) => ({ ...p, [id]: r }));
}

type Boot = {
  requests: F360Request[] | null;
  mine: F360Results[] | null;
  team: F360Results[] | null;
  cycles: F360Cycle[] | null;
  people: StaffProfile[] | null;
};
const val = <T,>(r: PromiseSettledResult<T>): T | null => (r.status === "fulfilled" ? r.value : null);

function PageHeader() {
  return (
    <div className="fb-rise flex flex-wrap items-start gap-3">
      <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-ember-100 text-ember-600"><MessageCircle size={22} /></span>
      <div>
        <h1 className="font-display text-lg font-bold" style={heading}>Colleague feedback (360°)</h1>
        <p className="mt-0.5 max-w-2xl text-sm text-ink-500">Confidential development feedback for managers. Your answers are anonymous within a group of at least three.</p>
      </div>
    </div>
  );
}

/** Fetches every section together and shows the page only when all of them have arrived (a section you may not see simply stays hidden). */
export default function AdminPerformanceFeedback() {
  usePageMeta("Colleague feedback (360°)");
  const [boot, setBoot] = useState<Boot | null>(null);
  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([f360MyRequests(), f360MyResults(), f360TeamResults(), f360Cycles(), getStaff()]).then(([a, b, c, d, e]) => {
      if (cancelled) return;
      setBoot({ requests: val(a)?.items ?? null, mine: val(b)?.items ?? null, team: val(c)?.items ?? null, cycles: val(d)?.items ?? null, people: val(e)?.items ?? null });
    });
    return () => {
      cancelled = true;
    };
  }, []);
  if (!boot) {
    return (
      <div className="space-y-5">
        <style>{MOTION_CSS}</style>
        <PageHeader />
        <div role="status" aria-label="Loading" className="space-y-3">
          <div className="fb-pulse h-40 rounded-2xl border border-mist-200 bg-surface" />
          <div className="fb-pulse h-28 rounded-2xl border border-mist-200 bg-surface" />
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-5">
      <style>{MOTION_CSS}</style>
      <PageHeader />
      <Requests initial={boot.requests} />
      <MyResults initial={boot.mine} />
      <TeamResults initial={boot.team} />
      <Manage initialCycles={boot.cycles} initialPeople={boot.people} />
    </div>
  );
}