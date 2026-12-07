import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, Loader2, Phone, Plus, Search, Trash2, X } from "lucide-react";
import { adminDelete, adminGet, adminPatch, adminPost, getCurrentAdminRole } from "../../lib/adminApi";
import Pagination, { type PageMeta } from "../../components/admin/Pagination";
import StatusBadge from "../../components/admin/StatusBadge";

type Task = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  area: string;
  progress: number;
  due_date: string | null;
  is_overdue: boolean;
  related_path: string | null;
  auto?: boolean;
  assigned_to_id: string | null;
  assigned_to_name: string | null;
  created_by_name: string | null;
  created_at: string;
  can_edit: boolean;
  can_delete: boolean;
  can_reassign: boolean;
  read_only?: boolean; // only visible because it belongs to someone on your team: view, don't touch
};
type TaskUpdateRow = {
  id: string;
  author_name: string | null;
  note: string | null;
  old_status: string | null;
  new_status: string | null;
  progress: number | null;
  created_at: string;
};
type LoanNote = { id: string; body: string; author_name: string; created_at: string };
type TaskDetail = Task & { updates: TaskUpdateRow[]; loan_notes?: LoanNote[] };
type Summary = {
  scope?: string;
  tasks: { by_status: Record<string, number>; total: number; open: number; overdue: number; due_soon: number; average_open_progress: number; percent_done: number };
  platform: Record<string, { by_status: Record<string, number>; total: number; open: number; percent_closed: number }>;
};
type Person = { user_id: string; username: string; full_name?: string | null; role: string; open_tasks: number; in_progress: number; blocked: number; done: number; overdue: number; average_progress: number; open_loan_applications: number };
type Workload = { people: Person[]; unassigned_open_tasks: number | null };
type TeamAccess = { can_view: boolean; can_assign: boolean; team_size: number; members: { user_id: string; username: string; full_name: string }[] };
type Assignment = { id: string; full_name: string; phone: string; product_name: string; tier_label: string; amount: number; status: string; created_at: string; link_path: string };
type UserLite = { id: string; username: string; full_name?: string | null; role: string; is_active: boolean };
// People are easier to recognise by their full name; fall back to the username when there isn't one.
const who = (p: { username: string; full_name?: string | null }) => p.full_name?.trim() || p.username;

const STATUSES = ["todo", "in_progress", "blocked", "done", "cancelled"];
const PRIORITIES = ["low", "medium", "high", "urgent"];
const AREAS = ["general", "loans", "careers", "recruitment", "performance", "content", "operations"];
const label = (s: string) => {
  const t = s.replace(/_/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const PRIORITY_COLOR: Record<string, string> = { low: "#6B7280", medium: "#2563EB", high: "#D97706", urgent: "#DC2626" };
const fmtDate = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" }) : "-");

function telHref(raw: string): string {
  const d = raw.replace(/[^\d+]/g, "");
  if (d.startsWith("+")) return `tel:${d}`;
  if (d.startsWith("254")) return `tel:+${d}`;
  if (d.startsWith("0")) return `tel:+254${d.slice(1)}`;
  return `tel:${d}`;
}

function ProgressBar({ value, wide }: { value: number; wide?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <div className={`h-2 overflow-hidden rounded-full bg-mist-200 ${wide ? "flex-1" : "w-24"}`}>
        <div className="h-full rounded-full" style={{ width: `${value}%`, backgroundColor: value >= 100 ? "#16A34A" : "var(--color-ember-500, #F97316)" }} />
      </div>
      <span className="tabular text-xs text-ink-500">{value}%</span>
    </div>
  );
}

// Shared look for "loading / nothing here" messages: a bordered box on phones (where the list is cards),
// plain inside the bordered table container on large screens.
const MSG = "rounded-2xl border border-mist-200 bg-surface p-6 text-sm text-ink-500 lg:border-0";

type Tab = "mine" | "assignments" | "created" | "all" | "workload" | "team" | "teamload";

export default function AdminTasks() {
  const isAdmin = getCurrentAdminRole() === "admin";
  const [tab, setTab] = useState<Tab>("mine");
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("open");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [areaFilter, setAreaFilter] = useState("");
  const [assigneeFilter, setAssigneeFilter] = useState("");
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");

  const [items, setItems] = useState<Task[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [workload, setWorkload] = useState<Workload | null>(null);
  const [assignments, setAssignments] = useState<{ total: number; items: Assignment[] } | null>(null);
  const [users, setUsers] = useState<UserLite[]>([]);
  const [teamAccess, setTeamAccess] = useState<TeamAccess | null>(null); // null until known (and for everyone without a team view)
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [booted, setBooted] = useState(false); // false until the first load finishes, so the page appears all at once
  const [extrasReady, setExtrasReady] = useState(false); // the small lookups behind the tab bar (people list / team access) have answered
  const [shownTab, setShownTab] = useState<Tab | null>(null); // the tab the data on screen belongs to, so one tab's data never shows under another
  const summaryKeyRef = useRef("");

  const [showCreate, setShowCreate] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const reload = useCallback(() => setReloadTick((n) => n + 1), []);

  async function deleteTask(t: Task) {
    const warning = t.auto ? "\n\nThis task was created by the system, so it comes back while the record behind it is still open. To clear it for good, close or delete that record instead." : "";
    if (!window.confirm(`Delete "${t.title}"? This can't be undone.${warning}`)) return;
    try {
      await adminDelete(`/api/admin/tasks/${t.id}`);
      reload();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Couldn't delete the task.");
    }
  }

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  // Two small lookups the tab bar depends on: admins need the people list (for the assignee filter), everyone else needs to know whether they
  // get the team tabs (administrators already have "All tasks" and "Team workload"). The page waits for whichever applies, so the tab bar
  // never changes shape after it appears. A failed lookup just means the page works without it, as before.
  useEffect(() => {
    let live = true;
    const req = isAdmin
      ? adminGet<{ items: UserLite[] }>("/api/admin/users").then((r) => {
          if (live) setUsers(r.items.filter((u) => u.is_active));
        })
      : adminGet<TeamAccess>("/api/admin/tasks/team-access").then((r) => {
          if (live) setTeamAccess(r);
        });
    req.catch(() => {}).finally(() => {
      if (live) setExtrasReady(true);
    });
    return () => {
      live = false;
    };
  }, [isAdmin]);
  const showTeamTabs = !isAdmin && !!teamAccess?.can_view && teamAccess.team_size > 0;
  const canAssignTeam = !isAdmin && !!teamAccess?.can_assign && teamAccess.members.length > 0;

  const summaryScope = tab === "all" || tab === "workload" ? "all" : tab === "created" ? "created" : tab === "team" || tab === "teamload" ? "team" : "mine";
  // The stat cards and the list/table are fetched together and applied in ONE state update, so the page
  // never shows one before the other. (The summary only depends on the tab's scope, so it's re-fetched
  // only when that scope changes or after an edit - not on every filter or page change.)
  useEffect(() => {
    let live = true;
    setLoading(true);
    setError(null);
    const summaryKey = `${summaryScope}:${reloadTick}`;
    const summaryReq: Promise<Summary | null> =
      summaryKeyRef.current === summaryKey
        ? Promise.resolve(null)
        : adminGet<Summary>(`/api/admin/tasks/summary?scope=${summaryScope}`).catch(() => null);
    let mainReq: Promise<() => void>;
    if (tab === "workload" || tab === "teamload") {
      mainReq = adminGet<Workload>(tab === "teamload" ? "/api/admin/tasks/workload/team" : "/api/admin/tasks/workload").then((r) => () => setWorkload(r));
    } else if (tab === "assignments") {
      mainReq = adminGet<{ total: number; items: Assignment[] }>("/api/admin/tasks/assignments").then((r) => () => setAssignments(r));
    } else {
      const qs = new URLSearchParams({ scope: tab, page: String(page), page_size: "15" });
      if (statusFilter) qs.set("status", statusFilter);
      if (priorityFilter) qs.set("priority", priorityFilter);
      if (areaFilter) qs.set("area", areaFilter);
      if (assigneeFilter && (tab === "all" || tab === "team")) qs.set("assignee", assigneeFilter);
      if (overdueOnly) qs.set("overdue", "true");
      if (search) qs.set("q", search);
      mainReq = adminGet<{ items: Task[]; meta: PageMeta }>(`/api/admin/tasks?${qs}`).then((r) => () => {
        setItems(r.items);
        setMeta(r.meta);
      });
    }
    Promise.all([mainReq, summaryReq])
      .then(([apply, sum]) => {
        if (!live) return;
        apply();
        if (sum) {
          setSummary(sum);
          summaryKeyRef.current = summaryKey;
        }
        setShownTab(tab);
        setLoading(false);
        setBooted(true);
      })
      .catch((e) => {
        if (!live) return;
        setError(e instanceof Error ? e.message : "Couldn't load tasks.");
        setShownTab(tab);
        setLoading(false);
        setBooted(true);
      });
    return () => {
      live = false;
    };
  }, [tab, page, statusFilter, priorityFilter, areaFilter, assigneeFilter, overdueOnly, search, reloadTick, summaryScope]);

  const tabs: { key: Tab; label: string; adminOnly?: boolean; teamOnly?: boolean }[] = [
    { key: "mine", label: "My tasks" },
    { key: "assignments", label: "My loan assignments" },
    { key: "created", label: "Created by me" },
    { key: "all", label: "All tasks", adminOnly: true },
    { key: "workload", label: "Team workload", adminOnly: true },
    { key: "team", label: "My team's tasks", teamOnly: true },
    { key: "teamload", label: "My team's workload", teamOnly: true },
  ];
  const visibleTabs = tabs.filter((t) => (!t.adminOnly || isAdmin) && (!t.teamOnly || showTeamTabs));
  const isWorkloadTab = tab === "workload" || tab === "teamload";
  const showFilters = !isWorkloadTab && tab !== "assignments";
  // Picking a person in the workload table jumps to that person's open tasks in the matching list.
  const openPersonTasks = (userId: string) => {
    setAssigneeFilter(userId);
    setStatusFilter("open");
    setTab(tab === "teamload" ? "team" : "all");
    setPage(1);
  };
  const sel = "w-full min-w-0 rounded-xl border border-mist-200 bg-surface px-3 py-2 text-sm text-ink-700 focus:outline-none sm:w-auto";

  // The whole page (tab bar, stat cards, list) appears in one go: first load, and whenever you switch to another tab.
  // Changing a filter or page inside the same tab keeps what is on screen (slightly dimmed) until the new results are ready.
  const pageReady = extrasReady && booted && shownTab === tab;

  return (
    <div>
      {extrasReady && (
      <div className="mb-2 flex items-center gap-2 md:flex-wrap">
        {/* Phones: the tabs collapse into one dropdown that shares a row with "New task". */}
        <select
          value={tab}
          onChange={(e) => {
            setTab(e.target.value as Tab);
            setPage(1);
          }}
          aria-label="Choose tasks view"
          className="min-w-0 flex-1 rounded-xl border border-mist-200 bg-surface px-3 py-2.5 text-sm font-semibold text-ink-900 focus:outline-none md:hidden"
        >
          {visibleTabs.map((t) => (
            <option key={t.key} value={t.key}>{t.label}</option>
          ))}
        </select>
        {/* Tablets and up: the original tab pills. */}
        <div className="hidden md:contents">
          {visibleTabs.map((t) => (
              <button
                key={t.key}
                onClick={() => {
                  setTab(t.key);
                  setPage(1);
                }}
                className={`rounded-full px-4 py-1.5 text-sm font-medium ${tab === t.key ? "text-white" : "border border-mist-200 bg-surface text-ink-700 hover:bg-mist-50"}`}
                style={tab === t.key ? { backgroundColor: "var(--color-navy-950)" } : undefined}
              >
                {t.label}
              </button>
            ))}
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-sm font-semibold text-white md:ml-auto md:py-2"
          style={{ backgroundColor: "var(--color-ember-600, #EA580C)" }}
        >
          <Plus size={14} /> New task
        </button>
      </div>
      )}

      {!pageReady ? (
        <p className={MSG}>Loading…</p>
      ) : (
        <>
      {summary && (
        <div className="mb-2 grid grid-cols-2 gap-1 sm:gap-1 lg:grid-cols-4">
          {[
            { k: "Open tasks", v: summary.tasks.open },
            { k: "Overdue", v: summary.tasks.overdue, warn: summary.tasks.overdue > 0 },
            { k: "Due in 3 days", v: summary.tasks.due_soon },
            { k: "Completed", v: `${summary.tasks.percent_done}%` },
          ].map((c) => (
            <div key={c.k} className="rounded-2xl border border-mist-200 bg-surface p-4">
              <p className="text-xs text-ink-500">{c.k}</p>
              <p className="tabular mt-1 text-2xl font-bold" style={{ color: c.warn ? "#DC2626" : "var(--color-ink-900)" }}>
                {c.v}
              </p>
            </div>
          ))}
        </div>
      )}

      {summary && summary.scope !== "team" && Object.keys(summary.platform).length > 0 && (
        <div className="mb-5 grid gap-3 md:grid-cols-2">
          {Object.entries(summary.platform).map(([name, p]) => (
            <div key={name} className="rounded-2xl border border-mist-200 bg-surface p-4">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-semibold" style={{ color: "var(--color-ink-900)" }}>
                  {label(name)} on the platform
                </p>
                <span className="text-xs text-ink-500">
                  {p.open} open of {p.total}
                </span>
              </div>
              <ProgressBar value={p.percent_closed} />
              <div className="mt-3 flex flex-wrap gap-1.5">
                {Object.entries(p.by_status).map(([s, n]) => (
                  <StatusBadge key={s} status={s} label={`${label(s)}: ${n}`} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {showFilters && (
        <div className="mb-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-3">
          <div className="relative col-span-2 w-full sm:w-64">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-500" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search tasks…"
              className="w-full rounded-xl border border-mist-200 bg-surface py-2 pl-9 pr-3 text-sm text-ink-700 focus:outline-none"
            />
          </div>
          <select className={sel} value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
            <option value="open">Open</option>
            <option value="">All statuses</option>
            {STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
          </select>
          <select className={sel} value={priorityFilter} onChange={(e) => { setPriorityFilter(e.target.value); setPage(1); }}>
            <option value="">All priorities</option>
            {PRIORITIES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
          </select>
          <select className={`${sel} ${tab === "all" || tab === "team" ? "" : "col-span-2 sm:col-span-1"}`} value={areaFilter} onChange={(e) => { setAreaFilter(e.target.value); setPage(1); }}>
            <option value="">All areas</option>
            {AREAS.map((s) => <option key={s} value={s}>{label(s)}</option>)}
          </select>
          {(tab === "all" || tab === "team") && (
            <select className={`${sel} sm:max-w-[12rem]`} value={assigneeFilter} onChange={(e) => { setAssigneeFilter(e.target.value); setPage(1); }}>
              <option value="">{tab === "team" ? "My whole team" : "Everyone"}</option>
              {tab === "team"
                ? (teamAccess?.members ?? []).map((m) => <option key={m.user_id} value={m.user_id}>{who(m)}</option>)
                : users.map((u) => <option key={u.id} value={u.id}>{who(u)}</option>)}
            </select>
          )}
          <label className="col-span-2 flex items-center gap-1.5 py-1 text-sm text-ink-700 sm:col-span-1 sm:py-0">
            <input type="checkbox" checked={overdueOnly} onChange={(e) => { setOverdueOnly(e.target.checked); setPage(1); }} />
            Overdue only
          </label>
        </div>
      )}

      {error && (
        <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-600">
          <AlertCircle size={16} /> {error}
        </div>
      )}

      <div aria-busy={loading} className={`lg:overflow-x-auto lg:rounded-2xl lg:border lg:border-mist-200 lg:bg-surface transition-opacity ${loading ? "opacity-60" : ""}`}>
        {isWorkloadTab ? (
          workload && (
            <>
            <ul className="grid gap-3 md:grid-cols-2 lg:hidden">
              {workload.people.map((p) => (
                <li key={p.user_id}>
                  <button
                    type="button"
                    onClick={() => openPersonTasks(p.user_id)}
                    className="block w-full rounded-2xl border border-mist-200 bg-surface p-4 text-left hover:bg-mist-50"
                  >
                    <p className="font-semibold" style={{ color: "var(--color-ink-900)" }}>{who(p)}</p>
                    <p className="text-xs text-ink-500">{label(p.role)}</p>
                    <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                      {[
                        { k: "Open", v: p.open_tasks },
                        { k: "In progress", v: p.in_progress },
                        { k: "Blocked", v: p.blocked },
                        { k: "Overdue", v: p.overdue, warn: p.overdue > 0 },
                        { k: "Done", v: p.done },
                        { k: "Open loans", v: p.open_loan_applications },
                      ].map((c) => (
                        <div key={c.k} className="rounded-xl bg-mist-50 px-2 py-2">
                          <dd className="tabular text-base font-semibold" style={{ color: c.warn ? "#DC2626" : "var(--color-ink-900)" }}>{c.v}</dd>
                          <dt className="text-[11px] text-ink-500">{c.k}</dt>
                        </div>
                      ))}
                    </dl>
                    <div className="mt-3"><ProgressBar value={p.average_progress} wide /></div>
                  </button>
                </li>
              ))}
              {workload.unassigned_open_tasks !== null && (
                <li className="px-1 text-sm text-ink-500 md:col-span-2">
                  Unassigned open tasks: <b>{workload.unassigned_open_tasks}</b>
                </li>
              )}
            </ul>
            <table className="hidden w-full min-w-[760px] text-left text-sm lg:table">
              <thead className="text-xs text-ink-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Person</th>
                  <th className="px-4 py-3 font-medium">Open</th>
                  <th className="px-4 py-3 font-medium">In progress</th>
                  <th className="px-4 py-3 font-medium">Blocked</th>
                  <th className="px-4 py-3 font-medium">Overdue</th>
                  <th className="px-4 py-3 font-medium">Done</th>
                  <th className="px-4 py-3 font-medium">Avg progress</th>
                  <th className="px-4 py-3 font-medium">Open loans</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-mist-200">
                {workload.people.map((p) => (
                  <tr
                    key={p.user_id}
                    className="cursor-pointer hover:bg-mist-50"
                    onClick={() => openPersonTasks(p.user_id)}
                    title="Show this person's open tasks"
                  >
                    <td className="px-4 py-3">
                      <p className="font-semibold" style={{ color: "var(--color-ink-900)" }}>{who(p)}</p>
                      <p className="text-xs text-ink-500">{label(p.role)}</p>
                    </td>
                    <td className="tabular px-4 py-3">{p.open_tasks}</td>
                    <td className="tabular px-4 py-3">{p.in_progress}</td>
                    <td className="tabular px-4 py-3">{p.blocked}</td>
                    <td className="tabular px-4 py-3" style={{ color: p.overdue ? "#DC2626" : undefined }}>{p.overdue}</td>
                    <td className="tabular px-4 py-3">{p.done}</td>
                    <td className="px-4 py-3"><ProgressBar value={p.average_progress} /></td>
                    <td className="tabular px-4 py-3">{p.open_loan_applications}</td>
                  </tr>
                ))}
                {workload.unassigned_open_tasks !== null && (
                  <tr>
                    <td className="px-4 py-3 text-ink-500" colSpan={8}>
                      Unassigned open tasks: <b>{workload.unassigned_open_tasks}</b>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </>
          )
        ) : tab === "assignments" ? (
          !assignments || assignments.items.length === 0 ? (
            <p className={MSG}>No open loan applications are assigned to you.</p>
          ) : (
            <>
            <ul className="grid gap-3 md:grid-cols-2 lg:hidden">
              {assignments.items.map((a) => (
                <li key={a.id} className="rounded-2xl border border-mist-200 bg-surface p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="break-words font-semibold" style={{ color: "var(--color-ink-900)" }}>{a.full_name}</p>
                      <p className="mt-0.5 text-[11px] text-ink-500">{fmtDate(a.created_at)}</p>
                    </div>
                    <StatusBadge status={a.status} label={label(a.status)} />
                  </div>
                  <div className="mt-3 flex items-start justify-between gap-3 rounded-xl bg-mist-50 px-3 py-2.5">
                    <p className="tabular text-base font-semibold" style={{ color: "var(--color-ink-900)" }}>KSh {Number(a.amount).toLocaleString()}</p>
                    <div className="text-right">
                      <p className="text-sm">{a.product_name}</p>
                      <p className="text-xs text-ink-500">{a.tier_label}</p>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <a href={telHref(a.phone)} className="flex items-center justify-center gap-1.5 rounded-lg bg-green-50 px-3 py-2 text-sm font-semibold text-green-700 hover:bg-green-100">
                      <Phone size={14} /> Call
                    </a>
                    <Link to={a.link_path} className="flex items-center justify-center rounded-lg border border-mist-200 bg-surface px-3 py-2 text-sm font-semibold text-ember-600 hover:bg-mist-50">
                      Open
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
            <table className="hidden w-full min-w-[720px] text-left text-sm lg:table">
              <thead className="text-xs text-ink-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Applicant</th>
                  <th className="px-4 py-3 font-medium">Product</th>
                  <th className="px-4 py-3 font-medium">Amount</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium" />
                </tr>
              </thead>
              <tbody className="divide-y divide-mist-200">
                {assignments.items.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold" style={{ color: "var(--color-ink-900)" }}>{a.full_name}</p>
                      <a href={telHref(a.phone)} className="inline-flex items-center gap-1 text-xs text-green-700 hover:underline">
                        <Phone size={11} /> {a.phone}
                      </a>
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-500">{a.product_name}<br />{a.tier_label}</td>
                    <td className="tabular px-4 py-3">KSh {Number(a.amount).toLocaleString()}</td>
                    <td className="px-4 py-3"><StatusBadge status={a.status} label={label(a.status)} /></td>
                    <td className="px-4 py-3 whitespace-nowrap text-ink-500">{fmtDate(a.created_at)}</td>
                    <td className="px-4 py-3"><Link to={a.link_path} className="text-xs font-semibold text-ember-600 hover:underline">Open</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
          )
        ) : items.length === 0 ? (
          <p className={MSG}>{search ? `No tasks match “${search}”.` : tab === "team" ? "Nobody in your team has a task matching this." : "No tasks here yet."}</p>
        ) : (
          <>
          <ul className="grid gap-3 md:grid-cols-2 lg:hidden">
            {items.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => setOpenId(t.id)}
                  className="block w-full rounded-2xl border border-mist-200 bg-surface p-4 text-left hover:bg-mist-50"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="break-words font-semibold" style={{ color: "var(--color-ink-900)" }}>{t.title}</p>
                    <StatusBadge status={t.status} label={label(t.status)} />
                  </div>
                  <p className="mt-1 text-xs text-ink-500">
                    {label(t.area)}
                    {t.auto && <span className="ml-2 rounded-full bg-mist-100 px-1.5 py-0.5 text-[10px] font-semibold text-ink-500">Auto</span>}
                  </p>
                  <div className="mt-3"><ProgressBar value={t.progress} wide /></div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
                    <span className="font-semibold" style={{ color: PRIORITY_COLOR[t.priority] }}>{label(t.priority)} priority</span>
                    <span style={{ color: t.is_overdue ? "#DC2626" : undefined }} className={t.is_overdue ? "font-semibold" : "text-ink-500"}>
                      Due {fmtDate(t.due_date)}{t.is_overdue ? " · overdue" : ""}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-ink-500">{t.assigned_to_name ? `Assigned to ${t.assigned_to_name}` : "Unassigned"}</p>
                </button>
              </li>
            ))}
          </ul>
          <table className="hidden w-full min-w-[860px] text-left text-sm lg:table">
            <thead className="text-xs text-ink-500">
              <tr>
                <th className="px-4 py-3 font-medium">Task</th>
                <th className="px-4 py-3 font-medium">Assignee</th>
                <th className="px-4 py-3 font-medium">Priority</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Progress</th>
                <th className="px-4 py-3 font-medium">Due</th>
                <th className="relative px-4 py-3 font-medium"><span className="sr-only">Delete</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-mist-200">
              {items.map((t) => (
                <tr key={t.id} className="cursor-pointer hover:bg-mist-50" onClick={() => setOpenId(t.id)}>
                  <td className="px-4 py-3">
                    <p className="font-semibold" style={{ color: "var(--color-ink-900)" }}>{t.title}</p>
                    <p className="text-xs text-ink-500">
                      {label(t.area)}
                      {t.auto && <span className="ml-2 rounded-full bg-mist-100 px-1.5 py-0.5 text-[10px] font-semibold text-ink-500">Auto</span>}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-ink-700">{t.assigned_to_name ?? <span className="text-ink-500">Unassigned</span>}</td>
                  <td className="px-4 py-3">
                    <span className="text-xs font-semibold" style={{ color: PRIORITY_COLOR[t.priority] }}>{label(t.priority)}</span>
                  </td>
                  <td className="px-4 py-3"><StatusBadge status={t.status} label={label(t.status)} /></td>
                  <td className="px-4 py-3"><ProgressBar value={t.progress} /></td>
                  <td className="px-4 py-3 whitespace-nowrap" style={{ color: t.is_overdue ? "#DC2626" : undefined }}>
                    {fmtDate(t.due_date)}{t.is_overdue ? " · overdue" : ""}
                  </td>
                  <td className="px-4 py-3">
                    {t.can_delete && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          void deleteTask(t);
                        }}
                        className="flex h-8 w-8 items-center justify-center rounded-full border border-mist-200 text-ink-700 hover:bg-mist-50"
                        title="Delete task"
                        aria-label={`Delete task ${t.title}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </>
        )}
      </div>
      {showFilters && meta && <Pagination meta={meta} onPageChange={setPage} />}
        </>
      )}

      {showCreate && (
        <CreateModal
          isAdmin={isAdmin}
          users={users}
          teamMembers={canAssignTeam ? teamAccess!.members : []}
          onClose={() => setShowCreate(false)}
          onCreated={() => {
            setShowCreate(false);
            reload();
          }}
        />
      )}
      {openId && (
        <DetailDrawer
          id={openId}
          users={users}
          onClose={() => setOpenId(null)}
          onChanged={reload}
        />
      )}
    </div>
  );
}

function CreateModal({ isAdmin, users, teamMembers, onClose, onCreated }: { isAdmin: boolean; users: UserLite[]; teamMembers: TeamAccess["members"]; onClose: () => void; onCreated: () => void }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assignee, setAssignee] = useState("");
  const [priority, setPriority] = useState("medium");
  const [area, setArea] = useState("general");
  const [due, setDue] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const field = "w-full rounded-xl border border-mist-200 bg-surface px-3 py-2 text-base text-ink-700 focus:outline-none sm:text-sm";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErr(null);
    try {
      await adminPost("/api/admin/tasks", {
        title,
        description: description || null,
        assigned_to_id: isAdmin || teamMembers.length > 0 ? assignee || null : null, // blank = unassigned for admins, "me" for everyone else
        priority,
        area,
        due_date: due || null,
      });
      onCreated();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Couldn't create the task.");
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl bg-surface p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold" style={{ color: "var(--color-ink-900)" }}>New task</h2>
          <button type="button" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>
        <input className={field} placeholder="What needs to be done?" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} autoFocus />
        <textarea className={field} placeholder="Details (optional)" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={5000} />
        <div className="grid grid-cols-2 gap-3">
          <select className={field} value={priority} onChange={(e) => setPriority(e.target.value)}>
            {PRIORITIES.map((s) => <option key={s} value={s}>{label(s)} priority</option>)}
          </select>
          <select className={field} value={area} onChange={(e) => setArea(e.target.value)}>
            {AREAS.map((s) => <option key={s} value={s}>{label(s)}</option>)}
          </select>
          <input className={field} type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Due date" />
          {isAdmin ? (
            <select className={field} value={assignee} onChange={(e) => setAssignee(e.target.value)}>
              <option value="">Unassigned</option>
              {users.map((u) => <option key={u.id} value={u.id}>{who(u)}</option>)}
            </select>
          ) : teamMembers.length > 0 ? (
            <select className={field} value={assignee} onChange={(e) => setAssignee(e.target.value)} aria-label="Assign to">
              <option value="">Assigned to me</option>
              {teamMembers.map((m) => <option key={m.user_id} value={m.user_id}>{who(m)}</option>)}
            </select>
          ) : (
            <p className="self-center text-xs text-ink-500">Assigned to you</p>
          )}
        </div>
        {err && <p className="text-sm text-red-600">{err}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-xl border border-mist-200 px-4 py-2 text-sm text-ink-700">Cancel</button>
          <button disabled={saving || !title.trim()} className="flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" style={{ backgroundColor: "var(--color-ember-600, #EA580C)" }}>
            {saving && <Loader2 size={14} className="animate-spin" />} Create
          </button>
        </div>
      </form>
    </div>
  );
}

function DetailDrawer({ id, users, onClose, onChanged }: { id: string; users: UserLite[]; onClose: () => void; onChanged: () => void }) {
  const [task, setTask] = useState<TaskDetail | null>(null);
  const [progress, setProgress] = useState(0);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    adminGet<TaskDetail>(`/api/admin/tasks/${id}`)
      .then((t) => {
        if (!live) return;
        setTask(t);
        setProgress(t.progress);
      })
      .catch((e) => live && setErr(e instanceof Error ? e.message : "Couldn't load the task."));
    return () => {
      live = false;
    };
  }, [id]);

  async function patch(body: Record<string, unknown>) {
    setBusy(true);
    setErr(null);
    try {
      const t = await adminPatch<TaskDetail>(`/api/admin/tasks/${id}`, body);
      setTask(t);
      setProgress(t.progress);
      setNote("");
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't save.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    const autoNote = task?.auto ? "\n\nThis task was created by the system, so it comes back while the record behind it is still open." : "";
    if (!window.confirm(`Delete this task? This can't be undone.${autoNote}`)) return;
    setBusy(true);
    try {
      await adminDelete(`/api/admin/tasks/${id}`);
      onChanged();
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't delete.");
      setBusy(false);
    }
  }

  const field = "rounded-xl border border-mist-200 bg-surface px-3 py-2 text-base text-ink-700 focus:outline-none sm:text-sm";

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="h-full w-full max-w-md overflow-y-auto bg-surface p-5">
        {/* sticky so the close button stays reachable while scrolling a long activity list */}
        <div className="sticky top-0 z-10 -mx-5 -mt-5 mb-4 flex items-start justify-between gap-3 bg-surface px-5 pb-3 pt-5">
          <h2 className="text-base font-bold" style={{ color: "var(--color-ink-900)" }}>{task?.title ?? "Task"}</h2>
          <button onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>
        {!task && !err && <p className="text-sm text-ink-500">Loading…</p>}
        {err && <p className="mb-3 text-sm text-red-600">{err}</p>}
        {task && (
          <div className="space-y-4">
            {task.description && <p className="whitespace-pre-wrap text-sm text-ink-700">{task.description}</p>}
            <dl className="grid grid-cols-2 gap-2 text-xs text-ink-500">
              <div><dt>Assignee</dt><dd className="text-sm text-ink-700">{task.assigned_to_name ?? "Unassigned"}</dd></div>
              <div><dt>Created by</dt><dd className="text-sm text-ink-700">{task.created_by_name ?? "-"}</dd></div>
              <div><dt>Priority</dt><dd className="text-sm font-semibold" style={{ color: PRIORITY_COLOR[task.priority] }}>{label(task.priority)}</dd></div>
              <div><dt>Due</dt><dd className="text-sm" style={{ color: task.is_overdue ? "#DC2626" : undefined }}>{fmtDate(task.due_date)}</dd></div>
            </dl>
            {task.auto && <p className="text-xs text-ink-500">Created automatically - it closes by itself when the work is done.</p>}
            {task.related_path && (
              <Link to={task.related_path} className="text-sm font-semibold text-ember-600 hover:underline">Open related page →</Link>
            )}

            {task.read_only && (
              <p className="rounded-xl bg-mist-50 px-3 py-2 text-xs text-ink-500">
                View only: this task belongs to {task.assigned_to_name ?? "someone on your team"}. Only they (or an admin) can update it.
              </p>
            )}

            <div>
              <label className="mb-1 block text-xs text-ink-500">Status</label>
              <select className={`${field} w-full`} value={task.status} disabled={busy || task.read_only} onChange={(e) => patch({ status: e.target.value })}>
                {STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
              </select>
            </div>

            {task.can_reassign && (
              <div>
                <label className="mb-1 block text-xs text-ink-500">Reassign to</label>
                <select className={`${field} w-full`} value={task.assigned_to_id ?? ""} disabled={busy} onChange={(e) => patch({ assigned_to_id: e.target.value || null })}>
                  <option value="">Unassigned</option>
                  {users.map((u) => <option key={u.id} value={u.id}>{who(u)}</option>)}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs text-ink-500">Progress: {progress}%</label>
              <input type="range" min={0} max={100} step={5} value={progress} disabled={busy || task.read_only} onChange={(e) => setProgress(Number(e.target.value))} onMouseUp={() => progress !== task.progress && patch({ progress })} onTouchEnd={() => progress !== task.progress && patch({ progress })} onKeyUp={() => progress !== task.progress && patch({ progress })} className="w-full" />
            </div>

            {!task.read_only && (
            <div>
              <label className="mb-1 block text-xs text-ink-500">Add an update</label>
              <textarea className={`${field} w-full`} rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What's the latest?" maxLength={2000} />
              <button disabled={busy || !note.trim()} onClick={() => patch({ note })} className="mt-2 rounded-xl px-3.5 py-1.5 text-sm font-semibold text-white disabled:opacity-50" style={{ backgroundColor: "var(--color-navy-950)" }}>
                Post update
              </button>
            </div>
            )}

            {task.loan_notes && task.loan_notes.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-semibold text-ink-500">Notes on the loan application</p>
                <ul className="space-y-2">
                  {task.loan_notes.map((n) => (
                    <li key={n.id} className="rounded-xl bg-mist-50 p-3 text-sm">
                      <p className="text-xs text-ink-500">{n.author_name} · {new Date(n.created_at).toLocaleString("en-KE")}</p>
                      <p className="whitespace-pre-wrap break-words text-ink-700">{n.body}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div>
              <p className="mb-2 text-xs font-semibold text-ink-500">Activity</p>
              {task.updates.length === 0 ? (
                <p className="text-sm text-ink-500">No activity yet.</p>
              ) : (
                <ul className="space-y-2">
                  {task.updates.map((u) => (
                    <li key={u.id} className="rounded-xl border border-mist-200 p-3 text-sm">
                      <p className="text-xs text-ink-500">{u.author_name ?? "Someone"} · {new Date(u.created_at).toLocaleString("en-KE")}</p>
                      {u.new_status && <p className="text-ink-700">Status → {label(u.new_status)}</p>}
                      {u.progress !== null && <p className="text-ink-700">Progress → {u.progress}%</p>}
                      {u.note && <p className="whitespace-pre-wrap text-ink-700">{u.note}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {task.can_delete && (
              <button onClick={remove} disabled={busy} className="flex items-center gap-1.5 text-sm text-red-600 hover:underline disabled:opacity-50">
                <Trash2 size={14} /> Delete task
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}