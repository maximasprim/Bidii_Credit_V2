import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlertCircle, ArrowLeft, Check, Eye, EyeOff, Trash2 } from "lucide-react";
import CampaignCard from "../../components/admin/survey/CampaignCard";
import { THEME_COLOUR, THEME_LABEL } from "../../components/admin/survey/campaignThemes";
import CampaignMediaManager from "../../components/admin/survey/CampaignMediaManager";
import CampaignPosterStudio from "../../components/admin/survey/CampaignPosterStudio";
import CampaignWinnersEditor from "../../components/admin/survey/CampaignWinnersEditor";
import SurveyAudiencePicker from "../../components/admin/survey/SurveyAudiencePicker";
import {
  deleteCampaign, emptyAudience, getCampaign, listSurveys, setCampaignStatus, updateCampaign,
  type Campaign, type CampaignInput, type CampaignTheme, type SurveySummary,
} from "../../lib/surveyApi";
import { usePageMeta } from "../../lib/usePageMeta";

const input = "w-full rounded-lg border border-mist-200 bg-surface px-3 py-2 text-sm text-ink-700 focus:outline-none disabled:opacity-60";
const card = "rounded-2xl border border-mist-200 bg-surface p-5";
const btn = "inline-flex items-center gap-1.5 rounded-lg border border-mist-200 px-3 py-2 text-sm font-semibold text-ink-700 hover:bg-mist-50 disabled:opacity-50";
const heading = { color: "var(--color-ink-900)" } as const;
const msg = (e: unknown) => (e instanceof Error ? e.message : "That didn't work.");
const STATE_STYLE = { draft: "bg-mist-100 text-ink-600", scheduled: "bg-blue-100 text-blue-800", live: "bg-green-100 text-green-800", ended: "bg-slate-200 text-slate-700" } as const;
const STATE_LABEL = { draft: "Draft", scheduled: "Scheduled", live: "Live", ended: "Ended" } as const;
const THEMES = Object.keys(THEME_COLOUR) as CampaignTheme[];

const toInput = (c: Campaign): CampaignInput => ({
  title: c.title, summary: c.summary, body: c.body, theme: c.theme, pinned: c.pinned, notify: c.notify, starts_on: c.starts_on, ends_on: c.ends_on,
  audience: { ...emptyAudience(), ...c.audience }, survey_id: c.survey_id, link_label: c.link_label, link_url: c.link_url,
});

export default function AdminCampaignBuilder() {
  usePageMeta("Campaign");
  const { campaignId = "" } = useParams();
  const navigate = useNavigate();
  const [c, setC] = useState<Campaign | null>(null);
  const [draft, setDraft] = useState<CampaignInput | null>(null);
  const [surveys, setSurveys] = useState<SurveySummary[]>([]);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    // The campaign and the survey list arrive together, so the form appears in one go.
    Promise.all([getCampaign(campaignId), listSurveys().catch(() => ({ items: [] as SurveySummary[] }))])
      .then(([camp, list]) => { if (!cancelled) { setC(camp); setDraft(toInput(camp)); setSurveys(list.items); } })
      .catch((e) => { if (!cancelled) setError(msg(e)); });
    return () => { cancelled = true; };
  }, [campaignId]);

  if (error) return <div role="alert" className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-600"><AlertCircle size={16} /> {error}</div>;
  if (!c || !draft) return <p className="text-sm text-ink-500">Loading…</p>;

  const edit = (p: Partial<CampaignInput>) => { setDraft({ ...draft, ...p }); setDirty(true); setNote(null); };
  const text = (k: "summary" | "body" | "link_label" | "link_url" | "starts_on" | "ends_on") => (e: { target: { value: string } }) => edit({ [k]: e.target.value || null });

  // Pictures, videos and winners save on their own; only these lists are refreshed, so unsaved text in the form is never lost.
  const reloadExtras = async () => {
    const fresh = await getCampaign(campaignId);
    setC((prev) => (prev ? { ...prev, media: fresh.media, winners: fresh.winners, rounds: fresh.rounds } : fresh));
  };

  async function run(fn: () => Promise<Campaign>, ok: string) {
    setBusy(true);
    setNote(null);
    try {
      const r = await fn();
      setC(r);
      setDraft(toInput(r));
      setDirty(false);
      setNote({ ok: true, text: ok });
    } catch (e) {
      setNote({ ok: false, text: msg(e) });
    } finally {
      setBusy(false);
    }
  }

  const published = c.stored_status === "published";

  return (
    <div className="space-y-4">
      <div>
        <Link to="/admin/performance/surveys/campaigns" className="mb-1 inline-flex items-center gap-1 text-xs font-semibold text-ink-500"><ArrowLeft size={14} /> Campaigns</Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-bold" style={heading}>{c.title}</h1>
            <p className="mt-1 flex items-center gap-2 text-xs text-ink-500"><span className={`rounded-full px-2.5 py-0.5 font-semibold ${STATE_STYLE[c.status]}`}>{STATE_LABEL[c.status]}</span>
              {c.status === "live" && "Staff can see it now."}{c.status === "scheduled" && "It will appear on its start date."}{c.status === "ended" && "Its end date has passed, so staff no longer see it."}{c.status === "draft" && "Only you can see it until you publish."}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btn} disabled={busy || !dirty} onClick={() => void run(() => updateCampaign(campaignId, draft), "Saved.")}>Save changes</button>
            {!published
              ? <button type="button" className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-white disabled:opacity-50" style={{ backgroundColor: "var(--color-ember-500)" }} disabled={busy || dirty} title={dirty ? "Save your changes first" : undefined}
                  onClick={() => void run(async () => { const r = await setCampaignStatus(campaignId, "published"); setNote({ ok: true, text: r.notified ? `Published. ${r.notified} people were notified.` : "Published." }); return r; }, "Published.")}><Eye size={14} /> Publish</button>
              : <button type="button" className={btn} disabled={busy || dirty} onClick={() => void run(() => setCampaignStatus(campaignId, "draft"), "Taken back to a draft. Staff no longer see it.")}><EyeOff size={14} /> Unpublish</button>}
            <button type="button" className={`${btn} text-red-600`} disabled={busy} onClick={() => { if (window.confirm(`Delete the campaign "${c.title}"? Staff will no longer see it.`)) { setBusy(true); void deleteCampaign(campaignId).then(() => navigate("/admin/performance/surveys/campaigns")).catch((e) => { setNote({ ok: false, text: msg(e) }); setBusy(false); }); } }}><Trash2 size={14} /> Delete</button>
          </div>
        </div>
        {note && <p role="status" className={`mt-3 flex items-center gap-1.5 text-sm ${note.ok ? "text-green-700" : "text-red-600"}`}>{note.ok ? <Check size={14} /> : <AlertCircle size={14} />} {note.text}</p>}
        {dirty && <p className="mt-2 text-xs text-amber-700">You have unsaved changes.</p>}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="space-y-4">
          <section className={card}>
            <h2 className="mb-3 font-display text-sm font-bold" style={heading}>The message</h2>
            <label className="block text-xs text-ink-500">Title<input className={`${input} mt-1`} maxLength={120} value={draft.title} onChange={(e) => edit({ title: e.target.value })} /></label>
            <label className="mt-3 block text-xs text-ink-500">Short summary (shown on the card)<textarea className={`${input} mt-1`} rows={2} maxLength={300} value={draft.summary ?? ""} onChange={text("summary")} /></label>
            <label className="mt-3 block text-xs text-ink-500">Full message (optional, shown when staff click "Read more")<textarea className={`${input} mt-1`} rows={6} maxLength={4000} value={draft.body ?? ""} onChange={text("body")} /></label>
            <p className="mt-1 text-xs text-ink-500">Plain text. Line breaks are kept.</p>
            <fieldset className="mt-4">
              <legend className="text-xs text-ink-500">Colour</legend>
              <div className="mt-1 flex flex-wrap gap-2">
                {THEMES.map((t) => (
                  <label key={t} className="flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold text-ink-700" style={{ borderColor: draft.theme === t ? THEME_COLOUR[t] : "var(--color-mist-200)", backgroundColor: draft.theme === t ? `${THEME_COLOUR[t]}14` : undefined }}>
                    <input type="radio" className="sr-only" name="theme" checked={draft.theme === t} onChange={() => edit({ theme: t })} />
                    <span aria-hidden="true" className="h-3 w-3 rounded-full" style={{ backgroundColor: THEME_COLOUR[t] }} />{THEME_LABEL[t]}
                  </label>
                ))}
              </div>
            </fieldset>
          </section>

          <section className={card}>
            <h2 className="mb-1 font-display text-sm font-bold" style={heading}>Pictures and videos</h2>
            <p className="mb-3 text-xs text-ink-500">Shown at the top of the campaign. They are saved as soon as they upload.</p>
            <CampaignMediaManager cid={c.id} items={c.media} onChanged={reloadExtras} />
          </section>

          <section className={card}>
            <h2 className="mb-1 font-display text-sm font-bold" style={heading}>Poster ideas</h2>
            <CampaignPosterStudio c={c} onChanged={reloadExtras} />
          </section>

          <section className={card}>
            <h2 className="mb-1 font-display text-sm font-bold" style={heading}>Winners</h2>
            <p className="mb-3 text-xs text-ink-500">Staff see a short reel of the winners' photos with their names and awards. For a campaign that runs for months, add a round for each month and one for the final winners.</p>
            <CampaignWinnersEditor cid={c.id} winners={c.winners} rounds={c.rounds} onChanged={reloadExtras} />
          </section>

          <section className={card}>
            <h2 className="mb-3 font-display text-sm font-bold" style={heading}>What staff can do</h2>
            <label className="block text-xs text-ink-500">Link a survey (optional)
              <select className={`${input} mt-1`} value={draft.survey_id ?? ""} onChange={(e) => edit({ survey_id: e.target.value || null })}>
                <option value="">No survey</option>
                {surveys.map((s) => <option key={s.id} value={s.id}>{s.title} ({s.status})</option>)}
              </select>
            </label>
            <p className="mt-1 text-xs text-ink-500">Staff who were asked to take that survey get a "Take the survey" button on the card. Everyone else just reads the message.</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="block text-xs text-ink-500">Button words (optional)<input className={`${input} mt-1`} maxLength={40} value={draft.link_label ?? ""} onChange={text("link_label")} placeholder="e.g. Read the policy" /></label>
              <label className="block text-xs text-ink-500">Button address<input className={`${input} mt-1`} maxLength={300} value={draft.link_url ?? ""} onChange={text("link_url")} placeholder="/admin/tasks or https://…" /></label>
            </div>
          </section>

          <section className={card}>
            <h2 className="mb-3 font-display text-sm font-bold" style={heading}>When and who</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs text-ink-500">Show from (optional)<input type="date" className={`${input} mt-1`} value={draft.starts_on ?? ""} onChange={text("starts_on")} /></label>
              <label className="block text-xs text-ink-500">Show until (optional)<input type="date" className={`${input} mt-1`} value={draft.ends_on ?? ""} onChange={text("ends_on")} /></label>
            </div>
            <div className="mt-3 space-y-1.5 text-sm text-ink-700">
              <label className="flex items-center gap-2"><input type="checkbox" checked={draft.pinned} onChange={(e) => edit({ pinned: e.target.checked })} /> Pin to the top of the page</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={draft.notify} onChange={(e) => edit({ notify: e.target.checked })} /> Send a bell notification the first time it goes live</label>
            </div>
            <div className="mt-4"><SurveyAudiencePicker audience={draft.audience} onChange={(a) => edit({ audience: a })} disabled={false} /></div>
          </section>
        </div>

        <aside className="space-y-2 lg:sticky lg:top-2 lg:self-start">
          <h2 className="font-display text-sm font-bold" style={heading}>How staff will see it</h2>
          <CampaignCard c={{ ...draft, id: c.id, status: c.status, media: c.media, winners: c.winners, rounds: c.rounds }} preview />
          <p className="text-xs text-ink-500">This is a preview. It updates as you type, even before you save.</p>
        </aside>
      </div>
    </div>
  );
}
