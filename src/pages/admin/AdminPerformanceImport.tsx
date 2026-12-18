import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, AlertTriangle, ArrowRight, Check, CheckCircle2, Download, FileSpreadsheet, FlaskConical, Info, Loader2, RotateCcw, ShieldCheck, Upload } from "lucide-react";
import toast from "react-hot-toast";
import { usePageMeta } from "../../lib/usePageMeta";
import ImportVersions from "../../components/admin/performance/ImportVersions";
import ConfirmDialog from "../../components/admin/performance/ConfirmDialog";
import {
  commitImport,
  discardImport,
  downloadImportTemplate,
  dryRunImport,
  getImport,
  getPerformanceRoles,
  getUnits,
  listImports,
  listImportVersions,
  saveImportDecisions,
  undoImport,
  uploadImportWorkbook,
  type ImportDecisionsBody,
  type ImportIssue,
  type ImportListItem,
  type ImportName,
  type ImportOptionsState,
  type ImportVersionRow,
  type ImportPreview,
  type ImportRunResult,
  type PerformanceRole,
  type PerformanceUnit,
} from "../../lib/performanceApi";

const ring = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ember-500";
const input = `rounded-lg border border-mist-200 bg-surface px-3 py-2 text-sm text-ink-700 ${ring}`;
const card = "im-rise rounded-2xl border border-mist-200 bg-surface p-5 shadow-sm";
const heading = { color: "var(--color-ink-900)" } as const;
const btn = `inline-flex items-center gap-1.5 rounded-full border border-mist-200 bg-surface px-4 py-2 text-sm font-semibold text-ink-700 transition hover:bg-mist-50 disabled:cursor-not-allowed disabled:opacity-50 ${ring}`;
const primary = `inline-flex items-center gap-2 rounded-full bg-navy-800 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-navy-700 disabled:cursor-not-allowed disabled:opacity-50 ${ring}`;

/** Gentle motion; the app already switches animations off for people who ask for less motion. */
const MOTION_CSS = `
@keyframes im-rise { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
@keyframes im-reveal { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: none; } }
.im-rise { animation: im-rise .45s cubic-bezier(.2,.7,.2,1) both; }
.im-reveal { animation: im-reveal .3s ease-out both; }
html { scroll-behavior: smooth; }
`;

const COUNT_LABELS: [string, string][] = [
  ["units_created", "New branches/teams"],
  ["profiles_created", "New people"],
  ["entries_created", "Monthly figures added"],
  ["entries_updated", "Figures updated"],
  ["entries_unchanged", "Figures already there"],
  ["entries_kept", "System figures kept (differ from the workbook)"],
  ["targets_created", "Targets set"],
  ["targets_kept", "Existing targets kept"],
  ["actions_created", "Notes recorded as actions"],
  ["actions_restricted_skipped", "Restricted notes not imported (HR only)"],
  ["notes_unclassified", "Notes that aren't actions"],
  ["people_skipped", "Rows skipped (team rows etc.)"],
  ["people_without_target", "People with no target (not scored)"],
  ["months_excluded", "Figures left out (excluded months)"],
];

const OPTION_LABELS: [keyof ImportOptionsState, string][] = [
  ["include_par", "Import the unlabelled PAR % numbers as each officer's PAR"],
  ["import_targets", "Set each person's target from the TARGET column"],
  ["import_actions", "Record notes (talk, PIP, promote...) as actions"],
  ["create_missing_staff", "Create people who aren't in the system yet"],
  ["overwrite_manual", "Overwrite figures someone already entered in the system"],
  ["overwrite_targets", "Replace targets that are already set"],
];

const monthName = (ym: string) => new Date(`${ym}-01T00:00:00`).toLocaleString("en-KE", { month: "short", year: "numeric" });
const kes = (n: number) => n.toLocaleString("en-KE");

function SectionTitle({ n, title, hint, id }: { n?: number; title: string; hint?: ReactNode; id?: string }) {
  return (
    <div className="mb-4 flex items-start gap-3">
      {n !== undefined && <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-navy-800 text-xs font-bold text-white">{n}</span>}
      <div>
        <h2 id={id} className="font-display text-base font-bold" style={heading}>{title}</h2>
        {hint && <p className="mt-0.5 text-xs text-ink-500">{hint}</p>}
      </div>
    </div>
  );
}

function SeverityIcon({ severity }: { severity: ImportIssue["severity"] }) {
  if (severity === "error") return <AlertCircle size={14} className="mt-0.5 shrink-0 text-red-600" aria-label="Error" />;
  if (severity === "warning") return <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-600" aria-label="Warning" />;
  return <Info size={14} className="mt-0.5 shrink-0 text-ink-500" aria-label="Note" />;
}

function Issues({ issues, counts, dropped }: { issues: ImportIssue[]; counts: Record<string, number>; dropped: number }) {
  const groups = useMemo(() => {
    const map = new Map<string, ImportIssue[]>();
    for (const i of issues) map.set(i.code, [...(map.get(i.code) ?? []), i]);
    return [...map.entries()].sort((a, b) => (a[1][0].severity === "warning" ? 0 : 1) - (b[1][0].severity === "warning" ? 0 : 1));
  }, [issues]);
  if (groups.length === 0) return <p className="flex items-center gap-2 text-sm text-emerald-700"><CheckCircle2 size={16} aria-hidden="true" /> No data-quality problems found.</p>;
  const totals = { error: 0, warning: 0, info: 0 };
  for (const [code, list] of groups) totals[list[0].severity] += counts[code] ?? list.length;
  return (
    <div className="space-y-2">
      <div className="mb-1 flex flex-wrap gap-2 text-xs font-semibold">
        {totals.error > 0 && <span className="rounded-full bg-red-50 px-2.5 py-1 text-red-700">{totals.error.toLocaleString("en-KE")} errors</span>}
        {totals.warning > 0 && <span className="rounded-full bg-amber-50 px-2.5 py-1 text-amber-800">{totals.warning.toLocaleString("en-KE")} warnings</span>}
        {totals.info > 0 && <span className="rounded-full bg-mist-50 px-2.5 py-1 text-ink-700">{totals.info.toLocaleString("en-KE")} notes</span>}
      </div>
      {groups.map(([code, list]) => (
        <details key={code} className="group rounded-xl border border-mist-200 px-3 py-2 open:bg-mist-50/60" open={list[0].severity !== "info"}>
          <summary className={`flex cursor-pointer items-start gap-2 text-sm font-semibold text-ink-700 ${ring}`}>
            <SeverityIcon severity={list[0].severity} />
            <span>{(counts[code] ?? list.length).toLocaleString("en-KE")} × {code.replace(/_/g, " ")}</span>
          </summary>
          <ul className="mt-2 space-y-1 border-t border-mist-200 pt-2 text-xs text-ink-700">
            {list.slice(0, 40).map((i, n) => <li key={n}>{i.sheet ? <span className="font-semibold">{i.sheet}{i.row ? ` row ${i.row}` : ""}: </span> : null}{i.message}</li>)}
            {list.length > 40 && <li>…and {list.length - 40} more.</li>}
          </ul>
        </details>
      ))}
      {dropped > 0 && <p className="text-xs text-ink-500">{dropped} more notes were left out of this list to keep it readable.</p>}
    </div>
  );
}

const NAME_STATE: Record<string, string> = {
  ambiguous: "border-amber-200 bg-amber-50 text-amber-800",
  matched: "border-emerald-200 bg-emerald-50 text-emerald-700",
  new: "border-ember-100 bg-ember-100 text-ember-600",
  team_row: "border-mist-200 bg-mist-50 text-ink-500",
};

function NameRow({ n, onDecide }: { n: ImportName; onDecide: (key: string, d: NonNullable<ImportDecisionsBody["staff"]>[string]) => void }) {
  const label = n.state === "ambiguous" ? "Needs a decision" : n.state === "matched" ? `Matches ${n.matched_name ?? "an existing person"}` : n.state === "team_row" ? "Team row (skipped)" : n.state === "new" ? "New person" : "Decided";
  const value = n.action === "match" && n.profile_id ? `match:${n.profile_id}` : (n.action ?? "");
  return (
    <tr className="border-t border-mist-200 align-top text-ink-700 transition-colors hover:bg-mist-50">
      <td className="py-2.5 pr-3 font-medium text-ink-900">{n.name}<span className="block text-xs font-normal text-ink-500">{n.sheets.join(", ")}</span></td>
      <td className="py-2.5 pr-3"><span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${NAME_STATE[n.state] ?? "border-navy-700 bg-mist-50 text-ink-700"}`}>{label}</span></td>
      <td className="py-2.5">
        <select
          aria-label={`What to do with ${n.name}`}
          className={`${input} w-full min-w-[220px]`}
          value={value}
          onChange={(e) => {
            const v = e.target.value;
            if (v.startsWith("match:")) onDecide(n.key, { action: "match", profile_id: v.slice(6) });
            else if (v === "create" || v === "skip") onDecide(n.key, { action: v });
          }}
        >
          <option value="" disabled>Choose…</option>
          {n.candidates.map((c) => <option key={c.profile_id} value={`match:${c.profile_id}`}>Same person as {c.full_name} ({Math.round(c.score * 100)}%)</option>)}
          {n.matched_name && n.profile_id && !n.candidates.some((c) => c.profile_id === n.profile_id) && <option value={`match:${n.profile_id}`}>Matches {n.matched_name}</option>}
          <option value="create">Create as a new person</option>
          <option value="skip">Skip this person</option>
        </select>
      </td>
    </tr>
  );
}

const JUMPS = [["imp-1", "Sheets"], ["imp-2", "People"], ["imp-3", "Options"], ["imp-4", "Checks"], ["imp-5", "Import"]] as const;

function Review({ preview, units, roles, onChange, onDone }: { preview: ImportPreview; units: PerformanceUnit[]; roles: PerformanceRole[]; onChange: (p: ImportPreview) => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [dry, setDry] = useState<ImportRunResult | null>(null);
  const [result, setResult] = useState<ImportRunResult | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const months = useMemo(() => [...new Set(preview.sheets.flatMap((s) => (s.months ?? []).map((m) => `${preview.year}-${m}`)))].sort(), [preview]);

  async function save(body: ImportDecisionsBody) {
    setError(null);
    setDry(null);
    try {
      onChange(await saveImportDecisions(preview.id, body));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save that choice.");
    }
  }

  async function run(kind: "dry" | "commit") {
    setBusy(true);
    setError(null);
    try {
      if (kind === "dry") setDry(await dryRunImport(preview.id));
      else {
        const res = await commitImport(preview.id);
        setResult(res);
        toast.success("Import complete.");
        onDone();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't work.");
    } finally {
      setBusy(false);
    }
  }

  const decideable = preview.names.filter((n) => n.state === "ambiguous");
  const others = preview.names.filter((n) => n.state !== "ambiguous");
  const mismatches = preview.reconciliation.company_total_differences.filter((d) => d.status === "mismatch");
  const shown = showAll ? others : others.slice(0, 15);

  if (result) {
    return (
      <section className={card}>
        <div className="mb-4 flex items-center gap-3">
          <span aria-hidden="true" className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50 text-emerald-600"><Check size={22} /></span>
          <div>
            <h2 className="font-display text-base font-bold" style={heading}>Imported</h2>
            <p className="text-xs text-ink-500">The workbook is now in the system.</p>
          </div>
        </div>
        <CountTable counts={result.counts} />
        <p className="mt-4 text-xs text-ink-500">Imported figures are marked verified, entered by "import". You can undo this run from the list of past imports.</p>
        <Link to="/admin/performance" className={`${btn} mt-4`}>Back to Staff Performance <ArrowRight size={14} aria-hidden="true" /></Link>
      </section>
    );
  }

  return (
    <div className="space-y-3">
      <nav aria-label="Jump to a step" className="im-reveal flex flex-wrap items-center gap-2 rounded-2xl border border-mist-200 bg-surface p-2 text-xs font-semibold">
        {JUMPS.map(([id, label], i) => (
          <a key={id} href={`#${id}`} className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-ink-700 transition hover:bg-mist-50 ${ring}`}>
            <span aria-hidden="true" className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${i === 1 && preview.unresolved > 0 ? "bg-amber-500 text-white" : "bg-navy-800 text-white"}`}>{i + 1}</span>{label}
            {i === 1 && preview.unresolved > 0 && <span className="rounded-full bg-amber-50 px-1.5 text-amber-800">{preview.unresolved} to decide</span>}
          </a>
        ))}
      </nav>

      <section id="imp-1" className={`${card} scroll-mt-4`}>
        <SectionTitle n={1} title="Which sheet is which branch or team?" hint={`Workbook ${preview.original_name} · year ${preview.year}. Sheets that aren't staff sheets are ignored.`} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <caption className="sr-only">Sheets in the workbook and what each will be imported as</caption>
            <thead><tr className="text-[11px] font-semibold uppercase tracking-wide text-ink-500"><th scope="col" className="py-2 pr-3">Sheet</th><th scope="col" className="py-2 pr-3">Rows</th><th scope="col" className="py-2 pr-3">Import as</th><th scope="col" className="py-2">Job role for new people</th></tr></thead>
            <tbody>
              {preview.sheets.filter((s) => s.kind === "staff" && s.mapping).map((s) => {
                const m = s.mapping!;
                const value = m.action === "use" && m.unit_id ? `unit:${m.unit_id}` : m.action;
                return (
                  <tr key={s.name} className="border-t border-mist-200 align-top text-ink-700 transition-colors hover:bg-mist-50">
                    <td className="py-2.5 pr-3 font-medium text-ink-900"><span className="inline-flex items-center gap-2"><FileSpreadsheet size={15} className="text-ink-500" aria-hidden="true" />{s.name}</span>{s.hidden && <span className="ml-1 rounded bg-mist-100 px-1.5 py-0.5 text-[10px] font-semibold">hidden in Excel</span>}</td>
                    <td className="py-2.5 pr-3 tabular-nums">{s.rows}</td>
                    <td className="py-2.5 pr-3">
                      <select aria-label={`What sheet ${s.name} is`} className={`${input} w-full min-w-[200px]`} value={value} onChange={(e) => {
                        const v = e.target.value;
                        if (v.startsWith("unit:")) void save({ sheets: { [s.name]: { action: "use", unit_id: v.slice(5) } } });
                        else if (v === "skip") void save({ sheets: { [s.name]: { action: "skip" } } });
                        else void save({ sheets: { [s.name]: { action: "create", new_unit: m.new_unit ?? { name: s.name, kind: "branch" } } } });
                      }}>
                        {units.filter((u) => u.is_active).map((u) => <option key={u.id} value={`unit:${u.id}`}>{u.name}</option>)}
                        <option value="create">Create a new {m.new_unit?.kind === "team" ? "team" : "branch"} “{m.new_unit?.name ?? s.name}”</option>
                        <option value="skip">Skip this sheet</option>
                      </select>
                      {m.reason && <span className="mt-1 block text-xs text-ink-500">{m.reason}</span>}
                    </td>
                    <td className="py-2.5">
                      <select aria-label={`Job role for new people on ${s.name}`} className={`${input} w-full`} value={m.role_key ?? ""} onChange={(e) => void save({ sheets: { [s.name]: { action: m.action, unit_id: m.unit_id, new_unit: m.new_unit, role_key: e.target.value || null } } })}>
                        <option value="">Default ({preview.options.default_role_key})</option>
                        {roles.filter((r) => r.is_active).map((r) => <option key={r.id} value={r.key}>{r.name}</option>)}
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section id="imp-2" className={`${card} scroll-mt-4`}>
        <SectionTitle n={2} title="Who is who?" hint={`${preview.names.length} names found. Exact matches are made for you; names that could be two people need your decision before anything can be imported.`} />
        {decideable.length > 0 && (
          <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50/50 p-3">
            <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-amber-800"><AlertTriangle size={14} aria-hidden="true" /> {decideable.length} need a decision</p>
            <div className="overflow-x-auto"><table className="w-full text-left text-sm"><caption className="sr-only">Names that need a decision</caption><tbody>{decideable.map((n) => <NameRow key={n.key} n={n} onDecide={(k, d) => void save({ staff: { [k]: d } })} />)}</tbody></table></div>
          </div>
        )}
        <div className="overflow-x-auto"><table className="w-full text-left text-sm"><caption className="sr-only">Other names and how they will be handled</caption><tbody>{shown.map((n) => <NameRow key={n.key} n={n} onDecide={(k, d) => void save({ staff: { [k]: d } })} />)}</tbody></table></div>
        {others.length > 15 && <button type="button" className={`${btn} mt-3`} aria-expanded={showAll} onClick={() => setShowAll((v) => !v)}>{showAll ? "Show fewer" : `Show all ${others.length}`}</button>}
      </section>

      <section id="imp-3" className={`${card} scroll-mt-4`}>
        <SectionTitle n={3} title="What to import" hint="Tick what should be brought in. Anything you leave unticked stays as it is in the system." />
        <div className="grid gap-2 sm:grid-cols-2">
          {OPTION_LABELS.map(([k, label]) => {
            const on = preview.options[k] as boolean;
            return (
              <label key={k} className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-sm text-ink-700 transition focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ember-500 ${on ? "border-navy-700 bg-mist-50" : "border-mist-200 hover:bg-mist-50"}`}>
                <input type="checkbox" className="mt-0.5 h-4 w-4 accent-navy-800" checked={on} onChange={(e) => void save({ options: { [k]: e.target.checked } })} /> {label}
              </label>
            );
          })}
        </div>
        <fieldset className="mt-5">
          <legend className="mb-2 text-xs font-semibold text-ink-500">Leave these months out (use this if a column looks wrong in the checks below)</legend>
          <div className="flex flex-wrap gap-2">
            {months.map((m) => {
              const on = preview.options.exclude_months.includes(m);
              return (
                <label key={m} className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold transition focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ember-500 ${on ? "border-red-300 bg-red-50 text-red-700" : "border-mist-200 text-ink-700 hover:bg-mist-50"}`}>
                  <input type="checkbox" className="sr-only" checked={on} onChange={() => void save({ options: { exclude_months: on ? preview.options.exclude_months.filter((x) => x !== m) : [...preview.options.exclude_months, m] } })} />
                  {monthName(m)}{on ? " (excluded)" : ""}
                </label>
              );
            })}
          </div>
        </fieldset>
      </section>

      <section id="imp-4" className={`${card} scroll-mt-4`}>
        <SectionTitle n={4} title="Checks on the workbook" hint="Read-only. These never change anything; they help you decide which months to trust." />
        <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-ink-500">Data-quality problems</h3>
        <Issues issues={preview.issues} counts={preview.issue_counts} dropped={preview.issues_dropped} />
        <h3 className="mb-2 mt-6 text-xs font-bold uppercase tracking-wide text-ink-500">Branch totals vs the COMPANY sheet</h3>
        {preview.reconciliation.company_total_difference_count === 0 ? (
          <p className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800"><CheckCircle2 size={16} aria-hidden="true" /> Every branch total agrees with the COMPANY sheet.</p>
        ) : (
          <>
            <p className="mb-2 text-xs text-ink-500">{preview.reconciliation.company_total_difference_count} branch-month(s) disagree ({mismatches.length} by more than KES 1,000). Nothing is changed because of this; use it to decide which months to trust.</p>
            <div className="overflow-x-auto rounded-xl border border-mist-200">
              <table className="w-full min-w-[560px] text-left text-xs">
                <caption className="sr-only">Branch totals that disagree with the COMPANY sheet</caption>
                <thead><tr className="bg-mist-50 text-[11px] uppercase tracking-wide text-ink-500"><th scope="col" className="px-3 py-2">Branch</th><th scope="col" className="px-3 py-2">Month</th><th scope="col" className="px-3 py-2 text-right">COMPANY sheet</th><th scope="col" className="px-3 py-2 text-right">Branch sheet adds up to</th><th scope="col" className="px-3 py-2 text-right">Difference</th></tr></thead>
                <tbody>
                  {preview.reconciliation.company_total_differences.slice(0, 60).map((d, i) => (
                    <tr key={i} className="border-t border-mist-200 text-ink-700 transition-colors hover:bg-mist-50">
                      <td className="px-3 py-1.5 font-medium text-ink-900">{d.branch}</td><td className="px-3 py-1.5">{monthName(d.month)}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{kes(d.company_total)}</td><td className="px-3 py-1.5 text-right tabular-nums">{kes(d.branch_sheet_total)}</td>
                      <td className={`px-3 py-1.5 text-right tabular-nums ${d.status === "mismatch" ? "font-semibold text-red-600" : ""}`}>{d.difference > 0 ? "+" : ""}{kes(d.difference)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        {preview.reconciliation.company_branches_without_sheet.length > 0 && <p className="mt-2 text-xs text-ink-500">On the COMPANY sheet but with no branch sheet: {preview.reconciliation.company_branches_without_sheet.join(", ")}.</p>}
        <p className="mt-4 text-xs text-ink-500">{preview.reconciliation.band_difference_count} branch-month(s) have hand-counted staff bands (JAN-OCT sheets) that differ from counts recomputed from amount and target. {preview.reconciliation.note}</p>
      </section>

      <section id="imp-5" className={`${card} scroll-mt-4`}>
        <SectionTitle n={5} title="Check, then import" hint="A dry run shows exactly what would change, and writes nothing. You confirm before anything is saved." />
        {error && <p role="alert" className="im-reveal mb-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle size={15} className="mt-0.5 shrink-0" aria-hidden="true" /> {error}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={btn} disabled={busy || preview.unresolved > 0} onClick={() => void run("dry")}>
            {busy && !dry ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <FlaskConical size={15} aria-hidden="true" />} Dry run (writes nothing)
          </button>
          {preview.unresolved > 0 && <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">Decide the {preview.unresolved} name(s) above first.</span>}
        </div>
        {dry && (
          <div className="im-reveal mt-5 rounded-xl border border-mist-200 bg-mist-50/60 p-4" role="status">
            <p className="mb-3 text-sm font-semibold text-ink-900">If you import now:</p>
            <CountTable counts={dry.counts} />
            <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-ink-900 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ember-500">
              <input type="checkbox" className="mt-0.5 h-4 w-4 accent-navy-800" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} />
              I've checked the numbers above. Import them (all or nothing). I can undo this run afterwards.
            </label>
            <button type="button" className={`${primary} mt-3`} disabled={busy || !confirm} onClick={() => void run("commit")}>
              {busy ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <ShieldCheck size={15} aria-hidden="true" />} Import now
            </button>
          </div>
        )}
        {!preview.is_hr && <p className="mt-4 text-xs text-ink-500">Only HR and administrators can import PIP and warning notes.</p>}
      </section>
    </div>
  );
}

function CountTable({ counts }: { counts: Record<string, number> }) {
  const rows = COUNT_LABELS.filter(([k]) => (counts[k] ?? 0) > 0);
  if (rows.length === 0) return <p className="text-sm text-ink-500">Nothing would change.</p>;
  return (
    <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {rows.map(([k, label]) => (
        <div key={k} className="flex flex-col rounded-xl border border-mist-200 bg-surface px-3 py-2.5">
          <dd className="order-first text-xl font-bold tabular-nums text-ink-900">{counts[k].toLocaleString("en-KE")}</dd>
          <dt className="text-xs text-ink-500">{label}</dt>
        </div>
      ))}
    </dl>
  );
}

const RUN_STATUS: Record<string, string> = {
  committed: "border-emerald-200 bg-emerald-50 text-emerald-700",
  previewed: "border-amber-200 bg-amber-50 text-amber-800",
};

function PastRuns({ items, onChanged }: { items: ImportListItem[]; onChanged: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [undoing, setUndoing] = useState<ImportListItem | null>(null);
  const closeUndo = useCallback(() => setUndoing(null), []);
  async function act(fn: () => Promise<unknown>, id: string, ok: string) {
    setBusy(id);
    try {
      await fn();
      toast.success(ok);
      onChanged();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "That didn't work.");
    } finally {
      setBusy(null);
    }
  }
  if (items.length === 0) return null;
  return (
    <section className={card} aria-label="Past imports">
      <SectionTitle title="Past imports" hint="Every workbook that has been read in, newest first." />
      <ul className="space-y-2 text-sm">
        {items.map((i) => (
          <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-mist-200 p-3 text-ink-700 transition-colors hover:bg-mist-50">
            <span className="flex items-start gap-3">
              <span aria-hidden="true" className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-mist-100 text-ink-700"><FileSpreadsheet size={17} /></span>
              <span>
                <span className="font-semibold text-ink-900">{i.original_name}</span>{" "}
                <span className={`ml-1 rounded-full border px-2 py-0.5 text-xs font-semibold ${RUN_STATUS[i.status] ?? "border-mist-200 bg-mist-50 text-ink-500"}`}>{i.status}</span>
                <span className="block text-xs text-ink-500">{new Date(i.created_at).toLocaleString("en-KE")} · by {i.created_by}{i.counts?.entries_created ? ` · ${i.counts.entries_created} figures` : ""}</span>
              </span>
            </span>
            {i.status === "committed" && <button type="button" className={btn} disabled={busy === i.id} onClick={() => setUndoing(i)}><RotateCcw size={14} aria-hidden="true" /> Undo</button>}
            {i.status === "previewed" && (
              <span className="flex gap-2">
                <button type="button" className={btn} disabled={busy === i.id} onClick={() => onChanged()}>Resume</button>
                <button type="button" className={btn} disabled={busy === i.id} onClick={() => void act(() => discardImport(i.id), i.id, "Discarded.")}>Discard</button>
              </span>
            )}
          </li>
        ))}
      </ul>
      {undoing && (
        <ConfirmDialog title="Undo this import?" confirmLabel="Undo import" danger busy={busy === undoing.id}
          onConfirm={() => { const u = undoing; void act(() => undoImport(u.id), u.id, "Import undone.").then(() => setUndoing(null)); }}
          onCancel={closeUndo}>
          <p><strong>{undoing.original_name}</strong> ({new Date(undoing.created_at).toLocaleString("en-KE")}) will be reversed.</p>
          <p className="text-ink-500">Records changed since it ran are left alone.</p>
        </ConfirmDialog>
      )}
    </section>
  );
}

type Boot = { past: ImportListItem[]; units: PerformanceUnit[]; roles: PerformanceRole[]; versions: ImportVersionRow[] | undefined };

function Header() {
  return (
    <div>
      <Link to="/admin/performance" className={`mb-3 inline-flex text-xs font-semibold text-ink-500 hover:text-ink-900 ${ring}`}>← Staff Performance</Link>
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-ember-100 text-ember-600"><FileSpreadsheet size={20} /></span>
        <div>
          <h1 className="font-display text-xl font-bold" style={heading}>Import from Excel</h1>
          <p className="max-w-3xl text-sm text-ink-500">Bring in the monthly sales workbook: people, targets, figures and notes. You review everything and run a dry run first; nothing is written until you confirm, and a run can be undone.</p>
        </div>
      </div>
    </div>
  );
}

/** Fetches past imports, branches/teams, roles and saved versions together and shows the page only when all have arrived. */
export default function AdminPerformanceImport() {
  usePageMeta("Import from Excel");
  const [boot, setBoot] = useState<Boot | null>(null);
  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([listImports(), getUnits(), getPerformanceRoles(), listImportVersions()]).then(([p, u, r, v]) => {
      if (cancelled) return;
      setBoot({
        past: p.status === "fulfilled" ? p.value.items : [],
        units: u.status === "fulfilled" ? u.value.items : [],
        roles: r.status === "fulfilled" ? r.value.items : [],
        versions: v.status === "fulfilled" ? v.value.items : undefined,
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);
  if (!boot) {
    return (
      <div className="space-y-3">
        <style>{MOTION_CSS}</style>
        <Header />
        <div role="status" aria-label="Loading" className="space-y-2">
          <div className="h-44 animate-pulse rounded-2xl border border-mist-200 bg-surface" />
          <div className="h-32 animate-pulse rounded-2xl border border-mist-200 bg-surface" />
          <div className="h-32 animate-pulse rounded-2xl border border-mist-200 bg-surface" />
        </div>
      </div>
    );
  }
  return <ImportPage boot={boot} />;
}

const FLOW = [
  ["Upload", "Choose the monthly workbook."],
  ["Review", "Match sheets and people, pick what to bring in."],
  ["Dry run", "See what would change. Nothing is written."],
  ["Import", "Confirm once. It can be undone."],
] as const;

function ImportPage({ boot }: { boot: Boot }) {
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [units, setUnits] = useState<PerformanceUnit[]>(boot.units);
  const [roles, setRoles] = useState<PerformanceRole[]>(boot.roles);
  const [past, setPast] = useState<ImportListItem[]>(boot.past);
  const seeded = useRef(true);
  const [year, setYear] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);

  const refresh = useCallback(() => {
    listImports().then((r) => setPast(r.items)).catch(() => undefined);
    getUnits().then((r) => setUnits(r.items)).catch(() => undefined);
    getPerformanceRoles().then((r) => setRoles(r.items)).catch(() => undefined);
  }, []);
  useEffect(() => {
    if (seeded.current) { seeded.current = false; return; } // the page already supplied the first load
    refresh();
  }, [refresh]);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      setPreview(await uploadImportWorkbook(file, year ? Number(year) : undefined));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't read that workbook.");
    } finally {
      setBusy(false);
    }
  }

  async function resume() {
    const open = past.find((p) => p.status === "previewed");
    if (!open) return;
    try {
      setPreview(await getImport(open.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't open that import.");
    }
  }

  return (
    <div className="space-y-3">
      <style>{MOTION_CSS}</style>
      <Header />
      {!preview && (
        <>
          <ol aria-label="How an import works" className="im-rise grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {FLOW.map(([t, d], i) => (
              <li key={t} className="flex items-start gap-3 rounded-2xl border border-mist-200 bg-surface p-4 shadow-sm">
                <span aria-hidden="true" className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${i === 0 ? "bg-ember-500 text-white" : "bg-mist-100 text-ink-700"}`}>{i + 1}</span>
                <span><b className="block text-sm text-ink-900">{t}</b><span className="text-xs text-ink-500">{d}</span></span>
              </li>
            ))}
          </ol>
          <section className={card} aria-label="Upload the workbook">
            <SectionTitle title="Upload the workbook" hint="An .xlsx file. Nothing is saved until you have reviewed it and confirmed." />
            <div className="flex flex-wrap items-stretch gap-2">
              <label
                className={`flex min-h-[8rem] min-w-[18rem] flex-1 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-6 text-center text-sm text-ink-700 transition focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ember-500 ${over ? "border-ember-500 bg-ember-100/40" : "border-mist-200 bg-mist-50 hover:border-ember-500"} ${busy ? "pointer-events-none opacity-60" : ""}`}
                onDragOver={(e) => { e.preventDefault(); setOver(true); }}
                onDragLeave={() => setOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setOver(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f && !/\.xlsx$/i.test(f.name)) { setError("Please choose an .xlsx workbook."); return; }
                  void onFile(f);
                }}
              >
                <span aria-hidden="true" className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-ember-600 shadow-sm">{busy ? <Loader2 size={20} className="animate-spin" /> : <Upload size={20} />}</span>
                <span><b className="text-ink-900">Workbook (.xlsx)</b><span className="block text-xs text-ink-500">Choose a file, or drop it here</span></span>
                <input type="file" accept=".xlsx" disabled={busy} className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void onFile(f); }} />
              </label>
              <div className="flex flex-col justify-between gap-3">
                <label className="text-xs font-semibold text-ink-700">Year <span className="font-normal text-ink-500">(only if it can't be read from the file)</span>
                  <input type="number" min={2000} max={2100} className={`${input} mt-1 block w-32 font-normal`} value={year} onChange={(e) => setYear(e.target.value)} placeholder="e.g. 2026" />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={btn} onClick={() => void downloadImportTemplate().catch((e: unknown) => toast.error(e instanceof Error ? e.message : "Couldn't download."))}>
                    <Download size={14} aria-hidden="true" /> Clean template
                  </button>
                  {past.some((p) => p.status === "previewed") && <button type="button" className={btn} onClick={() => void resume()}><Upload size={14} aria-hidden="true" /> Resume last preview</button>}
                </div>
              </div>
            </div>
            {busy && <p role="status" className="mt-3 flex items-center gap-2 text-sm text-ink-500"><Loader2 size={14} className="animate-spin" aria-hidden="true" /> Reading the workbook…</p>}
            {error && <p role="alert" className="im-reveal mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle size={15} className="mt-0.5 shrink-0" aria-hidden="true" /> {error}</p>}
          </section>
        </>
      )}
      {preview && <Review preview={preview} units={units} roles={roles} onChange={setPreview} onDone={() => { refresh(); }} />}
      {preview && <button type="button" className={btn} onClick={() => { setPreview(null); refresh(); }}>Start over</button>}
      <ImportVersions onChanged={refresh} initial={boot.versions} />
      <PastRuns items={past} onChanged={refresh} />
    </div>
  );
}