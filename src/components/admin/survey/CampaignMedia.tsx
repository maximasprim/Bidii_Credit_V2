import { useState } from "react";
import { ExternalLink, ImageOff, Play } from "lucide-react";
import type { CampaignMediaItem } from "../../../lib/surveyApi";
import { useMediaUrl } from "./useBlobUrl";

/** A picture from a campaign. Private files are fetched with the sign-in header (see useBlobUrl). */
export function CampaignImage({ cid, m, className = "", alt, thumb = false }: { cid: string; m: CampaignMediaItem; className?: string; alt?: string; thumb?: boolean }) {
  const { url, failed } = useMediaUrl(cid, m, thumb);
  if (failed) return <div className={`flex items-center justify-center bg-mist-100 text-ink-500 ${className}`}><ImageOff size={20} aria-label="Picture unavailable" /></div>;
  if (!url) return <div className={`animate-pulse bg-mist-100 ${className}`} aria-hidden="true" />;
  return <img src={url} alt={alt ?? m.caption ?? ""} className={className} loading="lazy" decoding="async" draggable={false} />;
}

/** A YouTube, Vimeo or Drive video opens in its own tab. */
function VideoLink({ m }: { m: CampaignMediaItem }) {
  const host = (() => { try { return new URL(m.url ?? "").hostname.replace(/^www\./, ""); } catch { return ""; } })();
  return (
    <a href={m.url} target="_blank" rel="noopener noreferrer" className="flex h-full w-full flex-col items-center justify-center gap-2 bg-ink-900 text-white hover:bg-ink-700">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/20"><Play size={26} aria-hidden="true" /></span>
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold">Watch the video <ExternalLink size={13} aria-hidden="true" /></span>
      {host && <span className="text-xs opacity-70">{host}</span>}
    </a>
  );
}

/** A video file streams straight from storage, so it starts quickly and can be skipped through. */
function CampaignVideo({ cid, m }: { cid: string; m: CampaignMediaItem }) {
  const { url, failed } = useMediaUrl(cid, m);
  if (failed) return <p className="p-6 text-sm text-ink-500">This video couldn't be loaded.</p>;
  if (!url) return <p className="p-6 text-sm text-ink-500">Loading video…</p>;
  return <video src={url} controls playsInline preload="metadata" className="h-full w-full bg-black object-contain" aria-label={m.caption ?? "Campaign video"} />;
}

/** The pictures and videos of a campaign: one large stage (a soft blurred copy fills the sides of tall pictures) with small pickers on top. */
export function MediaGallery({ cid, items, colour, fill = false }: { cid: string; items: CampaignMediaItem[]; colour: string; fill?: boolean }) {
  const [picked, setPicked] = useState(0);
  if (items.length === 0) return null;
  const cur = items[Math.min(picked, items.length - 1)];
  const stage = fill ? "aspect-[16/10] lg:aspect-auto lg:h-full lg:min-h-[340px]" : "aspect-[16/10]";
  return (
    <div className={`relative isolate overflow-hidden ${fill ? "lg:col-span-3" : ""}`} style={{ backgroundColor: `${colour}14` }}>
      <div className={`relative w-full ${stage}`}>
        {cur.kind === "link" ? <VideoLink m={cur} /> : cur.kind === "video" ? <CampaignVideo key={cur.id} cid={cid} m={cur} /> : (
          <>
            <CampaignImage cid={cid} m={cur} thumb alt="" className="absolute inset-0 h-full w-full scale-125 object-cover opacity-70 blur-2xl" />
            <CampaignImage cid={cid} m={cur} className="relative h-full w-full object-contain transition-transform duration-700 ease-out group-hover:scale-[1.03]" />
            {cur.caption && <p className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent px-5 pb-3 pt-10 text-xs font-medium text-white">{cur.caption}</p>}
          </>
        )}
      </div>
      {items.length > 1 && (
        <ul className="absolute right-3 top-3 flex gap-1.5 rounded-2xl bg-black/35 p-1.5 backdrop-blur-md" aria-label="Pictures and videos">
          {items.map((m, i) => (
            <li key={m.id}>
              <button type="button" onClick={() => setPicked(i)} aria-label={`Show ${m.kind} ${i + 1} of ${items.length}`} aria-current={i === picked}
                className={`block h-8 w-11 overflow-hidden rounded-lg transition ${i === picked ? "ring-2 ring-white" : "opacity-70 hover:opacity-100"}`}>
                {m.kind !== "image"
                  ? <span className="flex h-full w-full items-center justify-center bg-ink-900 text-white"><Play size={13} aria-hidden="true" /></span>
                  : <CampaignImage cid={cid} m={m} thumb alt="" className="h-full w-full object-cover" />}
              </button>
            </li>
          ))}
        </ul>
      )}
      {cur.caption && cur.kind !== "image" && <p className="px-5 py-2 text-xs text-ink-500">{cur.caption}</p>}
    </div>
  );
}
