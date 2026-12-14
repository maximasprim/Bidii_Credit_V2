import { useRef, useState } from "react";
import { AlertCircle, ExternalLink, Film, Link2, Trash2, Upload } from "lucide-react";
import { prepareImage } from "../../../lib/prepareImage";
import { addCampaignVideoLink, captionCampaignMedia, deleteCampaignMedia, uploadCampaignMedia, type CampaignMediaItem } from "../../../lib/surveyApi";
import { CampaignImage } from "./CampaignMedia";

const msg = (e: unknown) => (e instanceof Error ? e.message : "That didn't work.");
export const ACCEPT = "image/jpeg,image/png,image/webp,video/mp4,video/webm";

/** HR's list of a campaign's pictures and videos: add (several at once), caption, remove. Each change is saved straight away. */
export default function CampaignMediaManager({ cid, items, onChanged }: { cid: string; items: CampaignMediaItem[]; onChanged: () => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState("");

  async function addLink() {
    setError(null);
    setBusy("Adding…");
    try { await addCampaignVideoLink(cid, link.trim()); setLink(""); await onChanged(); } catch (e) { setError(msg(e)); } finally { setBusy(null); }
  }

  async function add(files: FileList | null) {
    if (!files || files.length === 0) return;
    setError(null);
    const list = Array.from(files);
    for (let i = 0; i < list.length; i++) {
      setBusy(list.length > 1 ? `Uploading ${i + 1} of ${list.length}…` : "Uploading…");
      try {
        const f = list[i];
        if (f.type.startsWith("video/") && f.size > 80 * 1024 * 1024) throw new Error("That video is over 80 MB. Upload it to YouTube, Vimeo or Google Drive and paste its link below instead.");
        const { blob, name } = await prepareImage(f); // big photos are shrunk here first, so they upload quickly
        await uploadCampaignMedia(cid, blob, name);
      } catch (e) {
        setError(`${list[i].name}: ${msg(e)}`);
        break;
      }
    }
    setBusy(null);
    if (input.current) input.current.value = "";
    await onChanged();
  }

  async function remove(m: CampaignMediaItem) {
    if (!window.confirm(`Remove this ${m.kind}?`)) return;
    setError(null);
    try { await deleteCampaignMedia(cid, m.id); await onChanged(); } catch (e) { setError(msg(e)); }
  }

  async function caption(m: CampaignMediaItem, text: string) {
    if ((m.caption ?? "") === text.trim()) return;
    try { await captionCampaignMedia(cid, m.id, text.trim() || null); await onChanged(); } catch (e) { setError(msg(e)); }
  }

  return (
    <div className="space-y-3">
      <label className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed border-mist-200 p-5 text-center text-sm text-ink-700 hover:bg-mist-50">
        <Upload size={20} aria-hidden="true" />
        <span className="font-semibold">{busy ?? "Add pictures or videos"}</span>
        <span className="text-xs text-ink-500">Pictures (JPG, PNG or WebP; big photos are shrunk automatically) and MP4 or WebM videos up to 80 MB. Up to 10 items, 2 of them video files.</span>
        <input ref={input} type="file" multiple accept={ACCEPT} className="sr-only" disabled={busy !== null} onChange={(e) => void add(e.target.files)} />
      </label>
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (link.trim()) void addLink(); }}>
        <label className="min-w-[220px] flex-1 text-xs text-ink-500"><span className="inline-flex items-center gap-1"><Link2 size={12} aria-hidden="true" /> Or paste a video link (YouTube, Vimeo or Google Drive)</span>
          <input className="mt-1 w-full rounded-lg border border-mist-200 bg-surface px-3 py-2 text-sm text-ink-700 focus:outline-none" value={link} maxLength={190} onChange={(e) => setLink(e.target.value)} placeholder="https://youtu.be/…" /></label>
        <button disabled={busy !== null || !link.trim()} className="rounded-lg border border-mist-200 px-3 py-2 text-sm font-semibold text-ink-700 hover:bg-mist-50 disabled:opacity-50">Add link</button>
      </form>
      {error && <p role="alert" className="flex items-center gap-1.5 text-sm text-red-600"><AlertCircle size={14} /> {error}</p>}
      {items.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {items.map((m) => (
            <li key={m.id} className="overflow-hidden rounded-xl border border-mist-200">
              <div className="aspect-video bg-mist-100">
                {m.kind === "video" ? <div className="flex h-full items-center justify-center gap-2 text-sm text-ink-500"><Film size={18} aria-hidden="true" /> Video</div> : m.kind === "link" ? <div className="flex h-full items-center justify-center gap-2 px-2 text-center text-xs text-ink-500"><ExternalLink size={16} aria-hidden="true" /> <span className="truncate">{m.url}</span></div> : <CampaignImage cid={cid} m={m} thumb className="h-full w-full object-cover" />}
              </div>
              <div className="flex items-center gap-2 p-2">
                <input className="min-w-0 flex-1 rounded-lg border border-mist-200 bg-surface px-2 py-1.5 text-xs text-ink-700 focus:outline-none" maxLength={200} defaultValue={m.caption ?? ""} placeholder="Caption (optional)" aria-label="Caption" onBlur={(e) => void caption(m, e.target.value)} />
                <button type="button" onClick={() => void remove(m)} aria-label={`Remove this ${m.kind}`} className="rounded-lg border border-mist-200 p-1.5 text-red-600 hover:bg-mist-50"><Trash2 size={14} /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
