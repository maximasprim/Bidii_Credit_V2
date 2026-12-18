import { useEffect, useId, useRef, useState, type ReactNode } from "react";

/**
 * In-page confirm / prompt dialog. Replaces window.confirm / window.prompt, which browsers can block
 * (the click then silently does nothing). Optional text input with a minimum length.
 */
export default function ConfirmDialog({
  title, children, confirmLabel, danger = false, busy = false,
  input, onConfirm, onCancel,
}: {
  title: string;
  children?: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  /** Show a text box. `minLength` 0 means it may be left empty. */
  input?: { label: string; minLength: number; initial?: string; placeholder?: string };
  onConfirm: (value: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(input?.initial ?? "");
  const boxRef = useRef<HTMLInputElement>(null);
  const okRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const trimmed = value.trim();
  const valid = !input || trimmed.length >= input.minLength;

  useEffect(() => {
    (boxRef.current ?? okRef.current)?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onCancel(); };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [busy, onCancel]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/40 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onCancel(); }}>
      <style>{`@keyframes cd-reveal { from { opacity: 0; transform: translateY(-6px) scale(.98); } to { opacity: 1; transform: none; } } .cd-reveal { animation: cd-reveal .2s ease-out both; }`}</style>
      <form
        role="dialog" aria-modal="true" aria-labelledby={titleId}
        className="cd-reveal w-full max-w-md rounded-2xl border border-mist-200 bg-surface p-5 shadow-xl"
        onSubmit={(e) => { e.preventDefault(); if (valid && !busy) onConfirm(trimmed); }}
      >
        <h2 id={titleId} className="font-display text-base font-bold" style={{ color: "var(--color-ink-900)" }}>{title}</h2>
        {children && <div className="mt-2 space-y-2 text-sm text-ink-700">{children}</div>}
        {input && (
          <label className="mt-3 block text-xs font-semibold text-ink-700">
            {input.label}
            <input
              ref={boxRef} type="text" value={value} onChange={(e) => setValue(e.target.value)} placeholder={input.placeholder}
              className="mt-1 w-full rounded-lg border border-mist-200 bg-surface px-3 py-2 text-sm font-normal text-ink-900 focus-visible:outline-2 focus-visible:outline-ember-500"
            />
            {input.minLength > 0 && trimmed.length < input.minLength && (
              <span className="mt-1 block font-normal text-ink-500">At least {input.minLength} characters ({trimmed.length} so far).</span>
            )}
          </label>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" disabled={busy} onClick={onCancel} className="rounded-full border border-mist-200 bg-surface px-4 py-2 text-sm font-semibold text-ink-700 hover:bg-mist-50 disabled:opacity-50">Cancel</button>
          <button
            ref={okRef} type="submit" disabled={!valid || busy}
            className={`rounded-full px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 ${danger ? "bg-red-600 hover:bg-red-700" : "bg-navy-800 hover:bg-navy-700"}`}
          >{busy ? "Working…" : confirmLabel}</button>
        </div>
      </form>
    </div>
  );
}