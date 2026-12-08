import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AlertCircle, Trash2, X } from "lucide-react";
import { adminDelete, adminGet, adminPatch } from "../../lib/adminApi";
import { useAdminAuth } from "../../lib/AdminAuthContext";
import { usePageMeta } from "../../lib/usePageMeta";
import StatusBadge from "../../components/admin/StatusBadge";
import Pagination, { type PageMeta } from "../../components/admin/Pagination";

type Contact = {
  id: string;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  created_at: string;
  handled_at?: string | null;
};

function fmtDate(iso: string) {
  return new Date(iso).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" });
}

const SUBJECTS = [
  { value: "", label: "All subjects" },
  { value: "loan-inquiry", label: "Loan Inquiry" },
  { value: "existing-loan", label: "Existing Loan" },
  { value: "complaint", label: "Complaint" },
  { value: "other", label: "Other" },
];

/**
 * Shows a message clamped to 3 lines. If the text actually overflows, a "Read more" link appears
 * that opens the full message in a window (onOpen). Short messages render untouched.
 * Preserves line breaks and wraps long unbroken strings (URLs, emails).
 */
function ExpandableMessage({ text, onOpen }: { text: string; onOpen: () => void }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [overflowing, setOverflowing] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setOverflowing(el.scrollHeight > el.clientHeight + 1);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [text]);

  return (
    <div>
      <p ref={ref} className="line-clamp-3 whitespace-pre-line break-words text-ink-700">
        {text}
      </p>
      {overflowing && (
        <button
          type="button"
          onClick={onOpen}
          aria-haspopup="dialog"
          className="mt-1 text-xs font-semibold text-blue-500 underline-offset-2 hover:text-blue-700 hover:underline"
        >
          Read more
        </button>
      )}
    </div>
  );
}

function HandledButton({
  contact,
  busy,
  onToggle,
}: {
  contact: Contact;
  busy: boolean;
  onToggle: (handled: boolean) => void;
}) {
  return contact.handled_at ? (
    <button
      onClick={() => onToggle(false)}
      disabled={busy}
      title={`Handled ${fmtDate(contact.handled_at)} - click to reopen`}
      className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-semibold text-green-700 disabled:opacity-50"
    >
      ✓ Handled
    </button>
  ) : (
    <button
      onClick={() => onToggle(true)}
      disabled={busy}
      className="rounded-full border border-mist-200 px-2.5 py-1 text-xs font-semibold text-ink-700 hover:bg-mist-50 disabled:opacity-50"
    >
      Mark handled
    </button>
  );
}

function DeleteButton({ name, busy, onClick }: { name: string; busy: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      disabled={busy}
      title="Delete permanently"
      aria-label={`Delete message from ${name}`}
      className="flex h-8 w-8 items-center justify-center rounded-full border border-mist-200 text-ink-700 hover:bg-mist-50 disabled:opacity-50"
    >
      <Trash2 size={13} />
    </button>
  );
}

/** The whole message with all its details, in a window over the page. Closes with the X, Esc, the Close button or a click outside. */
function MessageModal({
  contact,
  busy,
  onClose,
  onToggle,
}: {
  contact: Contact;
  busy: boolean;
  onClose: () => void;
  onToggle: (handled: boolean) => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const row = "grid grid-cols-[5.5rem_1fr] gap-x-3 text-sm";
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Message from ${contact.name}`}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-2xl bg-surface"
      >
        <div className="flex items-start justify-between gap-3 border-b border-mist-200 px-5 py-4">
          <div className="min-w-0">
            <h2 className="break-words text-base font-bold" style={{ color: "var(--color-ink-900)" }}>{contact.name}</h2>
            <p className="mt-0.5 text-xs text-ink-500">{fmtDate(contact.created_at)}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <StatusBadge status={contact.subject} />
            <button onClick={onClose} aria-label="Close" className="flex h-8 w-8 items-center justify-center rounded-full text-ink-500 hover:bg-mist-100">
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4">
          <div className="space-y-1.5">
            <div className={row}>
              <span className="text-ink-500">Email</span>
              <a href={`mailto:${contact.email}`} className="break-all text-blue-500 hover:underline">{contact.email}</a>
            </div>
            <div className={row}>
              <span className="text-ink-500">Phone</span>
              <span className="text-ink-700">{contact.phone}</span>
            </div>
            <div className={row}>
              <span className="text-ink-500">Status</span>
              <span className="text-ink-700">{contact.handled_at ? `Handled ${fmtDate(contact.handled_at)}` : "Not handled yet"}</span>
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-semibold text-ink-500">Message</p>
            <p className="whitespace-pre-line break-words rounded-xl bg-mist-50 p-3 text-sm text-ink-700">{contact.message}</p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-mist-200 px-5 py-3">
          <HandledButton contact={contact} busy={busy} onToggle={onToggle} />
          <button onClick={onClose} className="rounded-xl border border-mist-200 px-4 py-1.5 text-sm text-ink-700 hover:bg-mist-50">Close</button>
        </div>
      </div>
    </div>
  );
}

export default function AdminContacts() {
  usePageMeta("Contact Messages");
  const { can } = useAdminAuth();
  const isAdmin = can("contacts.delete"); // administrators, or a custom role given "Delete contact messages"
  const [items, setItems] = useState<Contact[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [page, setPage] = useState(1);
  const [subject, setSubject] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null); // the message shown in the window
  const openContact = openId ? items.find((c) => c.id === openId) ?? null : null; // looked up live, so Mark handled updates it

  async function setHandled(id: string, handled: boolean) {
    setBusyId(id);
    try {
      const updated = await adminPatch<Contact>(`/api/admin/contacts/${id}/handled`, { handled });
      setItems((prev) => prev.map((c) => (c.id === id ? { ...c, handled_at: updated.handled_at ?? null } : c)));
    } catch (err) {
      alert(err instanceof Error ? err.message : "Couldn't update the message.");
    } finally {
      setBusyId(null);
    }
  }

  async function onDelete(c: Contact) {
    if (!confirm(`Permanently delete the message from ${c.name} (${c.email})? Its "reply" task is removed too. This can't be undone.`)) return;
    setBusyId(c.id);
    try {
      await adminDelete(`/api/admin/contacts/${c.id}`);
      setItems((prev) => prev.filter((i) => i.id !== c.id));
      setOpenId((cur) => (cur === c.id ? null : cur));
      setMeta((prev) => (prev ? { ...prev, total: Math.max(0, prev.total - 1) } : prev));
    } catch (err) {
      alert(err instanceof Error ? err.message : "Couldn't delete the message.");
    } finally {
      setBusyId(null);
    }
  }

  const qs = new URLSearchParams({ page: String(page), page_size: "10" });
  if (subject) qs.set("subject", subject);
  const requestKey = qs.toString();
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    let cancelled = false;
    adminGet<{ items: Contact[]; meta: PageMeta }>(`/api/admin/contacts?${requestKey}`)
      .then((data) => {
        if (cancelled) return;
        setItems(data.items);
        setMeta(data.meta);
        setError(null);
        setLoadedKey(requestKey);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err.message ?? "Couldn't load contact messages.");
        setLoadedKey(requestKey);
      });
    return () => {
      cancelled = true;
    };
  }, [requestKey]);

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <select
          value={subject}
          onChange={(e) => {
            setSubject(e.target.value);
            setPage(1);
          }}
          className="w-full rounded-xl border border-mist-200 bg-surface px-4 py-2 text-sm text-ink-700 focus:outline-none sm:w-auto"
        >
          {SUBJECTS.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
      </div>

      {error && (
        <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-600">
          <AlertCircle size={16} />
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-mist-200 bg-surface">
        {loading ? (
          <p className="p-6 text-sm text-ink-500">Loading…</p>
        ) : items.length === 0 ? (
          <p className="p-6 text-sm text-ink-500">No contact messages match this filter.</p>
        ) : (
          <>
            {/* Desktop / tablet: table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="text-xs text-ink-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Name</th>
                    <th className="px-4 py-3 font-medium">Contact</th>
                    <th className="px-4 py-3 font-medium">Subject</th>
                    <th className="px-4 py-3 font-medium">Message</th>
                    <th className="px-4 py-3 font-medium">Date</th>
                    <th className="px-4 py-3 font-medium">Handled</th>
                    {isAdmin && <th className="relative px-4 py-3 font-medium"><span className="sr-only">Delete</span></th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-mist-200">
                  {items.map((c) => (
                    <tr key={c.id} className="align-top">
                      <td className="px-4 py-3 font-semibold" style={{ color: "var(--color-ink-900)" }}>{c.name}</td>
                      <td className="px-4 py-3 text-ink-500">
                        <span className="break-all">{c.email}</span>
                        <br />
                        {c.phone}
                      </td>
                      <td className="px-4 py-3"><StatusBadge status={c.subject} /></td>
                      <td className="w-[28rem] max-w-md px-4 py-3">
                        <ExpandableMessage text={c.message} onOpen={() => setOpenId(c.id)} />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-ink-500">{fmtDate(c.created_at)}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <HandledButton
                          contact={c}
                          busy={busyId === c.id}
                          onToggle={(handled) => setHandled(c.id, handled)}
                        />
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-3">
                          <DeleteButton name={c.name} busy={busyId === c.id} onClick={() => onDelete(c)} />
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile: stacked cards */}
            <ul className="divide-y divide-mist-200 md:hidden">
              {items.map((c) => (
                <li key={c.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="break-words font-semibold" style={{ color: "var(--color-ink-900)" }}>
                        {c.name}
                      </p>
                      <p className="mt-0.5 text-xs text-ink-500">{fmtDate(c.created_at)}</p>
                    </div>
                    <StatusBadge status={c.subject} />
                  </div>

                  <ExpandableMessage text={c.message} onOpen={() => setOpenId(c.id)} />

                  <div className="text-xs text-ink-500">
                    <p className="break-all">{c.email}</p>
                    <p>{c.phone}</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <HandledButton
                      contact={c}
                      busy={busyId === c.id}
                      onToggle={(handled) => setHandled(c.id, handled)}
                    />
                    {isAdmin && <DeleteButton name={c.name} busy={busyId === c.id} onClick={() => onDelete(c)} />}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      {meta && <Pagination meta={meta} onPageChange={setPage} />}

      {openContact && (
        <MessageModal
          contact={openContact}
          busy={busyId === openContact.id}
          onClose={() => setOpenId(null)}
          onToggle={(handled) => setHandled(openContact.id, handled)}
        />
      )}
    </div>
  );
}