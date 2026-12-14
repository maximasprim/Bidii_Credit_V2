import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, ExternalLink, Megaphone, Pin, Trophy } from "lucide-react";
import type { CampaignMediaItem, CampaignRound, CampaignState, CampaignWinner, MyCampaign } from "../../../lib/surveyApi";
import { MediaGallery } from "./CampaignMedia";
import CampaignMotion from "./CampaignMotion";
import MarkdownText from "../../../lib/miniMarkdown";
import WinnersByRound from "./WinnersByRound";
import { THEME_COLOUR } from "./campaignThemes";

const day = (d: string | null) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : null);

type CardData = Pick<MyCampaign, "title" | "summary" | "body" | "theme" | "pinned" | "starts_on" | "ends_on" | "link_label" | "link_url"> & { id?: string; status?: CampaignState; media?: CampaignMediaItem[]; winners?: CampaignWinner[]; rounds?: CampaignRound[]; my_survey?: MyCampaign["my_survey"]; survey_id?: string | null };

/**
 * One campaign as staff see it. `preview` shows how it will look while HR is still writing it.
 * `featured` lays the card out wide (picture beside the words) and `index` staggers the entrance animation.
 */
export default function CampaignCard({ c, preview = false, featured = false, index = 0 }: { c: CardData; preview?: boolean; featured?: boolean; index?: number }) {
  const [open, setOpen] = useState(preview); // HR's preview shows the full message straight away
  const colour = THEME_COLOUR[c.theme] ?? THEME_COLOUR.ember;
  const hasMedia = !!(c.id && c.media && c.media.length > 0);
  const rounds = c.rounds ?? [];
  const winnerCount = (c.winners?.length ?? 0) + rounds.reduce((n, r) => n + r.winners.length, 0);
  const hasWinners = !!(c.id && winnerCount > 0);
  const dates = c.status === "ended" ? `Ended ${day(c.ends_on)}` : c.ends_on ? `Until ${day(c.ends_on)}` : c.starts_on ? `From ${day(c.starts_on)}` : null;
  const long = (c.body ?? "").length > 0;
  const s = c.my_survey;
  const btn = "group/btn inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition duration-200";
  const chip = "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold";
  const live = c.status === "live" || preview;

  return (
    <article
      className={`cc-rise group relative overflow-hidden rounded-3xl bg-surface ring-1 ring-mist-200 transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_22px_44px_-24px_var(--cc)] ${featured ? "lg:grid lg:grid-cols-5" : ""}`}
      style={{ ["--cc" as string]: colour, animationDelay: `${Math.min(index, 8) * 90}ms` }}
    >
      <CampaignMotion />
      <span aria-hidden="true" className="absolute inset-x-0 top-0 z-10 h-[3px]" style={{ background: `linear-gradient(90deg, ${colour}, ${colour}00)` }} />
      {hasMedia ? (
        <MediaGallery cid={c.id as string} items={c.media as CampaignMediaItem[]} colour={colour} fill={featured} />
      ) : (
        <div aria-hidden="true" className={`relative overflow-hidden ${featured ? "h-28 lg:col-span-3 lg:h-auto lg:min-h-[260px]" : "h-28"}`} style={{ background: `radial-gradient(120% 140% at 0% 0%, ${colour}33, transparent 60%), linear-gradient(135deg, ${colour}14, transparent)` }}>
          <Megaphone className="cc-float absolute right-8 top-1/2 -translate-y-1/2" size={featured ? 96 : 64} style={{ color: colour, opacity: 0.22 }} />
        </div>
      )}
      <div className={`flex flex-col gap-4 p-6 ${featured ? "lg:col-span-2 lg:justify-center lg:p-8" : ""}`}>
        <div className="flex flex-wrap items-center gap-2">
          {live && <span className={chip} style={{ backgroundColor: `${colour}14`, color: colour }}><i className="cc-dot block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: colour }} /> Live now</span>}
          {c.status === "ended" && hasWinners && <span className={chip} style={{ backgroundColor: `${colour}14`, color: colour }}><Trophy size={12} aria-hidden="true" /> Winners announced</span>}
          {c.pinned && <span className={`${chip} bg-mist-100 text-ink-700`}><Pin size={11} aria-hidden="true" /> Pinned</span>}
          {dates && <span className="ml-auto text-xs text-ink-500">{dates}</span>}
        </div>
        <div className="space-y-2">
          <h3 className={`font-display font-bold leading-snug tracking-tight ${featured ? "text-xl lg:text-2xl" : "text-xl"}`} style={{ color: "var(--color-ink-900)" }}>{c.title || "Untitled campaign"}</h3>
          {c.summary && <p className="text-[15px] leading-relaxed text-ink-700">{c.summary}</p>}
        </div>
        {long && (
          <div className="grid transition-[grid-template-rows] duration-300 ease-out" style={{ gridTemplateRows: open ? "1fr" : "0fr" }} aria-hidden={!open}>
            <div className="overflow-hidden"><div className="border-l-2 pl-4" style={{ borderColor: `${colour}66` }}><MarkdownText text={c.body ?? ""} colour={colour} /></div></div>
          </div>
        )}
        {hasWinners && (
          <div className="space-y-2.5">
            <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-ink-500">
              <Trophy size={14} style={{ color: colour }} aria-hidden="true" />
              <span className="cc-shine bg-clip-text text-transparent" style={{ backgroundImage: `linear-gradient(90deg, var(--color-ink-500) 35%, ${colour} 50%, var(--color-ink-500) 65%)` }}>{winnerCount === 1 ? "Our winner" : "Our winners"}</span>
            </h4>
            <WinnersByRound cid={c.id as string} winners={c.winners ?? []} rounds={rounds} colour={colour} />
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2.5">
          {preview && c.survey_id && <span className={`${btn} text-white`} style={{ backgroundColor: colour }}>Take the survey <ArrowRight size={15} aria-hidden="true" /></span>}
          {!preview && s?.state === "todo" && (
            <Link to={`/admin/my-performance/surveys/${encodeURIComponent(s.id)}`} className={`${btn} text-white shadow-sm hover:shadow-md`} style={{ backgroundColor: colour }}>
              Take the survey: {s.title} <ArrowRight size={15} className="transition-transform duration-200 group-hover/btn:translate-x-1" aria-hidden="true" />
            </Link>
          )}
          {!preview && s?.state === "done" && <span className={`${btn} bg-green-50 text-green-700`}><Check size={15} aria-hidden="true" /> You've answered this survey</span>}
          {!preview && s?.state === "closed" && <span className={`${btn} bg-mist-100 text-ink-500`}>The survey has closed</span>}
          {c.link_label && c.link_url && (c.link_url.startsWith("/") ? (
            <Link to={c.link_url} className={`${btn} text-ink-900 ring-1 ring-mist-200 hover:bg-mist-50`}>{c.link_label} <ArrowRight size={15} className="transition-transform duration-200 group-hover/btn:translate-x-1" aria-hidden="true" /></Link>
          ) : (
            <a href={c.link_url} target="_blank" rel="noopener noreferrer" className={`${btn} text-ink-900 ring-1 ring-mist-200 hover:bg-mist-50`}>{c.link_label} <ExternalLink size={14} aria-hidden="true" /></a>
          ))}
          {long && (
            <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="ml-auto rounded-lg px-2 py-1 text-xs font-semibold transition hover:bg-mist-50" style={{ color: colour }}>
              {open ? "Show less" : "Read more"}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
