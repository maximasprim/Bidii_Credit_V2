import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, Download, FileText, Minus, RefreshCw } from "lucide-react";
import { downloadPack, packGenerate, packList, packPreview, type BoardPackData, type BoardPackRow } from "../../lib/performanceApi";
import { readReport, reportKey, writeReport } from "../../lib/reportCache";
import { usePageMeta } from "../../lib/usePageMeta";
import { usePerformanceCapabilities } from "../../lib/usePerformanceCapabilities";

const btn = "inline-flex items-center gap-1.5 rounded-full border border-mist-200 bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink-700 transition hover:bg-mist-50 disabled:opacity-50";
const btnPrimary = "inline-flex items-center gap-1.5 rounded-full bg-navy-800 px-4 py-2 text-xs font-semibold text-white transition hover:bg-navy-700 disabled:opacity-50";
const card = "rounded-2xl border border-mist-200 bg-surface p-5";
const pct = (v: number | null | undefined, d = 1) => (v == null ? "n/a" : `${v.toFixed(d)}%`);
const num = (v: number | null | undefined) => (v == null ? "-" : Math.round(v).toLocaleString("en-KE"));
const clamp = (v: number | null | undefined) => Math.max(0, Math.min(100, v ?? 0));
const msg = (e: unknown) => (e instanceof Error ? e.message : "That didn't work.");
const SLICES = ["#1B4A79", "#6F9BC4", "#F79A4C", "#DB6A0E", "#647084", "#0B2A4A"]; // good to poor: dark blue, light blue, light orange, dark orange

type Bundle = { pack: BoardPackData; rows: BoardPackRow[] };

/** Everything the page shows comes from these two calls, fetched together so the page appears in one go. */
const loadBundle = (month: string | undefined): Promise<Bundle> => Promise.all([packPreview(month), packList()]).then(([pack, rows]) => ({ pack, rows }));

function Bar({ value, label, tone = "navy" }: { value: number | null | undefined; label: string; tone?: "navy" | "ember" }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value == null ? undefined : Math.round(clamp(value))} className="h-2 w-full overflow-hidden rounded-full bg-mist-100">
      <div className={`h-full rounded-full ${tone === "ember" ? "bg-ember-500" : "bg-navy-700"}`} style={{ width: `${clamp(value)}%` }} />
    </div>
  );
}

function Tile({ title, value, sub, children }: { title: string; value: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className={`${card} flex flex-col gap-2`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">{title}</p>
      <p className="text-3xl font-bold tabular-nums text-ink-900">{value}</p>
      {children}
      {sub && <p className="text-xs text-ink-500">{sub}</p>}
    </div>
  );
}

function Delta({ now, before }: { now: number | null; before: number | null }) {
  if (now == null || before == null) return <span>No previous month to compare</span>;
  const d = Math.round((now - before) * 10) / 10;
  if (d === 0) return <span className="inline-flex items-center gap-1"><Minus size={12} aria-hidden="true" /> No change vs last month</span>;
  const up = d > 0;
  return (
    <span className={`inline-flex items-center gap-1 font-semibold ${up ? "text-emerald-700" : "text-red-700"}`}>
      {up ? <ArrowUpRight size={13} aria-hidden="true" /> : <ArrowDownRight size={13} aria-hidden="true" />}
      {Math.abs(d).toFixed(1)} pts vs last month
    </span>
  );
}

function Skeleton() {
  const block = "animate-pulse rounded-2xl border border-mist-200 bg-surface";
  return (
    <div aria-hidden="true" className="space-y-3">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className={`${block} h-36`} />)}</div>
      <div className="grid grid-cols-1 gap-2 lg:grid-cols-2"><div className={`${block} h-64`} /><div className={`${block} h-64`} /></div>
      <div className="grid grid-cols-1 gap-2 lg:grid-cols-2"><div className={`${block} h-44`} /><div className={`${block} h-44`} /></div>
    </div>
  );
}

function Branches({ title, hint, rows, tone }: { title: string; hint: string; rows: BoardPackData["top_branches"]; tone: "navy" | "ember" }) {
  return (
    <section className={card} aria-label={title}>
      <h3 className="font-semibold text-ink-900">{title}</h3>
      <p className="mb-3 text-xs text-ink-500">{hint}</p>
      {rows.length === 0 ? <p className="text-sm text-ink-500">Not enough branches with results to rank yet.</p> : (
        <ol className="space-y-3">
          {rows.map((b, i) => (
            <li key={`${b.name}-${i}`}>
              <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                <span className="font-medium text-ink-900">{b.name}{b.small_unit && <span className="ml-2 rounded-full border border-mist-200 px-1.5 text-[11px] font-normal text-ink-500" title="Fewer people than the small-unit threshold: read this ranking with care.">small team</span>}</span>
                <span className="tabular-nums font-semibold text-ink-900">{pct(b.achievement_pct)} <span className="font-normal text-ink-500">· {b.people} people</span></span>
              </div>
              <Bar value={b.achievement_pct} label={`${b.name} achievement`} tone={tone} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export default function AdminPerformancePack() {
  usePageMeta("Board pack");
  const { can } = usePerformanceCapabilities();
  const canGenerate = can("packs.generate");
  const [month, setMonth] = useState("");
  const [data, setData] = useState<BoardPackData | null>(null);
  const [rows, setRows] = useState<BoardPackRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const tick = useRef(0);

  const load = useCallback((m: string, force = false) => {
    const mine = ++tick.current;
    const key = reportKey(() => loadBundle(m || undefined), [m]);
    const seen = force ? null : readReport<Bundle>(key); // what we already had: shown at once, then refreshed
    if (seen) { setData(seen.pack); setRows(seen.rows); setLoading(false); setRefreshing(true); } else { setLoading(true); }
    setErr(null);
    loadBundle(m || undefined)
      .then((b) => { if (mine !== tick.current) return; writeReport(key, b); setData(b.pack); setRows(b.rows); })
      .catch((e) => { if (mine !== tick.current || seen) return; setData(null); setErr(msg(e)); })
      .finally(() => { if (mine === tick.current) { setLoading(false); setRefreshing(false); } });
  }, []);
  // Loading on month change is the point of this effect: it shows the cached copy at once, then refreshes it.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(month); }, [load, month]);

  const generate = async () => {
    setBusy(true); setErr(null); setNote(null);
    try {
      const r = await packGenerate(month || undefined);
      setNote(`The ${r.label} pack is ready to download below.`);
      load(month, true);
    } catch (e) { setErr(msg(e)); } finally { setBusy(false); }
  };

  const noResults = data != null && data.month_result.achievement_pct == null && (data.completeness.pct ?? 0) === 0;
  const unassigned = data != null && data.regions.length > 0 && data.regions.every((r) => r.name === "Not in a region");
  const catTotal = data ? data.categories.reduce((s, c) => s + c.count, 0) : 0;
  const a = data?.appraisals;

  return (
    <div className="mx-auto max-w-8xl space-y-3">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-ink-900">Monthly board pack</h1>
          <p className="text-sm text-ink-700">One page for the board or CEO: company, region and branch figures only. No individual is named.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-sm text-ink-700">Month
            <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="ml-2 rounded-lg border border-mist-200 bg-surface px-2 py-1.5 text-sm" />
          </label>
          <button className={btn} onClick={() => load(month, true)} disabled={loading || refreshing} aria-label="Refresh figures"><RefreshCw size={13} className={refreshing ? "animate-spin" : ""} aria-hidden="true" /> Refresh</button>
          {canGenerate && <button className={btnPrimary} disabled={busy} onClick={generate}><FileText size={13} aria-hidden="true" /> {busy ? "Generating…" : "Generate PDF"}</button>}
        </div>
      </header>
      <p className="-mt-3 text-xs text-ink-500">Left empty, the month is the last complete one. A pack is also built automatically at the start of each month.</p>

      {err && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{err}</p>}
      {note && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{note}</p>}

      {loading && !data ? <Skeleton /> : data && (
        <>
          <div className="flex flex-wrap items-baseline gap-x-3">
            <h2 className="text-2xl font-bold text-ink-900">{data.label}</h2>
            <p className="text-sm text-ink-500">{data.headline} · {data.month_result.scored_people} of {data.headcount} people scored</p>
          </div>

          {noResults && (
            <p role="status" className="rounded-xl border border-ember-100 bg-ember-100/60 p-3 text-sm text-ink-900">
              No verified results for {data.label} yet, so achievement shows n/a. Figures fill in as results are entered and verified.
            </p>
          )}

          <section aria-label="Headline figures" className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <Tile title="Achievement" value={pct(data.month_result.achievement_pct)} sub={<Delta now={data.month_result.achievement_pct} before={data.previous_month_pct} />}>
              <Bar value={data.month_result.achievement_pct} label="Month achievement" />
            </Tile>
            <Tile title="Year to date" value={pct(data.ytd.achievement_pct)} sub={`${num(data.ytd.actual)} of ${num(data.ytd.target)}`}>
              <Bar value={data.ytd.achievement_pct} label="Year to date achievement" />
            </Tile>
            <Tile title="Year-end projection" value={data.year_end.available ? pct(data.year_end.projected_pct) : "n/a"} sub={data.year_end.available ? "Of annual target (indicative)" : "Needs 3 or more scored months"}>
              <Bar value={data.year_end.available ? data.year_end.projected_pct : null} label="Year-end projection" />
            </Tile>
            <Tile title="Results reported" value={pct(data.completeness.pct)} sub={`${data.completeness.reported} of ${data.completeness.expected} staff`}>
              <Bar value={data.completeness.pct} label="Results reported" />
            </Tile>
          </section>

          <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
            <section className={card} aria-label="Regions">
              <h3 className="font-semibold text-ink-900">Regions</h3>
              <p className="mb-3 text-xs text-ink-500">Achievement by region, with the people it covers.</p>
              {unassigned && <p className="mb-3 rounded-lg bg-mist-100 p-2 text-xs text-ink-700">Staff aren't assigned to a region for {data.label}, so everyone sits in one group. Assign regions under Operations to split this out.</p>}
              {data.regions.length === 0 ? <p className="text-sm text-ink-500">No regional figures for this month.</p> : (
                <ul className="space-y-4">
                  {data.regions.map((r) => (
                    <li key={r.name}>
                      <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                        <span className="font-medium text-ink-900">{r.name}</span>
                        <span className="tabular-nums font-semibold text-ink-900">{pct(r.achievement_pct)} <span className="font-normal text-ink-500">· {r.people} people</span></span>
                      </div>
                      <Bar value={r.achievement_pct} label={`${r.name} achievement`} />
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className={card} aria-label="Where people landed">
              <h3 className="font-semibold text-ink-900">Where people landed</h3>
              <p className="mb-3 text-xs text-ink-500">Share of scored people in each performance category.</p>
              {catTotal === 0 ? <p className="text-sm text-ink-500">Nobody has been scored for this month yet.</p> : (
                <>
                  <div className="flex h-3 w-full overflow-hidden rounded-full bg-mist-100" role="img" aria-label="Category split">
                    {data.categories.map((c, i) => c.count > 0 && <div key={c.key} style={{ width: `${(100 * c.count) / catTotal}%`, background: SLICES[i % SLICES.length] }} title={`${c.label}: ${c.count}`} />)}
                  </div>
                  <ul className="mt-4 space-y-2 text-sm">
                    {data.categories.map((c, i) => (
                      <li key={c.key} className="flex items-center justify-between gap-3">
                        <span className="flex items-center gap-2 text-ink-900"><span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: SLICES[i % SLICES.length] }} />{c.label}</span>
                        <span className="tabular-nums text-ink-700"><b className="text-ink-900">{c.count}</b> · {c.share_pct == null ? "-" : `${c.share_pct}%`}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          </div>

          <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
            <Branches title="Branches: strongest" hint="Highest achievement this month." rows={data.top_branches} tone="navy" />
            <Branches title="Branches: needing support" hint="Lowest achievement this month." rows={data.bottom_branches} tone="ember" />
          </div>

          <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
            <section className={card} aria-label="Appraisals">
              <h3 className="font-semibold text-ink-900">Appraisals · {a?.quarter}</h3>
              <p className="mb-3 text-xs text-ink-500">Counts only. No appraisal content appears here.</p>
              <div className="grid grid-cols-3 gap-3 text-center">
                {([["Finalised", a?.finalised], ["In review", a?.in_review], ["Draft", a?.draft]] as const).map(([l, v]) => (
                  <div key={l} className="rounded-xl bg-mist-50 p-3"><p className="text-2xl font-bold tabular-nums text-ink-900">{v ?? 0}</p><p className="text-xs text-ink-500">{l}</p></div>
                ))}
              </div>
            </section>
            <section className={card} aria-label="Targets">
              <h3 className="font-semibold text-ink-900">Target allocation</h3>
              {data.cascade ? (
                <>
                  <p className="mb-3 text-xs text-ink-500">{data.cascade.kpi}: company target given to regions.</p>
                  <div className="mb-1 flex justify-between text-sm"><span className="text-ink-700">Allocated {num(data.cascade.allocated_to_regions)} of {num(data.cascade.company_target)}</span>
                    <span className="font-semibold tabular-nums text-ink-900">{pct(data.cascade.company_target ? (100 * data.cascade.allocated_to_regions) / data.cascade.company_target : null, 0)}</span></div>
                  <Bar value={data.cascade.company_target ? (100 * data.cascade.allocated_to_regions) / data.cascade.company_target : null} label="Target allocated to regions" tone={data.cascade.gap < 0 ? "ember" : "navy"} />
                  <p className="mt-2 text-xs text-ink-500">{Math.abs(data.cascade.gap) < 1 ? "Fully allocated." : data.cascade.gap > 0 ? `${num(data.cascade.gap)} still to allocate.` : `Over-allocated by ${num(Math.abs(data.cascade.gap))}.`}</p>
                </>
              ) : <p className="mt-3 text-sm text-ink-500">No company target has been set for this month yet. Set one on the Goal cascading tab.</p>}
            </section>
          </div>
        </>
      )}

      <section className={card} aria-label="Generated packs">
        <h3 className="mb-3 font-semibold text-ink-900">Generated packs</h3>
        {loading && !data ? <div aria-hidden="true" className="h-10 animate-pulse rounded-lg bg-mist-100" /> : rows.length === 0 ? <p className="text-sm text-ink-500">None yet.</p> : (
          <ul className="divide-y divide-mist-100 text-sm">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span className="text-ink-900"><b>{r.label}</b> <span className="text-ink-500">· {pct(r.summary.achievement_pct)} achievement · by {r.generated_by}</span></span>
                <button className={btn} onClick={() => downloadPack(r.id, r.month).catch((e) => setErr(msg(e)))}><Download size={13} aria-hidden="true" /> Download PDF</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}