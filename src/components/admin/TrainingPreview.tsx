import { useEffect, useRef, useState } from "react";
import { renderAsync } from "docx-preview";
import { Download, Loader2, X } from "lucide-react";
import { API_BASE_URL, getAdminToken } from "../../lib/adminApi";

type Props = { id: string; title: string; fileName: string | null; onClose: () => void; onDownload: () => void };
type Shown = { type: "pdf" | "image"; url: string } | { type: "docx" } | { type: "none" } | { type: "error" };

const kindOf = (name: string | null) => {
  const ext = (name ?? "").split(".").pop()?.toLowerCase() ?? "";
  if (ext === "pdf") return "pdf" as const;
  if (ext === "docx") return "docx" as const;
  if (["png", "jpg", "jpeg", "webp", "gif"].includes(ext)) return "image" as const;
  return "none" as const;
};

/**
 * Shows a training document inside the page, without saving it to the person's computer. The file is fetched with the
 * person's sign-in (so the same "is this for you" check applies) and drawn here: PDFs and pictures by the browser,
 * Word files by the same drawing code the job-description preview uses. Other types (Excel, PowerPoint) can't be drawn
 * in the browser, so the person is offered the download instead.
 */
export default function TrainingPreview({ id, title, fileName, onClose, onDownload }: Props) {
  const kind = kindOf(fileName);
  const [shown, setShown] = useState<Shown | null>(kind === "none" ? { type: "none" } : null);
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (kind === "none") return;
    let cancelled = false;
    let made: string | null = null;
    void (async () => {
      try {
        const r = await fetch(`${API_BASE_URL}/api/admin/training/${encodeURIComponent(id)}/preview`, { headers: { Authorization: `Bearer ${getAdminToken() ?? ""}` } });
        if (!r.ok) throw new Error("not available");
        const blob = await r.blob();
        if (cancelled) return;
        if (kind === "docx") {
          if (!host.current) throw new Error("no place to draw");
          host.current.innerHTML = "";
          await renderAsync(blob, host.current, undefined, { className: "training-docx", inWrapper: true, breakPages: true, ignoreLastRenderedPageBreak: true, useBase64URL: true });
          if (!cancelled) setShown({ type: "docx" });
        } else {
          made = URL.createObjectURL(blob);
          setShown({ type: kind, url: made });
        }
      } catch {
        if (!cancelled) setShown({ type: "error" });
      }
    })();
    return () => {
      cancelled = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [id, kind]);

  // Word pages have a fixed paper width, wider than a phone. On a narrow screen shrink the pages to fit instead of
  // letting them run off the edge; a screen wider than the page is left exactly as it was (it is never enlarged).
  useEffect(() => {
    if (shown?.type !== "docx") return;
    const el = host.current;
    if (!el) return;
    const fit = () => {
      const wrapper = el.querySelector<HTMLElement>(".training-docx-wrapper");
      if (!wrapper) return;
      wrapper.style.zoom = "";
      if (!window.matchMedia("(max-width: 1023px)").matches) return; // laptops and desktops keep the preview exactly as it was
      const cs = getComputedStyle(el);
      const room = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      // measure the pages themselves: content that is centred and too wide overflows to the LEFT, which scrollWidth never counts
      const wcs = getComputedStyle(wrapper);
      let widest = 0;
      wrapper.querySelectorAll<HTMLElement>("section").forEach((pg) => { widest = Math.max(widest, pg.offsetWidth, pg.scrollWidth); });
      const need = Math.max(wrapper.scrollWidth, widest + parseFloat(wcs.paddingLeft) + parseFloat(wcs.paddingRight));
      if (need > room && room > 0) wrapper.style.zoom = String(room / need);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [shown]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-2 sm:p-4" onClick={onClose} role="dialog" aria-modal="true" aria-label={`Preview of ${title}`}>
      <div className="flex h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-3 border-b border-mist-200 px-4 py-2.5">
          <p className="min-w-0 truncate font-semibold text-ink-900">{title}</p>
          <div className="flex shrink-0 items-center gap-1">
            <button type="button" onClick={onDownload} title="Download" aria-label="Download" className="rounded-full p-1.5 text-ink-500 hover:bg-mist-100"><Download size={16} /></button>
            <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1.5 text-ink-500 hover:bg-mist-100"><X size={18} /></button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-auto bg-mist-100">
          {shown === null && <p role="status" className="flex items-center justify-center gap-2 p-10 text-sm text-ink-500"><Loader2 size={15} className="animate-spin" /> Loading the preview...</p>}
          {shown?.type === "pdf" && <iframe src={shown.url} title={title} className="h-full w-full border-0 bg-white" />}
          {shown?.type === "image" && <img src={shown.url} alt={title} className="mx-auto max-h-full max-w-full object-contain p-3" />}
          {kind === "docx" && <div ref={host} className={shown?.type === "docx" ? "p-2 max-sm:overflow-x-hidden sm:p-4" : "hidden"} />}
          {shown?.type === "none" && <p className="p-10 text-center text-sm text-ink-700">This kind of file can't be shown in the page. Use the download button above to open it.</p>}
          {shown?.type === "error" && <p className="p-10 text-center text-sm text-ink-700">Couldn't show this file. Use the download button above instead.</p>}
        </div>
      </div>
    </div>
  );
}