import { useState } from "react";
import { Building2, ChevronDown, Search, Users } from "lucide-react";
import { getMyColleagues, type ColleaguePerson, type MyColleagues } from "../../../lib/performanceApi";

/**
 * "My team and branch" on My Performance: who you report to, who is on your team and who else is in your branch/office.
 * Names and job titles ONLY - the server sends no scores, targets, statuses or contact details for these people.
 * Loaded the first time it is opened, so the page itself is no slower.
 */
const ink = { color: "var(--color-ink-900)" } as const;
const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";
const TAG: Record<ColleaguePerson["relation"], string | null> = { manager: null, reports_to_me: "Reports to you", peer: "Same manager", unit_manager: "Heads this unit", colleague: null };

function Row({ p, bg, fg }: { p: ColleaguePerson; bg: string; fg: string }) {
  const tag = TAG[p.relation];
  return (
    <li className="flex items-center gap-3 rounded-xl border border-mist-200 bg-surface p-2.5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-bold" style={{ background: bg, color: fg }}>{initials(p.name)}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold" style={ink}>{p.name}</p>
        <p className="truncate text-xs text-ink-500">{p.job_title}</p>
      </div>
      {tag && <span className="shrink-0 rounded-full bg-mist-100 px-2 py-0.5 text-[11px] font-semibold text-ink-700">{tag}</span>}
    </li>
  );
}

function Group({ title, icon, people, bg, fg, empty }: { title: string; icon: React.ReactNode; people: ColleaguePerson[]; bg: string; fg: string; empty: string }) {
  return (
    <div>
      <h3 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-ink-500">{icon}{title} <span className="font-medium normal-case">({people.length})</span></h3>
      {people.length === 0 ? <p className="rounded-lg bg-mist-50 px-3 py-2 text-xs text-ink-500">{empty}</p> : (
        <ul className="grid gap-2 sm:grid-cols-2">{people.map((p, i) => <Row key={`${p.name}-${i}`} p={p} bg={bg} fg={fg} />)}</ul>
      )}
    </div>
  );
}

export default function MyColleaguesCard() {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<MyColleagues | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [q, setQ] = useState("");

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next && !data && !loading) {
      setLoading(true);
      getMyColleagues().then(setData).catch((e) => setError(e instanceof Error ? e.message : "Could not load this.")).finally(() => setLoading(false));
    }
  };

  const needle = q.trim().toLowerCase();
  const pick = (l: ColleaguePerson[]) => (needle ? l.filter((p) => `${p.name} ${p.job_title}`.toLowerCase().includes(needle)) : l);
  const place = data ? [data.unit_name, data.region_name].filter(Boolean).join(" · ") : "";

  return (
    <section className="rounded-2xl border border-mist-200 bg-surface">
      <button type="button" onClick={toggle} aria-expanded={open} className="flex w-full items-center gap-3 p-4 text-left sm:p-5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-mist-100 text-ink-700"><Users size={18} /></span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-sm font-bold" style={ink}>My team and branch</span>
          <span className="block text-xs text-ink-500">Who you report to, your team and the people in your branch. Names and job titles only.</span>
        </span>
        <ChevronDown size={18} className={`shrink-0 text-ink-500 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="space-y-4 border-t border-mist-200 p-4 sm:p-5">
          {loading && <div className="h-24 animate-pulse rounded-xl bg-mist-100" aria-busy="true" />}
          {error && <p className="text-sm text-ink-700" role="alert">{error}</p>}
          {data && !data.has_profile && <p className="text-sm text-ink-500">Your login isn't linked to a staff profile yet, so there is no team to show. HR can link it.</p>}
          {data && data.has_profile && (
            <>
              {place && <p className="text-xs text-ink-500">{data.me_name} · {data.me_job_title} · {place}</p>}
              <label className="relative block">
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-500" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find someone by name or job title" aria-label="Search your team and branch"
                  className="w-full rounded-xl border border-mist-200 bg-surface py-2 pl-9 pr-3 text-sm outline-none focus:border-navy-700" />
              </label>
              <Group title="Reports to" icon={<ChevronDown size={13} className="-rotate-90" />} people={pick(data.reporting_line)} bg="var(--color-navy-800)" fg="#fff" empty={needle ? "No match." : "You do not report to anyone yet. HR can set this on your profile."} />
              <Group title="My team" icon={<Users size={13} />} people={pick(data.my_team)} bg="var(--color-ember-500)" fg="#fff" empty={needle ? "No match." : "No team members are linked to you yet."} />
              <Group title={data.unit_name ? `My ${data.unit_kind ?? "unit"}: ${data.unit_name}` : "My branch / office"} icon={<Building2 size={13} />} people={pick(data.my_unit)} bg="var(--color-mist-100)" fg="var(--color-ink-700)" empty={needle ? "No match." : "Nobody else is listed in your unit."} />
              {data.unit_truncated && <p className="text-center text-xs text-ink-500">Showing the first part of a large unit.</p>}
            </>
          )}
        </div>
      )}
    </section>
  );
}
