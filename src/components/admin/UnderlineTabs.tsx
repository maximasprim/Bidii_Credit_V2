import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react";

export type UnderlineTab = { key: string; label: string; icon?: LucideIcon; count?: number };

/**
 * The same tab look as the Staff Performance tabs: one row that scrolls sideways (arrows appear only when there is more to see),
 * a thin grey track, and an orange underline under the current tab. These tabs switch content on the page (buttons), they don't change the address.
 */
export default function UnderlineTabs({ tabs, value, onChange, label }: { tabs: UnderlineTab[]; value: string; onChange: (key: string) => void; label: string }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ left: false, right: false });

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

  useEffect(() => {
    scroller.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [value]);

  const nudge = (dir: -1 | 1) => scroller.current?.scrollBy({ left: dir * Math.max(200, scroller.current.clientWidth * 0.6), behavior: "smooth" });
  const arrow = "absolute top-0 z-10 flex h-full w-9 items-center text-ink-500 hover:text-ink-900";

  return (
    <div className="relative min-w-0 flex-1">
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
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-px" style={{ backgroundColor: "var(--color-mist-200)" }} />
      <div ref={scroller} onScroll={measure} role="tablist" aria-label={label} className="relative flex overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tabs.map((t) => {
          const Icon = t.icon;
          const on = t.key === value;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => onChange(t.key)}
              className="flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-[3px] px-3 py-1.5 text-xs transition-colors hover:text-ink-900 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-ember-500)]"
              style={{ borderBottomColor: on ? "var(--color-ember-500)" : "transparent", color: on ? "var(--color-ember-600)" : "var(--color-ink-500)", fontWeight: on ? 600 : 500 }}
            >
              {Icon && <Icon size={17} aria-hidden="true" />}
              {t.label}
              {t.count !== undefined && <span className="tabular opacity-70">({t.count})</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}