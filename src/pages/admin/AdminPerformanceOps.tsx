import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertTriangle, CalendarClock, Check, ChevronRight, Flag, ShieldCheck, Users } from "lucide-react";
import {
  getAnomalies, getCalibration, getDataQuality, getMyReminders, getOpenActions, getStaff, getTimeline, getTrainingThemes, getUnitLeaderboard, getWeekly, updateTrackedAction,
  type AnomalyRow, type Calibration, type QualityIssue, type ReminderItem, type StaffProfile, type TimelineEvent, type TrackedAction, type TrainingThemes, type UnitRank,
} from "../../lib/performanceApi";
import WeeklyViewSection, { type WeeklyInitial } from "../../components/admin/performance/WeeklyView";
import { usePageMeta } from "../../lib/usePageMeta";

const btn = "rounded-full border border-mist-200 bg-surface px-3 py-1.5 text-xs font-semibold text-ink-700 hover:bg-mist-50 disabled:opacity-50";
const input = "rounded-lg border border-mist-200 bg-surface px-2 py-1.5 text-sm";
const msg = (e: unknown) => (e instanceof Error ? e.message : "That didn't work.");

/** Loads one section; a section the caller isn't allowed to see simply doesn't render. */
function useSection<T>(fn: () => Promise<T>, initial?: { value: T | null }) {
  const [data, setData] = useState<T | null>(initial ? initial.value : null);
  const load = useCallback(() => {
    fn().then(setData).catch(() => setData(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    // The page already supplied the first load. (A "skip once" flag is not enough: in development React runs effects twice, and the
    // second run would fetch again and swap the content in a moment later, so things appeared at different times.)
    if (!initial) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return [data, load] as const;
}


type Tone = "red" | "amber" | "green" | "neutral";
const TONE: Record<Tone, string> = {
  red: "border-red-200 bg-red-50 text-red-700",
  amber: "border-amber-200 bg-amber-50 text-amber-800",
  green: "border-green-200 bg-green-50 text-green-700",
  neutral: "border-mist-200 bg-mist-50 text-ink-700",
};

function Pill({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold ${TONE[tone]}`}>{children}</span>;
}

/** "2026-04-30" -> "30 Apr 2026" (anything unreadable is shown as it came). */
function when(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** Every block on the page is one of these: a titled card with a plain-words line saying what it is and what to do with it. */
function Section({ id, title, hint, badge, children }: { id: string; title: string; hint?: string; badge?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-3 rounded-2xl border border-mist-200 bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 id={id} className="font-display text-base font-bold" style={{ color: "var(--color-ink-900)" }}>{title}</h2>
          {hint && <p className="mt-0.5 text-xs text-ink-500">{hint}</p>}
        </div>
        {badge}
      </div>
      {children}
    </section>
  );
}

const Empty = ({ children }: { children: ReactNode }) => (
  <p className="flex items-center gap-2 rounded-xl bg-mist-50 px-3 py-3 text-sm text-ink-600"><Check size={15} className="shrink-0 text-green-700" aria-hidden="true" />{children}</p>
);

function Reminders({ items }: { items: ReminderItem[] }) {
  return (
    <Section id="rem-h" title="Due for me" hint="Things waiting for you. Click one to go straight to it." badge={items.length > 0 ? <Pill tone="amber">{items.length} due</Pill> : <Pill tone="green">All clear</Pill>}>
      {items.length === 0 ? <Empty>Nothing is due. You're up to date.</Empty> : (
        <ul className="space-y-2">
          {items.map((i, k) => (
            <li key={k}><Link className="flex items-center justify-between gap-3 rounded-xl border border-mist-200 px-3 py-2.5 text-sm text-ink-900 hover:bg-mist-50" to={i.link}><span>{i.message}</span><ChevronRight size={16} className="shrink-0 text-ink-500" aria-hidden="true" /></Link></li>
          ))}
        </ul>
      )}
    </Section>
  );
}

const KIND_TONE = (t: string): Tone => (t.includes("warning") ? "red" : t.includes("pip") ? "amber" : "neutral");
const SHOWN = 5;

function Tracker({ items, reload }: { items: TrackedAction[]; reload: () => void }) {
  const [outcome, setOutcome] = useState<Record<string, string>>({});
  const [review, setReview] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const run = async (fn: () => Promise<unknown>) => {
    setErr(null);
    try {
      await fn();
      reload();
    } catch (e) {
      setErr(msg(e));
    }
  };
  const sorted = [...items].sort((a, b) => Number(!!b.overdue) - Number(!!a.overdue)); // overdue first; otherwise the order we were given
  const overdue = items.filter((a) => a.overdue).length;
  const shown = all ? sorted : sorted.slice(0, SHOWN);
  return (
    <Section
      id="trk-h"
      title="Coaching, PIP and warning tracker"
      hint="Open follow-ups with a person. Move the next review date, or close the item once it has an outcome. Warnings and PIPs are visible only to HR, the direct manager and the person."
      badge={items.length > 0 ? <div className="flex gap-1.5"><Pill>{items.length} open</Pill>{overdue > 0 && <Pill tone="red">{overdue} overdue</Pill>}</div> : undefined}
    >
      {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
      {items.length === 0 && <Empty>No open items.</Empty>}
      <ul className="space-y-3">
        {shown.map((a) => (
          <li key={a.id} className={`rounded-xl border p-4 text-sm ${a.overdue ? "border-red-200 bg-red-50/40" : "border-mist-200"}`}>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <strong className="text-ink-900">{a.name ?? "Unnamed"}</strong>
              <Pill tone={KIND_TONE(a.action_type)}>{a.action_type.replace(/_/g, " ")}</Pill>
              {a.restricted && <Pill>Restricted</Pill>}
              {a.overdue && <Pill tone="red"><AlertTriangle size={11} aria-hidden="true" /> OVERDUE</Pill>}
            </div>
            <p className="mt-1 text-xs text-ink-500">Started {when(a.started_on)}{a.review_on ? ` · Review due ${when(a.review_on)}` : " · No review date set"}</p>
            <div className="mt-3 grid gap-3 border-t border-mist-200 pt-3 sm:grid-cols-2">
              <div className="flex flex-wrap items-end gap-2">
                <label className="text-xs text-ink-600"><span className="mb-1 block font-semibold">Next review</span><input type="date" className={input} value={review[a.id] ?? ""} onChange={(e) => setReview({ ...review, [a.id]: e.target.value })} /></label>
                <button className={btn} disabled={!review[a.id]} onClick={() => run(() => updateTrackedAction(a.id, { review_on: review[a.id] }))}>Move review</button>
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <label className="min-w-[10rem] flex-1 text-xs text-ink-600"><span className="mb-1 block font-semibold">Outcome (closes it)</span><input className={`${input} w-full`} maxLength={200} placeholder="What was the result?" value={outcome[a.id] ?? ""} onChange={(e) => setOutcome({ ...outcome, [a.id]: e.target.value })} /></label>
                <button className={btn} disabled={(outcome[a.id] ?? "").trim().length < 3} onClick={() => run(() => updateTrackedAction(a.id, { outcome: outcome[a.id] }))}>Close</button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      {items.length > SHOWN && <button type="button" className={btn} onClick={() => setAll((v) => !v)}>{all ? "Show fewer" : `Show all ${items.length}`}</button>}
    </Section>
  );
}

function Timeline({ initialPeople }: { initialPeople?: StaffProfile[] }) {
  const [people, setPeople] = useState<StaffProfile[]>(initialPeople ?? []);
  const [id, setId] = useState("");
  const [loaded, setLoaded] = useState<{ id: string; items: TimelineEvent[] } | null>(null);
  useEffect(() => {
    if (initialPeople !== undefined) return; // the page already loaded the people
    getStaff().then((d) => setPeople(d.items)).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    getTimeline(id).then((d) => !cancelled && setLoaded({ id, items: d.items })).catch(() => !cancelled && setLoaded({ id, items: [] }));
    return () => {
      cancelled = true;
    };
  }, [id]);
  const ev = id && loaded?.id === id ? loaded.items : null; // null while the chosen person's timeline is still loading
  if (people.length === 0) return null;
  return (
    <Section id="tl-h" title="Lifecycle timeline" hint="Pick a person to see their history in order: joining, changes, reviews and follow-ups.">
      <label className="block max-w-sm text-xs text-ink-600"><span className="mb-1 block font-semibold">Person</span>
        <select className={`${input} w-full`} value={id} onChange={(e) => setId(e.target.value)}>
          <option value="">Choose…</option>
          {people.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
        </select>
      </label>
      {!id ? <p className="text-sm text-ink-500">Choose a person above to see their timeline.</p> : ev === null ? <p role="status" className="text-sm text-ink-500">Loading…</p> : ev.length === 0 ? <p className="text-sm text-ink-500">Nothing recorded for this person yet.</p> : (
        <ol className="relative ml-2 space-y-3 border-l-2 border-mist-200 pl-5 text-sm">
          {ev.map((e, i) => (
            <li key={i} className="relative">
              <span aria-hidden="true" className="absolute -left-[27px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-surface" style={{ backgroundColor: "var(--color-ember-500)" }} />
              <span className="block text-xs font-semibold text-ink-500">{when(e.date)}</span>
              {e.text}{e.restricted && <> <Pill>Restricted</Pill></>}
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}

const BAR = (pct: number) => (pct >= 100 ? "#16a34a" : pct >= 70 ? "var(--color-ember-500)" : "#dc2626");

function Leaderboard({ rows }: { rows: UnitRank[] }) {
  if (rows.length === 0) return null;
  const ranked = rows.map((r, i) => ({ r, rank: i + 1 })).filter(({ r }) => r.achievement_pct != null || r.average_score != null);
  const empty = rows.filter((r) => r.achievement_pct == null && r.average_score == null);
  return (
    <Section id="lb-h" title="Branches, year to date" hint="Branches ranked by how much of their target they have reached so far this year." badge={<Pill>{ranked.length} ranked</Pill>}>
      {ranked.length === 0 ? <p className="text-sm text-ink-500">No branch has figures yet.</p> : (
        <>
          <div className="max-h-[28rem] overflow-auto rounded-xl border border-mist-200">
            <table className="w-full min-w-[34rem] text-left text-sm">
              <caption className="sr-only">Branches ranked by achievement against target</caption>
              <thead className="sticky top-0 z-[1] bg-mist-50 text-xs text-ink-500">
                <tr><th scope="col" className="px-3 py-2 font-semibold">#</th><th scope="col" className="px-3 py-2 font-semibold">Branch</th><th scope="col" className="px-3 py-2 font-semibold">Achievement</th><th scope="col" className="px-3 py-2 font-semibold">Average score</th><th scope="col" className="px-3 py-2 font-semibold">People</th></tr>
              </thead>
              <tbody>
                {ranked.map(({ r, rank }) => (
                  <tr key={r.unit_id} className="border-t border-mist-100 even:bg-mist-50/50">
                    <td className="px-3 py-2 text-xs font-semibold text-ink-500">{rank}</td>
                    <td className="px-3 py-2 font-semibold text-ink-900">{r.name}</td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <span className="w-16 shrink-0 tabular-nums">{r.achievement_pct ?? "–"}{r.achievement_pct != null ? "%" : ""}</span>
                        {r.achievement_pct != null && <span aria-hidden="true" className="h-1.5 w-24 overflow-hidden rounded-full bg-mist-100"><span className="block h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, r.achievement_pct))}%`, backgroundColor: BAR(r.achievement_pct) }} /></span>}
                      </div>
                    </td>
                    <td className="px-3 py-2 tabular-nums">{r.average_score ?? "–"}</td>
                    <td className="px-3 py-2">{r.people}{r.small_unit && <> <Pill tone="amber">small unit</Pill></>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-500">
            <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: "#16a34a" }} />At or above target</span>
            <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: "var(--color-ember-500)" }} />70% to 99% of target</span>
            <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: "#dc2626" }} />Below 70%</span>
            <span>Small units have few people, so read their figures with care.</span>
          </p>
        </>
      )}
      {empty.length > 0 && (
        <details className="text-sm text-ink-600">
          <summary className="cursor-pointer text-xs font-semibold text-ink-700">{empty.length} unit{empty.length === 1 ? "" : "s"} with no figures yet</summary>
          <p className="mt-2 text-xs text-ink-500">{empty.map((r) => r.name).join(", ")}</p>
        </details>
      )}
    </Section>
  );
}

function CalibrationView({ c }: { c: Calibration }) {
  return (
    <Section id="cal-h" title="Calibration across managers" hint="Do some managers score their teams much higher or lower than the company? A big gap is worth a conversation, not a conclusion." badge={c.company_average != null ? <Pill>Company average {c.company_average}</Pill> : undefined}>
      <p className="text-xs text-ink-500">{c.period}. {c.note}</p>
      {c.managers.length === 0 ? <p className="text-sm text-ink-500">No manager has three or more scored reports yet.</p> : (
        <div className="overflow-auto rounded-xl border border-mist-200">
          <table className="w-full min-w-[30rem] text-left text-sm">
            <caption className="sr-only">Average team score by manager</caption>
            <thead className="bg-mist-50 text-xs text-ink-500"><tr><th scope="col" className="px-3 py-2 font-semibold">Manager</th><th scope="col" className="px-3 py-2 font-semibold">Team</th><th scope="col" className="px-3 py-2 font-semibold">Average</th><th scope="col" className="px-3 py-2 font-semibold">Gap to company</th></tr></thead>
            <tbody>
              {c.managers.map((m) => (
                <tr key={m.manager_id} className="border-t border-mist-100 even:bg-mist-50/50">
                  <td className="px-3 py-2 font-semibold text-ink-900">{m.manager ?? "Unnamed"}</td>
                  <td className="px-3 py-2">{m.team_size}</td>
                  <td className="px-3 py-2 tabular-nums">{m.average_score}</td>
                  <td className="px-3 py-2"><span className="tabular-nums">{m.gap_to_company != null && m.gap_to_company > 0 ? "+" : ""}{m.gap_to_company ?? "–"}</span>{m.flag && <> <Pill tone="amber">worth a conversation</Pill></>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

function Quality({ issues, anomalies }: { issues: QualityIssue[]; anomalies: AnomalyRow[] }) {
  const total = issues.reduce((n, i) => n + i.count, 0) + anomalies.length;
  return (
    <Section id="dq-h" title="Data quality" hint="Checks that keep the numbers trustworthy: missing or odd figures to fix before they reach a report." badge={total > 0 ? <Pill tone="amber">{total} to look at</Pill> : <Pill tone="green">All good</Pill>}>
      {issues.length === 0 && anomalies.length === 0 && <Empty>No problems found.</Empty>}
      <ul className="space-y-2 text-sm">
        {issues.map((i) => (
          <li key={i.kind} className="flex gap-3 rounded-xl border border-mist-200 p-3">
            <span className="flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full bg-mist-100 px-1.5 text-xs font-bold text-ink-900">{i.count}</span>
            <div className="min-w-0"><p className="font-semibold text-ink-900">{i.text}</p><p className="mt-0.5 text-xs text-ink-500">{i.items.map((p) => p.name).join(", ")}{i.count > i.items.length ? ` and ${i.count - i.items.length} more` : ""}</p></div>
          </li>
        ))}
        {anomalies.map((a, k) => (
          <li key={k} className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3">
            <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
            <div><p className="text-xs font-semibold uppercase tracking-wide text-amber-800">Unusual figure</p><p className="text-ink-900"><strong>{a.name ?? "Unnamed"}</strong> · {a.kpi_key} {a.month}: {a.why}</p></div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Training({ t }: { t: TrainingThemes }) {
  return (
    <Section id="tr-h" title="Training themes" hint="The skills that come up most often in finalised appraisals, so training can be planned around real needs.">
      <p className="text-xs text-ink-500">{t.note}</p>
      {t.overall.length === 0 ? <p className="text-sm text-ink-500">No finalised appraisals with development needs yet.</p> : (
        <ul className="flex flex-wrap gap-2">{t.overall.map((o) => <li key={o.word}><Pill>{o.word} <span className="text-ink-500">· {o.count}</span></Pill></li>)}</ul>
      )}
      {t.units.length > 0 && (
        <ul className="divide-y divide-mist-100 rounded-xl border border-mist-200 text-sm">
          {t.units.map((u) => <li key={u.unit_id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-3 py-2"><span className="font-semibold text-ink-900">{u.unit}</span><span className="text-xs text-ink-500">{u.people} people</span><span className="text-ink-700">{u.themes.map((x) => x.word).join(", ")}</span></li>)}
        </ul>
      )}
    </Section>
  );
}

type Boot = {
  rem: Awaited<ReturnType<typeof getMyReminders>> | null;
  trk: Awaited<ReturnType<typeof getOpenActions>> | null;
  lb: Awaited<ReturnType<typeof getUnitLeaderboard>> | null;
  cal: Calibration | null;
  dq: Awaited<ReturnType<typeof getDataQuality>> | null;
  an: Awaited<ReturnType<typeof getAnomalies>> | null;
  tr: TrainingThemes | null;
  weekly: WeeklyInitial;
  people: StaffProfile[];
};
const val = <T,>(r: PromiseSettledResult<T>): T | null => (r.status === "fulfilled" ? r.value : null);

/** Fetches every section together and shows the page only when all of them have arrived (a section you may not see simply stays hidden). */
export default function AdminPerformanceOps() {
  usePageMeta("Performance operations");
  const [boot, setBoot] = useState<Boot | null>(null);
  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([getMyReminders(), getOpenActions(), getUnitLeaderboard(), getCalibration(), getDataQuality(), getAnomalies(), getTrainingThemes(), getWeekly(), getStaff()]).then(
      ([rem, trk, lb, cal, dq, an, tr, weekly, staff]) => {
        if (cancelled) return;
        setBoot({ rem: val(rem), trk: val(trk), lb: val(lb), cal: val(cal), dq: val(dq), an: val(an), tr: val(tr), weekly: { value: val(weekly) }, people: val(staff)?.items ?? [] });
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);
  if (!boot) {
    return (
      <div className="space-y-2" role="status" aria-label="Loading the operations page">
        <div>
          <h1 className="font-display text-lg font-bold" style={{ color: "var(--color-ink-900)" }}>Operations</h1>
          <p className="text-sm text-ink-500">What is due, open follow-ups and the checks that keep the numbers trustworthy. You see only what your role allows.</p>
        </div>
        {/* The page is held back until every part has arrived, so it appears in one go; this outline keeps its place meanwhile. */}
        <div aria-hidden="true" className="grid animate-pulse grid-cols-2 gap-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-[7.5rem] rounded-2xl border border-mist-200 bg-surface" />)}
        </div>
        <div aria-hidden="true" className="h-[3.25rem] animate-pulse rounded-2xl border border-mist-200 bg-surface" />
        <div aria-hidden="true" className="h-56 animate-pulse rounded-2xl border border-mist-200 bg-surface" />
      </div>
    );
  }
  return <OpsPage boot={boot} />;
}


type TabKey = "week" | "follow" | "rank" | "data";

/** A big number that tells you at a glance whether something needs you, and jumps to it. */
function Tile({ icon, label, value, note, tone, onClick }: { icon: ReactNode; label: string; value: ReactNode; note: string; tone: Tone; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex items-start gap-3 rounded-2xl border border-mist-200 bg-surface p-4 text-left transition-colors hover:bg-mist-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-ember-500)]">
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${TONE[tone]}`} aria-hidden="true">{icon}</span>
      <span className="min-w-0">
        <span className="block text-xs font-semibold text-ink-500">{label}</span>
        <span className="block font-display text-2xl font-bold leading-tight" style={{ color: "var(--color-ink-900)" }}>{value}</span>
        <span className="block text-xs text-ink-500">{note}</span>
      </span>
    </button>
  );
}

function OpsPage({ boot }: { boot: Boot }) {
  const [rem] = useSection(getMyReminders, { value: boot.rem });
  const [trk, reloadTrk] = useSection(getOpenActions, { value: boot.trk });
  const [lb] = useSection(getUnitLeaderboard, { value: boot.lb });
  const [cal] = useSection(getCalibration, { value: boot.cal });
  const [dq] = useSection(getDataQuality, { value: boot.dq });
  const [an] = useSection(getAnomalies, { value: boot.an });
  const [tr] = useSection(getTrainingThemes, { value: boot.tr });
  const [params, setParams] = useSearchParams();

  const weekly = boot.weekly.value;
  const showWeekly = !!weekly && (weekly.team_size > 0 || weekly.to_verify.length > 0);
  const issues = (dq?.issues ?? []).reduce((n, i) => n + i.count, 0) + (an?.items.length ?? 0);
  const overdue = (trk?.items ?? []).filter((a) => a.overdue).length;
  const dueCount = rem?.items.length ?? 0;

  // Only the groups this person can actually see get a tab.
  const tabs: { key: TabKey; label: string; badge?: { n: number; tone: Tone } }[] = [];
  if (showWeekly || rem) tabs.push({ key: "week", label: "This week", badge: dueCount > 0 ? { n: dueCount, tone: "amber" } : undefined });
  if (trk || boot.people.length > 0) tabs.push({ key: "follow", label: "Follow-ups", badge: trk && trk.items.length > 0 ? { n: trk.items.length, tone: overdue > 0 ? "red" : "neutral" } : undefined });
  if ((lb && lb.items.length > 0) || cal) tabs.push({ key: "rank", label: "Rankings" });
  if (dq || an || tr) tabs.push({ key: "data", label: "Data and training", badge: issues > 0 ? { n: issues, tone: "amber" } : undefined });

  const asked = params.get("tab") as TabKey | null;
  const active: TabKey | null = tabs.find((t) => t.key === asked)?.key ?? tabs[0]?.key ?? null;
  const go = (k: TabKey) => setParams({ tab: k }, { replace: true });

  return (
    <div className="space-y-2">
      <div>
        <h1 className="font-display text-lg font-bold" style={{ color: "var(--color-ink-900)" }}>Operations</h1>
        <p className="text-sm text-ink-500">What is due, open follow-ups and the checks that keep the numbers trustworthy. You see only what your role allows.</p>
      </div>

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {rem && <Tile icon={<CalendarClock size={18} />} label="Due for you" value={dueCount} note={dueCount === 0 ? "Nothing waiting" : "Waiting for you"} tone={dueCount > 0 ? "amber" : "green"} onClick={() => go("week")} />}
        {showWeekly && weekly && <Tile icon={<Users size={18} />} label="People to talk to" value={weekly.needing_attention} note={`Of ${weekly.team_size} in your team this week`} tone={weekly.needing_attention > 0 ? "amber" : "green"} onClick={() => go("week")} />}
        {trk && <Tile icon={<Flag size={18} />} label="Open follow-ups" value={trk.items.length} note={overdue > 0 ? `${overdue} overdue` : "None overdue"} tone={overdue > 0 ? "red" : trk.items.length > 0 ? "neutral" : "green"} onClick={() => go("follow")} />}
        {(dq || an) && <Tile icon={<ShieldCheck size={18} />} label="Data checks" value={issues} note={issues > 0 ? "Figures to look at" : "No problems found"} tone={issues > 0 ? "amber" : "green"} onClick={() => go("data")} />}
      </div>

      {tabs.length > 1 && (
        <div role="tablist" aria-label="Operations sections" className="flex flex-wrap gap-1 rounded-2xl border border-mist-200 bg-surface p-1">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              id={`ops-tab-${t.key}`}
              aria-selected={active === t.key}
              aria-controls="ops-panel"
              onClick={() => go(t.key)}
              className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm transition-colors hover:bg-mist-50 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-ember-500)]"
              style={{ backgroundColor: active === t.key ? "var(--color-ember-100)" : undefined, color: active === t.key ? "var(--color-ink-900)" : "var(--color-ink-500)", fontWeight: active === t.key ? 600 : 500 }}
            >
              {t.label}
              {t.badge && <span className={`rounded-full border px-1.5 text-[11px] font-bold ${TONE[t.badge.tone]}`}>{t.badge.n}</span>}
            </button>
          ))}
        </div>
      )}

      <div role={tabs.length > 1 ? "tabpanel" : undefined} id="ops-panel" aria-labelledby={active ? `ops-tab-${active}` : undefined} className="space-y-5">
        {active === "week" && (
          <>
            {showWeekly && <div className="rounded-2xl border border-mist-200 bg-surface p-5"><WeeklyViewSection initial={boot.weekly} /></div>}
            {rem && <Reminders items={rem.items} />}
          </>
        )}
        {active === "follow" && (
          <>
            {trk && <Tracker items={trk.items} reload={reloadTrk} />}
            <Timeline initialPeople={boot.people} />
          </>
        )}
        {active === "rank" && (
          <>
            {lb && <Leaderboard rows={lb.items} />}
            {cal && <CalibrationView c={cal} />}
          </>
        )}
        {active === "data" && (
          <>
            {(dq || an) && <Quality issues={dq?.issues ?? []} anomalies={an?.items ?? []} />}
            {tr && <Training t={tr} />}
          </>
        )}
      </div>
    </div>
  );
}