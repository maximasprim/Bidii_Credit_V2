import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, ChevronDown, ChevronRight, Download, Loader2, Search, X } from "lucide-react";
import { adminDownloadFile, adminGet } from "../../lib/adminApi";
import Pagination from "../../components/admin/Pagination";

type Entry = {
  id: string;
  created_at: string;
  actor_username: string;
  actor_role: string | null;
  action: string;
  area: string;
  area_label: string;
  summary: string;
  entity_id: string | null;
  method: string | null;
  path: string | null;
  status_code: number | null;
  outcome: "ok" | "failed" | "denied";
  ip: string | null;
  user_agent: string | null;
  details: Record<string, unknown> | null;
};
type Page = { items: Entry[]; total: number; page: number; page_size: number };
type Options = { users: string[]; areas: { value: string; label: string }[]; actions: string[] };
type Filters = { q: string; user: string; area: string; action: string; outcome: string; date_from: string; date_to: string };

const EMPTY: Filters = { q: "", user: "", area: "", action: "", outcome: "", date_from: "", date_to: "" };
const PAGE_SIZE = 50;

const ACTION_LABELS: Record<string, string> = {
  login: "Signed in",
  login_failed: "Sign-in failed",
  login_blocked: "Sign-in blocked",
  password_reset: "Password reset",
  password_reset_requested: "Reset requested",
  create: "Created",
  update: "Updated",
  delete: "Deleted",
  download: "Download / export",
  action: "Action",
};
const actionLabel = (a: string) => ACTION_LABELS[a] ?? a.replace(/_/g, " ");

const OUTCOME_STYLE: Record<Entry["outcome"], { label: string; color: string; bg: string }> = {
  ok: { label: "Done", color: "#15803D", bg: "rgba(22,163,74,.12)" },
  failed: { label: "Failed", color: "#B45309", bg: "rgba(217,119,6,.14)" },
  denied: { label: "Denied", color: "#B91C1C", bg: "rgba(220,38,38,.12)" },
};

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-KE", { timeZone: "Africa/Nairobi", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });

function query(f: Filters, extra: Record<string, string | number> = {}) {
  const p = new URLSearchParams();
  Object.entries({ ...f, ...extra }).forEach(([k, v]) => {
    if (v !== "" && v !== undefined) p.set(k, String(v));
  });
  return p.toString();
}

function OutcomeBadge({ outcome, code }: { outcome: Entry["outcome"]; code: number | null }) {
  const s = OUTCOME_STYLE[outcome];
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold" style={{ color: s.color, backgroundColor: s.bg }}>
      {s.label}
      {code && outcome !== "ok" ? <span className="font-normal opacity-70">{code}</span> : null}
    </span>
  );
}

function Details({ e }: { e: Entry }) {
  const rows: [string, string | null][] = [
    ["Request", e.method && e.path ? `${e.method} ${e.path}` : null],
    ["Record", e.entity_id],
    ["Role", e.actor_role],
    ["Address", e.ip],
    ["Browser", e.user_agent],
    ["Details", e.details ? JSON.stringify(e.details) : null],
  ];
  return (
    <dl className="grid gap-x-6 gap-y-1.5 text-xs sm:grid-cols-2">
      {rows
        .filter(([, v]) => v)
        .map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-ink-500">{k}</dt>
            <dd className="break-words font-medium text-ink-900">{v}</dd>
          </div>
        ))}
    </dl>
  );
}

export default function AdminAuditTrail() {
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [applied, setApplied] = useState<Filters>(EMPTY);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page | null>(null);
  const [options, setOptions] = useState<Options | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fetching, setFetching] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const seq = useRef(0);

  // The page appears once, with its filters and first rows together.
  useEffect(() => {
    const mine = ++seq.current;
    Promise.all([
      adminGet<Page>(`/api/admin/audit-trail?${query(applied, { page, page_size: PAGE_SIZE })}`),
      options ? Promise.resolve(options) : adminGet<Options>("/api/admin/audit-trail/filters"),
    ])
      .then(([d, o]) => {
        if (mine !== seq.current) return;
        setData(d);
        setOptions(o);
        setError(null);
        setFetching(false);
      })
      .catch((err) => {
        if (mine !== seq.current) return;
        setError(err.message ?? "Couldn't load the audit trail.");
        setFetching(false);
      });
    // `options` is only fetched once; re-running when it arrives would load the page twice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applied, page]);

  const apply = useCallback((next: Filters) => {
    setFetching(true);
    setPage(1);
    setApplied(next);
  }, []);

  function setField<K extends keyof Filters>(k: K, v: Filters[K]) {
    const next = { ...filters, [k]: v };
    setFilters(next);
    if (k !== "q") apply(next); // drop-downs and dates apply at once; the search box applies on Enter
  }

  async function exportCsv() {
    setExporting(true);
    try {
      await adminDownloadFile(`/api/admin/audit-trail/export.csv?${query(applied)}`, "audit-trail.csv");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't export the audit trail.");
    } finally {
      setExporting(false);
    }
  }

  if (!data && !error) {
    return (
      <div className="flex items-center justify-center py-24 text-ink-500">
        <Loader2 className="animate-spin" size={22} />
      </div>
    );
  }

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;
  const active = JSON.stringify(applied) !== JSON.stringify(EMPTY);
  const select = "min-w-0 rounded-xl border border-mist-200 bg-surface px-3 py-2 text-sm text-ink-900 focus:outline-none";

  return (
    <div>
      <div className="mb-4">
        <h1 className="text-lg font-bold text-ink-900">Audit Trail</h1>
        <p className="text-sm text-ink-500">Who did what in the dashboard, and when. Passwords and form contents are never recorded.</p>
      </div>

      <div className="mb-4 rounded-2xl border border-mist-200 bg-surface p-3 sm:p-4">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <form
            className="relative sm:col-span-2"
            onSubmit={(e) => {
              e.preventDefault();
              apply(filters);
            }}
          >
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-500" />
            <input
              value={filters.q}
              onChange={(e) => setField("q", e.target.value)}
              placeholder="Search, then press Enter"
              className={`${select} w-full pl-9`}
            />
          </form>
          <select value={filters.user} onChange={(e) => setField("user", e.target.value)} className={select} aria-label="Person">
            <option value="">Everyone</option>
            {options?.users.map((u) => (
              <option key={u} value={u}>{u}</option>
            ))}
          </select>
          <select value={filters.area} onChange={(e) => setField("area", e.target.value)} className={select} aria-label="Area">
            <option value="">All areas</option>
            {options?.areas.map((a) => (
              <option key={a.value} value={a.value}>{a.label}</option>
            ))}
          </select>
          <select value={filters.action} onChange={(e) => setField("action", e.target.value)} className={select} aria-label="Action">
            <option value="">All actions</option>
            {options?.actions.map((a) => (
              <option key={a} value={a}>{actionLabel(a)}</option>
            ))}
          </select>
          <select value={filters.outcome} onChange={(e) => setField("outcome", e.target.value)} className={select} aria-label="Result">
            <option value="">Any result</option>
            <option value="ok">Done</option>
            <option value="failed">Failed</option>
            <option value="denied">Denied</option>
          </select>
          <label className="flex items-center gap-2 text-xs text-ink-500">
            From
            <input type="date" value={filters.date_from} onChange={(e) => setField("date_from", e.target.value)} className={`${select} flex-1`} />
          </label>
          <label className="flex items-center gap-2 text-xs text-ink-500">
            To
            <input type="date" value={filters.date_to} onChange={(e) => setField("date_to", e.target.value)} className={`${select} flex-1`} />
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {active && (
            <button
              onClick={() => {
                setFilters(EMPTY);
                apply(EMPTY);
              }}
              className="flex items-center gap-1 rounded-full border border-mist-200 px-3 py-1 text-xs font-medium text-ink-700 hover:bg-mist-50"
            >
              <X size={12} /> Clear filters
            </button>
          )}
          <span className="text-xs text-ink-500">{data ? `${data.total.toLocaleString()} entries` : ""}</span>
          {fetching && <Loader2 size={14} className="animate-spin text-ink-500" />}
          <button
            onClick={exportCsv}
            disabled={exporting || !data?.total}
            className="ml-auto flex items-center gap-1.5 rounded-xl border border-mist-200 px-3 py-1.5 text-xs font-semibold text-ink-900 hover:bg-mist-50 disabled:opacity-50"
            title="Downloads up to 5,000 of the entries matching these filters (the download is recorded too)"
          >
            {exporting ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />} Export CSV
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 flex items-center gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle size={16} /> {error}
        </div>
      )}

      {data && data.items.length === 0 && !error && (
        <div className="rounded-2xl border border-mist-200 bg-surface px-6 py-14 text-center text-sm text-ink-500">
          {active ? "Nothing matches these filters." : "Nothing has been recorded yet. Sign-ins and changes made from now on will appear here."}
        </div>
      )}

      {data && data.items.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-mist-200 bg-surface">
          <table className="hidden w-full text-left text-sm md:table">
            <thead className="border-b border-mist-200 text-xs text-ink-500">
              <tr>
                <th className="w-8 py-2.5 pl-3" />
                <th className="px-3 py-2.5 font-medium">When (Nairobi)</th>
                <th className="px-3 py-2.5 font-medium">Who</th>
                <th className="px-3 py-2.5 font-medium">What</th>
                <th className="px-3 py-2.5 font-medium">Result</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((e) => {
                const isOpen = open === e.id;
                return (
                  <Fragment key={e.id}>
                    <tr onClick={() => setOpen(isOpen ? null : e.id)} className="cursor-pointer border-b border-mist-100 align-top last:border-0 hover:bg-mist-50">
                      <td className="py-3 pl-3 text-ink-500">{isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-xs text-ink-700">{when(e.created_at)}</td>
                      <td className="px-3 py-3">
                        <p className="font-semibold text-ink-900">{e.actor_username || "-"}</p>
                        {e.ip && <p className="text-xs text-ink-500">{e.ip}</p>}
                      </td>
                      <td className="px-3 py-3">
                        <p className="text-ink-900">{e.summary}</p>
                        <p className="text-xs text-ink-500">{[actionLabel(e.action), e.area_label].filter((x) => x && !e.summary.toLowerCase().includes(x.toLowerCase())).join(" · ")}</p>
                      </td>
                      <td className="px-3 py-3"><OutcomeBadge outcome={e.outcome} code={e.status_code} /></td>
                    </tr>
                    {isOpen && (
                      <tr className="border-b border-mist-100 bg-mist-50/60 last:border-0">
                        <td />
                        <td colSpan={4} className="px-3 py-3"><Details e={e} /></td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>

          <ul className="divide-y divide-mist-100 md:hidden">
            {data.items.map((e) => (
              <li key={e.id} className="px-4 py-3" onClick={() => setOpen(open === e.id ? null : e.id)}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink-900">{e.actor_username || "-"}</p>
                    <p className="text-sm text-ink-900">{e.summary}</p>
                    <p className="mt-0.5 text-xs text-ink-500">{when(e.created_at)}</p>
                  </div>
                  <OutcomeBadge outcome={e.outcome} code={e.status_code} />
                </div>
                {open === e.id && <div className="mt-3 border-t border-mist-100 pt-3"><Details e={e} /></div>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {data && (
        <Pagination
          meta={{ page: data.page, page_size: data.page_size, total: data.total, total_pages: totalPages }}
          onPageChange={(p) => {
            setFetching(true);
            setPage(p);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      )}
    </div>
  );
}
