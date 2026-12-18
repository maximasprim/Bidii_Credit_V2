import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { GitCompare, History, Pencil, RotateCcw, Undo2, X } from "lucide-react";
import {
  compareImportVersions, getRestorePlan, labelImportVersion, listImportVersions, restoreImportVersion, unpostImportVersion,
  type ImportVersionRow, type VersionCompare, type RestorePlan,
} from "../../../lib/performanceApi";
import ConfirmDialog from "./ConfirmDialog";

const ring = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ember-500";
const btn = `inline-flex items-center gap-1.5 rounded-full border border-mist-200 bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink-700 transition hover:bg-mist-50 disabled:cursor-not-allowed disabled:opacity-50 ${ring}`;
const msg = (e: unknown) => (e instanceof Error ? e.message : "That didn't work.");
const when = (v: string | null) => (v ? new Date(v).toLocaleString("en-KE") : "");
const num = (v: number | null) => (v == null ? "none" : v.toLocaleString("en-KE"));

/** `initial` (optional) is the list the page already fetched, so it shows with the rest of the page. */
export default function ImportVersions({ onChanged, initial }: { onChanged?: () => void; initial?: ImportVersionRow[] }) {
  const [rows, setRows] = useState<ImportVersionRow[]>(initial ?? []);
  const seeded = useRef(initial !== undefined);
  const [busy, setBusy] = useState<string | null>(null);
  const [cmp, setCmp] = useState<VersionCompare | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const load = useCallback(() => { listImportVersions().then((r) => setRows(r.items)).catch((e) => toast.error(msg(e))); }, []);
  useEffect(() => {
    if (seeded.current) { seeded.current = false; return; } // the page already supplied the first load
    load();
  }, [load]);

  const done = (ok: string) => { toast.success(ok); load(); onChanged?.(); };

  type Dlg =
    | { kind: "name"; row: ImportVersionRow }
    | { kind: "unpost"; row: ImportVersionRow; newer: ImportVersionRow[] }
    | { kind: "restore"; row: ImportVersionRow; plan: RestorePlan; steps: string[] };
  const [dlg, setDlg] = useState<Dlg | null>(null);
  const closeDlg = useCallback(() => setDlg(null), []);

  function unpost(r: ImportVersionRow) {
    const newer = rows.filter((x) => x.series === r.series && x.version > r.version && x.status === "posted");
    setDlg({ kind: "unpost", row: r, newer });
  }
  async function doUnpost(r: ImportVersionRow, newer: ImportVersionRow[], reason: string) {
    setBusy(r.import_id);
    try {
      const out = await unpostImportVersion(r.import_id, reason, newer.length > 0);
      const kept = out.unposted.reduce((n, u) => n + u.kept, 0);
      setDlg(null);
      done(`Unposted${kept ? `; ${kept} record(s) changed since were left alone` : ""}.`);
    } catch (e) { toast.error(msg(e)); } finally { setBusy(null); }
  }

  async function restore(r: ImportVersionRow) {
    setBusy(r.import_id);
    try {
      const plan = await getRestorePlan(r.import_id);
      if (plan.blocked_by_locked_months.length) { toast.error(`These months are locked: ${plan.blocked_by_locked_months.join(", ")}. HR must reopen them first.`); return; }
      const steps = [
        ...plan.unpost.map((u) => `unpost v${u.version}`),
        ...(plan.repost_as_new_version ? [`post v${plan.target_version} again as a new version`] : []),
      ];
      setDlg({ kind: "restore", row: r, plan, steps });
    } catch (e) { toast.error(msg(e)); } finally { setBusy(null); }
  }
  async function doRestore(r: ImportVersionRow, reason: string) {
    setBusy(r.import_id);
    try {
      const out = await restoreImportVersion(r.import_id, reason);
      setDlg(null);
      done(out.new_version ? `Restored; posted as v${out.new_version}.` : `Restored to v${out.restored_to}.`);
    } catch (e) { toast.error(msg(e)); } finally { setBusy(null); }
  }

  function rename(r: ImportVersionRow) { setDlg({ kind: "name", row: r }); }
  async function doRename(r: ImportVersionRow, v: string) {
    setBusy(r.import_id);
    try { await labelImportVersion(r.import_id, v || null); setDlg(null); toast.success(v ? "Version named." : "Name removed."); load(); } catch (e) { toast.error(msg(e)); } finally { setBusy(null); }
  }

  function toggle(id: string) { setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id].slice(-2))); }
  async function compare() {
    if (picked.length !== 2) return;
    const [a, b] = [...picked].sort((x, y) => (rows.find((r) => r.import_id === x)?.version ?? 0) - (rows.find((r) => r.import_id === y)?.version ?? 0));
    try { setCmp(await compareImportVersions(a, b)); } catch (e) { toast.error(msg(e)); }
  }

  if (rows.length === 0) return null;
  return (
    <section className="im-rise rounded-2xl border border-mist-200 bg-surface p-5 shadow-sm" aria-label="Import versions">
      <div className="mb-1 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-800 text-white"><History size={18} /></span>
          <div>
            <h2 className="font-display text-base font-bold" style={{ color: "var(--color-ink-900)" }}>Workbook versions</h2>
            <p className="mt-0.5 max-w-3xl text-xs text-ink-500">Every posted import is a numbered version of its year's workbook. Unpost one to reverse it, or restore any earlier version. Nothing changed by hand since an import is overwritten.</p>
          </div>
        </div>
        <button type="button" className={btn} disabled={picked.length !== 2} onClick={() => void compare()}><GitCompare size={13} aria-hidden="true" /> Compare selected (pick 2)</button>
      </div>
      <ul className="mt-4 space-y-2 text-sm">
        {rows.map((r) => (
          <li key={r.import_id} className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 text-ink-700 transition-colors ${r.is_current && r.status === "posted" ? "border-emerald-200 bg-emerald-50/40" : "border-mist-200 hover:bg-mist-50"}`}>
            <label className="flex cursor-pointer items-start gap-3">
              <input type="checkbox" className="mt-2.5 h-4 w-4 accent-navy-800" checked={picked.includes(r.import_id)} onChange={() => toggle(r.import_id)} aria-label={`Select version ${r.version} to compare`} />
              <span aria-hidden="true" className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${r.status === "posted" ? "bg-navy-800 text-white" : "bg-mist-100 text-ink-500"}`}>v{r.version}</span>
              <span>
                <span className="font-semibold text-ink-900">{r.series} · v{r.version}</span>{r.label ? ` · ${r.label}` : ""}{" "}
                <span className={`ml-1 rounded-full border px-2 py-0.5 text-xs font-semibold ${r.status === "posted" ? (r.is_current ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-mist-200 bg-mist-50 text-ink-500") : "border-red-200 bg-red-50 text-red-700"}`}>{r.status === "posted" ? (r.is_current ? "Current" : "Posted (superseded)") : "Unposted"}</span>
                <br />
                <span className="text-xs text-ink-500">
                  {r.file_name} · posted {when(r.posted_at)} by {r.posted_by}
                  {r.restored_from ? ` · restore of v${r.restored_from}` : ""}
                  {r.same_file_as_version ? ` · same file as v${r.same_file_as_version}` : ""}
                  {r.status === "unposted" ? ` · unposted ${when(r.unposted_at)} by ${r.unposted_by ?? "?"}${r.unposted_reason ? `: ${r.unposted_reason}` : ""}` : ""}
                </span>
              </span>
            </label>
            <span className="flex flex-wrap gap-2">
              <button type="button" className={btn} onClick={() => rename(r)}><Pencil size={12} aria-hidden="true" /> Name</button>
              {r.status === "posted" && <button type="button" className={btn} disabled={busy === r.import_id} onClick={() => unpost(r)}><Undo2 size={12} aria-hidden="true" /> Unpost</button>}
              {!(r.status === "posted" && r.is_current) && <button type="button" className={btn} disabled={busy === r.import_id} onClick={() => void restore(r)}><RotateCcw size={12} aria-hidden="true" /> Restore to this version</button>}
            </span>
          </li>
        ))}
      </ul>
      {dlg?.kind === "name" && (
        <ConfirmDialog title={`Name v${dlg.row.version}`} confirmLabel="Save name" busy={busy === dlg.row.import_id}
          input={{ label: "Name (leave empty to remove the name)", minLength: 0, initial: dlg.row.label ?? "", placeholder: "e.g. Corrected Nairobi sheet" }}
          onConfirm={(v) => void doRename(dlg.row, v)} onCancel={closeDlg}>
          <p>A name only helps you tell versions apart. It does not change any data.</p>
        </ConfirmDialog>
      )}
      {dlg?.kind === "unpost" && (
        <ConfirmDialog title={`Unpost v${dlg.row.version}?`} confirmLabel="Unpost" danger busy={busy === dlg.row.import_id}
          input={{ label: "Why are you unposting it?", minLength: 5 }}
          onConfirm={(v) => void doUnpost(dlg.row, dlg.newer, v)} onCancel={closeDlg}>
          <p>This reverses the figures that version brought in. Records changed by hand since then are left alone.</p>
          {dlg.newer.length > 0 && (
            <p className="rounded-lg bg-amber-50 p-2 text-amber-800">
              v{dlg.newer.map((n) => n.version).join(", v")} {dlg.newer.length === 1 ? "was" : "were"} posted after this one, so {dlg.newer.length === 1 ? "it" : "they"} will be unposted too.
            </p>
          )}
        </ConfirmDialog>
      )}
      {dlg?.kind === "restore" && (
        <ConfirmDialog title={`Restore to v${dlg.plan.target_version}?`} confirmLabel="Restore" danger busy={busy === dlg.row.import_id}
          input={{ label: "Why are you restoring it?", minLength: 5 }}
          onConfirm={(v) => void doRestore(dlg.row, v)} onCancel={closeDlg}>
          <p>This will: {dlg.steps.join(", then ")}.</p>
          {dlg.plan.note && <p className="text-ink-500">{dlg.plan.note}</p>}
        </ConfirmDialog>
      )}
      {cmp && (
        <div className="im-reveal mt-4 rounded-xl border border-mist-200 bg-mist-50/60 p-4 text-sm" role="region" aria-label="Version comparison">
          <div className="mb-2 flex items-center justify-between">
            <strong className="text-ink-900">v{cmp.from_version} to v{cmp.to_version}</strong>
            <button type="button" className={btn} onClick={() => setCmp(null)}><X size={12} aria-hidden="true" /> Close</button>
          </div>
          <p className="mb-3 flex flex-wrap items-center gap-2 text-xs text-ink-500">
            {cmp.same_file ? <span>The two versions came from the identical file.</span> : null}
            <span className="rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-800">{cmp.counts.changed} changed</span>
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">{cmp.counts.added} new</span>
            <span className="rounded-full bg-red-50 px-2 py-0.5 font-semibold text-red-700">{cmp.counts.removed} no longer in the sheet</span>
            <span>(first 100 of each shown)</span>
          </p>
          <div className="max-h-64 overflow-auto rounded-lg border border-mist-200 bg-surface">
            <table className="w-full text-xs">
              <thead><tr className="sticky top-0 bg-mist-50 text-left text-[11px] uppercase tracking-wide text-ink-500"><th className="px-2 py-1.5">Sheet</th><th className="px-2">Name</th><th className="px-2">Month</th><th className="px-2">Was</th><th className="px-2">Now</th></tr></thead>
              <tbody>
                {[...cmp.changed, ...cmp.added, ...cmp.removed].map((c, i) => (
                  <tr key={i} className="border-t border-mist-100 text-ink-700"><td className="px-2 py-1">{c.sheet}</td><td className="px-2">{c.name}</td><td className="px-2">{c.month}</td><td className="px-2 tabular-nums">{num(c.from)}</td><td className="px-2 tabular-nums font-semibold text-ink-900">{num(c.to)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}