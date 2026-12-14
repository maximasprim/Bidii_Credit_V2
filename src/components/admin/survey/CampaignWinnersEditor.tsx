import { useRef, useState } from "react";
import { AlertCircle, ArrowDown, ArrowUp, GripVertical, Megaphone, Plus, Trash2, Trophy, Upload, X } from "lucide-react";
import { prepareImage } from "../../../lib/prepareImage";
import {
  addCampaignRound, addCampaignWinner, announceCampaignRound, deleteCampaignMedia, deleteCampaignRound, deleteCampaignWinner, editCampaignWinner, renameCampaignRound, reorderCampaignRounds, unannounceCampaignRound, uploadCampaignMedia,
  type CampaignRound, type CampaignWinner,
} from "../../../lib/surveyApi";
import { CampaignImage } from "./CampaignMedia";

const input = "w-full rounded-lg border border-mist-200 bg-surface px-3 py-2 text-sm text-ink-700 focus:outline-none disabled:opacity-60";
const ghost = "rounded-lg border border-mist-200 px-3 py-1.5 text-xs font-semibold text-ink-700 hover:bg-mist-50 disabled:opacity-50";
const msg = (e: unknown) => (e instanceof Error ? e.message : "That didn't work.");
type Fail = (m: string | null) => void;
/** What a round needs to be moved: drag the grip, or use the arrows (which also work by keyboard and on a phone). */
interface Reorder { index: number; count: number; dragging: boolean; over: boolean; onUp: () => void; onDown: () => void; onDragStart: () => void; onDragEnd: () => void; onDragOver: () => void; onDrop: () => void }

function Winner({ cid, w, rounds, onChanged, fail }: { cid: string; w: CampaignWinner; rounds: CampaignRound[]; onChanged: () => Promise<void>; fail: Fail }) {
  const [name, setName] = useState(w.name);
  const [award, setAward] = useState(w.award ?? "");
  const [note, setNote] = useState(w.note ?? "");
  const [roundId, setRoundId] = useState(w.round_id ?? "");
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const dirty = name !== w.name || award !== (w.award ?? "") || note !== (w.note ?? "") || roundId !== (w.round_id ?? "");

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    fail(null);
    try { await fn(); await onChanged(); } catch (e) { fail(msg(e)); } finally { setBusy(false); }
  }
  async function addPhotos(files: FileList | null) {
    if (!files) return;
    await run(async () => { for (const f of Array.from(files)) { const { blob, name: n } = await prepareImage(f); await uploadCampaignMedia(cid, blob, n, { winnerId: w.id }); } });
    if (file.current) file.current.value = "";
  }

  return (
    <li className="space-y-3 rounded-xl border border-mist-200 bg-surface p-3">
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="block text-xs text-ink-500">Winner (person, branch or team)<input className={`${input} mt-1`} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} /></label>
        <label className="block text-xs text-ink-500">Award (optional)<input className={`${input} mt-1`} value={award} maxLength={120} onChange={(e) => setAward(e.target.value)} placeholder="e.g. Branch of the month" /></label>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="block text-xs text-ink-500">A line about them (optional)<input className={`${input} mt-1`} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} /></label>
        {rounds.length > 0 && (
          <label className="block text-xs text-ink-500">Round
            <select className={`${input} mt-1`} value={roundId} onChange={(e) => setRoundId(e.target.value)}>
              <option value="">No round</option>
              {rounds.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
          </label>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {w.photos.map((p) => (
          <div key={p.id} className="relative h-16 w-20 overflow-hidden rounded-lg border border-mist-200">
            <CampaignImage cid={cid} m={p} thumb className="h-full w-full object-cover" alt={`Photo of ${w.name}`} />
            <button type="button" aria-label="Remove this photo" disabled={busy} onClick={() => void run(() => deleteCampaignMedia(cid, p.id))} className="absolute right-0.5 top-0.5 rounded-full bg-black/70 p-0.5 text-white"><X size={12} /></button>
          </div>
        ))}
        {w.photos.length < 4 && (
          <label className="flex h-16 w-20 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border-2 border-dashed border-mist-200 text-[11px] text-ink-500 hover:bg-mist-50">
            <Upload size={14} aria-hidden="true" /> Photo
            <input ref={file} type="file" multiple accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={(e) => void addPhotos(e.target.files)} />
          </label>
        )}
        <div className="ml-auto flex gap-2">
          <button type="button" disabled={busy || !dirty || name.trim().length < 2} onClick={() => void run(() => editCampaignWinner(cid, w.id, { name, award: award.trim() || null, note: note.trim() || null, round_id: roundId || null }))} className={ghost}>Save</button>
          <button type="button" disabled={busy} aria-label={`Remove ${w.name}`} onClick={() => { if (window.confirm(`Remove ${w.name} and their photos?`)) void run(() => deleteCampaignWinner(cid, w.id)); }} className="rounded-lg border border-mist-200 p-1.5 text-red-600 hover:bg-mist-50"><Trash2 size={14} /></button>
        </div>
      </div>
    </li>
  );
}

function AddWinner({ cid, roundId, onChanged, fail }: { cid: string; roundId: string | null; onChanged: () => Promise<void>; fail: Fail }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  async function add() {
    setBusy(true);
    fail(null);
    try { await addCampaignWinner(cid, { name: name.trim(), award: null, note: null, round_id: roundId }); setName(""); await onChanged(); } catch (e) { fail(msg(e)); } finally { setBusy(false); }
  }
  return (
    <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim().length >= 2) void add(); }}>
      <label className="min-w-[200px] flex-1 text-xs text-ink-500">Add a winner<input className={`${input} mt-1`} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="Name of the person, branch or team" /></label>
      <button disabled={busy || name.trim().length < 2} className="inline-flex items-center gap-1.5 rounded-lg border border-mist-200 px-3 py-2 text-sm font-semibold text-ink-700 hover:bg-mist-50 disabled:opacity-50"><Plus size={14} /> Add</button>
    </form>
  );
}

function Round({ cid, r, rounds, onChanged, fail, say, reorder }: { cid: string; r: CampaignRound; rounds: CampaignRound[]; onChanged: () => Promise<void>; fail: Fail; say: (m: string) => void; reorder?: Reorder }) {
  const [label, setLabel] = useState(r.label);
  const [busy, setBusy] = useState(false);
  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    fail(null);
    try { await fn(); await onChanged(); } catch (e) { fail(msg(e)); } finally { setBusy(false); }
  }
  return (
    <section className={`space-y-3 rounded-2xl border p-4 transition ${reorder?.over ? "border-dashed bg-mist-50" : "border-mist-200"} ${reorder?.dragging ? "opacity-40" : ""}`} style={reorder?.over ? { borderColor: "var(--color-ember-500)" } : undefined} aria-label={r.label}
      onDragOver={reorder ? (e) => { e.preventDefault(); reorder.onDragOver(); } : undefined} onDrop={reorder ? (e) => { e.preventDefault(); reorder.onDrop(); } : undefined}>
      <div className="flex flex-wrap items-center gap-2">
        {reorder && (
          <span className="flex items-center gap-0.5">
            <button type="button" draggable aria-label={`Drag to move ${r.label}`} title="Drag to reorder" className="cursor-grab rounded-md p-1 text-ink-500 hover:bg-mist-100 active:cursor-grabbing"
              onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", r.id); const el = (e.currentTarget as HTMLElement).closest("section"); if (el) e.dataTransfer.setDragImage(el, 24, 24); reorder.onDragStart(); }} onDragEnd={reorder.onDragEnd}><GripVertical size={16} aria-hidden="true" /></button>
            <button type="button" aria-label={`Move ${r.label} up`} title="Move up" disabled={busy || reorder.index === 0} onClick={reorder.onUp} className="rounded-md p-1 text-ink-500 hover:bg-mist-100 disabled:opacity-30"><ArrowUp size={14} aria-hidden="true" /></button>
            <button type="button" aria-label={`Move ${r.label} down`} title="Move down" disabled={busy || reorder.index === reorder.count - 1} onClick={reorder.onDown} className="rounded-md p-1 text-ink-500 hover:bg-mist-100 disabled:opacity-30"><ArrowDown size={14} aria-hidden="true" /></button>
          </span>
        )}
        {r.kind === "final" && <Trophy size={16} style={{ color: "var(--color-ember-600)" }} aria-label="Final winners" />}
        <input className="min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1 font-display text-sm font-bold text-ink-900 hover:border-mist-200 focus:border-mist-200 focus:outline-none" value={label} maxLength={80} aria-label="Round name"
          onChange={(e) => setLabel(e.target.value)} onBlur={() => { if (label.trim() !== r.label && label.trim().length >= 2) void run(() => renameCampaignRound(cid, r.id, label.trim())); else setLabel(r.label); }} />
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${r.announced ? "bg-green-100 text-green-800" : "bg-mist-100 text-ink-600"}`}>{r.announced ? "Announced" : "Draft"}</span>
        {r.announced
          ? <button type="button" disabled={busy} className={ghost} onClick={() => void run(() => unannounceCampaignRound(cid, r.id))}>Take back</button>
          : <button type="button" disabled={busy || r.winners.length === 0} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50" style={{ backgroundColor: "var(--color-ember-500)" }}
              onClick={() => void run(async () => { const x = await announceCampaignRound(cid, r.id); say(x.notified ? `${r.label} announced. ${x.notified} people were notified.` : `${r.label} announced.`); })}><Megaphone size={13} aria-hidden="true" /> Announce</button>}
        <button type="button" disabled={busy} aria-label={`Delete ${r.label}`} className="rounded-lg border border-mist-200 p-1.5 text-red-600 hover:bg-mist-50"
          onClick={() => { if (window.confirm(`Delete "${r.label}" with all its winners and photos?`)) void run(() => deleteCampaignRound(cid, r.id)); }}><Trash2 size={14} /></button>
      </div>
      {!r.announced && <p className="text-xs text-ink-500">Draft: only you can see this round. Staff see it once you announce it.</p>}
      {r.winners.length > 0 && <ul className="space-y-3">{r.winners.map((w) => <Winner key={w.id} cid={cid} w={w} rounds={rounds} onChanged={onChanged} fail={fail} />)}</ul>}
      <AddWinner cid={cid} roundId={r.id} onChanged={onChanged} fail={fail} />
    </section>
  );
}

/**
 * Winners of a campaign. A short campaign just lists its winners. A long one (a whole year, or certain months) gets rounds: one per month
 * or period, plus the FINAL winners. A round is a draft until HR announces it; staff then see it, with one notification. Each change saves straight away.
 */
export default function CampaignWinnersEditor({ cid, winners, rounds, onChanged }: { cid: string; winners: CampaignWinner[]; rounds: CampaignRound[]; onChanged: () => Promise<void> }) {
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const month = new Date().toLocaleString("en-GB", { month: "long", year: "numeric" });
  const hasFinal = rounds.some((r) => r.kind === "final");
  const finals = rounds.filter((r) => r.kind === "final");
  const periods = rounds.filter((r) => r.kind !== "final");
  const [local, setLocal] = useState<string[] | null>(null); // the new order while it is being saved
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const ids = (local ?? periods.map((r) => r.id)).filter((i) => periods.some((r) => r.id === i));
  for (const r of periods) if (!ids.includes(r.id)) ids.push(r.id);
  const shown = ids.map((i) => periods.find((r) => r.id === i)).filter((r): r is CampaignRound => !!r);

  async function commit(next: string[]) {
    setLocal(next);
    setError(null);
    try { await reorderCampaignRounds(cid, [...finals.map((r) => r.id), ...next]); await onChanged(); } catch (e) { setError(msg(e)); } finally { setLocal(null); }
  }
  const move = (id: string, to: number) => {
    const from = ids.indexOf(id);
    if (from < 0 || to < 0 || to >= ids.length || from === to) return;
    const next = [...ids];
    next.splice(to, 0, next.splice(from, 1)[0]);
    void commit(next);
  };
  const fail: Fail = (m) => { setError(m); if (m) setSaid(null); };

  async function addRound(text: string, kind: "period" | "final") {
    setBusy(true);
    setError(null);
    try { await addCampaignRound(cid, text.trim(), kind); setLabel(""); await onChanged(); } catch (e) { setError(msg(e)); } finally { setBusy(false); }
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-2xl bg-mist-50 p-4">
        <p className="text-xs text-ink-500">Running over a year or certain months? Add a round for each month, then a round for the final winners. Announce each round when you are ready.</p>
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (label.trim().length >= 2) void addRound(label, "period"); }}>
          <label className="min-w-[180px] flex-1 text-xs text-ink-500">New round<input className={`${input} mt-1`} value={label} maxLength={80} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. January 2026, or Q1" /></label>
          <button disabled={busy || label.trim().length < 2} className="inline-flex items-center gap-1.5 rounded-lg border border-mist-200 bg-surface px-3 py-2 text-sm font-semibold text-ink-700 hover:bg-mist-50 disabled:opacity-50"><Plus size={14} /> Add round</button>
        </form>
        <div className="flex flex-wrap gap-2">
          {!rounds.some((r) => r.label.toLowerCase() === month.toLowerCase()) && <button type="button" disabled={busy} onClick={() => void addRound(month, "period")} className={ghost}>+ {month}</button>}
          {!hasFinal && <button type="button" disabled={busy} onClick={() => void addRound("Final winners", "final")} className={`${ghost} inline-flex items-center gap-1`}><Trophy size={12} aria-hidden="true" /> + Final winners</button>}
        </div>
      </div>

      {finals.map((r) => <Round key={r.id} cid={cid} r={r} rounds={rounds} onChanged={onChanged} fail={fail} say={setSaid} />)}
      {shown.length > 1 && <p className="text-xs text-ink-500">Staff see the rounds in this order (the final winners first). Drag a round by its grip, or use the arrows, to change it.</p>}
      {shown.map((r, i) => (
        <Round key={r.id} cid={cid} r={r} rounds={rounds} onChanged={onChanged} fail={fail} say={setSaid}
          reorder={shown.length > 1 ? {
            index: i, count: shown.length, dragging: dragId === r.id, over: overId === r.id && dragId !== null && dragId !== r.id,
            onUp: () => move(r.id, i - 1), onDown: () => move(r.id, i + 1),
            onDragStart: () => setDragId(r.id), onDragEnd: () => { setDragId(null); setOverId(null); },
            onDragOver: () => setOverId(r.id), onDrop: () => { if (dragId) move(dragId, i); setDragId(null); setOverId(null); },
          } : undefined} />
      ))}

      {(winners.length > 0 || rounds.length === 0) && (
        <section className="space-y-3" aria-label="Winners without a round">
          {rounds.length > 0 && <h3 className="text-xs font-bold uppercase tracking-wide text-ink-500">Winners without a round</h3>}
          {winners.length > 0 && <ul className="space-y-3">{winners.map((w) => <Winner key={w.id} cid={cid} w={w} rounds={rounds} onChanged={onChanged} fail={fail} />)}</ul>}
          <AddWinner cid={cid} roundId={null} onChanged={onChanged} fail={fail} />
          {winners.length === 0 && rounds.length === 0 && <p className="flex items-center gap-2 text-xs text-ink-500"><Trophy size={14} aria-hidden="true" /> Add the winners once they are known. If the campaign has ended, staff still see it for 30 days so they can celebrate.</p>}
        </section>
      )}
      {said && <p role="status" className="text-sm text-green-700">{said}</p>}
      {error && <p role="alert" className="flex items-center gap-1.5 text-sm text-red-600"><AlertCircle size={14} /> {error}</p>}
    </div>
  );
}
