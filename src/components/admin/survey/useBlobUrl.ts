import { useEffect, useState } from "react";
import { API_BASE_URL, getAdminToken } from "../../../lib/adminApi";
import { campaignMediaUrl, type CampaignMediaItem } from "../../../lib/surveyApi";

const cache = new Map<string, Promise<string>>();

/** Campaign files are private, so they are fetched with the sign-in header and shown from a local blob address. Each file is fetched once per visit. */
export function fetchBlobUrl(path: string): Promise<string> {
  let p = cache.get(path);
  if (!p) {
    p = fetch(`${API_BASE_URL}${path}`, { headers: { Authorization: `Bearer ${getAdminToken() ?? ""}` } }).then(async (r) => {
      if (!r.ok) throw new Error("not available");
      return URL.createObjectURL(await r.blob());
    });
    p.catch(() => cache.delete(path));
    cache.set(path, p);
  }
  return p;
}

export function useBlobUrl(path: string | null): { url: string | null; failed: boolean } {
  const [state, setState] = useState<{ path: string | null; url: string | null; failed: boolean }>({ path: null, url: null, failed: false });
  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    fetchBlobUrl(path)
      .then((url) => { if (!cancelled) setState({ path, url, failed: false }); })
      .catch(() => { if (!cancelled) setState({ path, url: null, failed: true }); });
    return () => { cancelled = true; };
  }, [path]);
  return state.path === path ? { url: state.url, failed: state.failed } : { url: null, failed: false };
}

const links = new Map<string, Promise<{ url: string; until: number }>>();

/** A short-lived storage link for a campaign picture or video. Reused while it is still good; a fresh one is asked for after that. */
export function useMediaUrl(cid: string, m: CampaignMediaItem, thumb = false): { url: string | null; failed: boolean } {
  const key = `${cid}/${m.id}/${thumb ? "t" : "f"}`;
  const [state, setState] = useState<{ key: string | null; url: string | null; failed: boolean }>({ key: null, url: null, failed: false });
  useEffect(() => {
    if (m.kind === "link") return;
    let cancelled = false;
    let p = links.get(key);
    if (!p) {
      p = campaignMediaUrl(cid, m.id, thumb ? "thumb" : "full").then((r) => ({ url: r.url, until: Date.now() + (r.expires_in ?? 600) * 1000 - 60_000 }));
      p.catch(() => links.delete(key));
      links.set(key, p);
    }
    p.then((r) => {
      if (r.until < Date.now()) links.delete(key); // too old for the next visit
      if (!cancelled) setState({ key, url: r.url, failed: false });
    }).catch(() => { if (!cancelled) setState({ key, url: null, failed: true }); });
    return () => { cancelled = true; };
  }, [key, cid, m.id, m.kind, thumb]);
  return state.key === key ? { url: state.url, failed: state.failed } : { url: null, failed: false };
}
