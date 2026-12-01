import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Send, Trash2, X } from "lucide-react";
import { adminDelete, adminGet, adminPost, getCurrentAdminId } from "../../lib/adminApi";
import { useAdminAuth } from "../../lib/AdminAuthContext";

export type LoanNote = {
  id: string;
  loan_application_id: string;
  body: string;
  author_id: string | null;
  author_name: string;
  author_role: string | null;
  created_at: string;
};

const MAX_LEN = 2000;

function fmtWhen(iso: string) {
  return new Date(iso).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" });
}
function roleLabel(role: string | null) {
  return role ? role.replace(/_/g, " ") : "";
}

/**
 * Internal notes for one loan application: a dated log, newest first, so an admin, branch office admin
 * or agent can record progress while working it (call attempts, missing documents, next steps).
 * Never shown to the applicant.
 */
export default function LoanNotesModal({
  applicationId,
  applicantName,
  onClose,
}: {
  applicationId: string;
  applicantName: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const { role } = useAdminAuth();
  const myId = getCurrentAdminId();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);

  const notesKey = ["admin-loan-notes", applicationId] as const;
  const notesQuery = useQuery({
    queryKey: notesKey,
    queryFn: () => adminGet<LoanNote[]>(`/api/admin/loan-applications/${applicationId}/notes`),
  });

  // Keeps the table's note count + preview in step with what was just added/removed here.
  const refreshList = () => queryClient.invalidateQueries({ queryKey: ["admin-loan-applications"] });

  const addNote = useMutation({
    mutationFn: (body: string) =>
      adminPost<LoanNote>(`/api/admin/loan-applications/${applicationId}/notes`, { body }),
    onSuccess: () => {
      setDraft("");
      setError(null);
      queryClient.invalidateQueries({ queryKey: notesKey });
      refreshList();
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Couldn't save the note."),
  });

  const removeNote = useMutation({
    mutationFn: (noteId: string) =>
      adminDelete<null>(`/api/admin/loan-applications/${applicationId}/notes/${noteId}`),
    onSuccess: () => {
      setError(null);
      queryClient.invalidateQueries({ queryKey: notesKey });
      refreshList();
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Couldn't delete the note."),
  });

  function submit() {
    const body = draft.trim();
    if (!body || addNote.isPending) return;
    addNote.mutate(body);
  }

  const notes = notesQuery.data ?? [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-2xl bg-white shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-mist-200 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-ink-900">Notes</h2>
            <p className="text-xs text-ink-500">{applicantName} · internal only, the applicant never sees these</p>
          </div>
          <button onClick={onClose} aria-label="Close notes" className="rounded-lg p-1.5 text-ink-500 hover:bg-mist-100">
            <X size={16} />
          </button>
        </div>

        <div className="border-b border-mist-200 px-5 py-4">
          <textarea
            autoFocus
            value={draft}
            maxLength={MAX_LEN}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") submit();
            }}
            rows={3}
            placeholder="e.g. Called twice, no answer. Will retry after 5pm. Still need payslip."
            className="w-full resize-none rounded-lg border border-mist-200 px-3 py-2 text-sm text-ink-700 focus:outline-none"
          />
          <div className="mt-2 flex items-center justify-between gap-3">
            <span className="text-[11px] text-ink-400">
              {draft.length}/{MAX_LEN} · Ctrl+Enter to save
            </span>
            <button
              onClick={submit}
              disabled={!draft.trim() || addNote.isPending}
              className="flex items-center gap-1.5 rounded-xl bg-ink-900 px-3.5 py-2 text-sm text-white hover:bg-ink-800 disabled:opacity-50"
            >
              {addNote.isPending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
              Add note
            </button>
          </div>
          {error && <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {notesQuery.isPending ? (
            <p className="text-sm text-ink-500">Loading notes…</p>
          ) : notesQuery.error ? (
            <p className="text-sm text-rose-700">
              {(notesQuery.error as Error).message || "Couldn't load notes."}
            </p>
          ) : notes.length === 0 ? (
            <p className="text-sm text-ink-500">No notes yet. Add the first one above.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {notes.map((n) => {
                const canDelete = role === "admin" || (myId !== null && n.author_id === myId);
                return (
                  <li key={n.id} className="rounded-xl border border-mist-200 px-3.5 py-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs text-ink-500">
                        <span className="font-semibold text-ink-700">{n.author_name}</span>
                        {n.author_role && <span> · {roleLabel(n.author_role)}</span>}
                        <span> · {fmtWhen(n.created_at)}</span>
                      </p>
                      {canDelete && (
                        <button
                          onClick={() => {
                            if (window.confirm("Delete this note?")) removeNote.mutate(n.id);
                          }}
                          disabled={removeNote.isPending}
                          title="Delete note"
                          aria-label="Delete note"
                          className="rounded-lg p-1 text-ink-400 hover:bg-mist-100 hover:text-rose-600 disabled:opacity-50"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                    <p className="mt-1 whitespace-pre-wrap break-words text-sm text-ink-700">{n.body}</p>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
