import { useEffect, useMemo, useState } from "react";
import { AlertCircle, Pencil, Trash2, RotateCcw, Check, X, Eye, EyeOff } from "lucide-react";
import { adminGet, adminPost, adminPatch, adminDelete, getCurrentAdminId } from "../../lib/adminApi";
import { usePageMeta } from "../../lib/usePageMeta";
import { useAdminAuth } from "../../lib/AdminAuthContext";
import StatusBadge from "../../components/admin/StatusBadge";
import { roleLabel } from "../../lib/roleAccess";
import { useRoleCatalog } from "../../lib/roleCatalog";
import { getAllBranches } from "../../lib/branchesApi";
import type { Branch } from "../../lib/useBranches";
import { getPerformanceRoles as listJobRoles, type PerformanceRole, type StaffProfile } from "../../lib/performanceApi";
import { nameHint, unlinkedNames } from "../../lib/loginNameMatch";

type AdminUser = {
  id: string;
  username: string;
  role: string;
  email: string | null;
  is_active: boolean;
  branch_id: string | null;
  managed_branch_ids: string[] | null;
  created_at: string;
  // Filled by the list endpoint: the role's display name, the person's job role (Staff Performance) and the dashboard role it suggests.
  role_label?: string | null;
  job_role_name?: string | null;
  suggested_role?: string | null;
  suggested_role_label?: string | null;
};

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-KE", { dateStyle: "medium" });
}

export default function AdminUsers() {
  const { allowedMenus } = useAdminAuth();
  // Built-in roles first, then any custom ones created on Roles & Permissions. The "Staff" role is listed by the backend only
  // while the Staff Performance module is on. Before the list arrives the dropdown shows the built-in roles, as it always did.
  const { roles: roleCatalog } = useRoleCatalog();
  const roleOptions = roleCatalog.map((r) => ({ value: r.key, label: r.label }));
  const performanceOn = !!allowedMenus?.includes("/admin/my-performance");
  // A custom role that may see its own branch's loans needs a branch on the login, like a loan officer.
  const needsBranch = (role: string) => role === "loan_officer" || roleCatalog.find((r) => r.key === role)?.loan_view === "own_branch";
  const [jobRoles, setJobRoles] = useState<PerformanceRole[]>([]);
  const [newJobRoleId, setNewJobRoleId] = useState("");
  usePageMeta("System Users");
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [listError, setListError] = useState<string | null>(null);
  const [reloadTrigger, setReloadTrigger] = useState(0);
  const [loadedTrigger, setLoadedTrigger] = useState(-1);
  const loading = loadedTrigger !== reloadTrigger;
  const currentId = getCurrentAdminId();

  const [newFullName, setNewFullName] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [newRole, setNewRole] = useState<string>("admin");
  const [newBranchId, setNewBranchId] = useState("");
  const [newManagedBranchIds, setNewManagedBranchIds] = useState<string[]>([]);
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [branches, setBranches] = useState<Branch[]>([]);
  // Existing staff profiles, so the full name can be checked against who is already in Staff Performance (stays empty if that module is off).
  const [people, setPeople] = useState<{ items: StaffProfile[]; complete: boolean } | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editUsername, setEditUsername] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [editRole, setEditRole] = useState<string>("admin");
  const [editBranchId, setEditBranchId] = useState("");
  const [editManagedBranchIds, setEditManagedBranchIds] = useState<string[]>([]);
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    if (!performanceOn) return;
    listJobRoles(false)
      .then((d) => setJobRoles(d.items.filter((r) => r.is_active)))
      .catch(() => {}); // optional extra: the form still works without the job role list
  }, [performanceOn]);

  useEffect(() => {
    getAllBranches()
      .then((data) => setBranches(data.items))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    adminGet<{ items: AdminUser[] }>("/api/admin/users")
      .then((data) => {
        if (cancelled) return;
        setUsers(data.items);
        setListError(null);
        setLoadedTrigger(reloadTrigger);
      })
      .catch((err) => {
        if (cancelled) return;
        setListError(err.message ?? "Couldn't load admin users.");
        setLoadedTrigger(reloadTrigger);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadTrigger]);

  useEffect(() => {
    let cancelled = false;
    adminGet<{ items: StaffProfile[]; total: number }>("/api/admin/performance/staff?limit=500")
      .then((d) => { if (!cancelled) setPeople({ items: d.items, complete: d.total <= d.items.length }); })
      .catch(() => { if (!cancelled) setPeople(null); });
    return () => {
      cancelled = true;
    };
  }, [reloadTrigger]);

  const names = useMemo(() => (people ? unlinkedNames(people.items) : []), [people]);
  const hint = useMemo(() => (people ? nameHint(newFullName, people.items, people.complete) : null), [people, newFullName]);

  function reload() {
    setReloadTrigger((n) => n + 1);
  }

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      await adminPost("/api/admin/users", {
        full_name: newFullName.trim(),
        username: newUsername,
        email: newEmail || null,
        password: newPassword,
        role: newRole,
        ...(newJobRoleId ? { performance_role_id: newJobRoleId } : {}),
        branch_id: needsBranch(newRole) ? newBranchId || null : null,
        managed_branch_ids: newRole === "branch_office_admin" ? newManagedBranchIds : null,
      });
      setNewFullName("");
      setNewUsername("");
      setNewEmail("");
      setNewPassword("");
      setNewRole("admin");
      setNewJobRoleId("");
      setNewBranchId("");
      setNewManagedBranchIds([]);
      reload();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Couldn't create admin.");
    } finally {
      setCreating(false);
    }
  }

  function startEdit(user: AdminUser) {
    setEditingId(user.id);
    setEditUsername(user.username);
    setEditEmail(user.email ?? "");
    setEditPassword("");
    setEditRole(user.role);
    setEditBranchId(user.branch_id ?? "");
    setEditManagedBranchIds(user.managed_branch_ids ?? []);
    setEditError(null);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditError(null);
  }

  async function saveEdit(id: string) {
    setSavingEdit(true);
    setEditError(null);
    try {
      const body: Record<string, unknown> = { username: editUsername,email: editEmail || null, role: editRole };
      if (editPassword) body.password = editPassword;
      if (needsBranch(editRole)) body.branch_id = editBranchId || null;
      if (editRole === "branch_office_admin") body.managed_branch_ids = editManagedBranchIds;
      await adminPatch(`/api/admin/users/${id}`, body);
      setEditingId(null);
      reload();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Couldn't save changes.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function toggleActive(user: AdminUser) {
    const action = user.is_active ? "deactivate" : "reactivate";
    if (user.is_active && !confirm(`Deactivate ${user.username}? They'll lose dashboard access immediately.`)) return;
    try {
      if (user.is_active) {
        await adminDelete(`/api/admin/users/${user.id}`);
      } else {
        await adminPatch(`/api/admin/users/${user.id}`, { is_active: true });
      }
      reload();
    } catch (err) {
      alert(err instanceof Error ? err.message : `Couldn't ${action} this admin.`);
    }
  }

  // Permanent delete is separate from the deactivate/reactivate toggle
  // above - it actually removes the account rather than just disabling
  // login. Only offered once an account is already deactivated (see the
  // button below), so this is always a deliberate second step, not a way
  // to remove someone who's still actively using the dashboard.
  async function handleHardDelete(user: AdminUser) {
    if (
      !confirm(
        `Permanently delete ${user.username}? This cannot be undone. Their own notes and personal ` +
          "notifications will be deleted; loan assignments, routing rules, and audit/screening history " +
          "they're linked to will be kept, just no longer showing them as who it was."
      )
    ) {
      return;
    }
    try {
      const result = await adminDelete<{
        deleted_recruiter_notes: number;
        deleted_internal_notifications: number;
        unassigned_loan_applications: number;
        anonymized_records: number;
      }>(`/api/admin/users/${user.id}/permanent`);
      const cleanedUp: string[] = [];
      if (result.deleted_recruiter_notes) cleanedUp.push(`${result.deleted_recruiter_notes} note(s)`);
      if (result.deleted_internal_notifications) cleanedUp.push(`${result.deleted_internal_notifications} notification(s)`);
      if (result.unassigned_loan_applications) cleanedUp.push(`${result.unassigned_loan_applications} loan assignment(s) cleared`);
      if (result.anonymized_records) cleanedUp.push(`${result.anonymized_records} other record(s) anonymized`);
      alert(`${user.username} was permanently deleted.${cleanedUp.length ? ` (${cleanedUp.join(", ")})` : ""}`);
      reload();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Couldn't permanently delete this admin.");
    }
  }

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-mist-200 bg-surface p-5">
        <h2 className="mb-4 font-display text-sm font-bold" style={{ color: "var(--color-ink-900)" }}>
          Add a new admin or loan officer
        </h2>
        {createError && (
          <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-600">
            <AlertCircle size={16} />
            {createError}
          </div>
        )}
        <form onSubmit={onCreate} className="flex flex-wrap items-end gap-2">
          <div className="min-w-[200px] flex-1">
            <label htmlFor="new-full-name" className="mb-1.5 block text-sm text-ink-500">Full name</label>
            <input
              id="new-full-name"
              list="unlinked-staff-names"
              value={newFullName}
              onChange={(e) => setNewFullName(e.target.value)}
              minLength={2}
              maxLength={150}
              required
              autoComplete="off"
              placeholder="e.g. Harrison Kingori"
              aria-describedby="new-full-name-hint"
              className="w-full rounded-xl border border-mist-200 px-4 py-2.5 text-sm focus:outline-none"
            />
            <datalist id="unlinked-staff-names">
              {names.map((n) => <option key={n} value={n} />)}
            </datalist>
          </div>
          <div className="min-w-[160px] flex-1">
            <label className="mb-1.5 block text-sm text-ink-500">Username</label>
            <input
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              minLength={3}
              required
              className="w-full rounded-xl border border-mist-200 px-4 py-2.5 text-sm focus:outline-none"
            />
          </div>
           <div className="min-w-[200px] flex-1">
            <label className="mb-1.5 block text-sm text-ink-500">Work email</label>
            <input
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="name@bidiicreditkenya.co.ke"
              className="w-full rounded-xl border border-mist-200 px-4 py-2.5 text-sm focus:outline-none"
            />
          </div>
          <div className="min-w-[160px] flex-1">
            <label className="mb-1.5 block text-sm text-ink-500">Password</label>
            {/* <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              minLength={8}
              required
              className="w-full rounded-xl border border-mist-200 px-4 py-2.5 text-sm focus:outline-none"
            /> */}
            <div className="relative">
              <input
                type={showNewPassword ? "text" : "password"}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                minLength={8}
                required
                className="w-full rounded-xl border border-mist-200 px-4 py-2.5 pr-10 text-sm focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowNewPassword((v) => !v)}
                tabIndex={-1}
                aria-label={showNewPassword ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-ink-500 hover:text-ink-700"
              >
                {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>
          {performanceOn && jobRoles.length > 0 && (
            <div className="min-w-[200px]">
              <label htmlFor="new-job-role" className="mb-1.5 block text-sm text-ink-500">Job role <span className="text-ink-400">(optional)</span></label>
              <select
                id="new-job-role"
                value={newJobRoleId}
                onChange={(e) => {
                  const id = e.target.value;
                  setNewJobRoleId(id);
                  const job = jobRoles.find((r) => r.id === id);
                  // Start the login with the access that job suggests; a job with no suggestion makes you choose rather than defaulting to Admin.
                  if (job) setNewRole(job.default_access_role && roleOptions.some((o) => o.value === job.default_access_role) ? job.default_access_role : "");
                }}
                className="w-full rounded-xl border border-mist-200 px-4 py-2.5 text-sm focus:outline-none"
              >
                <option value="">No job role yet</option>
                {jobRoles.map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
            </div>
          )}
          <div className="min-w-[160px]">
            <label className="mb-1.5 block text-sm text-ink-500">Role</label>
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value)}
              required
              className="w-full rounded-xl border border-mist-200 px-4 py-2.5 text-sm focus:outline-none"
            >
              {newRole === "" && <option value="" disabled>Choose a role…</option>}
              {roleOptions.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
            {newJobRoleId && newRole !== "" && newRole === jobRoles.find((r) => r.id === newJobRoleId)?.default_access_role && (
              <p className="mt-1 text-xs text-ink-400">Suggested by the job role. You can change it.</p>
            )}
          </div>
          {needsBranch(newRole) && (
            <div className="min-w-[160px]">
              <label className="mb-1.5 block text-sm text-ink-500">Home branch</label>
              <select
                value={newBranchId}
                onChange={(e) => setNewBranchId(e.target.value)}
                required
                className="w-full rounded-xl border border-mist-200 px-4 py-2.5 text-sm focus:outline-none"
              >
                <option value="">Select a branch…</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
          )}
          {newRole === "branch_office_admin" && (
            <div className="min-w-[220px]">
              <label className="mb-1.5 block text-sm text-ink-500">Managed branches</label>
              <select
                multiple
                value={newManagedBranchIds}
                onChange={(e) => setNewManagedBranchIds(Array.from(e.target.selectedOptions, (o) => o.value))}
                className="w-full rounded-xl border border-mist-200 px-3 py-2 text-sm focus:outline-none"
                size={Math.min(4, branches.length || 1)}
              >
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <p className="mt-1 text-xs text-ink-400">Ctrl/Cmd-click to select more than one.</p>
            </div>
          )}
          <button
            type="submit"
            disabled={creating}
            className="rounded-full px-6 py-2.5 text-sm font-semibold text-white transition-transform hover:scale-[1.02] disabled:opacity-60"
            style={{ backgroundColor: "var(--color-ember-500)" }}
          >
            {creating ? "Creating…" : "Create User"}
          </button>
          {hint && (
            <p id="new-full-name-hint" role="status" className={`basis-full text-xs ${hint.tone === "ok" ? "text-green-700" : "text-amber-700"}`}>
              Full name: {hint.text}
            </p>
          )}
        </form>
      </div>

      <div className="rounded-2xl border border-mist-200 bg-surface p-5">
        <h2 className="mb-4 font-display text-sm font-bold" style={{ color: "var(--color-ink-900)" }}>
          Existing admins & loan officers
        </h2>

        {listError && (
          <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-600">
            <AlertCircle size={16} />
            {listError}
          </div>
        )}

        {loading ? (
          <p className="text-sm text-ink-500">Loading…</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="text-xs text-ink-500">
                <tr>
                  <th className="px-3 py-2.5 font-medium">Username</th>
                  <th className="px-3 py-2.5 font-medium">Role</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="px-3 py-2.5 font-medium">Created</th>
                  <th className="px-3 py-2.5 font-medium"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-mist-200">
                {users.map((u) => {
                  const isSelf = u.id === currentId;
                  const isEditing = editingId === u.id;
                  return (
                    <tr key={u.id}>
                      {isEditing ? (
                        <>
                          <td className="px-3 py-2.5" colSpan={2}>
                            <input
                              value={editUsername}
                              onChange={(e) => setEditUsername(e.target.value)}
                              className="mb-1.5 w-full rounded-lg border border-mist-200 px-3 py-1.5 text-sm focus:outline-none"
                              placeholder="Username"
                            />
                             <input
                              type="email"
                              value={editEmail}
                              onChange={(e) => setEditEmail(e.target.value)}
                              className="mb-1.5 w-full rounded-lg border border-mist-200 px-3 py-1.5 text-sm focus:outline-none"
                              placeholder="Work email (optional)"
                            />
                            {/* <input
                              type="password"
                              value={editPassword}
                              onChange={(e) => setEditPassword(e.target.value)}
                              className="mb-1.5 w-full rounded-lg border border-mist-200 px-3 py-1.5 text-sm focus:outline-none"
                              placeholder="New password (leave blank to keep current)"
                            /> */}
                            <div className="relative mb-1.5">
                              <input
                                type={showEditPassword ? "text" : "password"}
                                value={editPassword}
                                onChange={(e) => setEditPassword(e.target.value)}
                                className="w-full rounded-lg border border-mist-200 px-3 py-1.5 pr-9 text-sm focus:outline-none"
                                placeholder="New password (leave blank to keep current)"
                              />
                              <button
                                type="button"
                                onClick={() => setShowEditPassword((v) => !v)}
                                tabIndex={-1}
                                aria-label={showEditPassword ? "Hide password" : "Show password"}
                                className="absolute inset-y-0 right-0 flex items-center px-2.5 text-ink-500 hover:text-ink-700"
                              >
                                {showEditPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                              </button>
                            </div>
                            <select
                              value={editRole}
                              onChange={(e) => setEditRole(e.target.value)}
                              className="w-full rounded-lg border border-mist-200 px-3 py-1.5 text-sm focus:outline-none"
                            >
                              {roleOptions.map((r) => (
                                <option key={r.value} value={r.value}>{r.label}</option>
                              ))}
                            </select>
                            {needsBranch(editRole) && (
                              <select
                                value={editBranchId}
                                onChange={(e) => setEditBranchId(e.target.value)}
                                className="mt-1.5 w-full rounded-lg border border-mist-200 px-3 py-1.5 text-sm focus:outline-none"
                              >
                                <option value="">Select a branch…</option>
                                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                              </select>
                            )}
                            {editRole === "branch_office_admin" && (
                              <select
                                multiple
                                value={editManagedBranchIds}
                                onChange={(e) => setEditManagedBranchIds(Array.from(e.target.selectedOptions, (o) => o.value))}
                                size={Math.min(4, branches.length || 1)}
                                className="mt-1.5 w-full rounded-lg border border-mist-200 px-3 py-1.5 text-sm focus:outline-none"
                              >
                                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                              </select>
                            )}
                            {editError && <p className="mt-1 text-xs text-red-500">{editError}</p>}
                          </td>
                          <td className="px-3 py-2.5 text-ink-500">{fmtDate(u.created_at)}</td>
                          <td className="px-3 py-2.5">
                            <div className="flex gap-2">
                              <button
                                onClick={() => saveEdit(u.id)}
                                disabled={savingEdit}
                                className="flex h-7 w-7 items-center justify-center rounded-full text-white disabled:opacity-60"
                                style={{ backgroundColor: "var(--color-ember-500)" }}
                                title="Save"
                              >
                                <Check size={13} />
                              </button>
                              <button
                                onClick={cancelEdit}
                                className="flex h-7 w-7 items-center justify-center rounded-full border border-mist-200 text-ink-700"
                                title="Cancel"
                              >
                                <X size={13} />
                              </button>
                            </div>
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="px-3 py-2.5 font-semibold" style={{ color: "var(--color-ink-900)" }}>
                            {u.username}
                            {isSelf && <span className="ml-2 text-xs font-normal text-ink-500">(you)</span>}
                          </td>
                          <td className="px-3 py-2.5 text-ink-500">
                            {u.role_label ?? roleLabel(u.role)}
                            {u.job_role_name && <span className="block text-xs text-ink-400">Job: {u.job_role_name}</span>}
                            {u.suggested_role && u.suggested_role !== u.role && (
                              <span className="block text-xs text-amber-600" title="This person's job role suggests a different dashboard role. Edit the login to change it.">
                                Job suggests: {u.suggested_role_label ?? roleLabel(u.suggested_role)}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <StatusBadge status={u.is_active ? "active" : "inactive"} />
                          </td>
                          <td className="px-3 py-2.5 text-ink-500">{fmtDate(u.created_at)}</td>
                          <td className="px-3 py-2.5">
                            <div className="flex gap-2">
                              <button
                                onClick={() => startEdit(u)}
                                className="flex h-7 w-7 items-center justify-center rounded-full border border-mist-200 text-ink-700 hover:bg-mist-50"
                                title="Edit"
                              >
                                <Pencil size={13} />
                              </button>
                              {!isSelf && (
                                <button
                                  onClick={() => toggleActive(u)}
                                  className="flex h-7 w-7 items-center justify-center rounded-full border border-mist-200 text-ink-700 hover:bg-mist-50"
                                  title={u.is_active ? "Deactivate" : "Reactivate"}
                                >
                                  {u.is_active ? <Trash2 size={13} /> : <RotateCcw size={13} />}
                                </button>
                              )}
                              {!isSelf && !u.is_active && (
                                <button
                                  onClick={() => handleHardDelete(u)}
                                  className="flex h-7 w-7 items-center justify-center rounded-full border border-red-200 text-red-600 hover:bg-red-50"
                                  title="Permanently delete"
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </div>
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
