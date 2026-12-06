import { clearRoleCatalog } from "./roleCatalog";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import {
  adminLogin,
  clearAdminToken,
  getAdminToken,
  getCurrentAdminRole,
  getTokenTimes,
  onAdminSessionExpired,
  refreshAdminSession,
  replaceAdminToken,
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

  // Keep the session alive while the person is working, and only then: with the server's token lifetime (e.g. 60 minutes) someone
  // who stops using the dashboard is signed out after about that long, and someone who keeps using it never is (up to the server's hard cap).
  const lastActivity = useRef(0);
  const lastRenewal = useRef(0);
  const lastAttempt = useRef(0);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return;
    lastRenewal.current = Date.now(); // a stored or fresh login counts as just renewed
    const mark = () => {
      lastActivity.current = Date.now();
    };
    const events = ["mousedown", "keydown", "touchstart", "scroll", "wheel"] as const;
    events.forEach((e) => window.addEventListener(e, mark, { passive: true }));
    document.addEventListener("visibilitychange", mark);

    let renewing = false;
    const tick = async () => {
      const times = getTokenTimes();
      if (!times?.expiresAt) return;
      const now = Date.now();
      // The token's times are on the server's clock; shift them onto this computer's clock so a fast or slow clock can't skew the warning.
      const issuedMs = times.issuedAt ? times.issuedAt * 1000 + times.skewMs : lastRenewal.current;
      const left = Math.round((times.expiresAt * 1000 + times.skewMs - now) / 1000);
      if (left <= 0) {
        // The token has run out: sign out now, rather than waiting for the next request to fail.
        logout();
        return;
      }
      setSecondsLeft(left <= 30 ? left : null);
      // Renew a little way into a token's life (at most every 5 minutes; sooner for short-lived tokens).
      const lifetimeMs = times.issuedAt ? (times.expiresAt - times.issuedAt) * 1000 : 60 * 60_000;
      const renewAfterMs = Math.min(5 * 60_000, lifetimeMs / 4);
      const activeSinceIssued = lastActivity.current > issuedMs;
      if (!renewing && activeSinceIssued && now - lastAttempt.current > 30_000 && now - Math.max(issuedMs, lastRenewal.current) > renewAfterMs) {
        renewing = true;
        lastAttempt.current = now;
        try {
          const res = await refreshAdminSession();
          replaceAdminToken(res.access_token);
          lastRenewal.current = Date.now();
        } catch {
          // A 401 already signs the person out (handled in adminApi); any other hiccup is retried on the next tick.
        } finally {
          renewing = false;
        }
      }
    };
    const timer = window.setInterval(tick, 1_000);
    return () => {
      window.clearInterval(timer);
      events.forEach((e) => window.removeEventListener(e, mark));
      document.removeEventListener("visibilitychange", mark);
    };
  }, [isAuthenticated]);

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
      {isAuthenticated && secondsLeft !== null && (
        <div className="pointer-events-none fixed inset-x-0 top-1.5 z-[100] flex justify-center px-4">
          <style>{`
            @keyframes bidii-session-in { from { opacity: 0; transform: translateY(-14px) scale(.96); } to { opacity: 1; transform: none; } }
            @media (prefers-reduced-motion: reduce) { .bidii-session-pill { animation: none !important; } }
          `}</style>
          <div
            role="alert"
            className="bidii-session-pill pointer-events-auto flex items-center gap-3 rounded-full py-1 pl-1.5 pr-4 text-sm font-medium text-white shadow-lg ring-1 ring-white/15"
            style={{ background: "var(--color-ink-900, #0f172a)", animation: "bidii-session-in .3s cubic-bezier(.2,.8,.2,1)" }}
          >
            <span className="relative grid h-8 w-8 place-items-center">
              <svg viewBox="0 0 32 32" className="absolute inset-0 -rotate-90" aria-hidden="true">
                <circle cx="16" cy="16" r="13" fill="none" stroke="rgba(255,255,255,.2)" strokeWidth="3" />
                <circle
                  cx="16" cy="16" r="13" fill="none" stroke="#fb6f24" strokeWidth="3" strokeLinecap="round"
                  strokeDasharray={2 * Math.PI * 13}
                  strokeDashoffset={2 * Math.PI * 13 * (1 - secondsLeft / 30)}
                  style={{ transition: "stroke-dashoffset 1s linear" }}
                />
              </svg>
              <span className="text-xs font-bold tabular-nums">{secondsLeft}</span>
            </span>
            {/* <span>Signing out soon due to inactivity</span> */}
            <span className="text-white/60">·</span>
            <span className="text-amber-500">Click to stay</span>
          </div>
        </div>
      )}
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