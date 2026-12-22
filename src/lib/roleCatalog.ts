import { useCallback, useEffect, useState } from "react";
import { adminGet } from "./adminApi";
import { ADMIN_ROLES, PERFORMANCE_ROLE_OPTION, registerRoleLabels } from "./roleAccess";

/** One selectable dashboard role: a built-in one or one an admin created on Roles & Permissions. */
export type RoleCatalogItem = {
  key: string;
  label: string;
  is_custom: boolean;
  description?: string | null;
  /** Custom roles only: what the role may see on the Loan Applications page (read-only). */
  loan_view?: "none" | "own" | "own_branch" | "all" | null;
};

// What the dropdowns show before (or if) the live list can't be fetched: exactly the built-in roles, as they always were.
const FALLBACK: RoleCatalogItem[] = ADMIN_ROLES.map((r) => ({ key: r.value, label: r.label, is_custom: false }));

let cache: RoleCatalogItem[] | null = null;
let inflight: Promise<RoleCatalogItem[]> | null = null;
const listeners = new Set<(items: RoleCatalogItem[]) => void>();

function publish(items: RoleCatalogItem[]) {
  cache = items;
  registerRoleLabels(items);
  listeners.forEach((fn) => fn(items));
}

/** Fetches the role list (once; pass force to refresh after creating/renaming/deleting a role). */
export function loadRoleCatalog(force = false): Promise<RoleCatalogItem[]> {
  if (!force && cache) return Promise.resolve(cache);
  if (!force && inflight) return inflight;
  inflight = adminGet<{ items: RoleCatalogItem[] }>("/api/admin/role-permissions/roles")
    .then((res) => {
      publish(res.items);
      return res.items;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** Drops the cached list (e.g. on sign-out) so the next user doesn't briefly see the previous one's custom roles. */
export function clearRoleCatalog() {
  cache = null;
  registerRoleLabels([]);
}

/**
 * The roles to offer in a dropdown, built-in first then custom ones, and kept up to date. Also makes roleLabel() know the custom
 * roles' names, so any page that shows a role by name just needs this hook mounted somewhere.
 */
export function useRoleCatalog() {
  const [roles, setRoles] = useState<RoleCatalogItem[]>(cache ?? FALLBACK);
  const [loaded, setLoaded] = useState(cache !== null);

  useEffect(() => {
    listeners.add(setRoles);
    let cancelled = false;
    loadRoleCatalog()
      .then((items) => {
        if (!cancelled) {
          setRoles(items);
          setLoaded(true);
        }
      })
      .catch(() => {
        if (!cancelled) setLoaded(true); // keep the built-in list; nothing else to do
      });
    return () => {
      cancelled = true;
      listeners.delete(setRoles);
    };
  }, []);

  const reload = useCallback(() => loadRoleCatalog(true), []);
  return { roles, loaded, reload };
}

/** True when the backend lists the Staff Performance "staff" role (the module is on). */
export const hasPerformanceRole = (roles: RoleCatalogItem[]) => roles.some((r) => r.key === PERFORMANCE_ROLE_OPTION.value);
