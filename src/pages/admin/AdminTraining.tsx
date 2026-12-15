import { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, BookOpen, ClipboardCheck, Download, ExternalLink, Eye, FileText, Film, Link2, Loader2, Pencil, Plus, Search, Trash2, Users, X } from "lucide-react";
import { adminDelete, adminGet, adminPatch, adminPost, adminPostForm, getCurrentAdminRole } from "../../lib/adminApi";
import { roleLabel } from "../../lib/roleAccess";
import { useRoleCatalog } from "../../lib/roleCatalog";
import TrainingPreview from "../../components/admin/TrainingPreview";
import UnderlineTabs from "../../components/admin/UnderlineTabs";

type Material = {
  id: string;
  title: string;
  description: string | null;
  category: string;
  category_label: string;
  kind: "document" | "video" | "link";
  file_name: string | null;
  file_size: number | null;
  external_url: string | null;
  audience_roles: string[];
  requires_ack: boolean;
  version: number;
  is_published: boolean;
  acknowledged: boolean;
  acknowledged_at: string | null;
  can_manage: boolean;
};
type Listing = { items: Material[]; counts: Record<string, number>; categories: Record<string, string> };
type Progress = { required_total: number; required_acknowledged: number; required_pending: number; percent: number };
type AckPerson = { user_id: string; username: string; role: string; acknowledged: boolean; acknowledged_at: string | null };
type Compliance = { people: { user_id: string; username: string; role: string; required_total: number; acknowledged: number; pending_titles: string[]; percent: number }[]; required_materials: number };
type Access = { url: string; kind: string; external: boolean };

const fmtSize = (n: number | null) => (n == null ? "" : n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const fmtDate = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" }) : "");
const inputCls = "w-full rounded-xl border border-mist-200 bg-surface px-3 py-2 text-sm text-ink-700 focus:outline-none";

function KindIcon({ kind }: { kind: Material["kind"] }) {
  const Icon = kind === "video" ? Film : kind === "link" ? Link2 : FileText;
  return <Icon size={18} />;
}

export default function AdminTraining() {
  const canManage = ["admin", "hr"].includes(getCurrentAdminRole() ?? "");
  const [view, setView] = useState<"materials" | "compliance">("materials");
  const [category, setCategory] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [pendingOnly, setPendingOnly] = useState(false);
  const [data, setData] = useState<Listing | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [compliance, setCompliance] = useState<Compliance | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [booted, setBooted] = useState(false); // false until the first load finishes, so the page appears all at once
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((n) => n + 1), []);

  const [editing, setEditing] = useState<Material | "new" | null>(null);
  const [ackFor, setAckFor] = useState<Material | null>(null);
  const [player, setPlayer] = useState<{ title: string; url: string } | null>(null);
  const [preview, setPreview] = useState<Material | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput.trim()), 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    let live = true;
    setLoading(true);
    const qs = new URLSearchParams();
    if (category) qs.set("category", category);
    if (search) qs.set("q", search);
    if (pendingOnly) qs.set("pending_only", "true");
    // The "required reading" card and the materials list are fetched together and applied in ONE update,
    // so the page never shows one before the other.
    const summaryReq = adminGet<Progress>("/api/admin/training/summary").catch(() => null);
    Promise.all([adminGet<Listing>(`/api/admin/training?${qs}`), summaryReq])
      .then(([r, prog]) => {
        if (!live) return;
        setData(r);
        if (prog) setProgress(prog);
        setError(null);
        setLoading(false);
        setBooted(true);
      })
      .catch((e) => {
        if (!live) return;
        setError(e instanceof Error ? e.message : "Couldn't load training materials.");
        setLoading(false);
        setBooted(true);
      });
    return () => {
      live = false;
    };
  }, [category, search, pendingOnly, tick]);

  useEffect(() => {
    if (view !== "compliance" || !canManage) return;
    adminGet<Compliance>("/api/admin/training/compliance").then(setCompliance).catch((e) => setError(e instanceof Error ? e.message : "Couldn't load."));
  }, [view, canManage, tick]);

  async function open(m: Material, download = false) {
    setBusyId(m.id);
    // Open the tab first (inside the click) so the browser doesn't treat it as a pop-up.
    const tab = m.kind === "video" && !download ? null : window.open("", "_blank");
    try {
      const acc = await adminGet<Access>(`/api/admin/training/${m.id}/access${download ? "?download=true" : ""}`);
      if (m.kind === "video" && !acc.external && !download) setPlayer({ title: m.title, url: acc.url });
      else if (tab) {
        tab.opener = null;
        tab.location.href = acc.url;
      } else window.open(acc.url, "_blank", "noopener");
    } catch (e) {
      tab?.close();
      alert(e instanceof Error ? e.message : "Couldn't open this material.");
    } finally {
      setBusyId(null);
    }
  }

  async function acknowledge(m: Material) {
    setBusyId(m.id);
    try {
      await adminPost(`/api/admin/training/${m.id}/acknowledge`, {});
      reload();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Couldn't save your acknowledgment.");
    } finally {
      setBusyId(null);
    }
  }

  async function remove(m: Material) {
    if (!window.confirm(`Delete “${m.title}”? The file and everyone's acknowledgments will be removed.`)) return;
    try {
      await adminDelete(`/api/admin/training/${m.id}`);
      reload();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Couldn't delete.");
    }
  }

  async function togglePublished(m: Material) {
    try {
      await adminPatch(`/api/admin/training/${m.id}`, { is_published: !m.is_published });
      reload();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Couldn't update.");
    }
  }

  const categories = data?.categories ?? {};
  const total = data ? Object.values(data.counts).reduce((a, b) => a + b, 0) : 0;

  return (
    <div>
      {!booted ? (
        <p className="rounded-2xl border border-mist-200 bg-surface p-6 text-sm text-ink-500">Loading…</p>
      ) : (
        <>
      {progress && progress.required_total > 0 && (
        <div className="mb-1 rounded-2xl p-2">
          <div className="mb-2 flex items-center justify-between text-sm">
            <p className="font-semibold" style={{ color: "var(--color-ink-900)" }}>Your required reading</p>
            <span className="text-xs text-ink-500">{progress.required_acknowledged} of {progress.required_total} acknowledged</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-mist-200">
            <div className="h-full rounded-full" style={{ width: `${progress.percent}%`, backgroundColor: progress.percent === 100 ? "#16A34A" : "var(--color-ember-500, #F97316)" }} />
          </div>
          {progress.required_pending > 0 && (
            <button onClick={() => { setView("materials"); setPendingOnly(true); setCategory(""); }} className="mt-2 text-xs font-semibold text-ember-600 hover:underline">
              Show what's left ({progress.required_pending})
            </button>
          )}
        </div>
      )}

      <div className="mb-4 flex items-center gap-2 md:flex-wrap">
        {canManage && (
          <>
            {/* Phones: the two views collapse into one dropdown that shares a row with "Add material". */}
            <select
              value={view}
              onChange={(e) => setView(e.target.value as "materials" | "compliance")}
              aria-label="Choose view"
              className="min-w-0 flex-1 rounded-xl border border-mist-200 bg-surface px-3 py-2.5 text-sm font-semibold text-ink-900 focus:outline-none md:hidden"
            >
              <option value="materials">Materials</option>
              <option value="compliance">Who has acknowledged</option>
            </select>
            {/* Tablets and up: underline tabs, the same look as the Staff Performance tabs. */}
            <div className="hidden min-w-0 flex-1 md:flex">
              <UnderlineTabs
                label="Training views"
                value={view}
                onChange={(k) => setView(k as "materials" | "compliance")}
                tabs={[{ key: "materials", label: "Materials", icon: BookOpen }, { key: "compliance", label: "Who has acknowledged", icon: ClipboardCheck }]}
              />
            </div>
          </>
        )}
        {canManage && (
          <button onClick={() => setEditing("new")} className="flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-sm font-semibold text-white md:ml-auto md:py-2" style={{ backgroundColor: "var(--color-ember-600, #EA580C)" }}>
            <Plus size={14} /> Add material
          </button>
        )}
      </div>

      {error && (
        <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-600">
          <AlertCircle size={16} /> {error}
        </div>
      )}

      {view === "compliance" && canManage ? (
        <div className="md:overflow-x-auto md:rounded-2xl md:border md:border-mist-200 md:bg-surface">
          {!compliance ? (
            <p className="rounded-2xl border border-mist-200 bg-surface p-6 text-sm text-ink-500 md:rounded-none md:border-0">Loading…</p>
          ) : compliance.required_materials === 0 ? (
            <p className="rounded-2xl border border-mist-200 bg-surface p-6 text-sm text-ink-500 md:rounded-none md:border-0">No material is marked “must acknowledge” yet.</p>
          ) : (
            <>
            <ul className="grid gap-3 md:hidden">
              {[...compliance.people].sort((a, b) => a.percent - b.percent).map((p) => (
                <li key={p.user_id} className="rounded-2xl border border-mist-200 bg-surface p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="break-words font-semibold" style={{ color: "var(--color-ink-900)" }}>{p.username}</p>
                      <p className="text-xs text-ink-500">{roleLabel(p.role)}</p>
                    </div>
                    <span className="tabular shrink-0 text-xs font-semibold text-ink-700">{p.acknowledged}/{p.required_total}</span>
                  </div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-mist-200">
                    <div className="h-full rounded-full" style={{ width: `${p.percent}%`, backgroundColor: p.percent === 100 ? "#16A34A" : "var(--color-ember-500, #F97316)" }} />
                  </div>
                  <p className="mt-2 text-xs text-ink-500">
                    <span className="font-medium text-ink-700">Still to do: </span>
                    {p.pending_titles.length ? p.pending_titles.join(", ") : "-"}
                  </p>
                </li>
              ))}
            </ul>
            <table className="hidden w-full min-w-[640px] text-left text-sm md:table">
              <thead className="text-xs text-ink-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Person</th>
                  <th className="px-4 py-3 font-medium">Acknowledged</th>
                  <th className="px-4 py-3 font-medium">Still to do</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-mist-200">
                {[...compliance.people].sort((a, b) => a.percent - b.percent).map((p) => (
                  <tr key={p.user_id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold" style={{ color: "var(--color-ink-900)" }}>{p.username}</p>
                      <p className="text-xs text-ink-500">{roleLabel(p.role)}</p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-24 overflow-hidden rounded-full bg-mist-200">
                          <div className="h-full rounded-full" style={{ width: `${p.percent}%`, backgroundColor: p.percent === 100 ? "#16A34A" : "var(--color-ember-500, #F97316)" }} />
                        </div>
                        <span className="tabular text-xs text-ink-500">{p.acknowledged}/{p.required_total}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-500">{p.pending_titles.length ? p.pending_titles.join(", ") : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </>
          )}
        </div>
      ) : (
        <>
          <div className="mb-4 hidden md:flex">
            <UnderlineTabs
              label="Categories"
              value={category}
              onChange={setCategory}
              tabs={[{ key: "", label: "All", count: total }, ...Object.entries(categories).map(([key, label]) => ({ key, label, count: data?.counts[key] ?? 0 }))]}
            />
          </div>
          <div className="mb-4 grid grid-cols-2 gap-2 md:flex md:flex-wrap md:items-center md:gap-3">
            <div className="relative col-span-2 w-full md:w-72">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-500" />
              <input type="search" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Search materials…" className="w-full rounded-xl border border-mist-200 bg-surface py-2 pl-9 pr-3 text-sm text-ink-700 focus:outline-none" />
            </div>
            {/* Phones: the category chips become a dropdown (the chip row stays on tablets and up). */}
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Filter by category"
              className="col-span-2 w-full min-w-0 rounded-xl border border-mist-200 bg-surface px-3 py-2 text-sm text-ink-700 focus:outline-none md:hidden"
            >
              <option value="">All categories ({total})</option>
              {Object.entries(categories).map(([key, label]) => (
                <option key={key} value={key}>{label} ({data?.counts[key] ?? 0})</option>
              ))}
            </select>
            <label className="col-span-2 flex items-center gap-1.5 py-1 text-sm text-ink-700 md:col-span-1 md:py-0">
              <input type="checkbox" checked={pendingOnly} onChange={(e) => setPendingOnly(e.target.checked)} /> Still to acknowledge
            </label>
          </div>

          {loading && !data ? (
            <p className="text-sm text-ink-500">Loading…</p>
          ) : data && data.items.length === 0 ? (
            <p className="rounded-2xl border border-mist-200 bg-surface p-6 text-sm text-ink-500">
              {search || pendingOnly || category ? "Nothing matches this filter." : canManage ? "No materials yet. Use “Add material” to upload orientation files, rules, exit procedures and videos." : "No training materials have been shared with you yet."}
            </p>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {data?.items.map((m) => (
                <li key={m.id} className="flex flex-col rounded-2xl border border-mist-200 bg-surface p-4">
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 rounded-xl bg-mist-100 p-2 text-ink-700"><KindIcon kind={m.kind} /></span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold" style={{ color: "var(--color-ink-900)" }}>{m.title}</p>
                      <p className="text-xs text-ink-500">
                        {m.category_label}
                        {m.file_name ? ` · ${m.file_name}` : ""}
                        {m.file_size ? ` · ${fmtSize(m.file_size)}` : ""}
                        {m.version > 1 ? ` · v${m.version}` : ""}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      {m.requires_ack && (
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${m.acknowledged ? "bg-green-50 text-green-700" : "bg-amber-50 text-amber-700"}`}>
                          {m.acknowledged ? "Acknowledged" : "Required"}
                        </span>
                      )}
                      {!m.is_published && <span className="rounded-full bg-mist-100 px-2 py-0.5 text-[10px] font-semibold text-ink-500">Draft</span>}
                    </div>
                  </div>
                  {m.description && <p className="mt-2 whitespace-pre-wrap text-sm text-ink-700">{m.description}</p>}
                  {canManage && (
                    <p className="mt-2 text-xs text-ink-500">For: {m.audience_roles.length ? m.audience_roles.map(roleLabel).join(", ") : "everyone"}</p>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {m.kind === "document" ? (
                      <button onClick={() => setPreview(m)} title="Preview" aria-label="Preview" className="rounded-xl border border-mist-200 p-1.5 text-ink-700 hover:bg-mist-50"><Eye size={14} /></button>
                    ) : (
                      <button onClick={() => open(m)} disabled={busyId === m.id} className="flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50" style={{ backgroundColor: "var(--color-navy-950)" }}>
                        {busyId === m.id ? <Loader2 size={13} className="animate-spin" /> : m.kind === "link" ? <ExternalLink size={13} /> : <FileText size={13} />}
                        {m.kind === "video" ? "Watch" : "Open link"}
                      </button>
                    )}
                    {m.kind !== "link" && (
                      <button onClick={() => open(m, true)} disabled={busyId === m.id} title="Download" className="rounded-xl border border-mist-200 p-1.5 text-ink-700 hover:bg-mist-50 disabled:opacity-50"><Download size={14} /></button>
                    )}
                    {m.requires_ack && !m.acknowledged && (
                      <button onClick={() => acknowledge(m)} disabled={busyId === m.id} className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-green-600 px-3 py-2 text-sm font-semibold text-green-700 hover:bg-green-50 disabled:opacity-50 sm:w-auto sm:py-1.5">
                        <CheckCircle2 size={13} /> I have read and understood
                      </button>
                    )}
                    {m.requires_ack && m.acknowledged && <span className="text-xs text-ink-500">Acknowledged {fmtDate(m.acknowledged_at)}</span>}
                    {canManage && (
                      <span className="flex w-full items-center justify-end gap-1 border-t border-mist-100 pt-2 sm:ml-auto sm:w-auto sm:border-0 sm:pt-0">
                        {m.requires_ack && <button onClick={() => setAckFor(m)} title="Who has acknowledged" className="rounded-lg p-1.5 text-ink-500 hover:bg-mist-100"><Users size={14} /></button>}
                        <button onClick={() => setEditing(m)} title="Edit" className="rounded-lg p-1.5 text-ink-500 hover:bg-mist-100"><Pencil size={14} /></button>
                        <button onClick={() => togglePublished(m)} title={m.is_published ? "Unpublish (make a draft)" : "Publish"} className="rounded-lg px-1.5 py-1 text-xs font-semibold text-ink-500 hover:bg-mist-100">{m.is_published ? "Unpublish" : "Publish"}</button>
                        <button onClick={() => remove(m)} title="Delete" className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"><Trash2 size={14} /></button>
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

        </>
      )}

      {editing && <MaterialModal material={editing === "new" ? null : editing} categories={categories} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
      {ackFor && <AckDrawer material={ackFor} onClose={() => setAckFor(null)} />}
      {preview && <TrainingPreview id={preview.id} title={preview.title} fileName={preview.file_name} onClose={() => setPreview(null)} onDownload={() => open(preview, true)} />}
      {player && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setPlayer(null)}>
          <div className="w-full max-w-3xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between text-white">
              <p className="font-semibold">{player.title}</p>
              <button onClick={() => setPlayer(null)} aria-label="Close"><X size={18} /></button>
            </div>
            <video src={player.url} controls autoPlay className="max-h-[75vh] w-full rounded-xl bg-black" />
          </div>
        </div>
      )}
    </div>
  );
}

function MaterialModal({ material, categories, onClose, onSaved }: { material: Material | null; categories: Record<string, string>; onClose: () => void; onSaved: () => void }) {
  // Audience choices: every dashboard role except Admin (built-in and custom), plus Staff, which is always offered here.
  const { roles: roleCatalog } = useRoleCatalog();
  const audienceRoles = [
    ...roleCatalog.filter((r) => r.key !== "admin").map((r) => ({ value: r.key, label: r.label })),
    ...(roleCatalog.some((r) => r.key === "staff") ? [] : [{ value: "staff", label: "Staff (own performance only)" }]),
  ];
  const isNew = material === null;
  const [title, setTitle] = useState(material?.title ?? "");
  const [description, setDescription] = useState(material?.description ?? "");
  const [category, setCategory] = useState(material?.category ?? "orientation");
  const [mode, setMode] = useState<"file" | "link">(material?.kind === "link" ? "link" : "file");
  const [url, setUrl] = useState(material?.external_url ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [roles, setRoles] = useState<string[]>(material?.audience_roles ?? []);
  const [requiresAck, setRequiresAck] = useState(material?.requires_ack ?? false);
  const [published, setPublished] = useState(material?.is_published ?? true);
  const [newVersion, setNewVersion] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const toggleRole = (r: string) => setRoles((prev) => (prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r]));
  const hasFile = !isNew && material?.kind !== "link";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErr(null);
    try {
      if (isNew) {
        if (mode === "file" && !file) throw new Error("Choose a file to upload, or switch to a link.");
        if (mode === "link" && !url.trim()) throw new Error("Paste the link.");
        const fd = new FormData();
        fd.set("title", title);
        fd.set("description", description);
        fd.set("category", category);
        fd.set("audience_roles", JSON.stringify(roles));
        fd.set("requires_ack", String(requiresAck));
        fd.set("is_published", String(published));
        if (mode === "file" && file) fd.set("file", file);
        if (mode === "link") fd.set("external_url", url.trim());
        await adminPostForm("/api/admin/training", fd);
      } else {
        const body: Record<string, unknown> = { title, description, category, audience_roles: roles, requires_ack: requiresAck, is_published: published, new_version: newVersion };
        if (material?.kind === "link") body.external_url = url.trim();
        await adminPatch(`/api/admin/training/${material!.id}`, body);
        if (file) {
          const fd = new FormData();
          fd.set("file", file);
          await adminPostForm(`/api/admin/training/${material!.id}/file`, fd);
        }
      }
      onSaved();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Couldn't save.");
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 p-4" onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="my-6 w-full max-w-lg space-y-3 rounded-2xl bg-surface p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold" style={{ color: "var(--color-ink-900)" }}>{isNew ? "Add training material" : "Edit material"}</h2>
          <button type="button" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>
        <input className={inputCls} placeholder="Title (e.g. Staff handbook, Exit clearance procedure)" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} autoFocus />
        <textarea className={inputCls} placeholder="What is it, and who should read it? (optional)" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={5000} />
        <select className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)}>
          {Object.entries(categories).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>

        {isNew && (
          <div className="flex gap-2 text-sm">
            {(["file", "link"] as const).map((m) => (
              <button type="button" key={m} onClick={() => setMode(m)} className={`rounded-full px-3 py-1 font-medium ${mode === m ? "text-white" : "border border-mist-200 text-ink-700"}`} style={mode === m ? { backgroundColor: "var(--color-navy-950)" } : undefined}>
                {m === "file" ? "Upload a file or video" : "Paste a link"}
              </button>
            ))}
          </div>
        )}
        {(isNew && mode === "file") || hasFile ? (
          <div>
            <input type="file" accept=".pdf,.docx,.pptx,.xlsx,.png,.jpg,.jpeg,.mp4,.webm" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm text-ink-700" />
            <p className="mt-1 text-xs text-ink-500">
              {hasFile ? `Current file: ${material?.file_name}. Choosing a new one replaces it and asks everyone to acknowledge again. ` : ""}
              PDF, Word, PowerPoint, Excel, PNG, JPG (up to 25 MB), MP4 or WebM video (up to 80 MB). For bigger videos, paste a YouTube, Vimeo or Drive link.
            </p>
          </div>
        ) : (
          <input className={inputCls} type="url" placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} />
        )}

        <div>
          <p className="mb-1 text-xs font-semibold text-ink-500">Who is it for? (leave all unticked for everyone)</p>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {audienceRoles.map((r) => (
              <label key={r.value} className="flex items-center gap-1.5 text-sm text-ink-700">
                <input type="checkbox" checked={roles.includes(r.value)} onChange={() => toggleRole(r.value)} /> {r.label}
              </label>
            ))}
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm text-ink-700">
          <input type="checkbox" checked={requiresAck} onChange={(e) => setRequiresAck(e.target.checked)} /> People must confirm “I have read and understood” (rules, regulations, exit procedures…)
        </label>
        <label className="flex items-center gap-2 text-sm text-ink-700">
          <input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} /> Published (visible to the people above and notified)
        </label>
        {!isNew && requiresAck && (
          <label className="flex items-center gap-2 text-sm text-ink-700">
            <input type="checkbox" checked={newVersion} onChange={(e) => setNewVersion(e.target.checked)} /> It changed: ask everyone to acknowledge again
          </label>
        )}
        {err && <p className="text-sm text-red-600">{err}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-xl border border-mist-200 px-4 py-2 text-sm text-ink-700">Cancel</button>
          <button disabled={saving || !title.trim()} className="flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" style={{ backgroundColor: "var(--color-ember-600, #EA580C)" }}>
            {saving && <Loader2 size={14} className="animate-spin" />} {isNew ? "Add" : "Save"}
          </button>
        </div>
      </form>
    </div>
  );
}

function AckDrawer({ material, onClose }: { material: Material; onClose: () => void }) {
  const [rows, setRows] = useState<AckPerson[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    adminGet<AckPerson[]>(`/api/admin/training/${material.id}/acknowledgments`).then(setRows).catch((e) => setErr(e instanceof Error ? e.message : "Couldn't load."));
  }, [material.id]);
  const done = rows?.filter((r) => r.acknowledged).length ?? 0;
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="h-full w-full max-w-md overflow-y-auto bg-surface p-5">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold" style={{ color: "var(--color-ink-900)" }}>{material.title}</h2>
            <p className="text-xs text-ink-500">{rows ? `${done} of ${rows.length} have acknowledged this version` : "Loading…"}</p>
          </div>
          <button onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>
        {err && <p className="text-sm text-red-600">{err}</p>}
        <ul className="divide-y divide-mist-200">
          {[...(rows ?? [])].sort((a, b) => Number(a.acknowledged) - Number(b.acknowledged)).map((r) => (
            <li key={r.user_id} className="flex items-center justify-between py-2 text-sm">
              <span>
                <span className="font-semibold" style={{ color: "var(--color-ink-900)" }}>{r.username}</span>
                <span className="ml-2 text-xs text-ink-500">{roleLabel(r.role)}</span>
              </span>
              {r.acknowledged ? <span className="text-xs text-green-700">✓ {fmtDate(r.acknowledged_at)}</span> : <span className="text-xs font-semibold text-amber-700">Not yet</span>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}