/**
 * Admin role list + menu registry + access resolution.
 *
 * WHICH ROLE CAN SEE WHICH MENU IS NOW ADMIN-CONFIGURABLE FROM THE
 * DASHBOARD (Roles & Permissions page, admin-only), not fixed in this
 * file - an admin edits it via GET/PUT /api/admin/role-permissions (see
 * AdminRolePermissions.tsx), and AdminAuthContext fetches the current
 * admin's own effective menus (GET /api/admin/role-permissions/mine)
 * right after login and keeps them in context for AdminLayout to read.
 *
 * DEFAULT_MENU_ACCESS below is only the FALLBACK: what's used before
 * that fetch resolves, or if it ever fails (offline, backend briefly
 * down) - so the sidebar always has something sensible to show rather
 * than flashing empty or blocking the whole dashboard on one network
 * request. It mirrors the backend's own DEFAULT_MENU_ACCESS in
 * app/services/role_permissions.py; keep them in sync if you add a
 * page, though a mismatch is only ever a brief fallback-vs-live
 * inconsistency, never a security gap - the backend is what actually
 * decides.
 *
 * "admin" always has every menu, unconditionally, on both sides - never
 * fetched, never stored, never editable via the settings page.
 */

export type AdminRole =
  | "admin"
  | "loan_officer"
  | "hr"
  | "marketing_manager"
  | "branch_office_admin"
  | "check_off_agent"
  | "logbook_agent"
  | "rental_loan_agent"
  | "sme_loan_agent"
  | "mobile_loan_agent"
  | "staff";

export const ADMIN_ROLES: { value: AdminRole; label: string }[] = [
  { value: "admin", label: "Admin" },
  { value: "loan_officer", label: "Loan Officer" },
  { value: "hr", label: "HR" },
  { value: "marketing_manager", label: "Marketing Manager" },
  { value: "branch_office_admin", label: "Branch Office Admin" },
  { value: "check_off_agent", label: "Check Off Agent" },
  { value: "logbook_agent", label: "Logbook Agent" },
  { value: "rental_loan_agent", label: "Rental Loan Agent" },
  { value: "sme_loan_agent", label: "SME Loan Agent" },
  { value: "mobile_loan_agent", label: "Mobile Loan Agent" },
];

/** Offered in the user forms only while the Staff Performance module is on (the backend then lists its menus). */
export const PERFORMANCE_ROLE_OPTION: { value: AdminRole; label: string } = { value: "staff", label: "Staff (own performance only)" };

/** Display names of CUSTOM roles (created on Roles & Permissions). Filled by lib/roleCatalog.ts once the role list is fetched. */
const customRoleLabels = new Map<string, string>();

export function registerRoleLabels(items: { key: string; label: string; is_custom: boolean }[]): void {
  customRoleLabels.clear();
  for (const item of items) if (item.is_custom) customRoleLabels.set(item.key, item.label);
}

export function roleLabel(role: string): string {
  if (role === PERFORMANCE_ROLE_OPTION.value) return PERFORMANCE_ROLE_OPTION.label;
  return ADMIN_ROLES.find((r) => r.value === role)?.label ?? customRoleLabels.get(role) ?? role;
}

/** path -> label, same list (and order) as the backend's MENU_REGISTRY. Used
 *  for the Roles & Permissions settings page's checkbox grid as a fallback
 *  if the live fetch of the registry from the backend hasn't landed yet. */
export const MENU_REGISTRY: { path: string; label: string }[] = [
  { path: "/admin", label: "Overview" },
  { path: "/admin/contacts", label: "Contact Messages" },
  { path: "/admin/loan-applications", label: "Loan Applications" },
  { path: "/admin/career-applications", label: "Career Applications" },
  { path: "/admin/ats", label: "Candidate Screening" },
  { path: "/admin/news", label: "News Articles" },
  { path: "/admin/jobs", label: "Job Listings" },
  { path: "/admin/notifications", label: "Candidate Notifications" },
  { path: "/admin/loan-terms", label: "Products" },
  { path: "/admin/branches", label: "Branches" },
  { path: "/admin/loan-routing", label: "Loan Routing" },
  { path: "/admin/users", label: "System Users" },
  { path: "/admin/role-permissions", label: "Roles & Permissions" },
  { path: "/admin/tasks", label: "Tasks" },
  { path: "/admin/training", label: "Training & Orientation" },
  { path: "/admin/audit-trail", label: "Audit Trail" },
];

const ALL_MENU_PATHS = MENU_REGISTRY.map((m) => m.path);

/** Fallback only - see file header. Kept in sync with the backend's
 *  DEFAULT_MENU_ACCESS in app/services/role_permissions.py. */
export const DEFAULT_MENU_ACCESS: Record<Exclude<AdminRole, "admin">, string[]> = {
  loan_officer: ["/admin", "/admin/loan-applications", "/admin/tasks", "/admin/training"],
  hr: ["/admin", "/admin/career-applications", "/admin/ats", "/admin/jobs", "/admin/notifications", "/admin/tasks", "/admin/training"],
  marketing_manager: ["/admin", "/admin/contacts", "/admin/news", "/admin/jobs", "/admin/tasks", "/admin/training"],
  branch_office_admin: ["/admin", "/admin/loan-applications", "/admin/tasks", "/admin/training"],
  check_off_agent: ["/admin/loan-applications", "/admin/tasks", "/admin/training"],
  logbook_agent: ["/admin/loan-applications", "/admin/tasks", "/admin/training"],
  rental_loan_agent: ["/admin/loan-applications", "/admin/tasks", "/admin/training"],
  sme_loan_agent: ["/admin/loan-applications", "/admin/tasks", "/admin/training"],
  mobile_loan_agent: ["/admin/loan-applications", "/admin/tasks", "/admin/training"],
  staff: ["/admin/tasks", "/admin/training"], // only meaningful when the Staff Performance module is on; menus then come from the backend
};

/**
 * Resolves the menu paths a role can actually see right now: "admin"
 * always gets everything; another role gets whatever was fetched from
 * the backend (the true, live answer) if available, else the local
 * fallback default for that role.
 */
export function resolveAllowedMenus(role: string | null, fetchedAllowedMenus: string[] | null): string[] {
  if (!role) return [];
  // "admin" always gets everything the backend lists too, so menus of optional modules (e.g. Staff Performance) appear when they are enabled.
  if (role === "admin") return Array.from(new Set([...ALL_MENU_PATHS, ...(fetchedAllowedMenus ?? [])]));
  if (fetchedAllowedMenus) return fetchedAllowedMenus;
  return DEFAULT_MENU_ACCESS[role as Exclude<AdminRole, "admin">] ?? [];
}

/**
 * True if `pathname` is in `allowedMenus`, falling back from an exact
 * match to the longest entry this route lives under (e.g.
 * "/admin/ats/candidates/abc-123" falls under "/admin/ats" - so a
 * per-record sub-page shares its parent menu's access without needing
 * its own entry anywhere).
 */
export function pathAllowed(allowedMenus: string[], pathname: string): boolean {
  if (allowedMenus.includes(pathname)) return true;
  const prefixMatches = allowedMenus
    .filter((p) => p !== "/admin" && (pathname === p || pathname.startsWith(p + "/")))
    .sort((a, b) => b.length - a.length);
  return prefixMatches.length > 0;
}

/**
 * Where to send a role once it's logged in (no explicit ?next= target),
 * or where to bounce it back to if it lands on a page it can't see.
 * Used to matter less when "/admin" (Overview) was unconditionally in
 * every role's menu list - now that it's a configurable entry like any
 * other (see MENU_REGISTRY), hardcoding "/admin" as that destination
 * would infinite-loop for a role that's had Overview turned off: land on
 * "/admin" -> not allowed -> bounce back to "/admin" -> not allowed ->
 * forever. This picks the role's own first allowed menu instead, falling
 * back to the login page only in the pathological case of a role with no
 * allowed menus at all.
 */
export function getLandingPath(allowedMenus: string[]): string {
  return allowedMenus[0] ?? "/admin/login";
}