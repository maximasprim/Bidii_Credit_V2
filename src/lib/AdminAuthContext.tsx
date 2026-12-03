import { clearRoleCatalog } from "./roleCatalog";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import {
  adminLogin,
  clearAdminToken,
  getAdminToken,
  getCurrentAdminRole,
  onAdminSessionExpired,
  setAdminToken,
} from "./adminApi";
import { getMyPermissions } from "./rolePermissionsApi";

type AdminAuthContextValue = {
  isAuthenticated: boolean;
  /** "admin" | "loan_officer" | "hr" | "marketing_manager" | null (null when logged out) */
  role: string | null;
    /**
   * This admin's currently-allowed dashboard menu paths, fetched from
   * GET /api/admin/role-permissions/mine - the live, admin-configured
   * answer. null until that fetch resolves (or if it fails); AdminLayout
   * falls back to a static default for that window, see roleAccess.ts.
   */
  allowedMenus: string[] | null;
   /**
   * False from the moment a stored session is found (page refresh) or a login starts until the
   * first permissions fetch has finished, whether it worked or failed. AdminLayout waits for it so
   * it never judges a page or draws a sidebar from the static fallback while the real answer is
   * still on its way.
   */
  permissionsReady: boolean;
  /** Resolves to the menus the backend allowed (null if that fetch failed). */
  login: (username: string, password: string) => Promise<string[] | null>;
  logout: () => void;
    /** Re-fetches allowedMenus - call after saving changes on the Roles &
   *  Permissions page so an affected admin's own sidebar (if they're not
   *  "admin") updates without needing to log out and back in. */
  refreshPermissions: () => void;
};

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState(() => Boolean(getAdminToken()));
  const [role, setRole] = useState(() => getCurrentAdminRole());
  const [allowedMenus, setAllowedMenus] = useState<string[] | null>(null);
  const [permissionsReady, setPermissionsReady] = useState(false);

  function fetchPermissions(): Promise<string[] | null> {
    return getMyPermissions()
      .then((res) => {
        setAllowedMenus(res.allowed_menus);
        return res.allowed_menus;
      })
      .catch(() => {
        setAllowedMenus(null); // AdminLayout falls back to the static default on a fetch failure
        return null;
      })
      .finally(() => setPermissionsReady(true));
  }

    useEffect(() => {
    if (isAuthenticated) fetchPermissions();
    // Only on mount (session restore from a stored token) - login() and
    // refreshPermissions() below trigger their own fetches explicitly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return onAdminSessionExpired(() => {
      setIsAuthenticated(false);
      setRole(null);
      setAllowedMenus(null);
      setPermissionsReady(false);
    });
  }, []);

  async function login(username: string, password: string) {
    const { access_token } = await adminLogin(username, password);
    setAdminToken(access_token);
    setRole(getCurrentAdminRole());
    // Wait for the real menus before flipping to "signed in", so the first screen already has the whole sidebar.
    const menus = await fetchPermissions();
    setIsAuthenticated(true);
    return menus;
  }

  function logout() {
    clearAdminToken();
    clearRoleCatalog(); // the next person to sign in must not briefly see this session's custom roles
    setIsAuthenticated(false);
    setRole(null);
    setAllowedMenus(null);
    setPermissionsReady(false);
  }

  return (
    <AdminAuthContext.Provider 
      value={{ isAuthenticated, role, login, logout, allowedMenus, permissionsReady, refreshPermissions: fetchPermissions }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error("useAdminAuth must be used within an AdminAuthProvider");
  return ctx;
}


// import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
// import {
//   adminLogin,
//   clearAdminToken,
//   getAdminToken,
//   onAdminSessionExpired,
//   setAdminToken,
// } from "./adminApi";

// type AdminAuthContextValue = {
//   isAuthenticated: boolean;
//   login: (username: string, password: string) => Promise<void>;
//   logout: () => void;
// };

// const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

// export function AdminAuthProvider({ children }: { children: ReactNode }) {
//   const [isAuthenticated, setIsAuthenticated] = useState(() => Boolean(getAdminToken()));

//   useEffect(() => {
//     return onAdminSessionExpired(() => setIsAuthenticated(false));
//   }, []);

//   async function login(username: string, password: string) {
//     const { access_token } = await adminLogin(username, password);
//     setAdminToken(access_token);
//     setIsAuthenticated(true);
//   }

//   function logout() {
//     clearAdminToken();
//     setIsAuthenticated(false);
//   }

//   return (
//     <AdminAuthContext.Provider value={{ isAuthenticated, login, logout }}>
//       {children}
//     </AdminAuthContext.Provider>
//   );
// }

// export function useAdminAuth() {
//   const ctx = useContext(AdminAuthContext);
//   if (!ctx) throw new Error("useAdminAuth must be used within an AdminAuthProvider");
//   return ctx;
// }
