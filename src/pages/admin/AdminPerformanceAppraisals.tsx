import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertCircle, ArrowRight, CalendarDays, CheckCircle2, ClipboardCheck, FileSearch, Loader2, MessageSquareWarning, PlayCircle, UserRound } from "lucide-react";
import { usePageMeta } from "../../lib/usePageMeta";
import { createAppraisal, getPerformanceRoles, getStaff, listAppraisals, type AppraisalSummary, type PerformanceRole, type StaffProfile } from "../../lib/performanceApi";

const ring = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ember-500";
const input = `rounded-lg border border-mist-200 bg-surface px-3 py-2 text-sm text-ink-900 ${ring}`;
const card = "rounded-2xl border border-mist-200 bg-surface p-5 shadow-sm";
const heading = { color: "var(--color-ink-900)" } as const;
const STATUS: Record<string, string> = { draft: "Staff member filling in", in_review: "In review", finalised: "Finalised" };
// Where an appraisal is on its way from the staff member to sign-off: how many of the three steps are done.
const STEP: Record<string, { done: number; cls: string; bar: string }> = {
  draft: { done: 1, cls: "bg-amber-50 text-amber-800 border-amber-200", bar: "bg-amber-500" },
  in_review: { done: 2, cls: "bg-ember-100 text-ember-600 border-ember-100", bar: "bg-ember-500" },
  finalised: { done: 3, cls: "bg-emerald-50 text-emerald-700 border-emerald-200", bar: "bg-emerald-500" },
};
const FILTERS: { key: string; label: string }[] = [
  { key: "all", label: "All" },
  { key: "draft", label: "Staff member filling in" },
  { key: "in_review", label: "In review" },
  { key: "finalised", label: "Finalised" },
];

const MOTION_CSS = `
@keyframes ap-rise { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
@keyframes ap-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes ap-ping { 0% { box-shadow: 0 0 0 0 rgba(244,128,31,.45); } 100% { box-shadow: 0 0 0 8px rgba(244,128,31,0); } }
.ap-rise { animation: ap-rise .4s cubic-bezier(.2,.7,.2,1) both; }
.ap-fade { animation: ap-fade .35s ease-out both; }
.ap-ping { animation: ap-ping 1.6s ease-out infinite; }
`;

const thisQuarter = () => {
  const d = new Date();
  return `${d.getFullYear()}-Q${Math.floor(d.getMonth() / 3) + 1}`;
};

/** The period to suggest for a job that is appraised quarterly (the default), every 6 months or once a year. */
const suggestedPeriod = (cadence?: string | null) => {
  const d = new Date();
  if (cadence === "year") return String(d.getFullYear());
  if (cadence === "half") return `${d.getFullYear()}-H${d.getMonth() < 6 ? 1 : 2}`;
  return thisQuarter();
};
const cadenceWord = (cadence?: string | null) => (cadence === "year" ? "yearly" : cadence === "half" ? "half-yearly" : "quarterly");
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "?";

function Stat({ icon, label, value, tone = "navy" }: { icon: ReactNode; label: string; value: number | string; tone?: "navy" | "ember" | "red" | "green" }) {
  const tones = { navy: "bg-navy-800 text-white", ember: "bg-ember-100 text-ember-600", red: "bg-red-50 text-red-700", green: "bg-emerald-50 text-emerald-700" };
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-mist-200 bg-surface p-4 shadow-sm">
      <span aria-hidden="true" className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tones[tone]}`}>{icon}</span>
      <div>
        <p className="text-2xl font-bold tabular-nums leading-none text-ink-900">{value}</p>
        <p className="mt-1 text-xs text-ink-500">{label}</p>
      </div>
    </div>
  );
}

function Progress({ status }: { status: string }) {
  const s = STEP[status] ?? STEP.draft;
  return (
    <div role="img" aria-label={`Step ${s.done} of 3`} className="mt-1.5 flex w-28 gap-1">
      {[1, 2, 3].map((n) => <span key={n} className={`h-1 flex-1 rounded-full ${n <= s.done ? s.bar : "bg-mist-100"}`} />)}
    </div>
  );
}

export default function AdminPerformanceAppraisals() {
  usePageMeta("Appraisals");
  const navigate = useNavigate();
  const [items, setItems] = useState<AppraisalSummary[] | null>(null);
  const [staff, setStaff] = useState<StaffProfile[]>([]);
  const [awaiting, setAwaiting] = useState(false);
  const [status, setStatus] = useState("all");
  const [profileId, setProfileId] = useState("");
  const [period, setPeriod] = useState(thisQuarter);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [listDone, setListDone] = useState(false);
  const [staffDone, setStaffDone] = useState(false);
  const [cadences, setCadences] = useState<Record<string, string | null | undefined>>({});

  useEffect(() => {
    let cancelled = false;
    listAppraisals({ status, awaiting_me: awaiting })
      .then((r) => {
        if (!cancelled) {
          setItems(r.items);
          setError(null);
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Couldn't load appraisals.");
      })
      .finally(() => {
        if (!cancelled) setListDone(true);
      });
    return () => {
      cancelled = true;
    };
  }, [status, awaiting]);

  useEffect(() => {
    let cancelled = false;
    // Job roles are only read to suggest the right period for each person; if they can't be read the suggestion stays "this quarter".
    Promise.all([getStaff(), getPerformanceRoles().catch(() => ({ items: [] as PerformanceRole[] }))])
      .then(([s, r]) => {
        if (cancelled) return;
        setCadences(Object.fromEntries(r.items.map((x) => [x.id, x.appraisal_cadence])));
        setStaff(s.items);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setStaffDone(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const res = await createAppraisal(profileId, period);
      navigate(`/admin/performance/appraisals/${res.data.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't start the appraisal.");
    } finally {
      setBusy(false);
    }
  }

  const header = (
    <div>
      <Link to="/admin/performance" className={`mb-3 inline-flex items-center gap-1 text-xs font-semibold text-ink-500 hover:text-ink-900 ${ring}`}>← Staff Performance</Link>
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-ember-100 text-ember-600"><ClipboardCheck size={20} /></span>
        <div>
          <h1 className="font-display text-xl font-bold" style={heading}>Appraisals</h1>
          <p className="max-w-2xl text-sm text-ink-500">Self-assessment, manager rating and sign-off for each appraisal period (quarterly, half-yearly or yearly, depending on the job).</p>
        </div>
      </div>
    </div>
  );

  // Show the page once the appraisal list and the people list have both arrived (the list refreshing later never brings this back).
  if (!(listDone && staffDone)) {
    return (
      <div className="space-y-3">
        <style>{MOTION_CSS}</style>
        {header}
        <div role="status" aria-label="Loading appraisals" className="space-y-4">
          <div className="h-36 animate-pulse rounded-2xl border border-mist-200 bg-surface" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-20 animate-pulse rounded-2xl border border-mist-200 bg-surface" />)}</div>
          <div className="h-64 animate-pulse rounded-2xl border border-mist-200 bg-surface" />
        </div>
      </div>
    );
  }

  const person = staff.find((s) => s.id === profileId);
  const personCadence = person ? cadences[person.performance_role_id] : undefined;
  const yourTurn = items?.filter((a) => a.awaiting_me).length ?? 0;
  const disputes = items?.reduce((n, a) => n + a.open_disputes, 0) ?? 0;
  const inReview = items?.filter((a) => a.status === "in_review").length ?? 0;

  return (
    <div className="space-y-3">
      <style>{MOTION_CSS}</style>
      {header}
      {error && (
        <div role="alert" className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={16} aria-hidden="true" /> {error}
        </div>
      )}

      <section className={`${card} ap-rise`} aria-label="Start an appraisal">
        <div className="mb-4 flex items-center gap-2">
          <PlayCircle size={18} className="text-ember-600" aria-hidden="true" />
          <h2 className="font-display text-base font-bold" style={heading}>Start an appraisal</h2>
        </div>
        <div className="flex flex-wrap items-end gap-4">
          <label className="min-w-[14rem] flex-1 text-xs font-semibold text-ink-700">
            <span className="mb-1 flex items-center gap-1.5"><UserRound size={13} aria-hidden="true" /> 1. Person</span>
            <select className={`${input} block w-full font-normal`} value={profileId} onChange={(e) => {
              setProfileId(e.target.value);
              const picked = staff.find((s) => s.id === e.target.value);
              if (picked) setPeriod(suggestedPeriod(cadences[picked.performance_role_id]));
            }}>
              <option value="">Choose…</option>
              {staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold text-ink-700">
            <span className="mb-1 flex items-center gap-1.5"><CalendarDays size={13} aria-hidden="true" /> 2. Period <span className="font-normal text-ink-500">(e.g. 2026-Q1, 2026-H1 or 2026)</span></span>
            <input className={`${input} block w-44 font-normal`} maxLength={10} value={period} onChange={(e) => setPeriod(e.target.value)} />
          </label>
          <button type="button" disabled={busy || !profileId || period.trim().length < 4} onClick={() => void start()} className={`inline-flex items-center gap-2 rounded-full bg-navy-800 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-navy-700 disabled:cursor-not-allowed disabled:opacity-50 ${ring}`}>
            {busy ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <ArrowRight size={15} aria-hidden="true" />} {busy ? "Starting…" : "3. Start"}
          </button>
        </div>
        {person && (
          <p className="ap-fade mt-3 text-xs text-ink-500">
            {person.full_name}'s job is appraised <b className="text-ink-700">{cadenceWord(personCadence)}</b>, so <b className="text-ink-700">{suggestedPeriod(personCadence)}</b> is suggested. You can change it.
          </p>
        )}
      </section>

      <section aria-label="Summary" className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={<FileSearch size={18} />} label="Appraisals in this view" value={items?.length ?? 0} />
        <Stat icon={<AlertCircle size={18} />} label="Waiting for you" value={yourTurn} tone="ember" />
        <Stat icon={<CheckCircle2 size={18} />} label="In review" value={inReview} tone="green" />
        <Stat icon={<MessageSquareWarning size={18} />} label="Open disputes" value={disputes} tone={disputes > 0 ? "red" : "navy"} />
      </section>

      <section className={card} aria-label="Appraisal list">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label="Status" className="flex flex-wrap gap-2">
            {FILTERS.map((f) => (
              <button key={f.key} type="button" aria-pressed={status === f.key} onClick={() => setStatus(f.key)} className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${ring} ${status === f.key ? "border-navy-800 bg-navy-800 text-white" : "border-mist-200 bg-surface text-ink-700 hover:bg-mist-50"}`}>
                {f.label}
              </button>
            ))}
          </div>
          <label className={`flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ember-500 ${awaiting ? "border-ember-500 bg-ember-100 text-ember-600" : "border-mist-200 bg-surface text-ink-700 hover:bg-mist-50"}`}>
            <input type="checkbox" className="sr-only" checked={awaiting} onChange={(e) => setAwaiting(e.target.checked)} /> Only those waiting for me
          </label>
        </div>

        {items === null ? (
          <p className="text-sm text-ink-500">Loading…</p>
        ) : items.length === 0 ? (
          <div className="ap-fade flex flex-col items-center rounded-xl border border-dashed border-mist-200 px-6 py-10 text-center">
            <span aria-hidden="true" className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-mist-50 text-ink-500"><ClipboardCheck size={22} /></span>
            <p className="font-semibold text-ink-900">No appraisals to show.</p>
            <p className="mt-1 max-w-sm text-sm text-ink-500">{status !== "all" || awaiting ? "Try a different status, or clear the filters." : "Start one above to see it here."}</p>
            {(status !== "all" || awaiting) && <button type="button" onClick={() => { setStatus("all"); setAwaiting(false); }} className={`mt-3 rounded-full border border-mist-200 px-3.5 py-1.5 text-xs font-semibold text-ink-700 hover:bg-mist-50 ${ring}`}>Clear filters</button>}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <caption className="sr-only">Appraisals</caption>
              <thead>
                <tr className="text-[11px] font-semibold uppercase tracking-wide text-ink-500">
                  <th scope="col" className="py-2 pr-3">Name</th><th scope="col" className="py-2 pr-3">Period</th><th scope="col" className="py-2 pr-3">Status</th>
                  <th scope="col" className="py-2 pr-3">With</th><th scope="col" className="py-2 pr-3">Disputes</th><th scope="col" className="py-2 pr-3">Rating</th><th scope="col" className="py-2" />
                </tr>
              </thead>
              <tbody>
                {items.map((a, i) => {
                  const st = STEP[a.status] ?? STEP.draft;
                  return (
                    <tr key={a.id} className={`ap-fade border-t border-mist-200 text-ink-700 transition-colors hover:bg-mist-50 ${a.awaiting_me ? "bg-ember-100/30" : ""}`} style={{ animationDelay: `${Math.min(i, 10) * 35}ms` }}>
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-3">
                          <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy-800 text-xs font-bold text-white">{initials(a.profile_name)}</span>
                          <Link to={`/admin/performance/appraisals/${a.id}`} className={`font-semibold text-ink-900 hover:underline ${ring}`}>{a.profile_name}</Link>
                        </div>
                      </td>
                      <td className="py-3 pr-3"><span className="rounded-full bg-mist-50 px-2.5 py-1 text-xs font-semibold text-ink-700">{a.period_label}</span></td>
                      <td className="py-3 pr-3">
                        <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${st.cls}`}>{STATUS[a.status]}</span>
                        <Progress status={a.status} />
                      </td>
                      <td className="py-3 pr-3">
                        {a.current_step_label ?? "-"}
                        {a.awaiting_me && <span className="ap-ping ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">Your turn</span>}
                      </td>
                      <td className="py-3 pr-3">{a.open_disputes > 0 ? <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">{a.open_disputes} open</span> : "-"}</td>
                      <td className="py-3 pr-3 tabular-nums">{a.final_weighted_rating !== null ? <span className="font-semibold text-ink-900">{a.final_weighted_rating.toFixed(2)} <span className="font-normal text-ink-500">/ 5</span></span> : "-"}</td>
                      <td className="py-3 text-right">
                        <Link to={`/admin/performance/appraisals/${a.id}`} aria-label={`Open appraisal for ${a.profile_name}, ${a.period_label}`} className={`inline-flex items-center gap-1 rounded-full border border-mist-200 px-3 py-1 text-xs font-semibold text-ink-700 transition hover:bg-mist-100 ${ring}`}>
                          Open <ArrowRight size={12} aria-hidden="true" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}