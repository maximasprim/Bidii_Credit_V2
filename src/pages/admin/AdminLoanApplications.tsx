import { useEffect, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ChevronDown, Download, ExternalLink, Loader2, MessageSquare, Phone, Search, Trash2, X } from "lucide-react";
import { adminDelete, adminDownloadFile, adminGet, adminPatch, adminPost } from "../../lib/adminApi";
import { usePageMeta } from "../../lib/usePageMeta";
import { useAdminAuth } from "../../lib/AdminAuthContext";
import { getAllBranches } from "../../lib/branchesApi";
import type { Branch } from "../../lib/useBranches";
import Pagination, { type PageMeta } from "../../components/admin/Pagination";
import LoanNotesModal from "../../components/admin/LoanNotesModal";

type LoanApplication = {
  id: string;
  product_slug: string;
  product_name: string;
  tier_label: string;
  amount: number;
  term_value: number;
  term_unit: string;
  full_name: string;
  phone: string;
  county: string | null;
  location: string | null;
  assigned_branch_id: string | null;
  assigned_branch_name: string | null;
  branch_assignment_method: string | null;
  assigned_loan_officer_id: string | null;
  assigned_loan_officer_name: string | null;
  status: string;
  created_at: string;
  notes_count: number;
  latest_note: { body: string; author_name: string; created_at: string } | null;
};

type LoanListResponse = { items: LoanApplication[]; meta: PageMeta };

type LoanOfficer = { id: string; username: string; full_name?: string | null; role: string; branch_id?: string | null };
const personName = (p: { username: string; full_name?: string | null }) => p.full_name?.trim() || p.username;

// A filter dropdown with one consistent look: custom chevron, and it stands out once a filter is applied.
function FilterSelect({ value, onChange, label, active, children, className = "" }: { value: string; onChange: (v: string) => void; label: string; active: boolean; children: React.ReactNode; className?: string }) {
  return (
    <div className={`relative min-w-0 md:flex-1 ${className}`}>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        className={`h-10 w-full min-w-0 cursor-pointer appearance-none rounded-xl border py-2 pl-3.5 pr-9 text-sm shadow-sm transition-colors hover:bg-mist-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-ink-900/20 ${active ? "border-ink-900/40 bg-mist-50 font-semibold text-ink-900" : "border-mist-200 bg-surface text-ink-700"}`}
      >
        {children}
      </select>
      <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-500" />
    </div>
  );
}

function formatAgentRole(role: string): string {
  return role.replace(/_/g, " ");
}

const STATUSES = ["pending", "assigned", "in_progress", "contacted", "approved", "declined", "withdrawn"];
// Statuses that still exist in the system (and still show on loans that already have them) but are
// no longer offered as a choice in each row's status dropdown. Remove an entry here to bring it back.
const HIDDEN_STATUSES = ["contacted"];
const statusOptions = (current: string) => STATUSES.filter((s) => !HIDDEN_STATUSES.includes(s) || s === current);
const statusLabel = (s: string) => {
  const t = s.replace(/_/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1);
};
// Border, background and text colour of a status dropdown, so applications are easy to tell apart at a glance.
// Unknown/future statuses fall back to the neutral look the dropdown always had.
const STATUS_TONES: Record<string, string> = {
  pending: "border-amber-300 bg-amber-50 text-amber-800",
  assigned: "border-blue-300 bg-blue-50 text-blue-800",
  in_progress: "border-violet-300 bg-violet-50 text-violet-800",
  contacted: "border-sky-300 bg-sky-50 text-sky-800",
  approved: "border-green-300 bg-green-50 text-green-800",
  declined: "border-red-300 bg-red-50 text-red-800",
  withdrawn: "border-slate-300 bg-slate-100 text-slate-600",
};
const statusTone = (s: string) => STATUS_TONES[s] ?? "border-mist-200 bg-surface text-ink-700";

// 0712 345 678 / 712345678 / +254712345678 -> +254712345678 so the phone's dialler always gets a valid number.
function toTelHref(raw: string): string {
  const d = raw.replace(/[^\d+]/g, "");
  if (d.startsWith("+")) return `tel:${d}`;
  if (d.startsWith("254")) return `tel:+${d}`;
  if (d.startsWith("0")) return `tel:+254${d.slice(1)}`;
  if (d.length === 9) return `tel:+254${d}`;
  return `tel:${d}`;
}
const PRODUCTS = [
  { value: "", label: "All products" },
  { value: "sme-loans", label: "SME Loans" },
  { value: "mobile-loans", label: "Mobile Loans" },
  { value: "logbook-loans", label: "Logbook Loans" },
  { value: "rental-income-loans", label: "Rental Income Loans" },
  { value: "check-off-loans", label: "Check Off Loans" },
];

const SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "amount_high", label: "Amount: high to low" },
  { value: "amount_low", label: "Amount: low to high" },
  { value: "name", label: "Applicant name (A–Z)" },
  { value: "branch", label: "Branch (A–Z)" },
  { value: "product", label: "Product (A–Z)" },
  { value: "status", label: "Status (pending first)" },
] as const;
type SortKey = (typeof SORT_OPTIONS)[number]["value"];

function fmtKes(n: number) {
  return "KES " + Math.round(n).toLocaleString("en-KE");
}
function fmtDate(iso: string) {
  return new Date(iso).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" });
}

export default function AdminLoanApplications() {
  usePageMeta("Loan Applications");
  const { role, can } = useAdminAuth();
  // Admin and branch office admins work this page; so does a custom role that was given "Work on loan applications".
  const canAssign = role === "admin" || role === "branch_office_admin" || can("loans.manage");
  const canDelete = can("loans.delete"); // administrators, or a custom role given "Delete loan applications"

  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");
  const [productFilter, setProductFilter] = useState("");
  const [branchFilter, setBranchFilter] = useState(""); // "" = all, "none" = no branch assigned, else a branch id
  const [assigneeFilter, setAssigneeFilter] = useState(""); // "" = everyone, "none" = no officer assigned, else a person's id
  const [sortBy, setSortBy] = useState<SortKey>("newest");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState(""); // debounced copy that actually drives the request
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [notesFor, setNotesFor] = useState<LoanApplication | null>(null);

  const [exportingXlsx, setExportingXlsx] = useState(false);
  const [exportingSheets, setExportingSheets] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareEmail, setShareEmail] = useState("");
  const [shareError, setShareError] = useState<string | null>(null);

  const [showColumnsModal, setShowColumnsModal] = useState(false);
  const [exportColumns, setExportColumns] = useState<{ key: string; label: string }[]>([]);
  const [selectedColumnKeys, setSelectedColumnKeys] = useState<Set<string>>(new Set());
  const [columnsError, setColumnsError] = useState<string | null>(null);
  const [loadingColumns, setLoadingColumns] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      const next = searchInput.trim();
      setSearch(next);
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  const qs = new URLSearchParams({ page: String(page), page_size: "10" });
  if (search) qs.set("q", search);
  if (statusFilter) qs.set("status", statusFilter);
  if (productFilter) qs.set("product_slug", productFilter);
  if (branchFilter) qs.set("branch_id", branchFilter);
  if (assigneeFilter) qs.set("assignee_id", assigneeFilter);
  if (sortBy !== "newest") qs.set("sort", sortBy);
  const requestKey = qs.toString();
  const listKey = ["admin-loan-applications", requestKey] as const;

  // All three queries start together and are cached: coming back to this page shows the
  // last result instantly while a fresh copy loads in the background.
  const listQuery = useQuery({
    queryKey: listKey,
    queryFn: () => adminGet<LoanListResponse>(`/api/admin/loan-applications?${requestKey}`),
    placeholderData: keepPreviousData, // keep showing the current page while the next one loads
  });
  // One request: an admin gets every active agent; a branch office admin gets the agents in
  // all branches they manage (each carries its branch_id, filtered per row below).
  const officersQuery = useQuery({
    queryKey: ["admin-loan-officers", role],
    queryFn: () => adminGet<LoanOfficer[]>("/api/admin/loan-applications/branch-officers"),
    enabled: canAssign,
    staleTime: 5 * 60_000,
  });
  const branchesQuery = useQuery({
    queryKey: ["admin-all-branches"],
    queryFn: () => getAllBranches(),
    enabled: canAssign,
    staleTime: 5 * 60_000,
  });

  // Branch office admins (admins only can list them) work the applications of the branches they manage, so they can be picked too.
  const branchAdminsQuery = useQuery({
    queryKey: ["admin-loan-branch-admins"],
    queryFn: () => adminGet<LoanOfficer[]>("/api/admin/loan-applications/branch-officers?include_branch_admins=true").then((list) => list.filter((u) => u.role === "branch_office_admin")),
    enabled: canAssign && role !== "branch_office_admin",
    staleTime: 5 * 60_000,
    retry: false,
  });
  const byName = (a: LoanOfficer, b: LoanOfficer) => personName(a).localeCompare(personName(b));
  const assigneeOfficers = [...(officersQuery.data ?? [])].sort(byName);
  const assigneeBranchAdmins = [...(branchAdminsQuery.data ?? [])].sort(byName);
  const filtersActive = !!(statusFilter || productFilter || branchFilter || assigneeFilter || searchInput);
  function clearFilters() {
    setStatusFilter("");
    setProductFilter("");
    setBranchFilter("");
    setAssigneeFilter("");
    setSearchInput("");
    setSearch("");
    setPage(1);
  }

  const items = listQuery.data?.items ?? [];
  const meta = listQuery.data?.meta ?? null;
  const branches: Branch[] = branchesQuery.data?.items ?? [];
  const officers = officersQuery.data ?? null;
  const error = listQuery.error ? (listQuery.error as Error).message || "Couldn't load loan applications." : null;
  // The table waits for the applications and (for roles that can assign) the officer list, so
  // dropdowns are ready when rows appear. With cached data it shows straight away.
  const loading = listQuery.isPending || (canAssign && officersQuery.isPending);

  function patchItem(id: string, next: (i: LoanApplication) => LoanApplication) {
    queryClient.setQueryData<LoanListResponse>(listKey, (old) =>
      old ? { ...old, items: old.items.map((i) => (i.id === id ? next(i) : i)) } : old
    );
  }

  async function deleteApplication(item: LoanApplication) {
    if (!window.confirm(`Permanently delete ${item.full_name}'s application? Its notes and tasks are deleted too. This can't be undone.`)) return;
    setUpdatingId(item.id);
    try {
      await adminDelete(`/api/admin/loan-applications/${item.id}`);
      queryClient.invalidateQueries({ queryKey: ["admin-loan-applications"] });
    } catch (err) {
      alert(err instanceof Error ? err.message : "Couldn't delete the application.");
    } finally {
      setUpdatingId(null);
    }
  }

  async function updateStatus(id: string, status: string) {
    setUpdatingId(id);
    try {
      await adminPatch(`/api/admin/loan-applications/${id}`, { status });
      patchItem(id, (i) => ({ ...i, status }));
    } catch (err) {
      alert(err instanceof Error ? err.message : "Couldn't update status.");
    } finally {
      setUpdatingId(null);
    }
  }

  function officersFor(item: LoanApplication): LoanOfficer[] {
    if (!officers) return [];
    return role !== "branch_office_admin" ? officers : officers.filter((o) => o.branch_id === item.assigned_branch_id);
  }

  async function assignOfficer(item: LoanApplication, officerId: string) {
    setAssigningId(item.id);
    try {
      const res = await adminPatch<LoanApplication>(`/api/admin/loan-applications/${item.id}/assign`, {
        assigned_loan_officer_id: officerId || null,
      });
      patchItem(item.id, (old) => ({ ...old, ...res })); // merge: the assign response has no notes fields, keep ours
    } catch (err) {
      alert(err instanceof Error ? err.message : "Couldn't assign loan officer.");
    } finally {
      setAssigningId(null);
    }
  }

  async function reassignBranch(item: LoanApplication, branchId: string) {
    if (!branchId) return;
    try {
      const res = await adminPatch<LoanApplication>(`/api/admin/loan-applications/${item.id}/assign`, {
        assigned_branch_id: branchId,
      });
      patchItem(item.id, (old) => ({ ...old, ...res })); // merge: the assign response has no notes fields, keep ours
      // A branch office admin who moves a loan to a branch they don't manage loses sight of it, so
      // re-fetch: the row drops out of their list (and any branch filter/sort stays correct).
      queryClient.invalidateQueries({ queryKey: ["admin-loan-applications"] });
    } catch (err) {
      alert(err instanceof Error ? err.message : "Couldn't reassign branch.");
    }
  }

  // Both exports honour the current status/product filters (same ones the
  // table itself uses) - "export what I'm looking at", not always every
  // application this admin can see.
  function buildExportParams(): URLSearchParams {
    const params = new URLSearchParams();
    if (statusFilter) params.set("status", statusFilter);
    if (productFilter) params.set("product_slug", productFilter);
    if (branchFilter) params.set("branch_id", branchFilter);
    if (assigneeFilter) params.set("assignee_id", assigneeFilter);
    if (search) params.set("q", search);
    return params;
  }

  async function openColumnsModal() {
    setColumnsError(null);
    setShowColumnsModal(true);
    if (exportColumns.length > 0) return; // already fetched earlier this session
    setLoadingColumns(true);
    try {
      const cols = await adminGet<{ key: string; label: string }[]>(
        "/api/admin/loan-applications/export/columns"
      );
      setExportColumns(cols);
      setSelectedColumnKeys(new Set(cols.map((c) => c.key))); // all included by default
    } catch (err) {
      setColumnsError(err instanceof Error ? err.message : "Couldn't load the column list.");
    } finally {
      setLoadingColumns(false);
    }
  }

  function toggleColumn(key: string) {
    setSelectedColumnKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function confirmExportXlsx() {
    if (selectedColumnKeys.size === 0) {
      setColumnsError("Pick at least one column.");
      return;
    }
    setExportingXlsx(true);
    setColumnsError(null);
    try {
      const params = buildExportParams();
      // Omitting the param entirely when every column is selected keeps this
      // export identical to a plain "everything" request either way.
      if (selectedColumnKeys.size < exportColumns.length) {
        for (const col of exportColumns) {
          if (selectedColumnKeys.has(col.key)) params.append("columns", col.key);
        }
      }
      const qs = params.toString();
      const filename = `bidii-loan-applications-${new Date().toISOString().slice(0, 10)}.xlsx`;
      await adminDownloadFile(`/api/admin/loan-applications/export/xlsx${qs ? `?${qs}` : ""}`, filename);
      setShowColumnsModal(false);
    } catch (err) {
      setColumnsError(err instanceof Error ? err.message : "Couldn't export to Excel.");
    } finally {
      setExportingXlsx(false);
    }
  }

  function openShareModal() {
    setShareError(null);
    setShowShareModal(true);
  }

  async function confirmExportGoogleSheets() {
    // The backend will share the created sheet with the logged-in admin's
    // own email by default, but not every admin account has one on file -
    // asking here works regardless, and lets you share with someone else
    // (e.g. a branch manager) instead of yourself.
    const email = shareEmail.trim();
    if (!email) {
      setShareError("An email address is needed so the sheet can be shared with someone.");
      return;
    }
    setExportingSheets(true);
    setShareError(null);
    try {
      const params = buildExportParams();
      params.set("share_with_email", email);
      const res = await adminPost<{ spreadsheet_url: string; shared_with: string; count: number }>(
        `/api/admin/loan-applications/export/google-sheets?${params.toString()}`,
        {}
      );
      setShowShareModal(false);
      window.open(res.spreadsheet_url, "_blank", "noopener,noreferrer");
    } catch (err) {
      setShareError(err instanceof Error ? err.message : "Couldn't export to Google Sheets.");
    } finally {
      setExportingSheets(false);
    }
  }

  return (
    <div>
      <div className="mb-2 space-y-2">
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1 sm:max-w-md">
            <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-500" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name, phone, ID, email…"
              aria-label="Search loan applications"
              className="h-10 w-full rounded-xl border border-mist-200 bg-surface py-2 pl-10 pr-3 text-sm text-ink-700 shadow-sm focus:border-ink-900/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-ink-900/20"
            />
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <button
              onClick={openColumnsModal}
              disabled={exportingXlsx}
              title="Export to Excel: choose the columns, then download every branch as a sheet in one .xlsx workbook"
              aria-label="Export to Excel"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-mist-200 bg-surface text-ink-700 shadow-sm hover:bg-mist-50 disabled:opacity-50"
            >
              {exportingXlsx ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
            </button>
            <button
              onClick={openShareModal}
              disabled={exportingSheets}
              title="Export to Google Sheets: a live sheet with a tab per branch, shared to an email you choose"
              aria-label="Export to Google Sheets"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-mist-200 bg-surface text-ink-700 shadow-sm hover:bg-mist-50 disabled:opacity-50"
            >
              {exportingSheets ? <Loader2 size={16} className="animate-spin" /> : <ExternalLink size={16} />}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 md:flex md:flex-nowrap md:items-center">
          <FilterSelect label="Filter by status" value={statusFilter} active={!!statusFilter} onChange={(v) => { setStatusFilter(v); setPage(1); }}>
            <option value="">All statuses</option>
            {STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
          </FilterSelect>
          <FilterSelect label="Filter by product" value={productFilter} active={!!productFilter} onChange={(v) => { setProductFilter(v); setPage(1); }}>
            {PRODUCTS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </FilterSelect>
          {canAssign && (
            <FilterSelect label="Filter by branch" value={branchFilter} active={!!branchFilter} onChange={(v) => { setBranchFilter(v); setPage(1); }}>
              <option value="">All branches</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              <option value="none">No branch assigned</option>
            </FilterSelect>
          )}
          {canAssign && (
            <FilterSelect label="Filter by assignee" value={assigneeFilter} active={!!assigneeFilter} onChange={(v) => { setAssigneeFilter(v); setPage(1); }}>
              <option value="">All assignees</option>
              <option value="none">Unassigned (no officer)</option>
              {assigneeOfficers.length > 0 && (
                <optgroup label="Agents & loan officers">
                  {assigneeOfficers.map((o) => <option key={o.id} value={o.id}>{personName(o)}</option>)}
                </optgroup>
              )}
              {assigneeBranchAdmins.length > 0 && (
                <optgroup label="Branch office admins">
                  {assigneeBranchAdmins.map((o) => <option key={o.id} value={o.id}>{personName(o)}</option>)}
                </optgroup>
              )}
            </FilterSelect>
          )}
          <FilterSelect label="Sort applications" value={sortBy} active={sortBy !== "newest"} className={canAssign ? "" : "col-span-2 md:col-span-1"} onChange={(v) => { setSortBy(v as SortKey); setPage(1); }}>
            {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>Sort: {o.label}</option>)}
          </FilterSelect>
          {filtersActive && (
            <button onClick={clearFilters} className="col-span-2 flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-sm font-medium text-ink-500 hover:bg-mist-50 hover:text-ink-900 md:col-span-1">
              <X size={14} /> Clear filters
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-600">
          <AlertCircle size={16} />
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-mist-200 bg-surface"><p className="p-6 text-sm text-ink-500">Loading…</p></div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-mist-200 bg-surface">
          <p className="p-6 text-sm text-ink-500">{search ? `No applications match “${search}”.` : "No loan applications match this filter."}</p>
        </div>
      ) : (
        <>
          {/* Wide screens (sidebar visible): the full table. Phones / small tablets: one card per application. */}
          <div className="hidden overflow-x-auto rounded-2xl border border-mist-200 bg-surface lg:block">
          <table className="w-full min-w-[1100px] text-left text-sm">
            <thead className="text-xs text-ink-500">
              <tr>
                <th className="px-4 py-3 font-medium">Applicant</th>
                <th className="px-4 py-3 font-medium">Location / Branch</th>
                <th className="px-4 py-3 font-medium">Product</th>
                <th className="px-4 py-3 font-medium">Amount / Term</th>
                <th className="px-4 py-3 font-medium">Status</th>
                {canAssign && <th className="px-4 py-3 font-medium">Loan Officer</th>}
                <th className="px-4 py-3 font-medium">Notes</th>
                <th className="px-4 py-3 font-medium">Date</th>
                {canDelete && <th className="relative px-4 py-3 font-medium"><span className="sr-only">Delete</span></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-mist-200">
              {items.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-3">
                    <p className="font-semibold" style={{ color: "var(--color-ink-900)" }}>{l.full_name}</p>
                    <div className="flex items-center gap-2">
                      <p className="text-xs text-ink-500">{l.phone}</p>
                      {l.phone && (
                        <a
                          href={toTelHref(l.phone)}
                          title={`Call ${l.full_name}`}
                          aria-label={`Call ${l.full_name}`}
                          className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2 py-0.5 text-xs font-semibold text-green-700 hover:bg-green-100"
                        >
                          <Phone size={11} /> Call
                        </a>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-xs text-ink-500">{l.county ? `${l.county} · ` : ""}{l.location || "-"}</p>
                    {canAssign ? (
                      <select
                        value={l.assigned_branch_id ?? ""}
                        onChange={(e) => reassignBranch(l, e.target.value)}
                        className="mt-1 rounded-lg border border-mist-200 bg-surface px-2 py-1 text-xs text-ink-700 focus:outline-none"
                      >
                        {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                      </select>
                    ) : (
                      <p className="font-medium">{l.assigned_branch_name || "Unassigned"}</p>
                    )}
                    {l.branch_assignment_method && (
                      <span className="text-[10px] uppercase text-ink-400"> via {l.branch_assignment_method}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {l.product_name}
                    <br />
                    <span className="text-xs text-ink-500">{l.tier_label}</span>
                  </td>
                  <td className="px-4 py-3 tabular">
                    {fmtKes(l.amount)}
                    <br />
                    <span className="text-xs text-ink-500">{l.term_value} {l.term_unit}</span>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={l.status}
                      disabled={updatingId === l.id}
                      onChange={(e) => updateStatus(l.id, e.target.value)}
                      className={`rounded-lg border px-2 py-1.5 text-xs font-medium focus:outline-none disabled:opacity-50 ${statusTone(l.status)}`}
                    >
                      {statusOptions(l.status).map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
                    </select>
                  </td>
                  {canAssign && (
                    <td className="px-4 py-3">
                      <select
                        value={l.assigned_loan_officer_id ?? ""}
                        disabled={assigningId === l.id}
                        onChange={(e) => assignOfficer(l, e.target.value)}
                        className="w-40 max-w-full truncate rounded-lg border border-mist-200 bg-surface px-2 py-1.5 text-xs text-ink-700 focus:outline-none disabled:opacity-50"
                      >
                        <option value="">Unassigned</option>
                        {/* keeps the current officer visible even if they're not in the list (e.g. deactivated) */}
                        {l.assigned_loan_officer_id && !officersFor(l).some((o) => o.id === l.assigned_loan_officer_id) && (
                          <option value={l.assigned_loan_officer_id}>{l.assigned_loan_officer_name || "Current officer"}</option>
                        )}
                        {officersFor(l).map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.username} - {formatAgentRole(o.role)}
                          </option>
                        ))}
                      </select>
                    </td>
                  )}
                  <td className="px-4 py-3">
                    <button
                      onClick={() => setNotesFor(l)}
                      title={l.notes_count > 0 ? "View or add notes" : "Add a note"}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-mist-200 bg-surface px-3 py-1.5 text-xs text-ink-700 hover:bg-mist-50"
                    >
                      <MessageSquare size={13} />
                      {l.notes_count > 0 ? `${l.notes_count} ${l.notes_count === 1 ? "note" : "notes"}` : "Add note"}
                    </button>
                    {l.latest_note && (
                      <p
                        className="mt-1 max-w-[200px] text-[11px] leading-snug text-ink-500"
                        style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}
                        title={`${l.latest_note.author_name}: ${l.latest_note.body}`}
                      >
                        <span className="font-medium text-ink-700">{l.latest_note.author_name}:</span> {l.latest_note.body}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-ink-500">{fmtDate(l.created_at)}</td>
                  {canDelete && (
                    <td className="px-4 py-3">
                      <button
                        onClick={() => deleteApplication(l)}
                        disabled={updatingId === l.id}
                        className="flex h-8 w-8 items-center justify-center rounded-full border border-mist-200 text-ink-700 hover:bg-mist-50 disabled:opacity-50"
                        title="Delete permanently"
                        aria-label={`Delete ${l.full_name}'s application`}
                      >
                        <Trash2 size={13} />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          <ul className="grid gap-3 md:grid-cols-2 lg:hidden">
            {items.map((l) => (
              <li key={l.id} className="rounded-2xl border border-mist-200 bg-surface p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="break-words font-semibold" style={{ color: "var(--color-ink-900)" }}>{l.full_name}</p>
                    <p className="mt-0.5 text-[11px] text-ink-500">{fmtDate(l.created_at)}</p>
                  </div>
                  {l.phone && (
                    <a
                      href={toTelHref(l.phone)}
                      aria-label={`Call ${l.full_name}`}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-green-50 px-3 py-1.5 text-xs font-semibold text-green-700 hover:bg-green-100"
                    >
                      <Phone size={13} /> {l.phone}
                    </a>
                  )}
                </div>

                <div className="mt-3 flex items-start justify-between gap-3 rounded-xl bg-mist-50 px-3 py-2.5">
                  <div>
                    <p className="tabular text-base font-semibold" style={{ color: "var(--color-ink-900)" }}>{fmtKes(l.amount)}</p>
                    <p className="text-xs text-ink-500">{l.term_value} {l.term_unit}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm">{l.product_name}</p>
                    <p className="text-xs text-ink-500">{l.tier_label}</p>
                  </div>
                </div>

                <p className="mt-2 text-xs text-ink-500">{l.county ? `${l.county} · ` : ""}{l.location || "-"}</p>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <label className="block min-w-0">
                    <span className="mb-1 block text-[11px] font-medium text-ink-500">Status</span>
                    <select
                      value={l.status}
                      disabled={updatingId === l.id}
                      onChange={(e) => updateStatus(l.id, e.target.value)}
                      className={`w-full min-w-0 rounded-lg border px-2 py-2 text-base font-medium focus:outline-none disabled:opacity-50 ${statusTone(l.status)}`}
                    >
                      {statusOptions(l.status).map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
                    </select>
                  </label>
                  {canAssign ? (
                    <label className="block min-w-0">
                      <span className="mb-1 block text-[11px] font-medium text-ink-500">Loan officer</span>
                      <select
                        value={l.assigned_loan_officer_id ?? ""}
                        disabled={assigningId === l.id}
                        onChange={(e) => assignOfficer(l, e.target.value)}
                        className="w-full min-w-0 truncate rounded-lg border border-mist-200 bg-surface px-2 py-2 text-base text-ink-700 focus:outline-none disabled:opacity-50"
                      >
                        <option value="">Unassigned</option>
                        {l.assigned_loan_officer_id && !officersFor(l).some((o) => o.id === l.assigned_loan_officer_id) && (
                          <option value={l.assigned_loan_officer_id}>{l.assigned_loan_officer_name || "Current officer"}</option>
                        )}
                        {officersFor(l).map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.username} - {formatAgentRole(o.role)}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <div className="min-w-0">
                      <span className="mb-1 block text-[11px] font-medium text-ink-500">Branch</span>
                      <p className="py-2 text-sm font-medium">{l.assigned_branch_name || "Unassigned"}</p>
                    </div>
                  )}
                  {canAssign && (
                    <label className="col-span-2 block min-w-0">
                      <span className="mb-1 block text-[11px] font-medium text-ink-500">
                        Branch
                        {l.branch_assignment_method && <span className="ml-1 uppercase text-ink-400">via {l.branch_assignment_method}</span>}
                      </span>
                      <select
                        value={l.assigned_branch_id ?? ""}
                        onChange={(e) => reassignBranch(l, e.target.value)}
                        className="w-full min-w-0 rounded-lg border border-mist-200 bg-surface px-2 py-2 text-base text-ink-700 focus:outline-none"
                      >
                        {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                      </select>
                    </label>
                  )}
                </div>

                <button
                  onClick={() => setNotesFor(l)}
                  className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-mist-200 bg-surface px-3 py-2 text-sm text-ink-700 hover:bg-mist-50"
                >
                  <MessageSquare size={14} />
                  {l.notes_count > 0 ? `${l.notes_count} ${l.notes_count === 1 ? "note" : "notes"}` : "Add note"}
                </button>
                {l.latest_note && (
                  <p
                    className="mt-1.5 text-xs leading-snug text-ink-500"
                    style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}
                  >
                    <span className="font-medium text-ink-700">{l.latest_note.author_name}:</span> {l.latest_note.body}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {meta && <Pagination meta={meta} onPageChange={setPage} />}

      {notesFor && (
        <LoanNotesModal
          applicationId={notesFor.id}
          applicantName={notesFor.full_name}
          onClose={() => setNotesFor(null)}
        />
      )}

      {showShareModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-mist-200 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-ink-900">Export to Google Sheets</h2>
              <button
                onClick={() => setShowShareModal(false)}
                className="rounded-lg p-1.5 text-ink-500 hover:bg-mist-100"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex flex-col gap-3 px-5 py-4">
              <label className="flex flex-col gap-1 text-xs text-ink-500">
                Share the new spreadsheet with
                <input
                  autoFocus
                  type="email"
                  value={shareEmail}
                  onChange={(e) => setShareEmail(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") confirmExportGoogleSheets(); }}
                  placeholder="name@example.com"
                  className="rounded-lg border border-mist-200 px-3 py-2 text-sm text-ink-700 focus:outline-none"
                />
              </label>
              {shareError && (
                <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{shareError}</p>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-mist-200 px-5 py-3.5">
              <button
                onClick={() => setShowShareModal(false)}
                className="rounded-xl px-3.5 py-2 text-sm text-ink-700 hover:bg-mist-50"
              >
                Cancel
              </button>
              <button
                onClick={confirmExportGoogleSheets}
                disabled={exportingSheets}
                className="flex items-center gap-1.5 rounded-xl bg-ink-900 px-3.5 py-2 text-sm text-white hover:bg-ink-800 disabled:opacity-50"
              >
                {exportingSheets && <Loader2 size={14} className="animate-spin" />}
                Export
              </button>
            </div>
          </div>
        </div>
      )}

      {showColumnsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="flex max-h-[85vh] w-full max-w-sm flex-col rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-mist-200 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-ink-900">Export Excel</h2>
              <button
                onClick={() => setShowColumnsModal(false)}
                className="rounded-lg p-1.5 text-ink-500 hover:bg-mist-100"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {loadingColumns ? (
                <p className="text-sm text-ink-500">Loading columns…</p>
              ) : (
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between text-xs text-ink-500">
                    <span>Columns to include</span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setSelectedColumnKeys(new Set(exportColumns.map((c) => c.key)))}
                        className="text-ink-700 underline hover:no-underline"
                      >
                        All
                      </button>
                      <button
                        onClick={() => setSelectedColumnKeys(new Set())}
                        className="text-ink-700 underline hover:no-underline"
                      >
                        None
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {exportColumns.map((col) => (
                      <label
                        key={col.key}
                        className="flex items-center gap-2 rounded-lg px-1.5 py-1 text-sm text-ink-700 hover:bg-mist-50"
                      >
                        <input
                          type="checkbox"
                          checked={selectedColumnKeys.has(col.key)}
                          onChange={() => toggleColumn(col.key)}
                          className="rounded border-mist-300"
                        />
                        {col.label}
                      </label>
                    ))}
                  </div>
                  {columnsError && (
                    <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{columnsError}</p>
                  )}
                </div>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-mist-200 px-5 py-3.5">
              <button
                onClick={() => setShowColumnsModal(false)}
                className="rounded-xl px-3.5 py-2 text-sm text-ink-700 hover:bg-mist-50"
              >
                Cancel
              </button>
              <button
                onClick={confirmExportXlsx}
                disabled={exportingXlsx || loadingColumns}
                className="flex items-center gap-1.5 rounded-xl bg-ink-900 px-3.5 py-2 text-sm text-white hover:bg-ink-800 disabled:opacity-50"
              >
                {exportingXlsx && <Loader2 size={14} className="animate-spin" />}
                Export
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}