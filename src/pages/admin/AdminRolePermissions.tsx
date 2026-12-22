import { useEffect, useState } from "react";
import { AlertCircle, Check, Plus, RotateCcw, Save, Trash2, Users } from "lucide-react";
import { ApiError } from "../../lib/api";
import { getPermissionMatrix, type PermissionMatrix } from "../../lib/performancePermissionsApi";
import { getPerformanceRoles, type PerformanceRole } from "../../lib/performanceApi";
import {
  createRole,
  deleteRole,
  getAllRolePermissions,
  updateRole,
  updateRolePermissions,
  type Ability,
  type LoanView,
  type RolePermissionItem,
  type RolePermissionsData,
} from "../../lib/rolePermissionsApi";
import { useRoleCatalog } from "../../lib/roleCatalog";
import { roleLabel, DEFAULT_MENU_ACCESS, type AdminRole } from "../../lib/roleAccess";
import { useAdminAuth } from "../../lib/AdminAuthContext";
import { usePageMeta } from "../../lib/usePageMeta";
import PerformancePermissionsMatrix from "../../components/admin/performance/PerformancePermissionsMatrix";

export default function AdminRolePermissions() {
  usePageMeta("Roles & Permissions");
  const { role: myRole, refreshPermissions } = useAdminAuth();

  const [data, setData] = useState<RolePermissionsData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  // The Staff Performance permissions load alongside the menus, so the whole page appears at once.
  const [matrix, setMatrix] = useState<PermissionMatrix | null>(null);
  const [matrixError, setMatrixError] = useState<string | null>(null);

  // Local, per-role editable selection - keyed by role, value is a Set of
  // menu paths currently checked in that role's column. Seeded from
  // `data` once it loads, then edited freely before Save.
  const [selections, setSelections] = useState<Record<string, Set<string>>>({});
  const [savingRole, setSavingRole] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<Record<string, string>>({});
  const [savedRole, setSavedRole] = useState<string | null>(null);
  // Bumped after a role is created/renamed/deleted so both tables are fetched again (the permissions matrix is keyed by it).
  const [reloadKey, setReloadKey] = useState(0);
  const { reload: reloadCatalog } = useRoleCatalog(); // also teaches roleLabel() the custom roles' names

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([getAllRolePermissions(), getPermissionMatrix()])
      .then(([menus, perms]) => {
        if (cancelled) return;
        if (menus.status === "fulfilled") {
          const res = menus.value;
          setData(res);
          const seeded: Record<string, Set<string>> = {};
          for (const item of res.items) seeded[item.role] = new Set(item.allowed_menus);
          setSelections(seeded);
          setLoadError(null);
        } else {
          setLoadError(menus.reason instanceof Error ? menus.reason.message : "Couldn't load role permissions.");
        }
        if (perms.status === "fulfilled") setMatrix(perms.value);
        else if (!(perms.reason instanceof ApiError && perms.reason.status === 404)) {
          // 404 just means the Staff Performance module is switched off: nothing to show. Anything else is worth saying.
          setMatrixError(perms.reason instanceof Error ? perms.reason.message : "Couldn't load the Staff Performance permissions.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  /** Re-fetch everything after the set of roles changed, and refresh the role dropdowns used on other pages. */
  function rolesChanged() {
    setReloadKey((n) => n + 1);
    void reloadCatalog();
  }

  function toggle(role: string, path: string) {
    setSelections((prev) => {
      const next = new Set(prev[role] ?? []);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return { ...prev, [role]: next };
    });
  }

  function resetToDefault(role: string) {
    const fallback = DEFAULT_MENU_ACCESS[role as Exclude<AdminRole, "admin">] ?? [];
    setSelections((prev) => ({ ...prev, [role]: new Set(fallback) }));
  }

  async function save(role: string) {
    setSavingRole(role);
    setSaveError((prev) => ({ ...prev, [role]: "" }));
    setSavedRole(null);
    try {
      const allowedMenus = Array.from(selections[role] ?? []);
      const res = await updateRolePermissions(role, allowedMenus);
      setData((prev) =>
        prev
          ? { ...prev, items: prev.items.map((i) => (i.role === role ? res.data : i)) }
          : prev
      );
      setSelections((prev) => ({ ...prev, [role]: new Set(res.data.allowed_menus) }));
      setSavedRole(role);
      setTimeout(() => setSavedRole((r) => (r === role ? null : r)), 2000);
      // If I just changed my own role's permissions (shouldn't normally
      // happen since "admin" can't be edited here, but harmless either
      // way) or another admin session is affected, this only refreshes
      // MY OWN sidebar - everyone else picks up the change on their next
      // page load / login, since allowedMenus is fetched once per session.
      refreshPermissions();
    } catch (err) {
      setSaveError((prev) => ({ ...prev, [role]: err instanceof Error ? err.message : "Couldn't save changes." }));
    } finally {
      setSavingRole(null);
    }
  }

  if (myRole !== "admin") {
    return (
      <div className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-600">
        <AlertCircle size={16} />
        Only Admin accounts can manage roles & permissions.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div>
        <h1 className="font-display text-lg font-bold" style={{ color: "var(--color-ink-900)" }}>
          Roles & Permissions
        </h1>
        <p className="text-sm text-ink-500">
          Choose which dashboard menus each role can see. Changes take effect the next time that admin loads a page.
        </p>
        <p className="mt-1 text-xs text-ink-500">
          Turning off <b>Tasks</b> for a role only hides that page: tasks are still created for those people automatically (new loans, reviews, appraisals…),
          they just can't open their list until Tasks is switched back on.
        </p>
      </div>

      {loadError && (
        <div className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-600">
          <AlertCircle size={16} />
          {loadError}
        </div>
      )}

      {!loading && data && <NewRolePanel roles={data.items} abilities={data.abilities ?? []} onCreated={rolesChanged} />}

      {loading ? (
        <p className="text-sm text-ink-500">Loading…</p>
      ) : data ? (
        <div className="overflow-x-auto rounded-2xl border border-mist-200 bg-surface p-5">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="text-xs text-ink-500">
              <tr>
                <th className="px-3 py-2.5 font-medium">Menu</th>
                {data.items.map((item) => (
                  <th key={item.role} className="px-3 py-2.5 text-center font-medium">
                    {item.label ?? roleLabel(item.role)}
                    {item.is_custom && <span className="mt-0.5 block text-[10px] font-normal uppercase tracking-wide text-ember-500">custom</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-mist-200">
              {data.menus.map((menu) => (
                <tr key={menu.path}>
                  <td className="px-3 py-2.5 font-semibold" style={{ color: "var(--color-ink-900)" }}>
                    {menu.label}
                    {menu.path === "/admin/role-permissions" && (
                      <span className="ml-1.5 text-xs font-normal text-ink-500">(admin only, not configurable)</span>
                    )}
                  </td>
                  {data.items.map((item) => {
                    const checked = selections[item.role]?.has(menu.path) ?? false;
                    const disabled = menu.path === "/admin/role-permissions";
                    return (
                      <td key={item.role} className="px-3 py-2.5 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={disabled}
                          onChange={() => toggle(item.role, menu.path)}
                          className="h-4 w-4 accent-[var(--color-ember-500)] disabled:opacity-50"
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr>
                <td className="px-3 py-3"></td>
                {data.items.map((item) => (
                  <td key={item.role} className="px-3 py-3 text-center">
                    <div className="flex flex-col items-center gap-1.5">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => save(item.role)}
                          disabled={savingRole === item.role}
                          className="flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
                          style={{ backgroundColor: "var(--color-ember-500)" }}
                        >
                          {savedRole === item.role ? (
                            <>
                              <Check size={12} /> Saved
                            </>
                          ) : (
                            <>
                              <Save size={12} /> {savingRole === item.role ? "Saving…" : "Save"}
                            </>
                          )}
                        </button>
                        <button
                          onClick={() => resetToDefault(item.role)}
                          title="Reset to default"
                          className="flex h-7 w-7 items-center justify-center rounded-full border border-mist-200 text-ink-700 hover:bg-mist-50"
                        >
                          <RotateCcw size={12} />
                        </button>
                      </div>
                      {saveError[item.role] && (
                        <p className="max-w-[140px] text-xs text-red-500">{saveError[item.role]}</p>
                      )}
                    </div>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      ) : null}

      {!loading && data && data.items.some((i) => i.is_custom) && (
        <CustomRolesManager items={data.items.filter((i) => i.is_custom)} abilities={data.abilities ?? []} onChanged={rolesChanged} />
      )}

      {!loading && matrixError && (
        <div className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-600">
          <AlertCircle size={16} />
          {matrixError}
        </div>
      )}
      {!loading && matrix && <PerformancePermissionsMatrix key={reloadKey} initial={matrix} />}
    </div>
  );
}

const LOAN_VIEW_OPTIONS: { value: LoanView; label: string; hint: string }[] = [
  { value: "none", label: "No loan applications", hint: "The Loan Applications page stays empty for this role." },
  { value: "own", label: "Only applications assigned to them", hint: "Each person sees just the applications assigned to their own login. Read-only unless \"Work on loan applications\" is ticked below." },
  { value: "own_branch", label: "Their own branch's applications", hint: "Needs a branch set on each person's login. Read-only unless \"Work on loan applications\" is ticked below." },
  { value: "all", label: "All applications", hint: "Read-only unless \"Work on loan applications\" is ticked below." },
];

const inputCls = "w-full rounded-lg border border-mist-200 bg-white px-3 py-2 text-sm outline-none focus:border-ember-500";

/** "New role": name it, optionally start from an existing role, then tick its menus and permissions in the tables below. */
/** Tick-boxes for the extra things a custom role may DO (beyond opening menus). Risky ones are marked. */
function AbilityPicker({ abilities, value, onChange }: { abilities: Ability[]; value: string[]; onChange: (next: string[]) => void }) {
  if (abilities.length === 0) return null;
  const groups = Array.from(new Set(abilities.map((a) => a.group)));
  const toggleOne = (key: string) => onChange(value.includes(key) ? value.filter((k) => k !== key) : [...value, key]);
  return (
    <fieldset className="space-y-3">
      <legend className="text-xs font-medium text-ink-700">What this role may do (on top of the menus it can open)</legend>
      {groups.map((g) => (
        <div key={g} className="rounded-xl border border-mist-200 p-3">
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-500">{g}</p>
          <div className="space-y-2">
            {abilities.filter((a) => a.group === g).map((a) => (
              <label key={a.key} className="flex cursor-pointer items-start gap-2.5 text-xs text-ink-700">
                <input type="checkbox" checked={value.includes(a.key)} onChange={() => toggleOne(a.key)} className="mt-0.5" />
                <span>
                  <span className="font-semibold" style={{ color: "var(--color-ink-900)" }}>{a.label}</span>
                  {a.sensitive && <span className="ml-1.5 rounded-full bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-600">Cannot be undone</span>}
                  <span className="mt-0.5 block text-ink-500">{a.description}</span>
                </span>
              </label>
            ))}
          </div>
        </div>
      ))}
    </fieldset>
  );
}

function NewRolePanel({ roles, abilities, onCreated }: { roles: RolePermissionItem[]; abilities: Ability[]; onCreated: () => void }) {
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [description, setDescription] = useState("");
  const [copyFrom, setCopyFrom] = useState("");
  const [loanView, setLoanView] = useState<LoanView>("none");
  const [picked, setPicked] = useState<string[]>([]);
  // The role's name can be picked from the job roles already set up in Staff Performance, or typed when it is something else.
  const [jobRoles, setJobRoles] = useState<PerformanceRole[]>([]);
  const [nameChoice, setNameChoice] = useState(""); // "" = nothing picked yet, "__other__" = typing a name, else a job role id
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<string | null>(null);

  useEffect(() => {
    if (!open || jobRoles.length > 0) return;
    getPerformanceRoles(false)
      .then((d) => setJobRoles(d.items.filter((r) => r.is_active)))
      .catch(() => {}); // optional: without it (or with Staff Performance off) the name is simply typed, as before
  }, [open, jobRoles.length]);
  const taken = new Set(roles.map((r) => (r.label ?? r.role).trim().toLowerCase()));
  const jobChoices = jobRoles.filter((j) => !taken.has(j.name.trim().toLowerCase()));
  const showPicker = jobChoices.length > 0;
  function chooseName(value: string) {
    setNameChoice(value);
    if (value === "__other__" || value === "") {
      setLabel("");
      return;
    }
    const job = jobChoices.find((j) => j.id === value);
    if (job) {
      setLabel(job.name);
      setDescription((d) => d || job.description || "");
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await createRole({ label: label.trim(), description: description.trim() || null, copy_from: copyFrom || null, loan_view: loanView, abilities: picked });
      setCreated(res.data.label ?? label.trim());
      setLabel("");
      setDescription("");
      setCopyFrom("");
      setLoanView("none");
      setPicked([]);
      setNameChoice("");
      setOpen(false);
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't create the role.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-mist-200 bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold" style={{ color: "var(--color-ink-900)" }}>
            Need a role that isn&apos;t listed?
          </h2>
          <p className="text-xs text-ink-500">
            Create one (for example <b>Customer Service</b>), then tick exactly what it can open in the tables below.
          </p>
        </div>
        {!open && (
          <button
            onClick={() => {
              setOpen(true);
              setCreated(null);
            }}
            className="flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-white"
            style={{ backgroundColor: "var(--color-ember-500)" }}
          >
            <Plus size={13} /> New role
          </button>
        )}
      </div>

      {created && !open && (
        <p className="mt-3 flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
          <Check size={13} /> <b>{created}</b> was created. It has its own column below: tick its menus, then Save. Staff Performance permissions are further down.
        </p>
      )}

      {open && (
        <form onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-ink-700">
            Role name
            {showPicker && (
              <select value={nameChoice} onChange={(e) => chooseName(e.target.value)} className={`${inputCls} mt-1`} aria-label="Pick a job role for the name">
                <option value="">Pick a job role…</option>
                {jobChoices.map((j) => (
                  <option key={j.id} value={j.id}>{j.name}{j.department ? ` · ${j.department}` : ""}</option>
                ))}
                <option value="__other__">Something else (type a name)…</option>
              </select>
            )}
            {(!showPicker || nameChoice === "__other__") && (
              <input value={label} onChange={(e) => setLabel(e.target.value)} required minLength={2} maxLength={80} placeholder="e.g. Customer Service" autoFocus={showPicker} className={`${inputCls} mt-1`} />
            )}
            {showPicker && nameChoice !== "" && nameChoice !== "__other__" && (
              <span className="mt-1 block font-normal text-ink-500">Named after the job role. Job roles come from Staff Performance; this only creates the dashboard access role.</span>
            )}
          </label>
          <label className="text-xs font-medium text-ink-700">
            Start from (optional)
            <select value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)} className={`${inputCls} mt-1`}>
              <option value="">Nothing - start with no access</option>
              {roles.map((r) => (
                <option key={r.role} value={r.role}>
                  Copy of {r.label ?? roleLabel(r.role)}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-ink-700 sm:col-span-2">
            What is it for? (optional)
            <input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} placeholder="e.g. Front-desk staff who answer customer enquiries" className={`${inputCls} mt-1`} />
          </label>
          <label className="text-xs font-medium text-ink-700 sm:col-span-2">
            Loan applications this role may see
            <select value={loanView} onChange={(e) => setLoanView(e.target.value as LoanView)} className={`${inputCls} mt-1`}>
              {LOAN_VIEW_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <span className="mt-1 block font-normal text-ink-500">{LOAN_VIEW_OPTIONS.find((o) => o.value === loanView)?.hint}</span>
          </label>
          <div className="sm:col-span-2">
            <AbilityPicker abilities={abilities} value={picked} onChange={setPicked} />
          </div>
          {error && (
            <p className="flex items-center gap-1.5 text-xs text-red-500 sm:col-span-2">
              <AlertCircle size={13} /> {error}
            </p>
          )}
          <div className="flex gap-2 sm:col-span-2">
            <button type="submit" disabled={busy || label.trim().length < 2} className="rounded-full px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-60" style={{ backgroundColor: "var(--color-ember-500)" }}>
              {busy ? "Creating…" : "Create role"}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="rounded-full border border-mist-200 px-4 py-1.5 text-xs font-semibold text-ink-700 hover:bg-mist-50">
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

/** Rename / describe / set the loan view of, or delete, the roles an admin created. Built-in roles never appear here. */
function CustomRolesManager({ items, abilities, onChanged }: { items: RolePermissionItem[]; abilities: Ability[]; onChanged: () => void }) {
  // Pick the role to edit from a dropdown; its settings (name, description, loan view, abilities) show underneath.
  const [selected, setSelected] = useState<string>("");
  const current = items.find((i) => i.role === selected) ?? items[0];
  return (
    <div className="rounded-2xl border border-mist-200 bg-surface p-5">
      <h2 className="text-sm font-semibold" style={{ color: "var(--color-ink-900)" }}>
        Roles you created
      </h2>
      <p className="mb-3 text-xs text-ink-500">Menus and Staff Performance permissions are ticked in the tables. Choose a role here to rename it, change what loans it sees, set what it may do, or delete it once nobody uses it.</p>
      {current && (
        <>
          <div className="divide-y divide-mist-200">
            <CustomRoleRow
              key={`${current.role}:${current.label}:${current.loan_view}:${current.description}:${(current.abilities ?? []).join(",")}`}
              item={current}
              abilities={abilities}
              onChanged={onChanged}
              picker={
                <label className="text-xs font-medium text-ink-700">
                  Role to edit
                  <select value={current.role} onChange={(e) => setSelected(e.target.value)} className={`${inputCls} mt-1`}>
                    {items.map((i) => (
                      <option key={i.role} value={i.role}>
                        {i.label ?? i.role} · {i.user_count ?? 0} {(i.user_count ?? 0) === 1 ? "login" : "logins"}
                      </option>
                    ))}
                  </select>
                </label>
              }
            />
          </div>
        </>
      )}
    </div>
  );
}

function CustomRoleRow({ item, abilities, onChanged, picker }: { item: RolePermissionItem; abilities: Ability[]; onChanged: () => void; picker?: React.ReactNode }) {
  const [label, setLabel] = useState(item.label ?? item.role);
  const [description, setDescription] = useState(item.description ?? "");
  const [loanView, setLoanView] = useState<LoanView>((item.loan_view as LoanView) ?? "none");
  const [picked, setPicked] = useState<string[]>(item.abilities ?? []);
  const [busy, setBusy] = useState<"save" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const inUse = (item.user_count ?? 0) > 0;
  const dirty = label.trim() !== (item.label ?? "") || description.trim() !== (item.description ?? "") || loanView !== (item.loan_view ?? "none") || [...picked].sort().join() !== [...(item.abilities ?? [])].sort().join();

  async function save() {
    setBusy("save");
    setError(null);
    try {
      await updateRole(item.role, { label: label.trim(), description: description.trim() || null, loan_view: loanView, abilities: picked });
      setSaved(true);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save.");
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete the "${item.label}" role? Its menu and permission settings are removed too. This cannot be undone.`)) return;
    setBusy("delete");
    setError(null);
    try {
      await deleteRole(item.role);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't delete.");
      setBusy(null);
    }
  }

  return (
    <div className={`grid gap-2 py-3 sm:items-start ${picker ? "lg:grid-cols-[1.2fr_1fr_1.2fr_1.1fr_auto] sm:grid-cols-2" : "sm:grid-cols-[1fr_1.4fr_1fr_auto]"}`}>
      {picker}
      <label className="text-xs font-medium text-ink-700">
        Name (type to rename)
        <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} className={`${inputCls} mt-1`} />
      </label>
      <label className="text-xs font-medium text-ink-700">
        Description
        <input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} className={`${inputCls} mt-1`} />
      </label>
      <label className="text-xs font-medium text-ink-700">
        Loan applications
        <select value={loanView} onChange={(e) => setLoanView(e.target.value as LoanView)} className={`${inputCls} mt-1`}>
          {LOAN_VIEW_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <div className="flex items-center gap-2 sm:col-span-2 sm:pt-5 lg:col-span-1">
        <button onClick={save} disabled={!dirty || busy !== null || label.trim().length < 2} className="flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50" style={{ backgroundColor: "var(--color-ember-500)" }}>
          {saved && !dirty ? <><Check size={12} /> Saved</> : <><Save size={12} /> {busy === "save" ? "Saving…" : "Save"}</>}
        </button>
        <button
          onClick={remove}
          disabled={inUse || busy !== null}
          title={inUse ? `${item.user_count} login(s) still use this role - move them to another role first` : "Delete this role"}
          className="flex h-7 w-7 items-center justify-center rounded-full border border-mist-200 text-red-500 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Trash2 size={12} />
        </button>
      </div>
      {abilities.length > 0 && (
        <div className="col-span-full">
          <AbilityPicker abilities={abilities} value={picked} onChange={setPicked} />
        </div>
      )}
      <p className="flex items-center gap-1.5 text-xs text-ink-500 col-span-full">
        <Users size={12} /> {item.user_count ?? 0} {item.user_count === 1 ? "login uses" : "logins use"} this role
      </p>
      {error && <p className="text-xs text-red-500 col-span-full">{error}</p>}
    </div>
  );
}