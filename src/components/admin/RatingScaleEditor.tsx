import { useEffect, useState } from "react";
import { AlertCircle, Check } from "lucide-react";
import {
  createRatingScale,
  getRatingScales,
  previewRatingScale,
  type CategoryBand,
  type RatingBand,
  type RatingScale,
  type ScalePreview,
} from "../../lib/performanceApi";
import { CategoryLegend } from "./CategoryBadge";

const input = "rounded-lg border border-mist-200 bg-surface px-3 py-2 text-sm text-ink-700 focus:outline-none";
const card = "rounded-2xl border border-mist-200 bg-surface p-5";
const heading = { color: "var(--color-ink-900)" } as const;

type Draft = {
  effectiveFrom: string;
  categories: CategoryBand[];
  bands: RatingBand[];
  pi: Record<string, number>;
  note: string;
};

/** Blocking rules (errors) and a soft hint (notes) so the three sets of numbers never contradict each other. */
function checkScale(d: Draft): { errors: string[]; notes: string[] } {
  const errors: string[] = [];
  const notes: string[] = [];
  const b = d.bands;
  for (let i = 0; i < b.length - 1; i++) {
    if (!(b[i].min_pct > b[i + 1].min_pct)) {
      errors.push(`${b[i].label} must start higher than ${b[i + 1].label} (${b[i].min_pct}% is not above ${b[i + 1].min_pct}%).`);
    }
  }
  b.forEach((x, i) => {
    const pts = d.pi[String(x.rating)];
    if (!Number.isFinite(pts) || pts < 0 || pts > 300) {
      errors.push(`${x.label}: points must be between 0 and 300.`);
      return;
    }
    if (pts < x.min_pct) errors.push(`${x.label}: ${pts} points is below where the level starts (${x.min_pct}%).`);
    if (i > 0 && pts >= b[i - 1].min_pct) errors.push(`${x.label}: ${pts} points reaches into ${b[i - 1].label} (starts at ${b[i - 1].min_pct}%). Use a lower number.`);
  });
  const c = d.categories;
  for (let i = 0; i < c.length - 1; i++) {
    if (!(c[i].min_score > c[i + 1].min_score)) {
      errors.push(`${c[i].label} must start higher than ${c[i + 1].label}.`);
    }
  }
  if (errors.length === 0) {
    const starts = new Set(b.map((x) => x.min_pct));
    const off = c.slice(0, 3).filter((x) => !starts.has(x.min_score));
    if (off.length > 0) {
      notes.push(
        `${off.map((x) => `${x.label} starts at ${x.min_score}%`).join(", ")}, which falls in the middle of a rating level. This is allowed, but a person's category and rating can then change at different percentages.`,
      );
    }
  }
  return { errors, notes };
}

const num = (v: string) => (v === "" ? 0 : Number(v));

function nextMonthStart(): string {
  const d = new Date();
  d.setMonth(d.getMonth() + 1, 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Effective-dated category thresholds. Past scales are never edited: a change is saved as a
 * NEW scale with a later start date, so reports for closed periods never change silently.
 */
function draftFrom(items: RatingScale[]): Draft | null {
  const current = items.find((s) => s.is_current) ?? items[0];
  if (!current) return null;
  return { effectiveFrom: nextMonthStart(), categories: current.categories, bands: current.rating_bands, pi: current.rating_to_pi, note: "" };
}

/** `initial`: the scales the page already fetched alongside its other data, so this card shows at once with everything else. */
export default function RatingScaleEditor({ initial }: { initial?: RatingScale[] | null } = {}) {
  const [scales, setScales] = useState<RatingScale[]>(initial ?? []);
  const [draft, setDraft] = useState<Draft | null>(() => (initial ? draftFrom(initial) : null));
  const [tick, setTick] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [sample, setSample] = useState("");
  const [preview, setPreview] = useState<ScalePreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [tryPct, setTryPct] = useState("95");

  useEffect(() => {
    if (tick === 0 && initial && initial.length > 0) return; // already supplied by the page
    let cancelled = false;
    getRatingScales()
      .then((res) => {
        if (cancelled) return;
        setScales(res.items);
        const current = res.items.find((s) => s.is_current) ?? res.items[0];
        setDraft((prev) =>
          prev ?? {
            effectiveFrom: nextMonthStart(),
            categories: current.categories,
            bands: current.rating_bands,
            pi: current.rating_to_pi,
            note: "",
          },
        );
        setError(null);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Couldn't load rating scales.");
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `initial` only seeds the first load
  }, [tick]);

  if (error)
    return (
      <div className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-600">
        <AlertCircle size={16} /> {error}
      </div>
    );
  if (!draft) return <p className="text-sm text-ink-500">Loading rating scales…</p>;

  const current = scales.find((s) => s.is_current) ?? scales[0];
  const label = (key: string) => current.categories.find((c) => c.key === key)?.label ?? key;

  const check = checkScale(draft);

  const tryNum = tryPct.trim() === "" ? NaN : Number(tryPct);
  const example = (() => {
    if (!Number.isFinite(tryNum)) return null;
    const band = draft.bands.find((x) => tryNum >= x.min_pct) ?? draft.bands[draft.bands.length - 1];
    const cat = draft.categories.find((x) => tryNum >= x.min_score) ?? draft.categories[draft.categories.length - 1];
    return { rating: band.rating, level: band.label, points: draft.pi[String(band.rating)] ?? 0, category: cat.label };
  })();

  /** Snap Above / Meeting / Approaching to where rating 5 / 3 / 2 start. */
  function alignCategories() {
    if (!draft) return;
    const start = (r: number) => draft.bands.find((x) => x.rating === r)?.min_pct;
    const targets = [start(5), start(3), start(2)];
    setDraft({
      ...draft,
      categories: draft.categories.map((x, i) => (i < 3 && targets[i] !== undefined ? { ...x, min_score: targets[i] as number } : x)),
    });
  }

  async function runPreview() {
    if (!draft) return;
    const scores = sample
      .split(/[\s,;]+/)
      .filter(Boolean)
      .map(Number)
      .filter((n) => Number.isFinite(n));
    setBusy(true);
    setMsg(null);
    try {
      setPreview(await previewRatingScale(draft.categories, scores));
    } catch (e) {
      setPreview(null);
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Couldn't preview." });
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!draft) return;
    setBusy(true);
    setMsg(null);
    try {
      await createRatingScale({
        effective_from: draft.effectiveFrom,
        categories: draft.categories,
        rating_bands: draft.bands,
        rating_to_pi: draft.pi,
        note: draft.note.trim() || null,
      });
      setMsg({ ok: true, text: "New scale saved. It applies to periods ending on or after its start date; earlier periods keep the scale they had." });
      setDraft(null);
      setPreview(null);
      setTick((t) => t + 1);
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Couldn't save." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <section className={card}>
        <h2 className="mb-1 font-display text-sm font-bold" style={heading}>Rating scales (history)</h2>
        <p className="mb-4 text-xs text-ink-500">
          Each period is categorised with the scale in force on its last day. Past scales are never edited.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Rating scales by start date</caption>
            <thead>
              <tr className="text-xs text-ink-500">
                <th scope="col" className="py-2 pr-3">Starts</th>
                <th scope="col" className="py-2 pr-3">Category minimums (Above / Meeting / Approaching)</th>
                <th scope="col" className="py-2 pr-3">Note</th>
                <th scope="col" className="py-2 pr-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {scales.map((s) => (
                <tr key={s.id} className="border-t border-mist-200 text-ink-700">
                  <td className="py-2 pr-3">{s.effective_from}</td>
                  <td className="py-2 pr-3">{s.categories.slice(0, 3).map((c) => c.min_score).join(" / ")}</td>
                  <td className="py-2 pr-3">{s.note ?? "-"}</td>
                  <td className="py-2 pr-3">{s.is_current ? "In force" : new Date(s.effective_from) > new Date() ? "Scheduled" : "Superseded"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4"><CategoryLegend categories={current.categories} /></div>
      </section>

      <section className={card}>
        <h2 className="mb-1 font-display text-sm font-bold" style={heading}>Create a new scale</h2>
        <p className="mb-4 text-xs text-ink-500">
          Fill in one table. Each row is a level: the achievement % where it starts, and the points it counts as. The checks below keep the numbers consistent, so they can't contradict each other.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs text-ink-500">
            Takes effect on
            <input type="date" className={`${input} mt-1 w-full`} value={draft.effectiveFrom} onChange={(e) => setDraft({ ...draft, effectiveFrom: e.target.value })} />
          </label>
          <label className="text-xs text-ink-500">
            Note (why)
            <input className={`${input} mt-1 w-full`} maxLength={300} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} />
          </label>
        </div>

        <h3 className="mb-2 mt-5 text-xs font-bold text-ink-700">1. Levels, ratings and points</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Rating levels with their starting percentage and points</caption>
            <thead>
              <tr className="text-xs text-ink-500">
                <th scope="col" className="py-2 pr-3">Rating</th>
                <th scope="col" className="py-2 pr-3">Level</th>
                <th scope="col" className="py-2 pr-3">Starts at (% of target)</th>
                <th scope="col" className="py-2 pr-3">Covers</th>
                <th scope="col" className="py-2 pr-3">Counts as (points)</th>
              </tr>
            </thead>
            <tbody>
              {draft.bands.map((b, i) => {
                const last = i === draft.bands.length - 1;
                const upper = i === 0 ? null : draft.bands[i - 1].min_pct;
                return (
                  <tr key={b.rating} className="border-t border-mist-200 text-ink-700">
                    <td className="py-2 pr-3 font-semibold">{b.rating}</td>
                    <td className="py-2 pr-3">{b.label}</td>
                    <td className="py-2 pr-3">
                      <input
                        type="number"
                        aria-label={`${b.label}: starts at percent`}
                        className={`${input} w-28`}
                        value={b.min_pct}
                        disabled={last}
                        onChange={(e) => setDraft({ ...draft, bands: draft.bands.map((x, j) => (j === i ? { ...x, min_pct: num(e.target.value) } : x)) })}
                      />
                    </td>
                    <td className="py-2 pr-3 text-ink-500">{upper === null ? `${b.min_pct}% and above` : `${b.min_pct}% to under ${upper}%`}</td>
                    <td className="py-2 pr-3">
                      <input
                        type="number"
                        aria-label={`${b.label}: counts as points`}
                        className={`${input} w-28`}
                        value={draft.pi[String(b.rating)] ?? 0}
                        onChange={(e) => setDraft({ ...draft, pi: { ...draft.pi, [String(b.rating)]: num(e.target.value) } })}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-ink-500">
          Someone who reaches a level's starting % gets that rating, and the rating counts as the points shown. The lowest level always starts at 0%.
        </p>

        <h3 className="mb-2 mt-5 text-xs font-bold text-ink-700">2. Categories (the colour tags)</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {draft.categories.map((c, i) => (
            <label key={c.key} className="text-xs text-ink-500">
              {c.label}: starts at (%)
              <input
                type="number"
                className={`${input} mt-1 w-full`}
                value={c.min_score}
                disabled={i === draft.categories.length - 1}
                onChange={(e) => setDraft({ ...draft, categories: draft.categories.map((x, j) => (j === i ? { ...x, min_score: num(e.target.value) } : x)) })}
              />
            </label>
          ))}
        </div>

        <div className="mt-4 rounded-xl border border-mist-200 p-3 text-xs" aria-live="polite">
          {check.errors.length > 0 ? (
            <ul className="space-y-1 text-red-600">
              {check.errors.map((m) => (
                <li key={m} className="flex gap-1.5"><AlertCircle size={14} className="mt-0.5 shrink-0" /> {m}</li>
              ))}
            </ul>
          ) : (
            <p className="flex items-center gap-1.5 text-green-700"><Check size={14} /> All numbers are consistent.</p>
          )}
          {check.notes.length > 0 && (
            <div className="mt-2 text-ink-500">
              {check.notes.map((m) => (
                <p key={m}>{m}</p>
              ))}
              <button type="button" onClick={alignCategories} disabled={check.errors.length > 0} className="mt-2 rounded-lg border border-mist-200 px-3 py-1.5 text-xs font-semibold text-ink-700 disabled:opacity-50">
                Align categories to ratings
              </button>
            </div>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-ink-500">
          <label htmlFor="try-pct">Try it: someone achieves</label>
          <input id="try-pct" type="number" className={`${input} w-24`} value={tryPct} onChange={(e) => setTryPct(e.target.value)} />
          <span>%</span>
          {example && check.errors.length === 0 && (
            <span className="text-ink-700">
              {"->"} rating {example.rating} ({example.level}), counts as {example.points} points, category: {example.category}
            </span>
          )}
        </div>

        <h3 className="mb-2 mt-5 text-xs font-bold text-ink-700">Preview before saving</h3>
        <p className="mb-2 text-xs text-ink-500">
          Paste sample scores (for example last quarter's) to see how these thresholds would re-categorise them. Last-quarter scores will be filled in automatically once dashboards are live.
        </p>
        <div className="flex flex-wrap gap-2">
          <input className={`${input} min-w-0 flex-1`} placeholder="e.g. 125, 108, 92, 74, 55" value={sample} onChange={(e) => setSample(e.target.value)} aria-label="Sample scores" />
          <button type="button" onClick={() => void runPreview()} disabled={busy || sample.trim() === ""} className="rounded-lg border border-mist-200 px-3 py-2 text-sm font-semibold text-ink-700 disabled:opacity-50">
            Preview
          </button>
        </div>
        {preview && (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Staff per category before and after the change</caption>
              <thead>
                <tr className="text-xs text-ink-500">
                  <th scope="col" className="py-1.5 pr-3">Category</th>
                  <th scope="col" className="py-1.5 pr-3">Now</th>
                  <th scope="col" className="py-1.5 pr-3">With change</th>
                </tr>
              </thead>
              <tbody>
                {(Object.keys(preview.before) as (keyof ScalePreview["before"])[]).map((k) => (
                  <tr key={k} className="border-t border-mist-200 text-ink-700">
                    <td className="py-1.5 pr-3">{label(k)}</td>
                    <td className="py-1.5 pr-3">{preview.before[k]}</td>
                    <td className="py-1.5 pr-3">{preview.after[k]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-ink-500">{preview.moved} of {preview.total} would change category.</p>
          </div>
        )}

        <div className="mt-5 flex items-center gap-3">
          <button type="button" onClick={() => void save()} disabled={busy || check.errors.length > 0} className="rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" style={{ background: "var(--color-ink-900)" }}>
            Save new scale
          </button>
          {msg && (
            <span className={`flex items-center gap-1.5 text-xs ${msg.ok ? "text-green-700" : "text-red-600"}`}>
              {msg.ok ? <Check size={14} /> : <AlertCircle size={14} />} {msg.text}
            </span>
          )}
        </div>
      </section>
    </div>
  );
}