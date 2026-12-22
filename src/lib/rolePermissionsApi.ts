import { adminDelete, adminGet, adminPatch, adminPost, adminPut } from "./adminApi";

export type MenuItem = { path: string; label: string };

export type MyPermissions = { role: string; allowed_menus: string[]; /** extra things this login may do (absent from an older backend) */ abilities?: string[] };

/** An extra thing a custom role can be allowed to do (listed by the backend). */
export type Ability = { key: string; label: string; description: string; group: string; sensitive: boolean };

export function getMyPermissions() {
  return adminGet<MyPermissions>("/api/admin/role-permissions/mine");
}

export type LoanView = "none" | "own" | "own_branch" | "all";

export type RolePermissionItem = {
  role: string;
  allowed_menus: string[];
  is_default: boolean;
  // Present for every role from the updated backend; absent (so treated as built-in) from an older one.
  label?: string | null;
  is_custom?: boolean;
  description?: string | null;
  loan_view?: LoanView | null;
  abilities?: string[];
  user_count?: number;
};

export type RolePermissionsData = { menus: MenuItem[]; items: RolePermissionItem[]; abilities?: Ability[] };

export function getAllRolePermissions() {
  return adminGet<RolePermissionsData>("/api/admin/role-permissions");
}

export function updateRolePermissions(role: string, allowedMenus: string[]) {
  return adminPut<{ data: RolePermissionItem }>(`/api/admin/role-permissions/${role}`, {
    allowed_menus: allowedMenus,
  });
}

export type NewRole = {
  label: string;
  description?: string | null;
  /** Start with another role's menus and Staff Performance permissions (sensitive ones are never copied). */
  copy_from?: string | null;
  loan_view?: LoanView;
  abilities?: string[];
};

export function createRole(payload: NewRole) {
  return adminPost<{ data: RolePermissionItem }>("/api/admin/role-permissions", payload);
}

export function updateRole(role: string, payload: { label?: string; description?: string | null; loan_view?: LoanView; abilities?: string[] }) {
  return adminPatch<{ data: RolePermissionItem }>(`/api/admin/role-permissions/${role}`, payload);
}

export function deleteRole(role: string) {
  return adminDelete<unknown>(`/api/admin/role-permissions/${role}`);
}
