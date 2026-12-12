import { useEffect, useRef, useState } from "react";
import { Users, X } from "lucide-react";
import { getPerformanceRoles, getRegionOptions, getStaff, getUnits, type PerformanceRole, type PerformanceUnit, type RegionOption, type StaffProfile } from "../../../lib/performanceApi";
import { previewAudience, type AudiencePreview, type SurveyAudience } from "../../../lib/surveyApi";

const input = "rounded-lg border border-mist-200 bg-surface px-3 py-2 text-sm text-ink-700 focus:outline-none disabled:opacity-60";

function Checks<T extends { id: string; name: string }>({ title, items, picked, onToggle, disabled }: { title: string; items: T[]; picked: string[]; onToggle: (id: string) => void; disabled: boolean }) {
  if (items.length === 0) return null;
  return (
    <fieldset>
      <legend className="text-xs font-semibold text-ink-700">{title}</legend>
      <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1.5">
        {items.map((i) => (
          <label key={i.id} className="flex items-center gap-1.5 text-xs text-ink-700">
            <input type="checkbox" disabled={disabled} checked={picked.includes(i.id)} onChange={() => onToggle(i.id)} /> {i.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function People({ label, ids, names, onAdd, onRemove, disabled }: { label: string; ids: string[]; names: Record<string, string>; onAdd: (p: StaffProfile) => void; onRemove: (id: string) => void; disabled: boolean }) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<StaffProfile[]>([]);
  useEffect(() => {
    if (q.trim().length < 2) return;
    let cancelled = false;
    const t = setTimeout(() => {
      getStaff({ q: q.trim() }).then((r) => { if (!cancelled) setFound(r.items.filter((p) => !ids.includes(p.id)).slice(0, 8)); }).catch(() => { if (!cancelled) setFound([]); });
    }, 250);
    return () => { cancelled = true; clearTimeout(t); };
  }, [q, ids]);
  return (
    <div>
      <p className="text-xs font-semibold text-ink-700">{label}</p>
      {ids.length > 0 && (
        <ul className="mt-1.5 flex flex-wrap gap-1.5">
          {ids.map((id) => (
            <li key={id} className="inline-flex items-center gap-1 rounded-full bg-mist-100 px-2.5 py-1 text-xs text-ink-700">
              {names[id] ?? "Staff member"}
              {!disabled && <button type="button" aria-label={`Remove ${names[id] ?? "person"}`} onClick={() => onRemove(id)}><X size={12} /></button>}
            </li>
          ))}
        </ul>
      )}
      {!disabled && (
        <div className="relative mt-1.5 max-w-sm">
          <input className={`${input} w-full`} placeholder="Search by name…" aria-label={label} value={q} onChange={(e) => setQ(e.target.value)} />
          {q.trim().length >= 2 && found.length > 0 && (
            <ul className="absolute z-10 mt-1 w-full rounded-lg border border-mist-200 bg-surface shadow-lg">
              {found.map((p) => (
                <li key={p.id}>
                  <button type="button" className="w-full px-3 py-2 text-left text-sm text-ink-700 hover:bg-mist-50" onClick={() => { onAdd(p); setQ(""); setFound([]); }}>
                    {p.full_name} <span className="text-xs text-ink-400">{p.unit_name ?? ""}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

/** Who is asked: everyone, or any mix of regions, branches, job roles and named people, minus anyone left out. */
export default function SurveyAudiencePicker({ audience, onChange, disabled }: { audience: SurveyAudience; onChange: (a: SurveyAudience) => void; disabled: boolean }) {
  const [units, setUnits] = useState<PerformanceUnit[]>([]);
  const [regions, setRegions] = useState<RegionOption[]>([]);
  const [roles, setRoles] = useState<PerformanceRole[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<AudiencePreview | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const seen = useRef<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    Promise.all([getUnits().catch(() => ({ items: [] as PerformanceUnit[] })), getRegionOptions().catch(() => ({ items: [] as RegionOption[] })), getPerformanceRoles().catch(() => ({ items: [] as PerformanceRole[] }))])
      .then(([u, r, ro]) => {
        if (cancelled) return;
        setUnits(u.items.filter((x) => x.is_active && x.kind === "branch"));
        setRegions(r.items);
        setRoles(ro.items.filter((x) => x.is_active));
      });
    return () => { cancelled = true; };
  }, []);

  // names of people already chosen (loaded from a saved survey)
  const idsKey = [...audience.profile_ids, ...audience.exclude_profile_ids].join(",");
  useEffect(() => {
    const need = idsKey.split(",").filter((i) => i && !seen.current.has(i));
    if (need.length === 0) return;
    let cancelled = false;
    getStaff({ include_inactive: true }).then((r) => {
      if (cancelled) return;
      const next: Record<string, string> = {};
      r.items.forEach((p) => { next[p.id] = p.full_name; seen.current.add(p.id); });
      setNames((n) => ({ ...n, ...next }));
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [idsKey]);

  const key = JSON.stringify(audience);
  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(() => {
      previewAudience(JSON.parse(key) as SurveyAudience).then((p) => { if (!cancelled) { setPreview(p); setErr(null); } }).catch((e) => { if (!cancelled) setErr(e instanceof Error ? e.message : "Couldn't count."); });
    }, 300);
    return () => { cancelled = true; clearTimeout(t); };
  }, [key]);

  const toggle = (k: "unit_ids" | "region_ids" | "role_ids") => (id: string) =>
    onChange({ ...audience, [k]: audience[k].includes(id) ? audience[k].filter((x) => x !== id) : [...audience[k], id] });
  const addPerson = (k: "profile_ids" | "exclude_profile_ids") => (p: StaffProfile) => { setNames((n) => ({ ...n, [p.id]: p.full_name })); seen.current.add(p.id); onChange({ ...audience, [k]: [...audience[k], p.id] }); };
  const removePerson = (k: "profile_ids" | "exclude_profile_ids") => (id: string) => onChange({ ...audience, [k]: audience[k].filter((x) => x !== id) });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-5 text-sm text-ink-700">
        <label className="flex items-center gap-2"><input type="radio" name="aud" disabled={disabled} checked={audience.all} onChange={() => onChange({ ...audience, all: true })} /> Everyone on the staff</label>
        <label className="flex items-center gap-2"><input type="radio" name="aud" disabled={disabled} checked={!audience.all} onChange={() => onChange({ ...audience, all: false })} /> Choose who</label>
      </div>
      {!audience.all && (
        <div className="space-y-4 rounded-xl border border-mist-200 p-4">
          <p className="text-xs text-ink-500">Tick as many as you like. Anyone who matches any of them is asked once.</p>
          <Checks title="Regions" items={regions} picked={audience.region_ids} onToggle={toggle("region_ids")} disabled={disabled} />
          <Checks title="Branches" items={units} picked={audience.unit_ids} onToggle={toggle("unit_ids")} disabled={disabled} />
          <Checks title="Job roles" items={roles} picked={audience.role_ids} onToggle={toggle("role_ids")} disabled={disabled} />
          <People label="Also these people" ids={audience.profile_ids} names={names} onAdd={addPerson("profile_ids")} onRemove={removePerson("profile_ids")} disabled={disabled} />
        </div>
      )}
      <People label="Leave these people out" ids={audience.exclude_profile_ids} names={names} onAdd={addPerson("exclude_profile_ids")} onRemove={removePerson("exclude_profile_ids")} disabled={disabled} />
      <div role="status" className="rounded-xl bg-mist-50 p-3 text-sm text-ink-700">
        {err ? <span className="text-red-600">{err}</span> : preview === null ? "Counting…" : preview.empty ? "Choose who should answer." : (
          <>
            <p className="flex items-center gap-2 font-semibold"><Users size={15} /> {preview.count} {preview.count === 1 ? "person" : "people"} will be asked</p>
            {preview.without_login > 0 && <p className="mt-1 text-xs text-amber-700">{preview.without_login} more match but can't take it: they have no system login, or their role isn't allowed to answer surveys.</p>}
            {preview.sample.length > 0 && <p className="mt-1 text-xs text-ink-500">{preview.sample.join(", ")}{preview.count > preview.sample.length ? " and others" : ""}</p>}
          </>
        )}
      </div>
    </div>
  );
}
