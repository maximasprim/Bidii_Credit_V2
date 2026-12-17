import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronDown,
  Clock,
  Flame,
  GraduationCap,
  Info,
  ListChecks,
  Loader2,
  Lock,
  Search,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import {
  generateRecommendations,
  getPersonProjection,
  getRecommendationAdvice,
  getRecommendations,
  updateRecommendation,
  type Advice,
  type PersonProjection,
  type Recommendation,
} from "../../lib/performanceApi";
import { usePageMeta } from "../../lib/usePageMeta";
import ProjectionCard from "../../components/admin/performance/ProjectionCard";
import OutlookChart from "../../components/admin/performance/OutlookChart";

type Severity = Recommendation["severity"];
type Status = Recommendation["status"];

const SEVERITY: Record<Severity, { label: string; chip: string; bar: string; icon: ReactNode }> = {
  urgent: { label: "Urgent", chip: "bg-red-50 text-red-700 border-red-200", bar: "bg-red-500", icon: <Flame size={13} aria-hidden="true" /> },
  action: { label: "Action", chip: "bg-amber-50 text-amber-800 border-amber-200", bar: "bg-amber-500", icon: <AlertTriangle size={13} aria-hidden="true" /> },
  info: { label: "Info", chip: "bg-mist-50 text-ink-700 border-mist-200", bar: "bg-navy-700", icon: <Info size={13} aria-hidden="true" /> },
};
const STATUS: Record<Status, { label: string; cls: string }> = {
  new: { label: "New", cls: "bg-ember-100 text-ember-600 border-ember-100" },
  acknowledged: { label: "Acknowledged", cls: "bg-mist-50 text-ink-700 border-mist-200" },
  actioned: { label: "Actioned", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  dismissed: { label: "Dismissed", cls: "bg-mist-50 text-ink-500 border-mist-200" },
};

const ring = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ember-500";
const btnSecondary = `rounded-full border border-mist-200 bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink-700 transition hover:bg-mist-50 disabled:cursor-not-allowed disabled:opacity-50 ${ring}`;
const btnPrimary = `rounded-full bg-navy-800 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-navy-700 disabled:cursor-not-allowed disabled:opacity-50 ${ring}`;
const btnGhostDanger = `rounded-full border border-red-200 bg-surface px-3.5 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 ${ring}`;
const toolBtn = `inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold text-ink-700 transition hover:bg-mist-100 disabled:opacity-50 ${ring}`;
const input = `rounded-lg border border-mist-200 bg-surface px-2.5 py-1.5 text-sm text-ink-900 ${ring}`;

const initials = (name: string | null) =>
  (name ?? "?").split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "?";

/** "2026-11" -> "Nov 2026"; anything else is shown as it came. */
const period = (k: string) => {
  const m = /^(\d{4})-(\d{2})$/.exec(k);
  if (!m) return k;
  return new Date(Number(m[1]), Number(m[2]) - 1, 1).toLocaleDateString("en-GB", { month: "short", year: "numeric" });
};
const figureValue = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v) : JSON.stringify(v));

/** Motion: a gentle rise for cards and a soft reveal for panels. The app already switches animations off for people who ask for less motion. */
const MOTION_CSS = `
@keyframes sg-rise { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
@keyframes sg-reveal { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: none; } }
@keyframes sg-sweep { 0% { transform: translateX(-100%); } 100% { transform: translateX(250%); } }
.sg-rise { animation: sg-rise .45s cubic-bezier(.2,.7,.2,1) both; }
.sg-reveal { animation: sg-reveal .3s ease-out both; }
.sg-sweep { animation: sg-sweep 1.1s ease-in-out infinite; }
`;

function Section({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div>
      <h4 className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-ink-700">{icon}{title}</h4>
      {children}
    </div>
  );
}

function AdviceBlock({ a }: { a: Advice }) {
  return (
    <div className="sg-reveal mt-4 overflow-hidden rounded-xl border border-mist-200 bg-mist-50 text-sm">
      <div className="flex items-start gap-2 border-b border-mist-200 bg-ember-100/50 px-4 py-2.5">
        <Sparkles size={14} className="mt-0.5 shrink-0 text-ember-600" aria-hidden="true" />
        <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-700">{a.label}{a.ai ? ` · ${a.ai.provider} ${a.ai.model} · ${a.ai.prompt_version}${a.ai.cached ? " · saved copy" : ""}` : ""}</p>
      </div>
      <div className="space-y-4 p-4">
        <p className="text-ink-900">{a.summary}</p>
        {a.why_fallback && <p className="text-xs text-ink-500">AI wasn't used: {a.why_fallback}</p>}
        {a.root_causes.length > 0 && (
          <Section icon={<Search size={13} aria-hidden="true" />} title="Possible causes">
            <ul className="space-y-1.5">{a.root_causes.map((c, i) => <li key={i} className="flex gap-2 text-ink-900"><span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-ink-500" />{c}</li>)}</ul>
          </Section>
        )}
        {a.actions.length > 0 && (
          <Section icon={<ListChecks size={13} aria-hidden="true" />} title="Suggested actions">
            <ol className="space-y-2">
              {a.actions.map((x, i) => (
                <li key={i} className="flex gap-3 rounded-lg bg-surface p-2.5 text-ink-900">
                  <span aria-hidden="true" className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-navy-800 text-[11px] font-bold text-white">{i + 1}</span>
                  <span>
                    {x.action}{" "}
                    <span className="whitespace-nowrap text-ink-500">({x.owner}, {x.timeframe})</span>
                  </span>
                </li>
              ))}
            </ol>
          </Section>
        )}
        {a.training.length > 0 && (
          <Section icon={<GraduationCap size={13} aria-hidden="true" />} title="Training ideas">
            <ul className="flex flex-wrap gap-2">{a.training.map((c, i) => <li key={i} className="rounded-full border border-mist-200 bg-surface px-3 py-1 text-xs text-ink-900">{c}</li>)}</ul>
          </Section>
        )}
        {a.confidence && <p className="text-xs text-ink-500">Confidence: {a.confidence}. Review before acting; nothing here changes a score, rating or PIP.</p>}
      </div>
    </div>
  );
}

function Card({ r, canManage, reload, index }: { r: Recommendation; canManage: boolean; reload: () => void; index: number }) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [due, setDue] = useState("");
  const [advice, setAdvice] = useState<Advice | null>(r.advice);
  const [proj, setProj] = useState<PersonProjection | null>(null);
  const [showPlan, setShowPlan] = useState(false);
  const done = r.status === "actioned" || r.status === "dismissed";
  const busy = busyKey !== null;
  const sev = SEVERITY[r.severity] ?? SEVERITY.info;
  const st = STATUS[r.status] ?? STATUS.new;
  const figures = r.figures ? Object.entries(r.figures) : [];

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusyKey(key);
    setErr(null);
    try {
      await fn();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "That didn't work.");
    } finally {
      setBusyKey(null);
    }
  };
  const act = (status: "acknowledged" | "actioned" | "dismissed") =>
    run(status, async () => {
      await updateRecommendation(r.id, { status, note: note || undefined, due_on: due || undefined });
      reload();
    });
  const spin = (key: string) => busyKey === key && <Loader2 size={12} className="animate-spin" aria-hidden="true" />;

  return (
    <li className="sg-rise group relative overflow-hidden rounded-2xl border border-mist-200 bg-surface shadow-sm transition-shadow hover:shadow-md" style={{ animationDelay: `${Math.min(index, 8) * 60}ms` }}>
      <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1.5 ${sev.bar}`} />
      <div className="p-5 pl-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-full bg-navy-800 text-sm font-bold text-white">
              {r.entity_type === "unit" ? <Building2 size={18} /> : initials(r.entity_name)}
            </span>
            <div>
              <p className="font-semibold text-ink-900">{r.entity_name ?? "-"}</p>
              <p className="text-xs text-ink-500">{period(r.period_key)}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {r.restricted && (
              <span className="inline-flex items-center gap-1 rounded-full border border-mist-200 px-2.5 py-0.5 text-[11px] font-semibold text-ink-700">
                <Lock size={11} aria-hidden="true" /> Restricted: HR, direct manager and the person
              </span>
            )}
            <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${sev.chip}`}>{sev.icon}{sev.label.toLowerCase()}</span>
            <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${st.cls}`}>{st.label}</span>
          </div>
        </div>

        <h3 className="mt-4 text-base font-bold text-ink-900">{r.title}</h3>
        {r.detail && <p className="mt-1 text-sm leading-relaxed text-ink-700">{r.detail}</p>}

        {figures.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2" aria-label="Why this was flagged">
            <span className="text-xs font-semibold text-ink-500">Why:</span>
            {figures.map(([k, v]) => (
              <span key={k} className="rounded-full bg-mist-50 px-2.5 py-1 text-xs text-ink-700">
                {k.replace(/_/g, " ")} <b className="text-ink-900">{figureValue(v)}</b>
              </span>
            ))}
          </div>
        )}
        {r.status_note && (
          <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-700">
            <Clock size={12} aria-hidden="true" /> Note: {r.status_note}{r.due_on ? ` · due ${r.due_on}` : ""}
          </p>
        )}
        {r.outcome && (
          <p className={`mt-3 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${r.outcome.improved ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
            <TrendingUp size={12} aria-hidden="true" /> Follow-up: score {String(r.outcome.score_then)} → {String(r.outcome.score_now)} ({r.outcome.improved ? "improved" : "not improved"})
          </p>
        )}

        {advice && <AdviceBlock a={advice} />}
        {proj && <div className="sg-reveal mt-4"><ProjectionCard data={proj} /></div>}
        {showPlan && r.entity_type === "staff" && <div className="sg-reveal mt-4 rounded-xl border border-mist-200 p-3"><OutlookChart profileId={r.entity_id} recommendationId={r.id} /></div>}
        {err && <p role="alert" className="mt-3 flex items-center gap-1.5 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700"><AlertCircle size={13} aria-hidden="true" />{err}</p>}

        {!done && (
          <div className="mt-4 flex flex-wrap items-end gap-3 rounded-xl bg-mist-50 p-3">
            <label className="min-w-[12rem] flex-1 text-xs text-ink-700">
              <span className="mb-1 block font-semibold">Note</span>
              <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Add a short note (needed to dismiss)" className={`w-full ${input}`} />
            </label>
            {canManage && (
              <label className="text-xs text-ink-700">
                <span className="mb-1 block font-semibold">Due date</span>
                <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className={input} />
              </label>
            )}
            <div className="flex flex-wrap items-center gap-2">
              {r.status === "new" && <button disabled={busy} onClick={() => act("acknowledged")} className={`${btnSecondary} inline-flex items-center gap-1.5`}>{spin("acknowledged")}Acknowledge</button>}
              {canManage && <button disabled={busy} onClick={() => act("actioned")} className={`${btnPrimary} inline-flex items-center gap-1.5`}>{spin("actioned")}Mark actioned</button>}
              {canManage && <button disabled={busy || !note.trim()} onClick={() => act("dismissed")} title="A note is needed to dismiss" className={`${btnGhostDanger} inline-flex items-center gap-1.5`}>{spin("dismissed")}Dismiss</button>}
            </div>
          </div>
        )}

        {canManage && (
          <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-mist-100 pt-3">
            <button disabled={busy} onClick={() => run("advice", async () => setAdvice(await getRecommendationAdvice(r.id, !!advice)))} className={toolBtn}>
              {busyKey === "advice" ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <Sparkles size={13} aria-hidden="true" />} {advice ? "Regenerate advice" : "Get AI advice"}
            </button>
            {r.entity_type === "staff" && !proj && (
              <button disabled={busy} onClick={() => run("proj", async () => setProj(await getPersonProjection(r.entity_id)))} className={toolBtn}>
                {busyKey === "proj" ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <TrendingUp size={13} aria-hidden="true" />} Show projection
              </button>
            )}
            {r.entity_type === "staff" && (
              <button type="button" aria-expanded={showPlan} onClick={() => setShowPlan((v) => !v)} className={toolBtn}>
                <ChevronDown size={13} className={`transition-transform ${showPlan ? "rotate-180" : ""}`} aria-hidden="true" /> {showPlan ? "Hide plan tracking" : "Track as a plan"}
              </button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

function SkeletonList() {
  return (
    <div role="status" aria-label="Loading suggestions" className="space-y-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-44 animate-pulse rounded-2xl border border-mist-200 bg-surface" style={{ animationDelay: `${i * 120}ms` }} />
      ))}
    </div>
  );
}

export default function AdminPerformanceSuggestions() {
  usePageMeta("Performance suggestions");
  const [items, setItems] = useState<Recommendation[]>([]);
  const [canGenerate, setCanGenerate] = useState(false);
  const [filter, setFilter] = useState<"open" | "all">("open");
  const [sev, setSev] = useState<"all" | Severity>("all");
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false); // first load finished: the page then shows everything at once
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    getRecommendations(filter)
      .then((d) => {
        setItems(d.items);
        setCanGenerate(d.can_generate);
        setError(null);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Couldn't load suggestions."))
      .finally(() => {
        setLoading(false);
        setLoaded(true);
      });
  }, [filter]);
  // Reloading when the filter changes is the point of this effect.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(load, [load]);

  const generate = async () => {
    setMessage(null);
    setRunning(true);
    try {
      const r = await generateRecommendations();
      setMessage(`Checked ${r.people} people: ${r.created} new, ${r.updated} refreshed.`);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't run the checks.");
    } finally {
      setRunning(false);
    }
  };

  const count = (s: Severity) => items.filter((x) => x.severity === s).length;
  const shown = sev === "all" ? items : items.filter((x) => x.severity === sev);
  const chips: { key: "all" | Severity; label: string; n: number }[] = [
    { key: "all", label: "All", n: items.length },
    { key: "urgent", label: "Urgent", n: count("urgent") },
    { key: "action", label: "Action", n: count("action") },
    { key: "info", label: "Info", n: count("info") },
  ];

  const header = (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-ember-100 text-ember-600"><Sparkles size={20} /></span>
        <div>
          <h1 className="font-display text-xl font-bold" style={{ color: "var(--color-ink-900)" }}>Suggestions</h1>
          <p className="max-w-2xl text-sm text-ink-500">Rule-based prompts from verified results. They never change a score, rating or PIP; people decide.</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <div role="group" aria-label="Show" className="inline-flex rounded-full border border-mist-200 bg-surface p-0.5">
          {(["open", "all"] as const).map((f) => (
            <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${ring} ${filter === f ? "bg-navy-800 text-white" : "text-ink-700 hover:bg-mist-50"}`}>
              {f === "open" ? "Open" : "All"}
            </button>
          ))}
        </div>
        {canGenerate && (
          <button onClick={generate} disabled={running} className={`${btnSecondary} inline-flex items-center gap-1.5`}>
            {running ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <Sparkles size={13} aria-hidden="true" />} {running ? "Running checks…" : "Run checks now"}
          </button>
        )}
      </div>
    </div>
  );

  if (!loaded) {
    return (
      <div className="space-y-3">
        <style>{MOTION_CSS}</style>
        {header}
        <SkeletonList />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <style>{MOTION_CSS}</style>
      {header}

      {message && (
        <p role="status" className="sg-reveal flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          <span className="flex items-center gap-2"><CheckCircle2 size={16} aria-hidden="true" />{message}</span>
          <button type="button" onClick={() => setMessage(null)} aria-label="Dismiss message" className={`rounded-full p-1 hover:bg-emerald-100 ${ring}`}><X size={14} aria-hidden="true" /></button>
        </p>
      )}
      {error && <p role="alert" className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700"><AlertCircle size={16} aria-hidden="true" />{error}</p>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Filter by priority" className="flex flex-wrap gap-2">
          {chips.map((c) => (
            <button key={c.key} type="button" aria-pressed={sev === c.key} onClick={() => setSev(c.key)} className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${ring} ${sev === c.key ? "border-navy-800 bg-navy-800 text-white" : "border-mist-200 bg-surface text-ink-700 hover:bg-mist-50"}`}>
              {c.label}
              <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${sev === c.key ? "bg-white/20" : "bg-mist-100"}`}>{c.n}</span>
            </button>
          ))}
        </div>
        <p className="text-xs text-ink-500" aria-live="polite">{loading ? "Updating…" : `Showing ${shown.length} of ${items.length}`}</p>
      </div>
      <div aria-hidden="true" className={`relative h-0.5 overflow-hidden rounded-full bg-mist-100 transition-opacity ${loading ? "opacity-100" : "opacity-0"}`}>
        <span className="sg-sweep absolute inset-y-0 left-0 w-1/3 rounded-full bg-ember-500" />
      </div>

      {!loading && !error && items.length === 0 && (
        <div className="sg-rise flex flex-col items-center rounded-2xl border border-dashed border-mist-200 bg-surface px-6 py-12 text-center">
          <span aria-hidden="true" className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600"><CheckCircle2 size={24} /></span>
          <p className="font-semibold text-ink-900">Nothing needs attention right now.</p>
          <p className="mt-1 max-w-sm text-sm text-ink-500">New prompts appear here when verified results cross a threshold.</p>
        </div>
      )}
      {!loading && !error && items.length > 0 && shown.length === 0 && (
        <div className="sg-rise rounded-2xl border border-dashed border-mist-200 bg-surface px-6 py-10 text-center">
          <p className="font-semibold text-ink-900">No {sev} suggestions in this view.</p>
          <button type="button" onClick={() => setSev("all")} className={`${btnSecondary} mt-3`}>Show all priorities</button>
        </div>
      )}

      <ul className="space-y-4">
        {shown.map((r, i) => (
          <Card key={r.id} r={r} canManage={canGenerate} reload={load} index={i} />
        ))}
      </ul>
    </div>
  );
}