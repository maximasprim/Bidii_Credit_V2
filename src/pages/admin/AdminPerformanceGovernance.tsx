import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AlertCircle, AlertTriangle, BellRing, CheckCircle2, Info, Loader2, Lock, LockOpen, Mail, MessageSquare, ShieldCheck, Trash2, UserX } from "lucide-react";
import {
  anonymiseLeaver, getDeliveryReport, getLocks, getNoticeOutstanding, getRetentionCandidates, lockPeriod, reopenPeriod,
  type DeliveryReport, type PeriodLockRow, type RetentionCandidates,
} from "../../lib/performanceApi";
import { usePageMeta } from "../../lib/usePageMeta";
import { usePerformanceCapabilities } from "../../lib/usePerformanceCapabilities";

const ring = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ember-500";
const btn = `inline-flex items-center gap-1.5 rounded-full border border-mist-200 bg-surface px-4 py-2 text-xs font-semibold text-ink-700 transition hover:bg-mist-50 disabled:cursor-not-allowed disabled:opacity-50 ${ring}`;
const btnPrimary = `inline-flex items-center gap-1.5 rounded-full bg-navy-800 px-4 py-2 text-xs font-semibold text-white transition hover:bg-navy-700 disabled:cursor-not-allowed disabled:opacity-50 ${ring}`;
const btnDanger = `inline-flex items-center gap-1.5 rounded-full bg-red-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40 ${ring}`;
const input = `rounded-lg border border-mist-200 bg-surface px-3 py-2 text-sm text-ink-900 ${ring}`;
const card = "gv-rise rounded-2xl border border-mist-200 bg-surface p-5 shadow-sm";
const heading = { color: "var(--color-ink-900)" } as const;

const MOTION_CSS = `
@keyframes gv-rise { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
@keyframes gv-reveal { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: none; } }
.gv-rise { animation: gv-rise .45s cubic-bezier(.2,.7,.2,1) both; }
.gv-reveal { animation: gv-reveal .3s ease-out both; }
`;

function msg(e: unknown) {
  return e instanceof Error ? e.message : "That didn't work.";
}

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "?";

function SectionHead({ id, icon, title, hint, tone = "navy" }: { id: string; icon: ReactNode; title: string; hint?: ReactNode; tone?: "navy" | "ember" | "red" }) {
  const tones = { navy: "bg-navy-800 text-white", ember: "bg-ember-100 text-ember-600", red: "bg-red-50 text-red-700" };
  return (
    <div className="mb-4 flex items-start gap-3">
      <span aria-hidden="true" className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tones[tone]}`}>{icon}</span>
      <div>
        <h2 id={id} className="font-display text-base font-bold" style={heading}>{title}</h2>
        {hint && <p className="mt-0.5 max-w-3xl text-sm text-ink-500">{hint}</p>}
      </div>
    </div>
  );
}

function Banner({ kind, children, onClose }: { kind: "ok" | "err"; children: ReactNode; onClose?: () => void }) {
  const ok = kind === "ok";
  return (
    <p role={ok ? "status" : "alert"} className={`gv-reveal flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-sm ${ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"}`}>
      <span className="flex items-center gap-2">{ok ? <CheckCircle2 size={16} aria-hidden="true" /> : <AlertCircle size={16} aria-hidden="true" />}{children}</span>
      {onClose && <button type="button" onClick={onClose} aria-label="Dismiss message" className={`rounded-full px-2 text-lg leading-none hover:bg-black/5 ${ring}`}>×</button>}
    </p>
  );
}

function Locks() {
  const [rows, setRows] = useState<PeriodLockRow[] | null>(null);
  const [period, setPeriod] = useState("");
  const [reason, setReason] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<"lock" | "reopen" | null>(null);
  const load = useCallback(() => getLocks().then((d) => setRows(d.items)).catch((e) => { setRows((r) => r ?? []); setErr(msg(e)); }), []);
  useEffect(() => {
    load();
  }, [load]);
  const run = async (which: "lock" | "reopen", fn: () => Promise<string>) => {
    setErr(null);
    setNote(null);
    setBusy(which);
    try {
      setNote(await fn());
      load();
    } catch (e) {
      setErr(msg(e));
    } finally {
      setBusy(null);
    }
  };
  const locked = rows?.filter((r) => r.status === "locked").length ?? 0;
  return (
    <section aria-labelledby="locks-h" className={card}>
      <SectionHead id="locks-h" icon={<Lock size={18} />} title="Period locks" hint="Lock finished months once they are checked. Entries, verification and imports for a locked month are refused until you reopen it with a reason." />
      <div className="flex flex-wrap items-end gap-3 rounded-xl bg-mist-50 p-3">
        <label className="text-xs text-ink-700"><span className="mb-1 block font-semibold">Period <span className="font-normal text-ink-500">(2026-03, 2026-Q1 …)</span></span><input value={period} onChange={(e) => setPeriod(e.target.value)} className={`${input} w-48`} maxLength={30} placeholder="2026-03" /></label>
        <label className="min-w-[14rem] flex-1 text-xs text-ink-700"><span className="mb-1 block font-semibold">Reason <span className="font-normal text-ink-500">(needed to reopen, at least 5 characters)</span></span><input value={reason} onChange={(e) => setReason(e.target.value)} className={`${input} w-full`} maxLength={300} placeholder="Why does this month need to reopen?" /></label>
        <div className="flex gap-2">
          <button className={btnPrimary} disabled={!period || busy !== null} onClick={() => run("lock", async () => `Locked: ${(await lockPeriod(period)).locked.join(", ") || "already locked"}`)}>
            {busy === "lock" ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <Lock size={13} aria-hidden="true" />} Lock
          </button>
          <button className={btn} disabled={!period || reason.trim().length < 5 || busy !== null} onClick={() => run("reopen", async () => `Reopened: ${(await reopenPeriod(period, reason)).reopened.join(", ") || "nothing was locked"}`)}>
            {busy === "reopen" ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <LockOpen size={13} aria-hidden="true" />} Reopen
          </button>
        </div>
      </div>
      <div className="mt-3 space-y-2">
        {note && <Banner kind="ok" onClose={() => setNote(null)}>{note}</Banner>}
        {err && <Banner kind="err">{err}</Banner>}
      </div>

      <div className="mt-4 flex items-center justify-between">
        <h3 className="text-xs font-bold uppercase tracking-wide text-ink-500">Month locks</h3>
        {rows && rows.length > 0 && <p className="text-xs text-ink-500"><b className="text-ink-900">{locked}</b> locked · {rows.length - locked} open</p>}
      </div>
      {rows === null ? (
        <div role="status" aria-label="Loading locks" className="mt-2 h-16 animate-pulse rounded-xl bg-mist-50" />
      ) : rows.length === 0 ? (
        <p className="mt-2 rounded-xl border border-dashed border-mist-200 px-4 py-5 text-center text-sm text-ink-500">No months have been locked yet.</p>
      ) : (
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <caption className="sr-only">Month locks</caption>
            <thead><tr className="text-[11px] font-semibold uppercase tracking-wide text-ink-500"><th scope="col" className="py-2 pr-3">Month</th><th scope="col" className="py-2 pr-3">Status</th><th scope="col" className="py-2 pr-3">By</th><th scope="col" className="py-2">Reopen reason</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.month} className="border-t border-mist-100 text-ink-700 transition-colors hover:bg-mist-50">
                  <td className="py-2.5 pr-3 font-semibold text-ink-900">{r.month}</td>
                  <td className="py-2.5 pr-3">
                    {r.status === "locked"
                      ? <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700"><Lock size={11} aria-hidden="true" />locked</span>
                      : <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700"><LockOpen size={11} aria-hidden="true" />{r.status}</span>}
                  </td>
                  <td className="py-2.5 pr-3">{r.status === "locked" ? r.locked_by : r.reopened_by}</td>
                  <td className="py-2.5 text-ink-500">{r.reopen_reason ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Retention({ isAdmin }: { isAdmin: boolean }) {
  const [data, setData] = useState<RetentionCandidates | null>(null);
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const load = useCallback(() => getRetentionCandidates().then(setData).catch((e) => setErr(msg(e))), []);
  useEffect(() => {
    load();
  }, [load]);
  return (
    <section aria-labelledby="ret-h" className={card}>
      <SectionHead
        id="ret-h" icon={<UserX size={18} />} title="Retention" tone="red"
        hint={`Records are kept for ${data?.retention_years ?? 7} years after a person leaves. Nothing is removed automatically.`}
      />
      <p className="flex gap-2 rounded-xl bg-mist-50 p-3 text-sm text-ink-700">
        <Info size={16} className="mt-0.5 shrink-0 text-ink-500" aria-hidden="true" />
        <span>{isAdmin ? "An administrator can anonymise one person: name, employee number, login link, notes, comments and uploaded files are removed; the figures stay as statistics. This can't be undone." : "Only an administrator can anonymise."}</span>
      </p>
      <div className="mt-3 space-y-2">
        {note && <Banner kind="ok" onClose={() => setNote(null)}>{note}</Banner>}
        {err && <Banner kind="err">{err}</Banner>}
      </div>
      {data === null ? (
        !err && <div role="status" aria-label="Loading retention" className="mt-3 h-14 animate-pulse rounded-xl bg-mist-50" />
      ) : data.items.length === 0 ? (
        <p className="mt-3 flex items-center gap-2 text-sm text-ink-700"><CheckCircle2 size={16} className="text-emerald-600" aria-hidden="true" /> Nobody is past the retention period.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {data.items.map((p) => (
            <li key={p.profile_id} className="flex flex-wrap items-end gap-3 rounded-xl border border-mist-200 p-3 text-sm">
              <span className="mr-auto flex items-center gap-3">
                <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-full bg-mist-100 text-xs font-bold text-ink-700">{initials(p.name)}</span>
                <span><b className="text-ink-900">{p.name}</b><span className="block text-xs text-ink-500">left {p.exit_date}</span></span>
              </span>
              {isAdmin && (
                <>
                  <label className="text-xs text-ink-700"><span className="mb-1 block font-semibold">Type ANONYMISE</span><input value={typed[p.profile_id] ?? ""} onChange={(e) => setTyped({ ...typed, [p.profile_id]: e.target.value })} className={`${input} w-40`} maxLength={20} /></label>
                  <button className={btnDanger} disabled={typed[p.profile_id] !== "ANONYMISE" || busyId !== null} onClick={async () => {
                    setErr(null);
                    setBusyId(p.profile_id);
                    try {
                      const r = await anonymiseLeaver(p.profile_id, "ANONYMISE");
                      setNote(`Anonymised: ${r.files} file(s) and ${r.text_fields} text field(s) removed.`);
                      load();
                    } catch (e) {
                      setErr(msg(e));
                    } finally {
                      setBusyId(null);
                    }
                  }}>
                    {busyId === p.profile_id ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <Trash2 size={13} aria-hidden="true" />} Anonymise
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ChannelTile({ icon, name, on }: { icon: ReactNode; name: string; on: boolean }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-mist-200 p-3">
      <span aria-hidden="true" className={`flex h-9 w-9 items-center justify-center rounded-lg ${on ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>{icon}</span>
      <div>
        <p className="text-sm font-semibold text-ink-900">{name}</p>
        <p className={`flex items-center gap-1 text-xs font-semibold ${on ? "text-emerald-700" : "text-amber-800"}`}>{on ? <CheckCircle2 size={12} aria-hidden="true" /> : <AlertTriangle size={12} aria-hidden="true" />}{on ? "set up" : "not set up"}</p>
      </div>
    </div>
  );
}

function Delivery() {
  const [d, setD] = useState<DeliveryReport | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "failed">("loading");
  useEffect(() => {
    getDeliveryReport().then((r) => { setD(r); setState("ok"); }).catch(() => setState("failed"));
  }, []);
  if (state === "failed") return null;
  if (!d) return <div role="status" aria-label="Loading reminders" className="h-40 animate-pulse rounded-2xl border border-mist-200 bg-surface" />;
  return (
    <section aria-labelledby="deliv-h" className={card}>
      <SectionHead id="deliv-h" icon={<BellRing size={18} />} title="Email and SMS reminders" tone="ember" hint={`Delivery over the last 14 days (since ${d.since}).`} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <ChannelTile icon={<Mail size={17} />} name="Email" on={d.email_configured} />
        <ChannelTile icon={<MessageSquare size={17} />} name="SMS" on={d.sms_configured} />
      </div>
      {d.counts.length === 0 ? <p className="mt-3 text-sm text-ink-500">Nothing has been sent yet.</p> : (
        <ul className="mt-3 flex flex-wrap gap-2 text-sm">
          {d.counts.map((c) => (
            <li key={`${c.channel}-${c.status}`} className="rounded-xl bg-mist-50 px-3 py-2"><b className="mr-1 text-lg tabular-nums text-ink-900">{c.count}</b><span className="text-ink-700">{c.channel}: {c.status}</span></li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Notice() {
  const [d, setD] = useState<{ version: string; items: { profile_id: string; name: string }[] } | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "failed">("loading");
  const [all, setAll] = useState(false);
  const listRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    getNoticeOutstanding().then((r) => { setD(r); setState("ok"); }).catch(() => setState("failed"));
  }, []);
  if (state === "failed") return null;
  if (!d) return <div role="status" aria-label="Loading notice" className="h-40 animate-pulse rounded-2xl border border-mist-200 bg-surface" />;
  const LIMIT = 12;
  const names = all ? d.items : d.items.slice(0, LIMIT);
  return (
    <section aria-labelledby="notice-out-h" className={card}>
      <SectionHead id="notice-out-h" icon={<ShieldCheck size={18} />} title={`Data-use notice (version ${d.version})`} tone={d.items.length === 0 ? "navy" : "ember"} hint="Everyone with a login is asked to acknowledge how staff performance data is used." />
      {d.items.length === 0 ? (
        <p className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800"><CheckCircle2 size={16} aria-hidden="true" /> Everyone with a login has acknowledged it.</p>
      ) : (
        <>
          <p className="mb-3 text-sm text-ink-700"><b className="text-2xl tabular-nums text-ink-900">{d.items.length}</b> not yet acknowledged:</p>
          {/* A long list scrolls inside a fixed-height box, so "Show all" never makes the card taller or pushes its neighbour. */}
          <ul
            ref={listRef}
            className={`flex flex-wrap content-start gap-2 ${d.items.length > LIMIT ? "h-52 overflow-y-auto pr-1" : ""}`}
            {...(d.items.length > LIMIT ? { tabIndex: 0, "aria-label": "People who have not acknowledged the notice" } : {})}
          >
            {names.map((i) => (
              <li key={i.profile_id} className="gv-reveal inline-flex items-center gap-2 rounded-full border border-mist-200 bg-mist-50 py-1 pl-1 pr-3 text-xs text-ink-900">
                <span aria-hidden="true" className="flex h-6 w-6 items-center justify-center rounded-full bg-navy-800 text-[10px] font-bold text-white">{initials(i.name)}</span>{i.name}
              </li>
            ))}
          </ul>
          {d.items.length > LIMIT && (
            <button type="button" onClick={() => { setAll((v) => !v); listRef.current?.scrollTo({ top: 0 }); }} aria-expanded={all} className={`mt-3 text-xs font-semibold text-ink-700 underline ${ring}`}>{all ? "Show fewer" : `Show all ${d.items.length}`}</button>
          )}
        </>
      )}
    </section>
  );
}

export default function AdminPerformanceGovernance() {
  usePageMeta("Performance governance");
  const { can, ready } = usePerformanceCapabilities();
  const show = { locks: can("locks.manage"), notice: can("governance.notice"), delivery: can("notifications.status"), retention: can("retention.view") };
  return (
    <div className="space-y-3">
      <style>{MOTION_CSS}</style>
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-ember-100 text-ember-600"><ShieldCheck size={20} /></span>
        <div>
          <h1 className="font-display text-xl font-bold" style={heading}>Governance</h1>
          <p className="text-sm text-ink-500">Period locks, the staff data-use notice and the retention period.</p>
        </div>
      </div>
      {ready && !Object.values(show).some(Boolean) && <p className="rounded-xl border border-dashed border-mist-200 bg-surface p-5 text-sm text-ink-500">You don't have permission to use anything on this page.</p>}
      {show.locks && <Locks />}
      {(show.notice || show.delivery) && (
        <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
          {show.notice && <Notice />}
          {show.delivery && <Delivery />}
        </div>
      )}
      {show.retention && <Retention isAdmin={can("retention.anonymise")} />}
    </div>
  );
}