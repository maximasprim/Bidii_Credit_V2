import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { AlertCircle, ArrowLeft, Check, ClipboardList, Lock, Megaphone } from "lucide-react";
import CampaignCard from "../../components/admin/survey/CampaignCard";
import SurveyForm from "../../components/admin/survey/SurveyForm";
import { myCampaigns, mySurvey, mySurveys, submitMySurvey, type MyCampaign, type MySurvey, type SurveyToTake } from "../../lib/surveyApi";
import { usePageMeta } from "../../lib/usePageMeta";

const BASE = "/admin/my-performance/surveys";
const heading = { color: "var(--color-ink-900)" } as const;
const msg = (e: unknown) => (e instanceof Error ? e.message : "That didn't work.");
const when = (d: string | null) => (d ? new Date(d + "T00:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : null);

function Row({ s }: { s: MySurvey }) {
  const pending = s.mine === "pending" && s.status === "open";
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-mist-200 bg-surface p-4">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-ink-900">{s.title}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-500">
          {s.topic && <span>{s.topic}</span>}
          <span>{s.questions} question{s.questions === 1 ? "" : "s"}</span>
          {s.closes_on && s.status === "open" && <span>Open until {when(s.closes_on)}</span>}
          <span className="inline-flex items-center gap-1"><Lock size={11} /> {s.anonymous ? "Anonymous" : "Your name is recorded"}</span>
        </p>
      </div>
      {pending ? (
        <Link to={`${BASE}/${s.id}`} className="rounded-lg px-4 py-2 text-sm font-semibold text-white" style={{ background: "var(--color-ink-900)" }}>Start</Link>
      ) : (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-green-700"><Check size={14} /> Done, thank you</span>
      )}
    </li>
  );
}

function Take({ id }: { id: string }) {
  const [survey, setSurvey] = useState<SurveyToTake | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    mySurvey(id).then((s) => { if (!cancelled) setSurvey(s); }).catch((e) => { if (!cancelled) setError(msg(e)); });
    return () => { cancelled = true; };
  }, [id]);

  const back = (
    <Link to={BASE} className="mb-3 inline-flex items-center gap-1 text-xs font-semibold text-ink-500"><ArrowLeft size={14} /> My surveys</Link>
  );
  if (sent)
    return (
      <div className="mx-auto max-w-2xl">
        {back}
        <div role="status" className="rounded-2xl border border-green-200 bg-green-50 p-5 text-sm text-green-800"><p className="flex items-center gap-2 font-semibold"><Check size={16} /> {sent}</p></div>
      </div>
    );
  if (error)
    return (
      <div className="mx-auto max-w-2xl">
        {back}
        <div role="alert" className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-600"><AlertCircle size={16} /> {error}</div>
      </div>
    );
  if (!survey) return <p className="text-sm text-ink-500">Loading…</p>;
  return (
    <div className="mx-auto max-w-2xl">
      {back}
      <div className="mb-4 rounded-2xl border border-mist-200 bg-surface p-5" style={{ borderTop: "4px solid var(--color-ember-500)" }}>
        <h1 className="font-display text-xl font-bold" style={heading}>{survey.title}</h1>
        {survey.topic && <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">{survey.topic}</p>}
        {survey.description && <p className="mt-3 whitespace-pre-line text-sm text-ink-600">{survey.description}</p>}
        <p className="mt-3 flex items-start gap-1.5 text-xs text-ink-500"><Lock size={13} className="mt-0.5 shrink-0" /> {survey.privacy_note}</p>
        <p className="mt-2 text-xs text-red-600">* Required</p>
      </div>
      <SurveyForm questions={survey.survey_questions} onSubmit={async (a) => { const r = await submitMySurvey(id, a); setSent(r.message); }} />
    </div>
  );
}

function List() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "campaigns" ? "campaigns" : "surveys";
  const [data, setData] = useState<{ items: MySurvey[]; campaigns: MyCampaign[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    // Surveys and campaigns load together so the page appears in one go. A campaigns failure never hides the surveys.
    Promise.all([mySurveys(), myCampaigns().catch(() => ({ items: [] as MyCampaign[] }))])
      .then(([s, c]) => { if (!cancelled) setData({ items: s.items, campaigns: c.items }); })
      .catch((e) => { if (!cancelled) setError(msg(e)); });
    return () => { cancelled = true; };
  }, []);
  if (error) return <div role="alert" className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-600"><AlertCircle size={16} /> {error}</div>;
  if (!data) return <p className="text-sm text-ink-500">Loading…</p>;
  const { items, campaigns } = data;
  const todo = items.filter((s) => s.mine === "pending" && s.status === "open");
  const done = items.filter((s) => !todo.includes(s));
  const tabBtn = (key: "surveys" | "campaigns", label: string, count: number) => {
    const on = tab === key;
    return (
      <button type="button" role="tab" aria-selected={on} onClick={() => setParams(key === "surveys" ? {} : { tab: key }, { replace: true })}
        className={`relative z-10 flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm transition-colors duration-200 ${on ? "font-semibold" : "font-medium hover:text-ink-900"}`}
        style={{ color: on ? "var(--color-ink-900)" : "var(--color-ink-500)" }}>
        {label}
        {count > 0 && <span className="rounded-full px-1.5 text-[11px] font-bold text-white" style={{ backgroundColor: "var(--color-ember-500)" }}>{count}</span>}
      </button>
    );
  };
  return (
    <div className="mx-auto max-w-8xl space-y-2">
      <header className="space-y-1">
        {/* <p className="text-xs font-bold uppercase tracking-[0.14em]" style={{ color: "var(--color-ember-600)" }}>From HR</p> */}
        <h1 className="font-display text-2xl font-bold tracking-tight" style={heading}>Surveys and campaigns</h1>
        <p className="text-sm text-ink-500">Short questionnaires from HR. <span className=" text-green-500 font-semibold">COMPLETELY ANONYMOUS</span></p>
      </header>
      <div role="tablist" aria-label="Surveys or campaigns" className="relative grid w-full max-w-xs grid-cols-2 rounded-2xl bg-mist-100 p-1">
        <span aria-hidden="true" className="absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-xl bg-surface shadow-sm transition-transform duration-300 ease-out" style={{ transform: tab === "campaigns" ? "translateX(100%)" : "none" }} />
        {tabBtn("surveys", "Surveys", todo.length)}
        {tabBtn("campaigns", "Campaigns", campaigns.length)}
      </div>
      {tab === "campaigns" ? (
        campaigns.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-3xl bg-surface px-6 py-16 text-center ring-1 ring-mist-200">
            <style>{`@keyframes cc-float2{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}@media (prefers-reduced-motion:no-preference){.cc-float2{animation:cc-float2 4s ease-in-out infinite}}`}</style>
            <span className="cc-float2 flex h-14 w-14 items-center justify-center rounded-2xl" style={{ backgroundColor: "var(--color-ember-100)", color: "var(--color-ember-600)" }}><Megaphone size={26} aria-hidden="true" /></span>
            <p className="font-display text-base font-bold" style={heading}>No campaigns right now</p>
            <p className="max-w-xs text-sm text-ink-500">When HR starts a campaign, you will see it here, and get a notification.</p>
          </div>
        ) : (
          <div className="grid items-start gap-6 md:grid-cols-2">
            {campaigns.map((c, i) => (
              <div key={c.id} className={i === 0 ? "md:col-span-2" : ""}><CampaignCard c={c} featured={i === 0} index={i} /></div>
            ))}
          </div>
        )
      ) : (
        <>
          <section aria-label="To do" className="space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wide text-ink-500">Waiting for you</h2>
            {todo.length === 0 ? (
              <p className="flex items-center gap-2 rounded-2xl border border-mist-200 bg-surface p-4 text-sm text-ink-500"><ClipboardList size={16} /> Nothing is waiting for you.</p>
            ) : (
              <ul className="space-y-2">{todo.map((s) => <Row key={s.id} s={s} />)}</ul>
            )}
          </section>
          {done.length > 0 && (
            <section aria-label="Done" className="space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-wide text-ink-500">Done</h2>
              <ul className="space-y-2">{done.map((s) => <Row key={s.id} s={s} />)}</ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}

export default function AdminMySurveys() {
  usePageMeta("My surveys");
  const { surveyId } = useParams();
  return surveyId ? <Take id={surveyId} /> : <List />;
}
