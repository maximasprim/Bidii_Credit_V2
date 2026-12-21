import { useEffect, useRef, useState } from "react";
import { getMyReport, type PersonReport } from "../../../lib/performanceApi";
import PeriodSelector from "./PeriodSelector";
import PersonView from "./PersonView";

/** The score, KPI breakdown and trend on My Performance, with its own period control. */
export type ExternalScore = { data: PersonReport | null; loading: boolean; error: string | null };

/**
 * `external` lets the page own the period: it fetches the report and hands it in, and this section then draws it without its
 * own selector or request. Without it the section works exactly as before.
 */
export default function MyScoreSection({ initial, external }: { initial?: PersonReport | null; external?: ExternalScore } = {}) {
  const [ownPeriod, setPeriod] = useState("ytd");
  const period = ownPeriod;
  const [ownData, setData] = useState<PersonReport | null>(initial ?? null);
  const [ownError, setError] = useState<string | null>(null);
  const [ownLoading, setLoading] = useState(!initial);
  const hasExternal = external !== undefined;
  const data = external ? external.data : ownData;
  const error = external ? external.error : ownError;
  const loading = external ? external.loading : ownLoading;
  const seededFor = useRef<string | null>(initial ? "ytd" : null);

  useEffect(() => {
    if (hasExternal) return; // the page is supplying the report
    if (seededFor.current === period) return; // the page already loaded this period
    seededFor.current = null;
    let cancelled = false;
    setLoading(true);
    setError(null);
    getMyReport(period)
      .then((d) => !cancelled && setData(d))
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : "Couldn't load your score."))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [period, hasExternal]);

  return (
    <section aria-labelledby="my-score-h" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="my-score-h" className="font-display text-base font-bold" style={{ color: "var(--color-ink-900)" }}>
          My score
        </h2>
        {external ? (data && <p className="text-xs font-semibold text-ink-500">Showing {data.period.label}</p>) : <PeriodSelector id="my-period" value={period} onChange={setPeriod} />}
      </div>
      {loading && <p role="status" className="text-sm text-ink-500">Loading…</p>}
      {error && !loading && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-600">{error}</p>}
      {data && !loading && <PersonView r={data} />}
    </section>
  );
}
