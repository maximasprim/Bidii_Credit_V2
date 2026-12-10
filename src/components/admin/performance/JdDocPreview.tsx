import { useEffect, useRef, useState } from "react";
import { renderAsync } from "docx-preview";
import { fetchJdPreviewDocx, type JobDescription } from "../../../lib/performanceApi";
import JdPreview from "./JdPreview";

/**
 * The exact Word document that "Job description (Word)" downloads, shown on screen.
 * The server builds the .docx from the draft on screen (with the same code as the download) and the browser draws that file,
 * so the page breaks, logo, spacing and fonts are the real ones. If the file can't be built or drawn, the simpler
 * on-screen version is shown instead so the tab is never empty.
 */
export default function JdDocPreview({ roleId, jd }: { roleId: string; jd: JobDescription }) {
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const draft = JSON.stringify(jd);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const blob = await fetchJdPreviewDocx(roleId, JSON.parse(draft) as JobDescription);
        if (cancelled || !host.current) return;
        host.current.innerHTML = "";
        await renderAsync(blob, host.current, undefined, { className: "jd-docx", inWrapper: true, breakPages: true, ignoreLastRenderedPageBreak: true, useBase64URL: true });
        if (!cancelled) setFailed(false);
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [roleId, draft]);

  return (
    <div>
      {loading && <p role="status" className="mb-2 text-xs text-ink-500">Building the preview...</p>}
      {failed && <p className="mb-2 text-xs text-amber-800">Couldn't show the exact Word version, so this is a close copy. The download is unaffected.</p>}
      <div className="overflow-x-auto rounded-xl bg-mist-100 p-2 sm:p-4">
        <div ref={host} className={failed ? "hidden" : ""} />
      </div>
      {failed && <JdPreview jd={jd} />}
    </div>
  );
}
