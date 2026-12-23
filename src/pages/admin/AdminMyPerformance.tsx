import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, ArrowRight, BarChart3, Building2, ClipboardCheck, MapPin, UserCog, Users } from "lucide-react";
import {
  getAccessLog,
  getEntries,
  getMyPerformance,
  getMyProjection,
  getMyReport,
  getNotice,
  getNotifyPrefs,
  type AccessLogRow,
  type EntryMonth,
  type MyPerformance,
  type NoticeState,
  type NotifyPrefs,
  type PersonProjection,
  type PersonReport,
  CATEGORY_STYLE,
  type CategoryBand,
  type CategoryKey,
  type ReportCategory,
} from "../../lib/performanceApi";
import { usePageMeta } from "../../lib/usePageMeta";
import { CategoryLegend } from "../../components/admin/CategoryBadge";
import StatusBadge from "../../components/admin/StatusBadge";
import EntryCard from "../../components/admin/EntryCard";
import PeriodSelector from "../../components/admin/performance/PeriodSelector";
import MyScoreSection, { type ExternalScore } from "../../components/admin/performance/MyScoreSection";
import NoticeBanner from "../../components/admin/performance/NoticeBanner";
import ReminderPrefs from "../../components/admin/performance/ReminderPrefs";
import AccessLog from "../../components/admin/performance/AccessLog";
import MyProjectionSection from "../../components/admin/performance/MyProjectionSection";
import Leaderboard from "../../components/admin/performance/Leaderboard";
import MyColleaguesCard from "../../components/admin/performance/MyColleaguesCard";
import StandingAmbience from "../../components/admin/performance/StandingAmbience";

type Boot = {
  data: MyPerformance;
  report: PersonReport | null;
  projection: PersonProjection | null;
  notice: NoticeState | null;
  prefs: NotifyPrefs | null;
  access: AccessLogRow[] | null;
  entries: EntryMonth | null;
};

const thisMonth = () => new Date().toISOString().slice(0, 7);
const ok = <T,>(r: PromiseSettledResult<T>): T | null => (r.status === "fulfilled" ? r.value : null);

/** Loads everything the page shows first, then draws it in one go (parts that fail fall back to their old behaviour). */
export default function AdminMyPerformance() {
  usePageMeta("My Performance");
  const [boot, setBoot] = useState<Boot | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [perf, report, projection, notice, prefs] = await Promise.allSettled([
        getMyPerformance(),
        getMyReport("ytd"),
        getMyProjection(),
        getNotice(),
        getNotifyPrefs(),
      ]);
      if (cancelled) return;
      if (perf.status === "rejected") {
        setError(perf.reason instanceof Error ? perf.reason.message : "Couldn't load your performance profile.");
        return;
      }
      const id = perf.value.profile?.id;
      const [access, entries] = id
        ? await Promise.allSettled([getAccessLog(id), getEntries(id, `${thisMonth()}-01`)])
        : [null, null];
      if (cancelled) return;
      setBoot({
        data: perf.value,
        report: ok(report),
        projection: ok(projection),
        notice: ok(notice),
        prefs: ok(prefs),
        access: access && access.status === "fulfilled" ? access.value.items : null,
        entries: entries ? ok(entries) : null,
      });
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (error)
    return (
      <div className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-600">
        <AlertCircle size={16} />
        {error}
      </div>
    );
  if (!boot) return <PageSkeleton />;
  return <MyPerformancePage boot={boot} />;
}

const CSS = `
@keyframes mp-rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
@keyframes mp-ring { from { stroke-dashoffset: var(--mp-full); } }
@keyframes mp-marker { from { left: 0; } }
@keyframes mp-grow { from { transform: scaleX(0); } }
@keyframes mp-float { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
@keyframes mp-shimmer { 0% { background-position: -200px 0; } 100% { background-position: 200px 0; } }
@keyframes mp-pop { 0% { transform: scale(.6); opacity: 0; } 70% { transform: scale(1.08); opacity: 1; } 100% { transform: scale(1); } }
.mp-rise { animation: mp-rise .55s cubic-bezier(.2,.7,.2,1) both; }
.mp-ring { animation: mp-ring 1.3s cubic-bezier(.3,.7,.2,1) .25s both; }
.mp-marker { animation: mp-marker 1.3s cubic-bezier(.3,.7,.2,1) .35s both; }
.mp-grow { transform-origin: left; animation: mp-grow .9s cubic-bezier(.3,.7,.2,1) .2s both; }
.mp-orb { animation: mp-float 7s ease-in-out infinite; }
.mp-pop { animation: mp-pop .5s ease-out .9s both; }
.mp-skel { background: linear-gradient(90deg, #ece9e4 0, #f6f4f1 100px, #ece9e4 200px); background-size: 400px 100%; animation: mp-shimmer 1.4s linear infinite; }
.mp-lift { transition: transform .2s ease, box-shadow .2s ease, border-color .2s ease; }
.mp-lift:hover { transform: translateY(-2px); box-shadow: 0 8px 22px -10px rgba(15,23,42,.25); }
@media (prefers-reduced-motion: reduce) { .mp-rise, .mp-ring, .mp-marker, .mp-grow, .mp-orb, .mp-pop, .mp-skel, .mp-lift { animation: none !important; transition: none !important; } .mp-lift:hover { transform: none; } }
`;

/** Fades and slides a block in; `i` staggers blocks so the page builds from the top down. */
function Rise({ i = 0, className = "", children }: { i?: number; className?: string; children: React.ReactNode }) {
  return <div className={`mp-rise ${className}`} style={{ animationDelay: `${i * 70}ms` }}>{children}</div>;
}

function PageSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading your performance">
      <style>{CSS}</style>
      <div className="mp-skel h-7 w-48 rounded-lg" />
      <div className="mp-skel h-44 rounded-3xl" />
      <div className="grid gap-3 sm:grid-cols-3">{[0, 1, 2].map((k) => <div key={k} className="mp-skel h-20 rounded-2xl" />)}</div>
      <div className="mp-skel h-36 rounded-2xl" />
    </div>
  );
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

/** Counts up to the score once, unless the device asks for reduced motion. */
function CountUp({ to }: { to: number }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const began = Date.now() + 250;
    const id = window.setInterval(() => {
      const k = reduce ? 1 : Math.min(1, Math.max(0, (Date.now() - began) / 1200));
      setV(to * (1 - Math.pow(1 - k, 3)));
      if (k >= 1) window.clearInterval(id);
    }, 30);
    return () => window.clearInterval(id);
  }, [to]);
  return <>{Math.round(v)}</>;
}

/** The result for whatever period the report was fetched for (the report's own `person` block; `year_to_date` is always the real year to date). */
const periodResult = (r: PersonReport) => ({ score: r.person.score, category: r.person.category });
const periodLabel = (r: PersonReport) => (r.period?.key === "ytd" || !r.period?.label ? "Year to date" : r.period.label);

const RING_MAX = 150;

function ScoreRing({ score, category, label }: { score: number | null; category: ReportCategory; label: string }) {
  const colour = category ? CATEGORY_STYLE[category.key].solid : "#94a3b8";
  const r = 52;
  const full = 2 * Math.PI * r;
  const frac = score === null ? 0 : Math.min(Math.max(score, 0), RING_MAX) / RING_MAX;
  return (
    <div className="relative h-36 w-36 shrink-0 sm:h-40 sm:w-40" role="img" aria-label={score === null ? "No score yet" : `${label} score ${Math.round(score)} percent`}>
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        <circle cx="60" cy="60" r={r} fill="none" stroke="rgba(255,255,255,.14)" strokeWidth="9" />
        <circle
          className="mp-ring"
          cx="60" cy="60" r={r} fill="none" stroke={colour} strokeWidth="9" strokeLinecap="round"
          strokeDasharray={full} strokeDashoffset={full * (1 - frac)}
          style={{ ["--mp-full" as string]: String(full), filter: `drop-shadow(0 0 6px ${colour})` }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-white">
        <span className="text-3xl font-extrabold leading-none sm:text-4xl">{score === null ? "–" : <><CountUp to={score} />%</>}</span>
        <span className="mt-1 max-w-[7rem] text-center text-[10px] font-semibold uppercase leading-tight tracking-wider text-white/60">{label}</span>
      </div>
    </div>
  );
}

function Hero({ p, data, report, dim }: { p: NonNullable<MyPerformance["profile"]>; data: MyPerformance; report: PersonReport | null; dim?: boolean }) {
  const cat = report ? periodResult(report).category : null;
  const score = report ? periodResult(report).score : null;
  const colour = cat ? CATEGORY_STYLE[cat.key].solid : "#94a3b8";
  const first = p.full_name.trim().split(/\s+/)[0];
  return (
    <section className="relative overflow-hidden rounded-3xl border border-navy-800 p-5 text-white shadow-lg sm:p-7" style={{ background: "linear-gradient(135deg, var(--color-navy-800), var(--color-navy-700) 60%, #1e4a7a)" }}>
      <span aria-hidden="true" className="mp-orb pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full opacity-30 blur-2xl" style={{ background: colour }} />
      <span aria-hidden="true" className="mp-orb pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-white/10 blur-2xl" style={{ animationDelay: "-3s" }} />
      <div className="relative flex flex-col items-center gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="w-full min-w-0 flex-1">
          <p className="text-sm font-medium text-white/70">{greeting()}, {first}</p>
          <div className="mt-2 flex items-center gap-4">
            <span className="mp-pop flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-lg font-extrabold text-white" style={{ background: "rgba(255,255,255,.12)", boxShadow: `0 0 0 2px ${colour}` }} aria-hidden="true">{initials(p.full_name)}</span>
            <div className="min-w-0">
              <h2 className="font-display text-xl font-bold leading-tight sm:text-2xl">{p.full_name}</h2>
              <p className="text-sm text-white/70">{p.performance_role_name}</p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <StatusBadge status={p.status} />
            {cat && (
              <span className="rounded-full px-2.5 py-1 text-xs font-semibold" style={{ backgroundColor: CATEGORY_STYLE[cat.key].bg, color: CATEGORY_STYLE[cat.key].text }}>{cat.label}</span>
            )}
          </div>
          <dl className="mt-4 grid gap-2 text-sm text-white/85 sm:grid-cols-1 lg:grid-cols-3">
            <div className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2"><Building2 size={15} className="shrink-0 text-white/60" aria-hidden="true" /><span className="min-w-0 truncate">{p.unit_name ?? "No branch or team set"}</span></div>
            <div className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2"><UserCog size={15} className="shrink-0 text-white/60" aria-hidden="true" /><span className="min-w-0 truncate">{p.manager_name ? `Reports to ${p.manager_name}` : "No line manager set"}</span></div>
            <div className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2"><Users size={15} className="shrink-0 text-white/60" aria-hidden="true" /><span className="min-w-0 truncate">{data.team_size > 0 ? `${data.team_size} on your team` : "No direct reports"}</span></div>
          </dl>
        </div>
        {report && <div className={`transition-opacity ${dim ? "opacity-50" : ""}`}><ScoreRing score={score} category={cat} label={periodLabel(report)} /></div>}
      </div>
    </section>
  );
}

/** The four categories as one bar, with a marker where the person stands. Words and ranges are always shown. */
function ScoreLadder({ categories, score, current, label }: { categories: CategoryBand[]; score: number | null; current: CategoryKey | null; label: string }) {
  const asc = [...categories].sort((a, b) => a.min_score - b.min_score);
  const max = Math.max(RING_MAX, (asc[asc.length - 1]?.min_score ?? 100) * 1.25);
  const segs = asc.map((c, i) => {
    const start = i === 0 ? 0 : c.min_score;
    const end = i === asc.length - 1 ? max : asc[i + 1].min_score;
    return { c, start, end };
  });
  const pos = score === null ? null : (Math.min(Math.max(score, 0), max) / max) * 100;
  return (
    <div className="rounded-2xl border border-mist-200 bg-surface p-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold" style={{ color: "var(--color-ink-900)" }}>How performance is categorised</h2>
          <p className="mt-0.5 text-xs text-ink-500">Your overall weighted score against target falls into one of these four categories.</p>
        </div>
        {score !== null && <p className="text-xs font-semibold text-ink-700">Your score for {label}: {Math.round(score)}%</p>}
      </div>
      <div className="relative mt-6 mb-2">
        <div className="flex h-3 overflow-hidden rounded-full">
          {segs.map(({ c, start, end }) => (
            <div key={c.key} className="mp-grow h-full" style={{ width: `${((end - start) / max) * 100}%`, backgroundColor: CATEGORY_STYLE[c.key].solid, opacity: current && current !== c.key ? 0.35 : 1 }} />
          ))}
        </div>
        {pos !== null && (
          <div className="mp-marker absolute -top-5 -translate-x-1/2" style={{ left: `${pos}%` }} aria-hidden="true">
            <div className="flex flex-col items-center">
              <span className="rounded-md bg-ink-900 px-1.5 py-0.5 text-[10px] font-bold text-white" style={{ backgroundColor: "var(--color-ink-900)" }}>You</span>
              <span className="h-0 w-0 border-x-4 border-t-4 border-x-transparent" style={{ borderTopColor: "var(--color-ink-900)" }} />
            </div>
          </div>
        )}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {categories.map((c, i) => {
          const upper = i === 0 ? null : categories[i - 1].min_score;
          const range = upper === null ? `${c.min_score}% and above` : `${c.min_score}% to under ${upper}%`;
          const on = current === c.key;
          return (
            <div key={c.key} className={`relative flex items-center gap-2 rounded-xl border px-3 py-2 transition ${on ? "bg-mist-50" : "bg-surface"}`} style={{ borderColor: on ? CATEGORY_STYLE[c.key].solid : "var(--color-mist-200)", boxShadow: on ? `0 0 0 1px ${CATEGORY_STYLE[c.key].solid}` : undefined }}>
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: CATEGORY_STYLE[c.key].solid }} />
              <div className="min-w-0">
                <p className="text-xs font-semibold leading-tight text-ink-700">{c.label}</p>
                <p className="text-[11px] text-ink-500">{range}</p>
              </div>
              {on && <span className="absolute -top-2 right-2 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white" style={{ backgroundColor: CATEGORY_STYLE[c.key].solid }}>You are here</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ActionCard({ icon: Icon, title, text, to, onClick }: { icon: typeof Users; title: string; text: string; to?: string; onClick?: () => void }) {
  const cls = "mp-lift group flex h-full w-full cursor-pointer items-center gap-3 rounded-2xl border border-mist-200 bg-surface p-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ember-500";
  const inner = (
    <>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-mist-100 text-navy-800 transition group-hover:bg-navy-800 group-hover:text-white"><Icon size={18} aria-hidden="true" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold" style={{ color: "var(--color-ink-900)" }}>{title}</span>
        <span className="block text-xs text-ink-500">{text}</span>
      </span>
      <ArrowRight size={16} className="shrink-0 text-ink-400 transition group-hover:translate-x-1" aria-hidden="true" />
    </>
  );
  return to ? <Link to={to} className={cls}>{inner}</Link> : <button type="button" onClick={onClick} className={cls}>{inner}</button>;
}

/** One plain period control for the whole page: the same selector as before (month, quarter, half-year, year, year to date or a range). */
function PeriodBar({ period, onChange, label, loading }: { period: string; onChange: (k: string) => void; label: string | null; loading: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <PeriodSelector id="mp-period" value={period} onChange={onChange} />
      <span role="status" className="flex items-center gap-2 text-xs font-semibold text-ink-500">
        {loading && <span aria-hidden="true" className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-mist-200 border-t-navy-800" />}
        {loading ? "Loading…" : label ? `Showing ${label}` : ""}
      </span>
    </div>
  );
}

function MyPerformancePage({ boot }: { boot: Boot }) {
  const data = boot.data;
  const p = data.profile;
  const figuresRef = useRef<HTMLDivElement>(null);
  const [period, setPeriod] = useState("ytd");
  // The report for a chosen period. "Loading" simply means the answer held here is for a different period than the one picked.
  const [fetched, setFetched] = useState<{ period: string; data: PersonReport | null; error: string | null } | null>(null);
  const needsFetch = !!p && (period !== "ytd" || !boot.report);
  useEffect(() => {
    if (!needsFetch) return;
    let cancelled = false;
    getMyReport(period)
      .then((d) => !cancelled && setFetched({ period, data: d, error: null }))
      .catch((e) => !cancelled && setFetched({ period, data: null, error: e instanceof Error ? e.message : "Couldn't load that period." }));
    return () => {
      cancelled = true;
    };
  }, [period, needsFetch]);
  const loading = needsFetch && fetched?.period !== period;
  const shown: PersonReport | null = needsFetch ? (fetched?.period === period ? fetched.data : fetched?.data ?? boot.report) : boot.report;
  const external: ExternalScore = { data: needsFetch ? (fetched?.period === period ? fetched.data : null) : boot.report, loading, error: needsFetch && fetched?.period === period ? fetched.error : null };
  const cat = shown ? periodResult(shown).category : null;
  const score = shown ? periodResult(shown).score : null;
  // A single month picked above also moves the monthly figures to that month; any other period leaves them on the current month.
  const entryYm = /^\d{4}-\d{2}$/.test(period) ? period : thisMonth();
  let n = 0;

  return (
    <div className="space-y-3">
      <style>{CSS}</style>
      <Rise i={n++}>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h1 className="font-display text-xl font-bold" style={{ color: "var(--color-ink-900)" }}>My Performance</h1>
            <p className="text-sm text-ink-500">Your personal performance dashboard.</p>
          </div>
        </div>
      </Rise>

      {p && <PeriodBar period={period} onChange={setPeriod} label={shown ? periodLabel(shown) : null} loading={loading} />}
      {/* {p && period !== "ytd" && (
        <p className="-mt-3 text-xs text-ink-500">Everything below follows the period you picked, including the warning and celebration indicators. The outlook and access log are not period based and stay as they are.</p>
      )} */}

      {p && shown && <StandingAmbience category={cat} score={score} effects={data.standing_effects !== false} />}

      {!p ? (
        <Rise i={n++}>
          <div className="rounded-2xl border border-mist-200 bg-surface p-6">
            <p className="text-sm font-semibold text-ink-700">Your performance profile hasn't been set up yet.</p>
            <p className="mt-1 text-sm text-ink-500">
              Ask an administrator or HR to link your login to a staff profile (job role, branch or team and line manager). Once that's done your scores,
              targets and appraisals will appear here.
            </p>
          </div>
        </Rise>
      ) : (
        <Rise i={n++}><Hero p={p} data={data} report={shown} dim={loading} /></Rise>
      )}

      {p && (
        <Rise i={n++}>
          <div className={`grid gap-3 ${data.team_size !== 0 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
            <ActionCard icon={ClipboardCheck} title="My appraisals" text="Quarterly appraisals, self-assessment and sign-off" to="/admin/performance/appraisals" />
            <ActionCard icon={MapPin} title="This month's figures" text="Jump to the numbers for this month" onClick={() => figuresRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })} />
            {data.team_size !== 0 && <ActionCard icon={BarChart3} title="Team reports" text="Looking after a team or branch? Open the reports" to="/admin/performance/reports" />}
          </div>
        </Rise>
      )}

      {p && <Rise i={n++}><div ref={figuresRef} className="scroll-mt-4"><EntryCard profileId={p.id} ym={entryYm} title={entryYm === thisMonth() ? "This month's figures" : `Figures for ${new Date(`${entryYm}-01T00:00:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" })}`} initial={entryYm === thisMonth() ? boot.entries : null} /></div></Rise>}

      <Rise i={n++}>
        {shown ? <ScoreLadder categories={data.categories} score={score} current={cat?.key ?? null} label={periodLabel(shown)} /> : (
          <div className="rounded-2xl border border-mist-200 bg-surface p-5">
            <h2 className="mb-1 font-display text-sm font-bold" style={{ color: "var(--color-ink-900)" }}>How performance is categorised</h2>
            <p className="mb-3 text-xs text-ink-500">Your overall weighted score against target falls into one of these four categories.</p>
            <CategoryLegend categories={data.categories} />
          </div>
        )}
      </Rise>

      {p && <Rise i={n++}><NoticeBanner initial={boot.notice} /></Rise>}
      {p && <Rise i={n++}><MyScoreSection initial={boot.report} external={external} /></Rise>}
      {p && <Rise i={n++}><Leaderboard period={period} /></Rise>}
      {p && <Rise i={n++}><MyColleaguesCard /></Rise>}
      {p && <Rise i={n++}><MyProjectionSection initial={boot.projection} /></Rise>}
      {p && <Rise i={n++}><AccessLog profileId={p.id} initial={boot.access} /></Rise>}
      <Rise i={n}><ReminderPrefs initial={boot.prefs} /></Rise>
    </div>
  );
}