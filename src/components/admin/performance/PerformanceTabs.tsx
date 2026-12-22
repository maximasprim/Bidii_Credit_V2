import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate, NavLink, useLocation } from "react-router-dom";
import {
  Briefcase,
  Building2,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  FileText,
  Layers,
  ListChecks,
  MessageCircle,
  Settings2,
  ShieldCheck,
  Sparkles,
  Target,
  Upload,
  Users,
  type LucideIcon,
} from "lucide-react";
import { usePerformanceCapabilities } from "../../../lib/usePerformanceCapabilities";
import { getCurrentAdminId, getCurrentAdminRole } from "../../../lib/adminApi";
import { getMyPerformance } from "../../../lib/performanceApi";

/**
 * `needs`: the tab shows when the person has at least one of these permissions (none listed = everyone).
 * `scope`: the tab shows only when the server says this person has something on that page ("org" = administrators, HR and executives only;
 * "cascade" = everyone with a whole-organisation view, or anyone who manages a branch or region).
 * Hiding a tab is only a courtesy and typing the address is sent back to Staff; the server still checks every request.
 */
type Tab = { to: string; label: string; icon: LucideIcon; end?: boolean; needs?: string[]; scope?: "org" | "cascade" };
type ScopeAccess = { org: boolean; cascade: boolean };

/** What the server says about this person's reach, from My Performance. Kept for the session per person. */
let scopeCache: { who: string; value: ScopeAccess } | null = null;
function useScopeAccess(): { access: ScopeAccess; known: boolean } {
  const role = getCurrentAdminRole();
  const who = `${getCurrentAdminId() ?? ""}:${role ?? ""}`;
  const [value, setValue] = useState<ScopeAccess | null>(scopeCache && scopeCache.who === who ? scopeCache.value : null);
  useEffect(() => {
    if (role === "admin" || (scopeCache && scopeCache.who === who)) return;
    let cancelled = false;
    getMyPerformance()
      .then((d) => {
        const v = { org: !!d.sees_everyone, cascade: !!(d.sees_cascade ?? d.sees_everyone) };
        scopeCache = { who, value: v };
        if (!cancelled) setValue(v);
      })
      .catch(() => {
        if (!cancelled) setValue({ org: false, cascade: false });
      });
    return () => {
      cancelled = true;
    };
  }, [role, who]);
  if (role === "admin") return { access: { org: true, cascade: true }, known: true };
  return { access: value ?? { org: false, cascade: false }, known: value !== null };
}

/** The same destinations, in the same order, as the old row of links (Staff first so there is always a way back). */
const TABS: Tab[] = [
  { to: "/admin/performance", label: "Staff", icon: Users, end: true },
  { to: "/admin/performance/org", label: "Organisation chart", icon: Building2 },
  { to: "/admin/performance/targets", label: "Targets", icon: Target },
  { to: "/admin/performance/levels", label: "Levels", icon: Layers, needs: ["levels.edit"] },
  { to: "/admin/performance/entries", label: "Monthly figures", icon: CalendarClock },
  { to: "/admin/performance/reports", label: "Reports", icon: FileText },
  { to: "/admin/performance/operations", label: "Operations", icon: Settings2 },
  { to: "/admin/performance/feedback", label: "Colleague feedback (360°)", icon: MessageCircle, needs: ["threesixty.manage"] },
  { to: "/admin/performance/surveys", label: "Surveys", icon: ClipboardList, needs: ["surveys.manage"] },
  { to: "/admin/performance/cascade", label: "Goal cascading", icon: ListChecks, scope: "cascade" },
  { to: "/admin/performance/pack", label: "Board pack", icon: Briefcase, scope: "org" },
  { to: "/admin/performance/suggestions", label: "Suggestions", icon: Sparkles },
  { to: "/admin/performance/appraisals", label: "Appraisals", icon: ClipboardCheck },
  { to: "/admin/performance/governance", label: "Governance", icon: ShieldCheck, needs: ["locks.manage", "governance.notice", "retention.view", "notifications.status"] },
  { to: "/admin/performance/import", label: "Import from Excel", icon: Upload, needs: ["imports.manage"] },
];

export default function PerformanceTabs() {
  const { can, ready } = usePerformanceCapabilities();
  const { access, known } = useScopeAccess();
  const shows = (t: Tab) => (!t.needs || t.needs.some(can)) && (!t.scope || access[t.scope]);
  const { pathname } = useLocation();
  // Levels, Governance and Import show for people who hold at least one of the permissions they need (set on Roles & Permissions).
  const scroller = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ left: false, right: false });

  // One single row that scrolls sideways; the arrows only appear while there is more to see on that side.
  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setEdge((e) => (e.left === left && e.right === right ? e : { left, right }));
  }, []);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure]);

  // Keep the current tab in view after moving between pages (e.g. when it sits off to the right).
  useEffect(() => {
    scroller.current?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [pathname]);

  const nudge = (dir: -1 | 1) => scroller.current?.scrollBy({ left: dir * Math.max(200, scroller.current.clientWidth * 0.6), behavior: "smooth" });

  // Someone who types or bookmarks the address of a page they have nothing on is sent back to Staff, once we are sure of their access.
  const blocked = TABS.find((t) => !t.end && (pathname === t.to || pathname.startsWith(`${t.to}/`)) && !shows(t));
  if (blocked && ready && known) return <Navigate to="/admin/performance" replace />;

  const arrow = "absolute top-0 z-10 flex h-full w-9 items-center text-ink-500 hover:text-ink-900";

  return (
    <nav aria-label="Staff Performance" className="relative mb-5">
      {edge.left && (
        <button type="button" aria-label="Show earlier tabs" onClick={() => nudge(-1)} className={`${arrow} left-0 justify-start bg-gradient-to-r from-[var(--color-mist-50)] via-[var(--color-mist-50)] to-transparent`}>
          <ChevronLeft size={18} />
        </button>
      )}
      {edge.right && (
        <button type="button" aria-label="Show more tabs" onClick={() => nudge(1)} className={`${arrow} right-0 justify-end bg-gradient-to-l from-[var(--color-mist-50)] via-[var(--color-mist-50)] to-transparent`}>
          <ChevronRight size={18} />
        </button>
      )}
      {/* The grey track sits behind the tabs, so the orange underline lives inside each tab and is never clipped by the scrolling row. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-px" style={{ backgroundColor: "var(--color-mist-200)" }} />
      <div
        ref={scroller}
        onScroll={measure}
        className="relative flex overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {TABS.filter(shows).map((t) => {
          const Icon = t.icon;
          return (
            <NavLink
              key={t.to}
              to={t.to}
              end={t.end}
              className="flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-[3px] px-3 py-1 text-xs transition-colors hover:text-ink-900 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-ember-500)]"
              style={({ isActive }) => ({
                borderBottomColor: isActive ? "var(--color-ember-500)" : "transparent",
                color: isActive ? "var(--color-ember-600)" : "var(--color-ink-500)",
                fontWeight: isActive ? 600 : 500,
              })}
            >
              <Icon size={17} aria-hidden="true" />
              {t.label}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}