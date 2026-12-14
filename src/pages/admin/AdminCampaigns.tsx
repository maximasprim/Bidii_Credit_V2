import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertCircle, Megaphone, Pin, Plus } from "lucide-react";
import SurveySubnav from "../../components/admin/survey/SurveySubnav";
import { THEME_COLOUR } from "../../components/admin/survey/campaignThemes";
import { createCampaign, listCampaigns, type Campaign } from "../../lib/surveyApi";
import { usePageMeta } from "../../lib/usePageMeta";

const STATE_STYLE = { draft: "bg-mist-100 text-ink-600", scheduled: "bg-blue-100 text-blue-800", live: "bg-green-100 text-green-800", ended: "bg-slate-200 text-slate-700" } as const;
const STATE_LABEL = { draft: "Draft", scheduled: "Scheduled", live: "Live", ended: "Ended" } as const;
const day = (d: string | null) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : null);
const msg = (e: unknown) => (e instanceof Error ? e.message : "That didn't work.");

export default function AdminCampaigns() {
  usePageMeta("Campaigns");
  const navigate = useNavigate();
  const [items, setItems] = useState<Campaign[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    listCampaigns().then((r) => { if (!cancelled) setItems(r.items); }).catch((e) => { if (!cancelled) setError(msg(e)); });
    return () => { cancelled = true; };
  }, []);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const c = await createCampaign({ title: title.trim() });
      navigate(`/admin/performance/surveys/campaigns/${c.id}`);
    } catch (e) {
      setError(msg(e));
      setBusy(false);
    }
  }

  if (!items && !error) return <p className="text-sm text-ink-500">Loading…</p>;

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <SurveySubnav />
        <div>
          <h1 className="font-display text-lg font-bold" style={{ color: "var(--color-ink-900)" }}>Campaigns</h1>
          <p className="text-sm text-ink-500">Messages for staff: an awareness drive, a reminder to take part, an announcement. Staff read them on their Surveys page, under the Campaigns tab. A campaign can point staff to a survey.</p>
        </div>
      </div>
      <form className="flex flex-wrap items-end gap-3 rounded-2xl border border-mist-200 bg-surface p-4" onSubmit={(e) => { e.preventDefault(); if (title.trim().length >= 3) void create(); }}>
        <label className="min-w-[220px] flex-1 text-xs text-ink-500">
          New campaign title
          <input className="mt-1 w-full rounded-lg border border-mist-200 bg-surface px-3 py-2 text-sm text-ink-700 focus:outline-none" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Savings week" />
        </label>
        <button disabled={busy || title.trim().length < 3} className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" style={{ backgroundColor: "var(--color-ember-500)" }}><Plus size={15} /> Create</button>
      </form>
      {error && <div role="alert" className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-600"><AlertCircle size={16} /> {error}</div>}
      {items && items.length === 0 && <p className="flex items-center gap-2 rounded-2xl border border-mist-200 bg-surface p-4 text-sm text-ink-500"><Megaphone size={16} /> No campaigns yet. Create the first one above.</p>}
      {items && items.length > 0 && (
        <ul className="space-y-2">
          {items.map((c) => (
            <li key={c.id}>
              <Link to={`/admin/performance/surveys/campaigns/${c.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-mist-200 bg-surface p-4 hover:bg-mist-50" style={{ borderLeft: `4px solid ${THEME_COLOUR[c.theme] ?? THEME_COLOUR.ember}` }}>
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-semibold text-ink-900">{c.title}{c.pinned && <Pin size={13} className="text-ink-500" aria-label="Pinned" />}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-500">
                    {c.survey_title && <span>Survey: {c.survey_title}</span>}
                    {c.starts_on && <span>From {day(c.starts_on)}</span>}
                    {c.ends_on && <span>Until {day(c.ends_on)}</span>}
                    <span>{c.audience.all ? "Everyone" : "Chosen people"}</span>
                  </p>
                </div>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATE_STYLE[c.status]}`}>{STATE_LABEL[c.status]}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
