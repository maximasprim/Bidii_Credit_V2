import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ChevronsUp, PartyPopper, Sparkles, ThumbsUp, TrendingUp } from "lucide-react";
import { CATEGORY_STYLE, type CategoryKey, type ReportCategory } from "../../../lib/performanceApi";

/**
 * A visual reminder of where a person stands. Purely decorative layers (an edge glow, falling flowers) plus a plain
 * banner that says the same thing in words, so nothing depends on colour or motion alone. Only HR / admin can switch
 * the effects off (an organisation setting, passed in as `effects`); staff have no switch. The motion still stops for
 * anyone whose device asks for reduced motion.
 */

const CELEBRATE_MS = 14000;

type Tone = { glow: string; rgb: string; Icon: typeof AlertTriangle; line: string; more?: string; sign?: { text: string; cls: string; icon: "caution" | "shield" | "trophy" }; tape?: boolean };
const TONE: Record<CategoryKey, Tone> = {
  below_expectation: {
    glow: "st-danger", rgb: "220,38,38", Icon: AlertTriangle, tape: true, sign: { text: "ACTION NEEDED", cls: "st-sign-danger", icon: "caution" },
    line: "Your score is below what is expected right now, and it needs your attention today. Open your appraisals and talk to your line manager about the support you need.",
    more: "This is not the end of the story. Every month is a fresh chance to move up, and the first step is to act on it now.",
  },
  approaching_expectation: {
    glow: "st-warn", rgb: "245,158,11", Icon: TrendingUp, tape: true, sign: { text: "ALMOST THERE", cls: "st-sign-warn", icon: "caution" },
    line: "You are close, but not there yet. A little more on your key figures will take you to the target.",
    more: "You are within reach. Check your figures this week and close the gap.",
  },
  meeting_expectation: { glow: "st-ok", rgb: "37,99,235", Icon: ThumbsUp, sign: { text: "ON TRACK", cls: "st-sign-ok", icon: "shield" }, line: "You are on track. Keep going.", more: "Hold this level, then aim for the next one." },
  above_expectation: { glow: "st-great", rgb: "22,163,74", Icon: PartyPopper, sign: { text: "OUTSTANDING", cls: "st-sign-great", icon: "trophy" }, line: "Outstanding work. Well done, and thank you.", more: "Your effort is showing. Keep setting the pace for the team." },
};

const MOTION_CSS = `
@keyframes st-pulse-danger { 0%, 100% { opacity: .45; } 50% { opacity: 1; } }
@keyframes st-pulse-warn { 0%, 100% { opacity: .35; } 50% { opacity: .8; } }
@keyframes st-breathe { 0%, 100% { opacity: .25; } 50% { opacity: .55; } }
@keyframes st-fall { 0% { transform: translate3d(0,-12vh,0) rotate(0deg); opacity: 0; } 8% { opacity: 1; } 100% { transform: translate3d(var(--st-drift),112vh,0) rotate(var(--st-spin)); opacity: .95; } }
@keyframes st-rise { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
.st-edge { position: fixed; inset: 0; z-index: 30; pointer-events: none; }
.st-danger { box-shadow: inset 0 0 0 3px rgba(220,38,38,.6), inset 0 0 90px 8px rgba(220,38,38,.5); animation: st-pulse-danger 1.6s ease-in-out infinite; }
.st-warn { box-shadow: inset 0 0 0 2px rgba(245,158,11,.45), inset 0 0 70px 4px rgba(245,158,11,.35); animation: st-pulse-warn 3s ease-in-out infinite; }
.st-ok { box-shadow: inset 0 0 60px 2px rgba(37,99,235,.28); animation: st-breathe 5s ease-in-out infinite; }
.st-great { box-shadow: inset 0 0 70px 4px rgba(22,163,74,.3); }
.st-bit { position: absolute; top: 0; will-change: transform; animation-name: st-fall; animation-timing-function: linear; animation-iteration-count: 2; animation-fill-mode: both; }
@keyframes st-tape { to { background-position: 34px 0; } }
@keyframes st-blink { 0%, 58% { opacity: 1; } 62%, 100% { opacity: .12; } }
@keyframes st-ring { 0% { transform: scale(.7); opacity: .85; } 100% { transform: scale(1.9); opacity: 0; } }
@keyframes st-shake { 0%, 100% { transform: rotate(0); } 15% { transform: rotate(-9deg); } 30% { transform: rotate(8deg); } 45% { transform: rotate(-6deg); } 60% { transform: rotate(4deg); } 75%, 90% { transform: rotate(0); } }
@keyframes st-border { 0%, 100% { box-shadow: 0 0 0 0 rgba(220,38,38,.0); } 50% { box-shadow: 0 0 0 4px rgba(220,38,38,.35), 0 0 22px 2px rgba(220,38,38,.45); } }
.st-banner { animation: st-rise .4s ease-out both; }
.st-banner-danger { animation: st-rise .4s ease-out both, st-border 1.6s ease-in-out .4s infinite; }
.st-tape { position: fixed; left: 0; right: 0; height: 7px; z-index: 31; pointer-events: none; background: repeating-linear-gradient(-45deg, #facc15 0 12px, #111 12px 24px); background-size: 34px 100%; animation: st-tape 1.1s linear infinite; }
.st-tape-top { top: 0; } .st-tape-bottom { bottom: 0; }
.st-tape-inline { position: absolute; left: 0; right: 0; top: 0; height: 6px; background: repeating-linear-gradient(-45deg, #facc15 0 12px, #111 12px 24px); background-size: 34px 100%; animation: st-tape 1.1s linear infinite; }
.st-sign { position: fixed; z-index: 31; pointer-events: none; top: 80px; right: 18px; display: flex; flex-direction: column; align-items: center; gap: 6px; }
@media (max-width: 639px) { .st-sign { top: auto; bottom: 18px; right: 12px; } }
.st-sign-icon { position: relative; width: 62px; height: 62px; animation: st-blink 1s linear infinite; }
.st-sign-icon svg { position: relative; width: 100%; height: 100%; filter: drop-shadow(0 0 10px rgba(220,38,38,.9)); }
.st-sign-icon::before { content: ""; position: absolute; inset: 6px; border-radius: 50%; background: rgba(250,204,21,.55); animation: st-ring 1.4s ease-out infinite; }
.st-sign-warn .st-sign-icon { width: 50px; height: 50px; animation-duration: 2s; }
.st-sign-warn .st-sign-icon svg { filter: drop-shadow(0 0 8px rgba(245,158,11,.9)); }
.st-sign-warn .st-sign-icon::before { background: rgba(245,158,11,.4); animation-duration: 2.4s; }
.st-sign-text { border-radius: 999px; background: #111; color: #facc15; padding: 3px 10px; font-size: 10px; font-weight: 800; letter-spacing: .12em; animation: st-blink 1s linear infinite; }
.st-sign-warn .st-sign-text { animation-duration: 2s; }
@keyframes st-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
@keyframes st-clap { 0%, 100% { transform: scale(1) rotate(0); } 25% { transform: scale(1.35) rotate(-14deg); } 50% { transform: scale(.95) rotate(8deg); } 75% { transform: scale(1.3) rotate(-10deg); } }
@keyframes st-clap-rise { 0% { transform: translate3d(0,0,0) scale(.5); opacity: 0; } 15% { opacity: 1; } 100% { transform: translate3d(var(--st-drift),-58vh,0) scale(1.25) rotate(var(--st-spin)); opacity: 0; } }
@keyframes st-nudge { 0%, 100% { transform: translateY(2px); opacity: .6; } 50% { transform: translateY(-7px); opacity: 1; } }
.st-sign-great .st-sign-icon, .st-sign-ok .st-sign-icon { animation: st-bob 2.4s ease-in-out infinite; }
.st-sign-great .st-sign-icon svg { filter: drop-shadow(0 0 10px rgba(250,204,21,.95)); }
.st-sign-ok .st-sign-icon svg { filter: drop-shadow(0 0 8px rgba(37,99,235,.7)); }
.st-sign-great .st-sign-icon::before { background: rgba(250,204,21,.5); animation-duration: 2.2s; }
.st-sign-ok .st-sign-icon::before { background: rgba(37,99,235,.3); animation-duration: 3s; }
.st-sign-great .st-sign-text { animation: none; background: #14532d; color: #fef08a; }
.st-sign-ok .st-sign-text { animation: none; background: #1e3a8a; color: #dbeafe; }
.st-clap-badge { position: absolute; right: -14px; top: -10px; font-size: 26px; line-height: 1; animation: st-clap .9s ease-in-out infinite; }
.st-nudge { color: #b45309; animation: st-nudge 1.2s ease-in-out infinite; }
.st-clapbit { position: absolute; bottom: -4vh; font-size: 30px; will-change: transform; animation-name: st-clap-rise; animation-timing-function: ease-out; animation-iteration-count: 3; animation-fill-mode: both; }
.st-shake { animation: st-shake 1.8s ease-in-out infinite; transform-origin: 50% 60%; }
@media (prefers-reduced-motion: reduce) {
  .st-danger, .st-warn, .st-ok { animation: none !important; opacity: .8; }
  .st-clapbit { display: none; }
  .st-clap-badge, .st-nudge, .st-sign-great .st-sign-icon, .st-sign-ok .st-sign-icon { animation: none !important; }
  .st-tape, .st-tape-inline, .st-sign-icon, .st-sign-icon::before, .st-sign-text, .st-shake, .st-banner-danger { animation: none !important; }
  .st-sign-icon::before { display: none; }
  .st-bit { display: none; }
}
`;

const FLOWERS = ["🌸", "🌼", "🌺", "🌷", "✨", "🎉"];
const CONFETTI = ["#16A34A", "#F59E0B", "#2563EB", "#EC4899", "#8B5CF6", "#EF4444"];

/** Deterministic pseudo-random (so a re-render never reshuffles the pieces). */
const rnd = (i: number, salt: number) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

function Falling() {
  const bits = useMemo(
    () =>
      Array.from({ length: 34 }, (_, i) => ({
        left: `${Math.round(rnd(i, 1) * 100)}%`,
        delay: `${(rnd(i, 2) * 4).toFixed(2)}s`,
        dur: `${(5 + rnd(i, 3) * 4).toFixed(2)}s`,
        drift: `${Math.round((rnd(i, 4) - 0.5) * 160)}px`,
        spin: `${Math.round((rnd(i, 5) - 0.5) * 900)}deg`,
        flower: i % 2 === 0,
        glyph: FLOWERS[i % FLOWERS.length],
        color: CONFETTI[i % CONFETTI.length],
        size: 14 + Math.round(rnd(i, 6) * 14),
      })),
    [],
  );
  const claps = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => ({
        left: `${i % 2 === 0 ? 4 + Math.round(rnd(i, 7) * 26) : 70 + Math.round(rnd(i, 7) * 26)}%`,
        delay: `${(rnd(i, 8) * 4.5).toFixed(2)}s`,
        dur: `${(2.6 + rnd(i, 9) * 1.4).toFixed(2)}s`,
        drift: `${Math.round((rnd(i, 10) - 0.5) * 120)}px`,
        spin: `${Math.round((rnd(i, 11) - 0.5) * 50)}deg`,
      })),
    [],
  );
  return (
    <div className="st-edge" aria-hidden="true" style={{ overflow: "hidden" }}>
      {claps.map((c, i) => (
        <span key={`c${i}`} className="st-clapbit" style={{ left: c.left, animationDelay: c.delay, animationDuration: c.dur, ["--st-drift" as string]: c.drift, ["--st-spin" as string]: c.spin }}>👏</span>
      ))}
      {bits.map((b, i) => (
        <span
          key={i}
          className="st-bit"
          style={{
            left: b.left, animationDelay: b.delay, animationDuration: b.dur, fontSize: b.size,
            ["--st-drift" as string]: b.drift, ["--st-spin" as string]: b.spin,
            ...(b.flower ? {} : { width: 8, height: 12, background: b.color, borderRadius: 2 }),
          }}
        >
          {b.flower ? b.glyph : null}
        </span>
      ))}
    </div>
  );
}

export default function StandingAmbience({ category, score, effects = true }: { category: ReportCategory; score: number | null; effects?: boolean }) {
  const off = !effects;
  const [celebrating, setCelebrating] = useState(true);
  const [round, setRound] = useState(0);
  const key = category?.key ?? null;

  useEffect(() => {
    if (key !== "above_expectation" || off) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- (re)starts the timed celebration whenever it is shown again
    setCelebrating(true);
    const t = window.setTimeout(() => setCelebrating(false), CELEBRATE_MS);
    return () => window.clearTimeout(t);
  }, [key, off, round]);

  if (!category || !key) return null;
  const tone = TONE[key];
  const s = CATEGORY_STYLE[key];
  return (
    <>
      <style>{MOTION_CSS}</style>
      {!off && <div className={`st-edge ${tone.glow}`} aria-hidden="true" />}
      {!off && tone.tape && (
        <>
          <div className="st-tape st-tape-top" aria-hidden="true" />
          <div className="st-tape st-tape-bottom" aria-hidden="true" />
        </>
      )}
      {!off && tone.sign && (
        <div className={`st-sign ${tone.sign.cls}`} aria-hidden="true">
          <span className="st-sign-icon">
            {tone.sign.icon === "caution" && <svg viewBox="0 0 64 64"><polygon points="32,5 61,57 3,57" fill="#FACC15" stroke="#111" strokeWidth="4" strokeLinejoin="round" /><rect x="29" y="22" width="6" height="19" rx="2" fill="#111" /><circle cx="32" cy="48" r="3.6" fill="#111" /></svg>}
            {tone.sign.icon === "shield" && <svg viewBox="0 0 64 64"><path d="M32 5 54 13v16c0 14-9 24-22 29C19 53 10 43 10 29V13z" fill="#DBEAFE" stroke="#2563EB" strokeWidth="4" strokeLinejoin="round" /><polyline points="21,32 29,40 44,23" fill="none" stroke="#2563EB" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /></svg>}
            {tone.sign.icon === "trophy" && <svg viewBox="0 0 64 64"><path d="M19 8h26v16a13 13 0 0 1-26 0z" fill="#FACC15" stroke="#B45309" strokeWidth="3.5" strokeLinejoin="round" /><path d="M19 14h-8c0 10 4 15 10 16M45 14h8c0 10-4 15-10 16" fill="none" stroke="#B45309" strokeWidth="3.5" strokeLinecap="round" /><rect x="28" y="36" width="8" height="10" fill="#FACC15" stroke="#B45309" strokeWidth="3" /><rect x="20" y="46" width="24" height="9" rx="2" fill="#FACC15" stroke="#B45309" strokeWidth="3.5" /></svg>}
            {key === "above_expectation" && <span className="st-clap-badge">👏</span>}
          </span>
          <span className="st-sign-text">{tone.sign.text}</span>
          {key === "approaching_expectation" && <ChevronsUp size={26} className="st-nudge" />}
        </div>
      )}
      {!off && key === "above_expectation" && celebrating && <Falling key={round} />}
      <div role="status" className={`${key === "below_expectation" && !off ? "st-banner-danger" : "st-banner"} relative flex flex-wrap items-center gap-3 overflow-hidden rounded-2xl border p-4 ${tone.tape && !off ? "pt-5" : ""}`} style={{ backgroundColor: s.bg, borderColor: `rgba(${tone.rgb},.35)`, color: s.text }}>
        {tone.tape && !off && <span className="st-tape-inline" aria-hidden="true" />}
        <span aria-hidden="true" className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/70 ${tone.tape && !off ? "st-shake" : ""}`}><tone.Icon size={20} /></span>
        <div className="min-w-[min(100%,16rem)] flex-1">
          <p className="text-sm font-bold">{category.label}{score !== null ? ` · ${Math.round(score)}%` : ""}</p>
          <p className="text-sm">{tone.line}</p>
          {tone.more && <p className="mt-1 text-sm font-semibold">{tone.more}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {key === "above_expectation" && !off && (
            <button type="button" onClick={() => setRound((n) => n + 1)} className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-white/70 px-3 py-1.5 text-xs font-semibold hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current">
              <Sparkles size={12} aria-hidden="true" /> Celebrate again
            </button>
          )}
        </div>
      </div>
    </>
  );
}