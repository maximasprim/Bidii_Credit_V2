import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, Trophy } from "lucide-react";
import type { CampaignWinner } from "../../../lib/surveyApi";
import { CampaignImage } from "./CampaignMedia";

const SLIDE_SECONDS = 5;

interface Slide { key: string; name: string; award: string | null; note: string | null; photo: CampaignWinner["photos"][number] | null }

const reduced = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** A short self-playing reel of the winners: one slide per photo, with their name and award over it. Pauses on hover or focus; arrows, dots and a pause button work too. */
export default function WinnersReel({ cid, winners, colour }: { cid: string; winners: CampaignWinner[]; colour: string }) {
  const slides = useMemo<Slide[]>(
    () => winners.flatMap<Slide>((w) => (w.photos.length ? w.photos.map((p) => ({ key: p.id, name: w.name, award: w.award, note: w.note, photo: p })) : [{ key: w.id, name: w.name, award: w.award, note: w.note, photo: null }])),
    [winners],
  );
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(() => !reduced());
  const [hold, setHold] = useState(false);
  if (slides.length === 0) return null;
  const n = slides.length;
  const at = Math.min(index, n - 1);
  const go = (i: number) => setIndex(((i % n) + n) % n);
  const running = playing && !hold && n > 1;
  const near = (i: number) => i === at || i === (at + 1) % n || i === (at - 1 + n) % n;

  return (
    <section aria-roledescription="carousel" aria-label="Winners" className="space-y-2">
      <style>{`@keyframes wr-zoom{from{transform:scale(1)}to{transform:scale(1.09)}}@keyframes wr-bar{from{width:0}to{width:100%}}@media (prefers-reduced-motion:reduce){.wr-zoom,.wr-bar{animation:none!important}}`}</style>
      <div
        tabIndex={0}
        className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl bg-ink-900 text-white focus:outline-none focus-visible:ring-2"
        onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)} onFocus={() => setHold(true)} onBlur={() => setHold(false)}
        onKeyDown={(e) => { if (e.key === "ArrowRight") go(at + 1); else if (e.key === "ArrowLeft") go(at - 1); else if (e.key === " ") { e.preventDefault(); setPlaying((v) => !v); } }}
        aria-live={running ? "off" : "polite"}
      >
        {slides.map((s, i) => near(i) && (
          <div key={s.key} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${n}: ${s.name}`} aria-hidden={i !== at}
            className="absolute inset-0 transition-opacity duration-700" style={{ opacity: i === at ? 1 : 0 }}>
            {s.photo ? (
              <div className="wr-zoom h-full w-full" style={i === at ? { animation: `wr-zoom ${SLIDE_SECONDS + 2}s ease-out forwards`, animationPlayState: running ? "running" : "paused" } : undefined}>
                <CampaignImage cid={cid} m={s.photo} className="h-full w-full object-cover" alt={`${s.name}${s.award ? `, ${s.award}` : ""}`} />
              </div>
            ) : (
              <div className="flex h-full w-full items-center justify-center" style={{ background: `linear-gradient(135deg, ${colour}, #14202b)` }}><Trophy size={96} className="opacity-25" aria-hidden="true" /></div>
            )}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-5 pb-7 pt-16">
              <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide" style={{ backgroundColor: colour }}><Trophy size={12} aria-hidden="true" /> Winner</span>
              <p className="mt-1.5 font-display text-xl font-bold leading-tight sm:text-2xl">{s.name}</p>
              {s.award && <p className="text-sm font-semibold opacity-95">{s.award}</p>}
              {s.note && <p className="mt-0.5 line-clamp-2 text-xs opacity-85">{s.note}</p>}
            </div>
          </div>
        ))}
        {n > 1 && (
          <div className="absolute inset-x-0 bottom-0 h-1 bg-white/25" aria-hidden="true">
            <div key={`${at}-${playing}`} className="wr-bar h-full" style={{ backgroundColor: colour, width: playing ? undefined : "0%", animation: playing ? `wr-bar ${SLIDE_SECONDS}s linear forwards` : undefined, animationPlayState: running ? "running" : "paused" }}
              onAnimationEnd={() => go(at + 1)} />
          </div>
        )}
      </div>
      {n > 1 && (
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => go(at - 1)} aria-label="Previous winner" className="rounded-lg border border-mist-200 p-1.5 text-ink-700 hover:bg-mist-50"><ChevronLeft size={16} /></button>
            <button type="button" onClick={() => setPlaying((v) => !v)} aria-label={playing ? "Pause" : "Play"} className="rounded-lg border border-mist-200 p-1.5 text-ink-700 hover:bg-mist-50">{playing ? <Pause size={16} /> : <Play size={16} />}</button>
            <button type="button" onClick={() => go(at + 1)} aria-label="Next winner" className="rounded-lg border border-mist-200 p-1.5 text-ink-700 hover:bg-mist-50"><ChevronRight size={16} /></button>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {slides.map((s, i) => <button key={s.key} type="button" onClick={() => go(i)} aria-label={`Go to slide ${i + 1}`} aria-current={i === at} className="h-2 rounded-full transition-all" style={{ width: i === at ? 20 : 8, backgroundColor: i === at ? colour : "var(--color-mist-200)" }} />)}
            <span className="ml-1 text-xs text-ink-500">{at + 1} / {n}</span>
          </div>
        </div>
      )}
    </section>
  );
}
