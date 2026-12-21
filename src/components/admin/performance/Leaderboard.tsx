import { useEffect, useState } from "react";
import { Trophy } from "lucide-react";
import { adminGet } from "../../../lib/adminApi";
import type { CategoryBand, CategoryKey } from "../../../lib/performanceApi";
import CategoryBadge from "../CategoryBadge";
import PeriodSelector from "./PeriodSelector";

type Row = {
  rank: number;
  name: string;
  role_name: string | null;
  unit_name: string | null;
  score: number;
  category: { key: CategoryKey; label: string };
  achievement_pct: number | null;
  is_me: boolean;
};
type Option = { id: string; name: string };
type LevelKey = "team" | "branch" | "region" | "organisation";
type Level = { key: LevelKey; label: string; available: boolean; people: number };
const IN_LEVEL: Record<LevelKey, string> = { team: "your team", branch: "your branch", region: "your region", organisation: "the whole organisation" };
type Board =
  | { enabled: false }
  | {
      enabled: true;
      period: { key: string; label: string };
      scale: { categories: CategoryBand[] };
      filters: { level: LevelKey; role_id: string; unit_id: string | null; region_id: string | null; category: string | null };
      levels: Level[];
      unavailable: boolean;
      options: { roles: Option[]; units: Option[]; regions: Option[] };
      total: number;
      matching?: number;
      items: Row[];
      me: { rank: number; of: number; score: number; category: { key: CategoryKey; label: string } } | null;
      too_small: boolean;
      limit: number;
    };

const field = "h-9 min-w-0 rounded-lg border border-mist-200 bg-surface px-2.5 text-sm text-ink-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-ink-900/20";
const MEDAL = ["#F59E0B", "#9CA3AF", "#B45309"]; // 1st, 2nd, 3rd place

/**
 * Staff leaderboard on My Performance. The server decides who may see it: it answers `enabled: false` (and this section draws
 * nothing) unless the "let staff see how they rank" setting is on. Everything shown here comes from that one response.
 */
export default function Leaderboard({ period: fixedPeriod }: { period?: string } = {}) {
  const [ownPeriod, setPeriod] = useState("ytd");
  const period = fixedPeriod ?? ownPeriod; // On My Performance the page's period control decides; used on its own, the section keeps its own control.
  const [level, setLevel] = useState<LevelKey | undefined>(undefined); // undefined = the server picks the narrowest level with enough people
  const [role, setRole] = useState<string | undefined>(undefined); // undefined = the server's default (my own job role)
  const [unit, setUnit] = useState("");
  const [region, setRegion] = useState("");
  const [category, setCategory] = useState("");
  // The request is described by one string; "loading" simply means the answer on screen is for an older one (so no setState in the effect body).
  const params = new URLSearchParams({ period });
  if (level !== undefined) params.set("level", level);
  if (role !== undefined) params.set("role_id", role);
  if (unit) params.set("unit_id", unit);
  if (region) params.set("region_id", region);
  if (category) params.set("category", category);
  const requestKey = params.toString();
  const [answer, setAnswer] = useState<{ key: string; data: Board | null; error: string | null } | null>(null);
  const [options, setOptions] = useState<Extract<Board, { enabled: true }>["options"] | null>(null);
  const loading = answer?.key !== requestKey;
  const data = answer?.data ?? null;
  const error = answer && answer.key === requestKey ? answer.error : null;

  useEffect(() => {
    let cancelled = false;
    adminGet<Board>(`/api/admin/performance/reports/leaderboard?${requestKey}`)
      .then((d) => {
        if (cancelled) return;
        setAnswer({ key: requestKey, data: d, error: null });
        if (d.enabled) {
          setOptions(d.options);
        }
      })
      .catch((e) => !cancelled && setAnswer((prev) => ({ key: requestKey, data: prev?.data ?? null, error: e instanceof Error ? e.message : "Couldn't load the leaderboard." })));
    return () => {
      cancelled = true;
    };
  }, [requestKey]);

  // Off for staff (or the person has no profile / the first call failed): show nothing at all.
  if (!data || !data.enabled) return null;
  const d = data;
  const opts = options ?? d.options;
  const anyFilter = d.filters.role_id !== "all" || unit || region || category;
  const current = level ?? d.filters.level;
  const pickLevel = (l: LevelKey) => {
    setLevel(l);
    setUnit(""); // a specific branch / region only makes sense when comparing with the whole organisation
    setRegion("");
  };
  const reset = () => {
    setRole("all");
    setUnit("");
    setRegion("");
    setCategory("");
  };

  return (
    <section aria-labelledby="leaderboard-h" className="space-y-4 rounded-2xl border border-mist-200 bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="leaderboard-h" className="flex items-center gap-2 font-display text-base font-bold" style={{ color: "var(--color-ink-900)" }}>
            <Trophy size={16} className="text-ink-400" /> Leaderboard
          </h2>
          <p className="text-xs text-ink-500">Ranked by overall score for {d.period.label}. Only verified figures count.</p>
        </div>
        {fixedPeriod === undefined && <PeriodSelector id="lb-period" value={period} onChange={setPeriod} />}
      </div>

      <div className="grid grid-cols-2 gap-2 md:flex md:flex-wrap md:items-center">
        <select aria-label="Compare with" className={`${field} font-semibold`} value={current} onChange={(e) => pickLevel(e.target.value as LevelKey)}>
          {d.levels.map((l) => (
            <option key={l.key} value={l.key} disabled={!l.available}>{l.label} ({l.people})</option>
          ))}
        </select>
        <select aria-label="Filter by job role" className={field} value={role ?? d.filters.role_id} onChange={(e) => setRole(e.target.value)}>
          <option value="all">All job roles</option>
          {opts.roles.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
        {current === "organisation" && (
          <select aria-label="Filter by branch or team" className={field} value={unit} onChange={(e) => setUnit(e.target.value)}>
            <option value="">All branches</option>
            {opts.units.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        )}
        {current === "organisation" && opts.regions.length > 0 && (
          <select aria-label="Filter by region" className={field} value={region} onChange={(e) => setRegion(e.target.value)}>
            <option value="">All regions</option>
            {opts.regions.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        )}
        <select aria-label="Filter by performance category" className={field} value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {d.scale.categories.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
        </select>
        {anyFilter && (
          <button onClick={reset} className="col-span-2 h-9 rounded-lg px-3 md:col-span-1 text-sm font-medium text-ink-500 hover:bg-mist-50 hover:text-ink-900">Clear filters</button>
        )}
      </div>

      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-600">{error}</p>}

      {d.unavailable ? (
        <p className="rounded-lg bg-mist-50 p-4 text-sm text-ink-600">This comparison isn't available for you, because there is no line manager, branch or region on your profile for it.</p>
      ) : d.too_small ? (
        <p className="rounded-lg bg-mist-50 p-4 text-sm text-ink-600">
          Not enough people in {IN_LEVEL[current]} to show a ranking yet (it needs at least 4). Compare with a wider level, or try <button className="font-semibold underline" onClick={reset}>all job roles</button>.
        </p>
      ) : d.items.length === 0 ? (
        <p className="rounded-lg bg-mist-50 p-4 text-sm text-ink-600">{loading ? "Loading…" : "No one matches these filters for this period."}</p>
      ) : (
        <>
          {d.me && (
            <p className="rounded-lg bg-mist-50 px-4 py-2.5 text-sm text-ink-700">
              You are <span className="font-semibold">{ordinal(d.me.rank)}</span> of {d.me.of} in {IN_LEVEL[current]}, with a score of <span className="font-semibold">{d.me.score.toFixed(1)}%</span>.
            </p>
          )}
          <div className={`overflow-x-auto rounded-xl border border-mist-200 ${loading ? "opacity-60" : ""}`}>
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="bg-mist-50 text-xs text-ink-500">
                <tr>
                  <th scope="col" className="w-14 px-3 py-2 font-medium">Rank</th>
                  <th scope="col" className="px-3 py-2 font-medium">Name</th>
                  <th scope="col" className="px-3 py-2 font-medium">Job role</th>
                  <th scope="col" className="px-3 py-2 font-medium">Branch</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Score</th>
                  <th scope="col" className="px-3 py-2 font-medium">Category</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-mist-200">
                {d.items.map((r, i) => (
                  <tr key={`${r.rank}-${i}-${r.name}`} className={r.is_me ? "bg-mist-50 font-semibold" : ""}>
                    <td className="px-3 py-2.5 tabular-nums">
                      <span className="inline-flex items-center gap-1.5">
                        {r.rank <= 3 && <span className="h-2 w-2 rounded-full" style={{ backgroundColor: MEDAL[r.rank - 1] }} aria-hidden="true" />}
                        {r.rank}
                      </span>
                    </td>
                    <td className="px-3 py-2.5" style={{ color: "var(--color-ink-900)" }}>
                      {r.name}
                      {r.is_me && <span className="ml-2 rounded-full bg-ink-900 px-2 py-0.5 text-[10px] font-semibold text-white">You</span>}
                    </td>
                    <td className="px-3 py-2.5 text-ink-600">{r.role_name ?? "-"}</td>
                    <td className="px-3 py-2.5 text-ink-600">{r.unit_name ?? "-"}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{r.score.toFixed(1)}%</td>
                    <td className="px-3 py-2.5"><CategoryBadge categoryKey={r.category.key} label={r.category.label} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {d.total > d.items.length && !category && (
            <p className="text-xs text-ink-500">Showing the top {d.items.length} of {d.total}. Narrow the filters to see the rest.</p>
          )}
        </>
      )}
    </section>
  );
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}
