import { Suspense, useEffect, useState } from "react";
import { Navigate, NavLink, Outlet, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  Mail,
  Landmark,
  Briefcase,
  Users,
  LogOut,
  Sun,
  Moon,
  Newspaper,
  BadgeDollarSign,
  Menu,
  X,
  ClipboardCheck,
  ClipboardList,
  ShieldCheck,
  Building2,
  Route as RouteIcon,
  TrendingUp,
  Target,
  SlidersHorizontal,
  ListChecks,
  GraduationCap,
  ScrollText,
} from "lucide-react";
import { useAdminAuth } from "../../lib/AdminAuthContext";
import { useTheme } from "../../lib/useTheme";
import { cn } from "../../lib/utils";
import { pathAllowed, resolveAllowedMenus, getLandingPath } from "../../lib/roleAccess";
import { getMyPerformance } from "../../lib/performanceApi";
import { mySurveysWaiting } from "../../lib/surveyApi";
import { usePerformanceCapabilities } from "../../lib/usePerformanceCapabilities";
import NotificationBell from "./NotificationBell";
import { AdminPageLoader, AdminScreenLoader } from "./AdminLoader";
import PerformanceTabs from "./performance/PerformanceTabs";
import AdvisorWidget from "./advisor/AdvisorWidget";
import logo from "../../../public/Bidii-logo.png";

const tabs = [
  { to: "/admin", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/admin/contacts", label: "Contact Messages", icon: Mail },
  { to: "/admin/loan-applications", label: "Loan Applications", icon: Landmark },
  { to: "/admin/jobs", label: "Job Listings", icon: Briefcase },
  { to: "/admin/ats", label: "Candidate Screening", icon: ClipboardCheck },
  { to: "/admin/career-applications", label: "Career Applications", icon: Briefcase },
  { to: "/admin/notifications", label: "Candidate Notifications", icon: Mail },
  { to: "/admin/news", label: "News Articles", icon: Newspaper },
  { to: "/admin/loan-terms", label: "Loan Products", icon: BadgeDollarSign },
  { to: "/admin/branches", label: "Branches", icon: Building2 },
  { to: "/admin/loan-routing", label: "Loan Routing", icon: RouteIcon },
  { to: "/admin/tasks", label: "Tasks", icon: ListChecks },
  { to: "/admin/training", label: "Training & Orientation", icon: GraduationCap },
  { to: "/admin/my-performance", label: "My Performance", icon: Target, end: true },
  { to: "/admin/my-performance/surveys", label: "Surveys & Campaigns", icon: ClipboardList },
  { to: "/admin/performance", label: "Staff Performance", icon: TrendingUp },
  { to: "/admin/performance-settings", label: "Performance Settings", icon: SlidersHorizontal },
  { to: "/admin/users", label: "System Users", icon: Users },
  { to: "/admin/role-permissions", label: "Roles & Permissions", icon: ShieldCheck },
  { to: "/admin/audit-trail", label: "Audit Trail", icon: ScrollText },
];

export default function AdminLayout() {
  const { isAuthenticated, role, allowedMenus: fetchedAllowedMenus, permissionsReady, logout } = useAdminAuth();
  const { theme, toggleTheme } = useTheme();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();

  // The Team page is in every role's menu when the module is on, but only worth showing to people
  // who can actually see anyone besides themselves.
  const performanceOn = !!fetchedAllowedMenus?.includes("/admin/my-performance");
  const [hasTeam, setHasTeam] = useState(false);
  const [teamChecked, setTeamChecked] = useState(false);
  useEffect(() => {
    if (!performanceOn) return;
    let cancelled = false;
    getMyPerformance()
      .then((me) => {
        if (!cancelled) setHasTeam(me.sees_everyone || me.team_size > 0);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setTeamChecked(true);
      });
    return () => {
      cancelled = true;
    };
  }, [performanceOn]);

  // How many surveys are waiting for this person, shown as a small count on the Surveys menu item.
  // Re-checked on every page change (so it drops as soon as a survey is answered) and every few minutes; a failure just shows no badge.
  const caps = usePerformanceCapabilities();
  const canTakeSurveys = performanceOn && caps.ready && caps.can("surveys.take"); // the "Answer staff surveys" permission (Roles & Permissions)
  const [waitingSurveys, setWaitingSurveys] = useState(0);
  const pathNow = location.pathname;
  useEffect(() => {
    if (!canTakeSurveys) return;
    let cancelled = false;
    const load = () => mySurveysWaiting().then((r) => { if (!cancelled) setWaitingSurveys(r.waiting); }).catch(() => undefined);
    void load();
    const timer = window.setInterval(() => void load(), 5 * 60 * 1000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [canTakeSurveys, pathNow]);

  if (!isAuthenticated) {
    return <Navigate to="/admin/login" replace />;
  }

  // Hold the whole screen until the real menus (and whether the Staff Performance tab applies) are known.
  // Otherwise a refresh is judged against the static fallback and bounced to the landing page, and the
  // sidebar fills in piece by piece.
  if (!permissionsReady || (performanceOn && !teamChecked)) {
    return <AdminScreenLoader />;
  }

  const allowedMenus = resolveAllowedMenus(role, fetchedAllowedMenus);

  // Only enforced once we confidently know the role (see resolveAllowedMenus)
  // - if the role can't be read for any reason, this is skipped rather than
  // risking a redirect loop or locking someone out on a technicality.
  // Bounces to this role's own first allowed page, not a hardcoded "/admin"
  // - Overview ("/admin") is itself a configurable menu entry now (see
  // MENU_REGISTRY), so a role with Overview turned off would otherwise
  // infinite-loop: redirected to "/admin", found not allowed, redirected
  // to "/admin" again, forever.
  if (role && !pathAllowed(allowedMenus, location.pathname)) {
    return <Navigate to={getLandingPath(allowedMenus)} replace />;
  }

  // The Staff Performance pages share one tab bar ("/admin/performance-settings" is a different area and is excluded).
  const showPerformanceTabs = location.pathname === "/admin/performance" || location.pathname.startsWith("/admin/performance/");

  const visibleTabs = tabs.filter((tab) => pathAllowed(allowedMenus, tab.to) && (tab.to !== "/admin/performance" || hasTeam) && (tab.to !== "/admin/my-performance/surveys" || canTakeSurveys));

  return (
    <div className="flex h-screen flex-col overflow-hidden" style={{ backgroundColor: "var(--color-mist-50)" }}>
      <header
        className="flex shrink-0 items-center justify-between px-1 py-1 lg:px-3"
        style={{ backgroundColor: "var(--color-navy-950)" }}
      >
        <div className="flex items-center gap-3">
          <button
            onClick={() => setSidebarOpen(true)}
            aria-label="Open menu"
            className="flex h-9 w-9 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/10 lg:hidden"
          >
            <Menu size={19} />
          </button>
          <span className="flex flex-row justify-between gap-2 place-items-center font-display text-lg font-extrabold text-white">
            {/* <div className="inline-block rounded-full  dark:bg-white"> */}
            <div className="relative flex items-center gap-3">
              {/* <button
                onClick={() => setSidebarOpen(true)}
                aria-label="Open menu"
                className="flex h-9 w-9 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/10 lg:hidden"
              >
                <Menu size={19} />
              </button> */}

              <span className="flex flex-row items-center gap-4 font-display text-lg font-extrabold text-white">
                {/* Logo + glow */}
                <div className="relative flex items-center justify-center">
                  {/* Bright soft glow */}
                  <div
                    className="absolute rounded-full pointer-events-none"
                    style={{
                      width: "200px",
                      height: "85px",
                      background:
                        "radial-gradient(circle, rgba(251, 125, 83, 0.95) 0%, rgba(223, 177, 131, 0.42) 20%, rgba(248, 150, 52, 0.10) 50%, transparent 70%)",
                      filter: "blur(12px)",
                      zIndex: 0,
                    }}
                  />

                  {/* Logo */}
                  <img
                    src={logo}
                    alt="Bidii Credit"
                    className="relative z-10 h-12 w-auto object-contain"
                  />
                </div>

                {/* Admin Portal */}
                <div className="flex flex-col justify-center">
                  <span className="font-medium text-ember-500">
                    Staff
                  </span>

                  <span className="text-xs italic font-medium text-gray-500">
                    Portal
                  </span>
                </div>
              </span>
            </div>
            {/* </div> */}
            {/* Bidii<span style={{ color: "var(--color-ember-500)" }}>Credit</span>{" "} */}
            {/* <div className="flex flex-col justify-center">
              <span className="font-medium text-ember-500">Admin</span>
              <span className="font-medium text-gray-500 text-xs italic">Portal</span>
            </div> */}
          </span>
        </div>
        <div className="flex items-center gap-1 md:gap-2 lg:gap-3">
          <NotificationBell />
          <button
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="flex h-9 w-9 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/10"
          >
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          <button
            onClick={logout}
            className="flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-white/20"
          >
            <LogOut color="red" size={14} />
            <span className="hidden sm:inline">Log out</span>
          </button>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {sidebarOpen && (
          <div
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
            className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          />
        )}

        <aside
          className={cn(
            "fixed inset-y-0 left-0 z-50 w-64 shrink-0 overflow-y-auto overflow-x-hidden border-r border-mist-200 px-3 py-4 lg:w-54 lg:px-2 transition-transform duration-200 lg:static lg:h-full lg:translate-x-0",
            sidebarOpen ? "translate-x-0" : "-translate-x-full"
          )}
          style={{ backgroundColor: "var(--color-surface)" }}
        >
          <div className="mb-3 flex items-center justify-between px-2 lg:hidden">
            {/* <span className="text-xs font-semibold uppercase tracking-wide text-ink-500">Menu</span> */}
            <div className="relative flex items-center justify-center">
              {/* Bright soft glow */}
              <div
                className="absolute rounded-full pointer-events-none"
                style={{
                  width: "200px",
                  height: "85px",
                  background:
                    "radial-gradient(circle, rgba(251, 125, 83, 0.95) 0%, rgba(223, 177, 131, 0.42) 20%, rgba(248, 150, 52, 0.10) 50%, transparent 70%)",
                  filter: "blur(12px)",
                  zIndex: 0,
                }}
              />

              {/* Logo */}
              <img
                src={logo}
                alt="Bidii Credit"
                className="relative z-10 h-12 w-auto object-contain"
              />
            </div>
            <button
              onClick={() => setSidebarOpen(false)}
              aria-label="Close menu"
              className="flex h-8 w-8 items-center justify-center rounded-full text-ink-500 hover:bg-mist-100"
            >
              <X size={16} />
            </button>
          </div>

          <nav className="flex flex-col gap-1 mb-8">
            {visibleTabs.map((tab) => (
              <NavLink
                key={tab.to}
                to={tab.to}
                end={tab.end}
                onClick={() => setSidebarOpen(false)}
                title={tab.label} // hover shows the full name when a long one is cut off with "…"
                className={({ isActive }) =>
                  cn(
                    "flex min-w-0 items-center gap-2.5 rounded-xl border-l-2 px-3 py-2.5 text-sm font-semibold transition-colors",
                    isActive ? "border-ember-500 text-ink-900" : "border-transparent text-ink-500 hover:text-ink-700"
                  )
                }
                style={({ isActive }) =>
                  isActive
                    ? {
                      borderColor: "var(--color-ember-500)",
                      color: "var(--color-ink-900)",
                      backgroundColor: "var(--color-mist-50)",
                    }
                    : undefined
                }
              >
                <tab.icon size={16} className="shrink-0" />
                <span className="min-w-0 flex-1 truncate">{tab.label}</span>
                {tab.to === "/admin/my-performance/surveys" && waitingSurveys > 0 && (
                  <span aria-label={`${waitingSurveys} waiting`} className="ml-auto inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-bold text-white" style={{ backgroundColor: "var(--color-ember-500)" }}>{waitingSurveys > 9 ? "9+" : waitingSurveys}</span>
                )}
              </NavLink>
            ))}
          </nav>
        </aside>

        {/* relative: anything absolutely positioned inside a page (the hidden sr-only labels and file inputs) is contained and scrolls with this area, instead of landing far down the browser page and making it scroll too */}
        <main className="relative min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-8xl px-3 lg:px-1.5 py-2">
            {showPerformanceTabs && <PerformanceTabs />}
            <Suspense fallback={<AdminPageLoader />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
      <AdvisorWidget />
    </div>
  );
}