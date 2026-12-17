import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, X } from "lucide-react";
import {
  cascadeApply, cascadeKpis, cascadeProposal, cascadeSet, cascadeTree,
  type CascadeGap, type CascadeLevel, type CascadeProposal, type CascadeTree,
} from "../../lib/performanceApi";
import { usePageMeta } from "../../lib/usePageMeta";
import { usePerformanceCapabilities } from "../../lib/usePerformanceCapabilities";

const btn = "rounded-full border border-mist-200 bg-surface px-3 py-1.5 text-xs font-semibold text-ink-700 hover:bg-mist-50 disabled:opacity-50";
const input = "rounded-lg border border-mist-200 bg-surface px-2 py-1.5 text-sm";
const n = (v: number | null | undefined) => (v == null ? "not set" : v.toLocaleString("en-KE", { maximumFractionDigits: 0 }));
const msg = (e: unknown) => (e instanceof Error ? e.message : "That didn't work.");
const STATE: Record<string, string> = { balanced: "Balanced", unallocated: "Still to allocate", over: "Over-allocated", no_target: "No target set" };
const CHIP: Record<string, string> = {
  balanced: "border-emerald-200 bg-emerald-50 text-emerald-700",
  unallocated: "border-amber-200 bg-amber-50 text-amber-800",
  over: "border-red-200 bg-red-50 text-red-700",
  no_target: "border-mist-200 bg-mist-50 text-ink-500",
};
const BAR: Record<string, string> = { balanced: "#16a34a", unallocated: "var(--color-ember-500)", over: "#dc2626", no_target: "#cbd5e1" };
// One set of columns for the whole table, so the numbers line up from the company row down to each branch.
const COLS = "md:grid md:grid-cols-[minmax(0,2.8fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1.5fr)_auto] md:items-center md:gap-x-4";

type Boot = { kpis: { key: string; label: string }[]; kpi: string; month: string; tree: CascadeTree | null; error: string | null };

const monthStart = () => new Date().toISOString().slice(0, 8) + "01";
const shiftMonth = (month: string, by: number) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 10);
};
const monthName = (month: string) => new Date(`${month}T00:00:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" });

/** Fetches the measures and the first tree together and shows the page only when both have arrived (and the person's permissions are known). */
export default function AdminPerformanceCascade() {
  usePageMeta("Goal cascading");
  const { ready } = usePerformanceCapabilities();
  const [boot, setBoot] = useState<Boot | null>(null);
  useEffect(() => {
    let cancelled = false;
    const month = monthStart();
    (async () => {
      let result: Boot;
      try {
        const k = await cascadeKpis();
        const first = k.items[0]?.key ?? "";
        let tree: CascadeTree | null = null;
        let error: string | null = null;
        if (first) {
          try {
            tree = await cascadeTree(first, month);
          } catch (e) {
            error = msg(e);
          }
        }
        result = { kpis: k.items, kpi: first, month, tree, error };
      } catch (e) {
        result = { kpis: [], kpi: "", month, tree: null, error: msg(e) };
      }
      if (!cancelled) setBoot(result);
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  if (!boot || !ready) {
    return (
      <div className="space-y-3">
        <div>
          <h1 className="font-display text-lg font-bold" style={{ color: "var(--color-ink-900)" }}>Goal cascading</h1>
        </div>
        <p role="status" className="text-sm text-ink-500">Loading…</p>
      </div>
    );
  }
  return <CascadePage boot={boot} />;
}

function Gap({ g }: { g: CascadeGap }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold ${CHIP[g.state]}`}>{STATE[g.state]}{g.gap != null && g.state !== "balanced" ? `: ${n(Math.abs(g.gap))}` : ""}</span>;
}

/** How much of a target has been handed down to the level below (full bar = all of it). */
function Share({ target, given, state }: { target: number | null; given: number; state: string }) {
  const pct = target && target > 0 ? Math.min(100, Math.round((given / target) * 100)) : 0;
  return (
    <div className="flex items-center gap-2" title={target ? `${pct}% handed down` : "No target set"}>
      <span aria-hidden="true" className="h-1.5 w-full min-w-12 overflow-hidden rounded-full bg-mist-200/70">
        <span className="block h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, backgroundColor: BAR[state] }} />
      </span>
      <span className="w-9 shrink-0 text-right text-[11px] tabular-nums text-ink-500">{target ? `${pct}%` : "–"}</span>
    </div>
  );
}

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div className="max-h-[90vh] w-full max-w-2xl overflow-auto rounded-2xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-start justify-between gap-3">
          <h2 className="font-display text-base font-bold" style={{ color: "var(--color-ink-900)" }}>{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1 text-ink-500 hover:bg-mist-100"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

type RowProps = {
  tone: "company" | "region" | "branch";
  lead: ReactNode;
  target: number | null;
  given: number;
  givenLabel: string;
  g: CascadeGap;
  actions: ReactNode;
  below?: ReactNode;
};

/** One line of the table: a name, its target, what has been given down, how much of it, its state and what you can do. On a phone it stacks. */
function Row({ tone, lead, target, given, givenLabel, g, actions, below }: RowProps) {
  const bg = tone === "company" ? "bg-mist-100" : tone === "region" ? "bg-mist-50" : "bg-surface";
  return (
    <li className={`${bg} border-t border-mist-200 px-4 py-3 first:border-t-0`}>
      <div className={`flex flex-col gap-2 ${COLS}`}>
        <div className="min-w-0">{lead}</div>
        <p className="text-sm tabular-nums text-ink-900"><span className="mr-1 text-xs text-ink-500 md:hidden">Target</span><span className={`${tone === "branch" ? "" : "font-bold"} ${target == null ? "text-ink-500" : ""}`}>{n(target)}</span></p>
        <p className="text-sm tabular-nums text-ink-900"><span className="mr-1 text-xs text-ink-500 md:hidden">{givenLabel}</span>{n(given)}</p>
        <Share target={target} given={given} state={g.state} />
        <div><Gap g={g} /></div>
        <div className="md:justify-self-end">{actions}</div>
      </div>
      {below}
    </li>
  );
}

function Actions({ editable, onSet, onPreview }: { editable: boolean; onSet: () => void; onPreview: () => void }) {
  if (!editable) return null;
  return (
    <span className="inline-flex gap-1.5">
      <button type="button" className={btn} onClick={onSet}>Set target</button>
      <button type="button" className={btn} onClick={onPreview}>Preview split</button>
    </span>
  );
}

function CascadePage({ boot }: { boot: Boot }) {
  const { can } = usePerformanceCapabilities();
  const canEdit = can("cascade.manage");
  const [kpis] = useState(boot.kpis);
  const [kpi, setKpi] = useState(boot.kpi);
  const [month, setMonth] = useState(boot.month);
  // The tree on screen and which measure/month it is for. Changing either fetches the matching one; until it arrives the old one stays, slightly faded.
  const [held, setHeld] = useState<{ key: string; tree: CascadeTree | null }>({ key: `${boot.kpi}|${boot.month}`, tree: boot.tree });
  const [err, setErr] = useState<string | null>(boot.error);
  const [note, setNote] = useState<string | null>(null);
  const [prop, setProp] = useState<CascadeProposal | null>(null);
  const [edit, setEdit] = useState<{ level: CascadeLevel; id: string; label: string } | null>(null);
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");
  const [folded, setFolded] = useState<Set<string>>(new Set());
  const [people, setPeople] = useState<Set<string>>(new Set());
  const key = `${kpi}|${month}`;
  const fetchTree = useCallback((forKey: string) => {
    const [k, m] = forKey.split("|");
    if (!k) return;
    cascadeTree(k, m).then((t) => { setHeld({ key: forKey, tree: t }); setErr(null); }).catch((e) => { setHeld({ key: forKey, tree: null }); setErr(msg(e)); });
  }, []);
  useEffect(() => {
    if (held.key !== key) fetchTree(key); // the page already supplied the first one
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, fetchTree]);
  const tree = held.tree;
  const stale = held.key !== key;
  const reload = () => fetchTree(key);
  const run = async (fn: () => Promise<string>) => {
    setErr(null);
    setNote(null);
    try {
      setNote(await fn());
      reload();
    } catch (e) {
      setErr(msg(e));
    }
  };
  const setFor = (level: CascadeLevel, id: string, label: string) => () => { setEdit({ level, id, label }); setValue(""); setReason(""); };
  const previewFor = (level: CascadeLevel, id: string) => () => { cascadeProposal(level, id, kpi, month).then(setProp).catch((e) => setErr(msg(e))); };
  const flip = (set: Set<string>, id: string) => { const x = new Set(set); if (x.has(id)) x.delete(id); else x.add(id); return x; };
  const regionIds = (tree?.regions ?? []).map((r) => r.region_id ?? "none");
  const allFolded = regionIds.length > 0 && regionIds.every((i) => folded.has(i));

  return (
    <div className="space-y-2">
      <div>
        <h1 className="font-display text-lg font-bold" style={{ color: "var(--color-ink-900)" }}>Goal cascading</h1>
        <p className="text-sm text-ink-500">Company target to regions, branches and people. A change at the top shows at once as a gap below. Nothing is rewritten until HR applies a split.</p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs text-ink-600"><span className="mb-1 block font-semibold">Measure</span>
          <select className={`${input} min-w-52`} value={kpi} onChange={(e) => setKpi(e.target.value)}>{kpis.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}</select>
        </label>
        <div className="text-xs text-ink-600">
          <span className="mb-1 block font-semibold">Month</span>
          <div className="flex items-center gap-1">
            <button type="button" aria-label="Previous month" className="rounded-lg border border-mist-200 bg-surface p-1.5 text-ink-700 hover:bg-mist-50" onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft size={16} /></button>
            <input type="month" aria-label="Month" className={input} value={month.slice(0, 7)} onChange={(e) => e.target.value && setMonth(`${e.target.value}-01`)} />
            <button type="button" aria-label="Next month" className="rounded-lg border border-mist-200 bg-surface p-1.5 text-ink-700 hover:bg-mist-50" onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight size={16} /></button>
          </div>
        </div>
        {regionIds.length > 1 && <button type="button" className={`${btn} ml-auto`} onClick={() => setFolded(allFolded ? new Set() : new Set(regionIds))}>{allFolded ? "Expand all regions" : "Collapse all regions"}</button>}
      </div>

      {note && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{note}</p>}
      {err && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-600">{err}</p>}

      {edit && (
        <Dialog title={`Set ${edit.label} target from ${monthName(month)}`} onClose={() => setEdit(null)}>
          <form className="space-y-3" onSubmit={(e) => {
            e.preventDefault();
            run(async () => { const r = await cascadeSet({ level: edit.level, entity_id: edit.id, kpi_key: kpi, month, value: Number(value), reason }); setEdit(null); return r.changed ? "Target saved." : "No change."; });
          }}>
            <label className="block text-xs text-ink-600"><span className="mb-1 block font-semibold">Monthly target</span><input className={`${input} w-full`} inputMode="decimal" autoFocus value={value} onChange={(e) => setValue(e.target.value)} /></label>
            <label className="block text-xs text-ink-600"><span className="mb-1 block font-semibold">Reason</span><input className={`${input} w-full`} maxLength={300} placeholder="Why is it changing?" value={reason} onChange={(e) => setReason(e.target.value)} /></label>
            <div className="flex justify-end gap-2">
              <button type="button" className={btn} onClick={() => setEdit(null)}>Cancel</button>
              <button type="submit" className="rounded-full px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50" style={{ backgroundColor: "var(--color-navy-950)" }} disabled={!value || reason.trim().length < 3}>Save</button>
            </div>
          </form>
        </Dialog>
      )}

      {prop && (
        <Dialog title={`Split of ${prop.parent}'s ${n(prop.parent_target)} (${prop.basis})`} onClose={() => setProp(null)}>
          <div className="overflow-auto rounded-xl border border-mist-200">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Proposed split</caption>
              <thead className="bg-mist-50 text-xs text-ink-500"><tr><th scope="col" className="px-3 py-2 font-semibold">Name</th><th scope="col" className="px-3 py-2 text-right font-semibold">Now</th><th scope="col" className="px-3 py-2 text-right font-semibold">Proposed</th><th scope="col" className="px-3 py-2 text-right font-semibold">Change</th></tr></thead>
              <tbody>{prop.rows.map((r) => (
                <tr key={r.child_id} className="border-t border-mist-100 even:bg-mist-50/50">
                  <td className="px-3 py-2 font-semibold text-ink-900">{r.name}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{n(r.current)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{n(r.proposed)}</td>
                  <td className={`px-3 py-2 text-right font-semibold tabular-nums ${r.change > 0 ? "text-emerald-700" : r.change < 0 ? "text-red-700" : "text-ink-500"}`}>{r.change > 0 ? "+" : ""}{n(r.change)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" className={btn} onClick={() => setProp(null)}>Discard</button>
            <button type="button" className="rounded-full px-4 py-1.5 text-xs font-semibold text-white" style={{ backgroundColor: "var(--color-navy-950)" }} onClick={() => run(async () => { const r = await cascadeApply({ level: prop.level, entity_id: prop.entity_id, kpi_key: kpi, month, confirm: true }); setProp(null); return `Applied: ${r.changed} of ${r.children} targets changed.`; })}>Apply these targets</button>
          </div>
        </Dialog>
      )}

      {tree && (
        <div className={`transition-opacity ${stale ? "opacity-50" : ""}`} aria-busy={stale}>
          <div className="overflow-hidden rounded-2xl border border-mist-200 bg-surface">
            <div className={`hidden border-b border-mist-200 bg-mist-50 px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-ink-500 ${COLS}`} aria-hidden="true">
              <span>Who</span><span>Target</span><span>Given down</span><span>Handed down</span><span>State</span><span className="w-40" />
            </div>
            <ul>
              {tree.company && (
                <Row
                  tone="company"
                  lead={<span className="font-display text-base font-bold text-ink-900">Company</span>}
                  target={tree.company.target}
                  given={tree.company.regions_total}
                  givenLabel="Given to regions"
                  g={tree.company}
                  actions={<Actions editable={canEdit} onSet={setFor("company", "company", "Company")} onPreview={previewFor("company", "company")} />}
                />
              )}
              {tree.regions.map((r) => {
                const rid = r.region_id ?? "none";
                const open = !folded.has(rid);
                return [
                  <Row
                    key={rid}
                    tone="region"
                    lead={
                      <button type="button" onClick={() => setFolded((s) => flip(s, rid))} aria-expanded={open} className="flex items-center gap-2 text-left">
                        <ChevronDown size={16} className={`shrink-0 text-ink-500 transition-transform ${open ? "" : "-rotate-90"}`} aria-hidden="true" />
                        <span className="font-bold text-ink-900">{r.name}</span>
                        <span className="text-xs text-ink-500">{r.units.length} branch{r.units.length === 1 ? "" : "es"}</span>
                        {(r.units_without_eligible_staff ?? 0) > 0 && <span className="text-xs text-ink-500" title="These units have no staff whose role carries this KPI, so there is nobody to split to.">· {r.units_without_eligible_staff} with no staff on this KPI</span>}
                      </button>
                    }
                    target={r.target}
                    given={r.units_total}
                    givenLabel="Given to branches"
                    g={r}
                    actions={r.region_id ? <Actions editable={canEdit} onSet={setFor("region", r.region_id, r.name)} onPreview={previewFor("region", r.region_id)} /> : null}
                  />,
                  ...(open ? r.units : []).map((u) => {
                    const count = u.people.length + u.people_without_target;
                    const shown = people.has(u.unit_id);
                    return (
                      <Row
                        key={u.unit_id}
                        tone="branch"
                        lead={
                          <div className="md:pl-6">
                            <p className="text-sm font-semibold text-ink-900">{u.name}</p>
                            {count > 0 && (
                              <button type="button" onClick={() => setPeople((s) => flip(s, u.unit_id))} aria-expanded={shown} className="mt-0.5 inline-flex items-center gap-1 text-xs text-ink-500 hover:text-ink-900">
                                <ChevronDown size={12} className={`transition-transform ${shown ? "" : "-rotate-90"}`} aria-hidden="true" />
                                {count} {count === 1 ? "person" : "people"}
                                {u.people_without_target > 0 && <span className="ml-1 rounded-full border border-amber-200 bg-amber-50 px-1.5 text-[11px] text-amber-800">{u.people_without_target} without a target</span>}
                              </button>
                            )}
                          </div>
                        }
                        target={u.target}
                        given={u.individuals_total}
                        givenLabel="People total"
                        g={u}
                        actions={<Actions editable={canEdit} onSet={setFor("unit", u.unit_id, u.name ?? "Branch")} onPreview={previewFor("unit", u.unit_id)} />}
                        below={shown && (
                          <ul className="mt-2 flex flex-wrap gap-1.5 text-xs md:pl-6">
                            {u.people.map((p) => (
                              <li key={p.profile_id} className={`rounded-full border px-2.5 py-1 ${p.target == null ? "border-amber-200 bg-amber-50 text-amber-800" : "border-mist-200 bg-mist-50 text-ink-700"}`}>
                                {p.name}: <strong className="tabular-nums">{n(p.target)}</strong>
                              </li>
                            ))}
                          </ul>
                        )}
                      />
                    );
                  }),
                ];
              })}
            </ul>
          </div>
          <ul aria-label="What the colours mean" className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-500">
            {(["balanced", "unallocated", "over", "no_target"] as const).map((s) => <li key={s} className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: BAR[s] }} />{STATE[s]}</li>)}
          </ul>
          {tree.note && <p className="mt-2 text-xs text-ink-500">{tree.note}</p>}
        </div>
      )}
    </div>
  );
}