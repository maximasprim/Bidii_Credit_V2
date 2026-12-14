import { useEffect, useRef, useState } from "react";
import { AlertCircle, Download, Image as ImageIcon, Sparkles } from "lucide-react";
import { drawPoster } from "../../../lib/posterCanvas";
import { prepareImage } from "../../../lib/prepareImage";
import { campaignMediaPath, posterIdeas, uploadCampaignMedia, type Campaign, type PosterIdea, type PosterLayout } from "../../../lib/surveyApi";
import { THEME_COLOUR } from "./campaignThemes";
import { fetchBlobUrl } from "./useBlobUrl";

const msg = (e: unknown) => (e instanceof Error ? e.message : "That didn't work.");
const input = "w-full rounded-lg border border-mist-200 bg-surface px-3 py-2 text-sm text-ink-700 focus:outline-none";
const LAYOUTS: { key: PosterLayout; label: string }[] = [{ key: "bold", label: "Bold" }, { key: "split", label: "Split" }, { key: "frame", label: "Framed" }];

function Poster({ idea, photo, className }: { idea: PosterIdea; photo: HTMLImageElement | null; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let live = true;
    const draw = () => { if (live && ref.current) drawPoster(ref.current, { headline: idea.headline, tagline: idea.tagline, cta: idea.cta, colour: THEME_COLOUR[idea.theme], layout: idea.layout, photo }); };
    draw();
    void document.fonts?.ready.then(draw); // redraw once the fonts are in
    return () => { live = false; };
  }, [idea, photo]);
  return <canvas ref={ref} className={className} role="img" aria-label={`Poster: ${idea.headline}`} />;
}

/** AI suggests wording and a look for a poster; the poster is then drawn here in the browser, can be tweaked, and is kept as a campaign picture. */
export default function CampaignPosterStudio({ c, onChanged }: { c: Campaign; onChanged: () => Promise<void> }) {
  const [ideas, setIdeas] = useState<PosterIdea[] | null>(null);
  const [note, setNote] = useState<{ ai: boolean; text: string | null } | null>(null);
  const [pick, setPick] = useState(0);
  const [photoId, setPhotoId] = useState<string | null>(null);
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null);
  const [busy, setBusy] = useState<"ideas" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const canvasHolder = useRef<HTMLDivElement>(null);
  const photos = c.media.filter((m) => m.kind === "image");

  useEffect(() => {
    if (!photoId) return;
    let cancelled = false;
    fetchBlobUrl(campaignMediaPath(c.id, photoId)).then((url) => {
      const img = new Image();
      img.onload = () => { if (!cancelled) setPhoto(img); };
      img.src = url;
    }).catch(() => { if (!cancelled) setPhoto(null); });
    return () => { cancelled = true; };
  }, [photoId, c.id]);

  async function suggest() {
    setBusy("ideas");
    setError(null);
    setSaved(false);
    try {
      const r = await posterIdeas(c.id);
      setIdeas(r.ideas);
      setNote({ ai: r.source === "ai", text: r.note });
      setPick(0);
    } catch (e) { setError(msg(e)); } finally { setBusy(null); }
  }

  const edit = (p: Partial<PosterIdea>) => { setIdeas((list) => list && list.map((x, i) => (i === pick ? { ...x, ...p } : x))); setSaved(false); };
  const cur = ideas?.[pick] ?? null;
  const toBlob = () => new Promise<Blob>((resolve, reject) => { const cv = canvasHolder.current?.querySelector("canvas"); if (!cv) return reject(new Error("The poster isn't ready yet.")); cv.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't make the picture."))), "image/png"); });

  async function keep() {
    setBusy("save");
    setError(null);
    try {
      const png = await toBlob(); // lossless; only the server makes the final smaller copy
      const { blob, name } = await prepareImage(new File([png], "poster.png", { type: "image/png" }));
      await uploadCampaignMedia(c.id, blob, name, { caption: "Poster" });
      setSaved(true);
      await onChanged();
    } catch (e) { setError(msg(e)); } finally { setBusy(null); }
  }
  async function download() {
    try {
      const url = URL.createObjectURL(await toBlob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `${c.title.replace(/[^A-Za-z0-9 _-]/g, "").trim() || "poster"}.png`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) { setError(msg(e)); }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-500">Let AI suggest poster wording and looks from your campaign's title and message. Pick one, adjust it if you like, then keep it as a campaign picture.</p>
      <button type="button" onClick={() => void suggest()} disabled={busy !== null || c.title.trim().length < 3} className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold text-white disabled:opacity-50" style={{ backgroundColor: "var(--color-ember-500)" }}>
        <Sparkles size={15} aria-hidden="true" /> {busy === "ideas" ? "Thinking…" : ideas ? "Suggest again" : "Suggest posters"}
      </button>
      {error && <p role="alert" className="flex items-center gap-1.5 text-sm text-red-600"><AlertCircle size={14} /> {error}</p>}
      {note && <p className="text-xs text-ink-500">{note.ai ? "AI-generated wording. Please read it before you keep it." : note.text}</p>}
      {ideas && cur && (
        <div className="grid gap-4 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
          <div ref={canvasHolder} className="space-y-2">
            <Poster idea={cur} photo={photo} className="w-full rounded-xl border border-mist-200 shadow-sm" />
          </div>
          <div className="space-y-3">
            <div role="tablist" aria-label="Poster ideas" className="flex flex-wrap gap-1.5">
              {ideas.map((x, i) => (
                <button key={i} type="button" role="tab" aria-selected={i === pick} onClick={() => { setPick(i); setSaved(false); }} className="rounded-lg border px-3 py-1.5 text-xs font-semibold" style={{ borderColor: i === pick ? THEME_COLOUR[x.theme] : "var(--color-mist-200)", backgroundColor: i === pick ? `${THEME_COLOUR[x.theme]}14` : undefined, color: "var(--color-ink-900)" }}>Idea {i + 1}</button>
              ))}
            </div>
            <label className="block text-xs text-ink-500">Headline<input className={`${input} mt-1`} maxLength={60} value={cur.headline} onChange={(e) => edit({ headline: e.target.value })} /></label>
            <label className="block text-xs text-ink-500">Line under it<input className={`${input} mt-1`} maxLength={120} value={cur.tagline} onChange={(e) => edit({ tagline: e.target.value })} /></label>
            <label className="block text-xs text-ink-500">Button words<input className={`${input} mt-1`} maxLength={30} value={cur.cta} onChange={(e) => edit({ cta: e.target.value })} /></label>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-ink-500">Look</span>
              {LAYOUTS.map((l) => <button key={l.key} type="button" aria-pressed={cur.layout === l.key} onClick={() => edit({ layout: l.key })} className="rounded-lg border px-2.5 py-1 text-xs font-semibold text-ink-700" style={{ borderColor: cur.layout === l.key ? "var(--color-ember-500)" : "var(--color-mist-200)", backgroundColor: cur.layout === l.key ? "var(--color-ember-100)" : undefined }}>{l.label}</button>)}
              <span className="ml-2 text-xs text-ink-500">Colour</span>
              {(Object.keys(THEME_COLOUR) as (keyof typeof THEME_COLOUR)[]).map((t) => <button key={t} type="button" aria-label={t} aria-pressed={cur.theme === t} onClick={() => edit({ theme: t })} className="h-5 w-5 rounded-full border-2" style={{ backgroundColor: THEME_COLOUR[t], borderColor: cur.theme === t ? "var(--color-ink-900)" : "transparent" }} />)}
            </div>
            {photos.length > 0 && (
              <label className="block text-xs text-ink-500"><span className="inline-flex items-center gap-1"><ImageIcon size={12} aria-hidden="true" /> Use one of your pictures as the background</span>
                <select className={`${input} mt-1`} value={photoId ?? ""} onChange={(e) => { setPhotoId(e.target.value || null); if (!e.target.value) setPhoto(null); setSaved(false); }}>
                  <option value="">No picture</option>
                  {photos.map((m, i) => <option key={m.id} value={m.id}>{m.caption || `Picture ${i + 1}`}</option>)}
                </select>
              </label>
            )}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button type="button" onClick={() => void keep()} disabled={busy !== null || cur.headline.trim().length === 0} className="rounded-lg px-3.5 py-2 text-sm font-semibold text-white disabled:opacity-50" style={{ backgroundColor: "var(--color-ember-500)" }}>{busy === "save" ? "Saving…" : "Keep as a campaign picture"}</button>
              <button type="button" onClick={() => void download()} className="inline-flex items-center gap-1.5 rounded-lg border border-mist-200 px-3 py-2 text-sm font-semibold text-ink-700 hover:bg-mist-50"><Download size={14} /> Download</button>
              {saved && <span role="status" className="text-sm text-green-700">Added to the campaign's pictures.</span>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
