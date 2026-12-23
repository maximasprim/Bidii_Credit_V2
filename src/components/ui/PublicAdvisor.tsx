import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2, MessageCircle, RotateCcw, Send, Sparkles, X } from "lucide-react";
import MarkdownText from "../../lib/miniMarkdown";
import { publicAdvisorSend, publicAdvisorStatus, type PublicLink, type PublicTurn } from "../../lib/publicAdvisorApi";

type Msg = PublicTurn & { links?: PublicLink[] };
const STORE = "bidii-public-advisor";
const TEASED = "bidii-public-advisor-teased";
/** The word shown on the launcher button (desktop and tablet). */
const LAUNCHER_LABEL = "Assistant";
const ink = { color: "var(--color-ink-900)" } as const;
const SUGGESTIONS = ["What loans do you offer?", "What do I need to apply?", "Where is my nearest branch?", "Naweza kupata mkopo wa biashara?"];

function load(): Msg[] {
  try {
    const raw = sessionStorage.getItem(STORE);
    const v = raw ? (JSON.parse(raw) as Msg[]) : [];
    return Array.isArray(v) ? v.slice(-30) : [];
  } catch {
    return [];
  }
}

export default function PublicAdvisor() {
  const [enabled, setEnabled] = useState(false);
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>(load);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [teaser, setTeaser] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const lastSent = useRef("");

  useEffect(() => {
    let live = true;
    publicAdvisorStatus().then((s) => live && setEnabled(!!s.enabled)).catch(() => live && setEnabled(false));
    return () => { live = false; };
  }, []);

  // A friendly nudge a few seconds after the page loads, once per visit; closing it or opening the chat ends it.
  useEffect(() => {
    if (!enabled || open) return;
    let seen = false;
    try { seen = sessionStorage.getItem(TEASED) === "1"; } catch { /* ignore */ }
    if (seen) return;
    const show = window.setTimeout(() => setTeaser(true), 5000);
    return () => window.clearTimeout(show);
  }, [enabled, open]);

  const dismissTeaser = () => {
    setTeaser(false);
    try { sessionStorage.setItem(TEASED, "1"); } catch { /* ignore */ }
  };

  useEffect(() => {
    try { sessionStorage.setItem(STORE, JSON.stringify(msgs.slice(-30))); } catch { /* private mode: the chat just isn't kept */ }
  }, [msgs]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [msgs, busy, open]);

  const send = useCallback(async (value: string) => {
    const q = value.trim();
    if (!q || busy) return;
    lastSent.current = q;
    const history = msgs.slice(-8).map(({ role, content }) => ({ role, content: content.slice(0, 800) }));
    setError(null); setText(""); setBusy(true);
    setMsgs((m) => [...m, { role: "user", content: q }]);
    try {
      const r = await publicAdvisorSend(q, history);
      setMsgs((m) => [...m, { role: "assistant", content: r.reply, links: r.links }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }, [busy, msgs]);

  if (!enabled) return null;

  return (
    <>
      <style>{`
        @keyframes pa-pop{from{opacity:0;transform:translateY(12px) scale(.97)}to{opacity:1;transform:none}}
        @keyframes pa-dot{0%,80%,100%{opacity:.25;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}
        @keyframes pa-ring{0%{transform:scale(1);opacity:.55}100%{transform:scale(1.7);opacity:0}}
        @keyframes pa-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
        @keyframes pa-tease{from{opacity:0;transform:translateY(8px) scale(.96)}to{opacity:1;transform:none}}
        @keyframes pa-shine{0%{transform:translateX(-120%) skewX(-20deg)}60%,100%{transform:translateX(220%) skewX(-20deg)}}
        .pa-panel{animation:pa-pop .22s ease both}.pa-dot{animation:pa-dot 1.2s infinite}
        .pa-ring{animation:pa-ring 2.4s ease-out infinite}.pa-bob{animation:pa-bob 3.2s ease-in-out infinite}
        .pa-tease{animation:pa-tease .35s ease both}.pa-shine{animation:pa-shine 4.5s ease-in-out 1.5s infinite}
        @media (prefers-reduced-motion:reduce){.pa-panel,.pa-dot,.pa-ring,.pa-bob,.pa-tease,.pa-shine{animation:none}}
      `}</style>

      {!open && (
        <div className="fixed bottom-24 right-3 z-40 flex flex-col items-end gap-2 lg:bottom-5 lg:right-5">
          {teaser && (
            <div className="pa-tease relative max-w-[210px] rounded-xl rounded-br-sm border border-mist-200 bg-surface p-3 pr-7 shadow-lg">
              <button type="button" onClick={dismissTeaser} aria-label="Dismiss" className="absolute right-1 top-1 rounded-full p-1 text-ink-500 hover:bg-mist-100"><X size={12} /></button>
              <button type="button" onClick={() => { dismissTeaser(); setOpen(true); }} className="block text-left">
                <span className="block text-[13px] font-bold" style={ink}>Habari! 👋 Need a loan?</span>
                <span className="mt-0.5 block text-[11px] leading-snug text-ink-500">Ask me what you qualify for, what to bring, or where to find us.</span>
              </button>
            </div>
          )}
          {/* Phones: just the round icon. From the sm breakpoint up the short label shows beside it. */}
          <button type="button" onClick={() => { dismissTeaser(); setOpen(true); }} aria-label={`Chat with the Bidii ${LAUNCHER_LABEL.toLowerCase()}`}
            className="pa-bob group relative flex items-center gap-2 overflow-hidden rounded-full p-1 text-white shadow-lg ring-1 ring-white/70 transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ember-500 sm:py-1 sm:pl-1 sm:pr-3.5"
            style={{ background: "linear-gradient(135deg,var(--color-ember-500),var(--color-ember-600))", boxShadow: "0 8px 20px -8px rgba(234,88,12,.6)" }}>
            <span aria-hidden="true" className="pa-ring pointer-events-none absolute inset-0 rounded-full" style={{ boxShadow: "0 0 0 2px var(--color-ember-500)" }} />
            <span aria-hidden="true" className="pa-shine pointer-events-none absolute inset-y-0 left-0 w-1/3" style={{ background: "linear-gradient(90deg,transparent,rgba(255,255,255,.28),transparent)" }} />
            <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white sm:h-8 sm:w-8" style={{ color: "var(--color-ember-600)" }}>
              <MessageCircle size={18} fill="currentColor" />
              <Sparkles size={9} className="absolute right-0 top-0" style={{ color: "var(--color-navy-800)" }} />
              <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-green-500" />
            </span>
            <span className="relative hidden pr-0.5 text-[13px] font-bold sm:block">{LAUNCHER_LABEL}</span>
          </button>
        </div>
      )}

      {open && (
        <section role="dialog" aria-label="Bidii assistant"
          className="pa-panel fixed inset-0 z-50 flex flex-col overflow-hidden border border-mist-200 bg-surface shadow-2xl sm:inset-auto sm:bottom-6 sm:right-6 sm:h-[580px] sm:max-h-[calc(100vh-3rem)] sm:w-[390px] sm:rounded-3xl">
          <header className="flex shrink-0 items-center gap-3 px-4 py-3 text-white" style={{ backgroundColor: "var(--color-navy-800)" }}>
            <span className="flex h-9 w-9 items-center justify-center rounded-full" style={{ backgroundColor: "var(--color-ember-500)" }}><MessageCircle size={18} /></span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">Bidii Credit Assistant</p>
              <p className="text-[11px] opacity-75">Questions about our loans, branches and careers</p>
            </div>
            {msgs.length > 0 && (
              <button type="button" onClick={() => { setMsgs([]); setError(null); }} aria-label="Start over" title="Start over" className="rounded-lg p-1.5 hover:bg-white/10"><RotateCcw size={17} /></button>
            )}
            <button type="button" onClick={() => setOpen(false)} aria-label="Close the assistant" className="rounded-lg p-1.5 hover:bg-white/10"><X size={19} /></button>
          </header>

          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
            {msgs.length === 0 && (
              <div className="space-y-3">
                <p className="text-sm" style={ink}>Hello! I'm the Bidii Credit assistant. Ask me about our loans, what you need to apply, our branches or jobs. Karibu, unaweza pia kuuliza kwa Kiswahili.</p>
                <div className="flex flex-wrap gap-2">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} type="button" onClick={() => send(s)} className="rounded-full border border-mist-200 bg-mist-50 px-3 py-1.5 text-xs font-medium text-ink-700 hover:bg-mist-100">{s}</button>
                  ))}
                </div>
              </div>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
                <div className="max-w-[88%] space-y-2">
                  <div className={`rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${m.role === "user" ? "text-white" : "border border-mist-200 bg-mist-50"}`}
                    style={m.role === "user" ? { backgroundColor: "var(--color-navy-800)" } : ink}>
                    {m.role === "user" ? m.content : <MarkdownText text={m.content} />}
                  </div>
                  {m.links && m.links.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {m.links.map((l) => (
                        <Link key={l.to} to={l.to} onClick={() => setOpen(false)} className="rounded-full px-3 py-1.5 text-xs font-semibold text-white" style={{ backgroundColor: "var(--color-ember-500)" }}>{l.label}</Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {busy && (
              <div className="flex justify-start" aria-label="Typing">
                <div className="flex gap-1 rounded-2xl border border-mist-200 bg-mist-50 px-4 py-3">
                  {[0, 1, 2].map((i) => <span key={i} className="pa-dot h-1.5 w-1.5 rounded-full bg-ink-500" style={{ animationDelay: `${i * 0.15}s` }} />)}
                </div>
              </div>
            )}
            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800" role="alert">
                {error}{" "}
                <button type="button" className="font-semibold underline" onClick={() => { setMsgs((m) => m.slice(0, -1)); void send(lastSent.current); }}>Try again</button>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form className="shrink-0 border-t border-mist-200 p-3" onSubmit={(e) => { e.preventDefault(); void send(text); }}>
            <div className="flex items-end gap-2">
              <textarea value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={500} placeholder="Type your question…" aria-label="Your question"
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(text); } }}
                className="max-h-28 min-h-[40px] flex-1 resize-none rounded-xl border border-mist-200 bg-surface px-3 py-2 text-sm outline-none focus:border-navy-700" />
              <button type="submit" disabled={busy || !text.trim()} aria-label="Send" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white disabled:opacity-40" style={{ backgroundColor: "var(--color-ember-500)" }}>
                {busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
              </button>
            </div>
            <p className="mt-2 text-center text-[10px] text-ink-500">AI assistant. It can't approve loans. Never share PINs or passwords. Call 0709 840 000 for help.</p>
          </form>
        </section>
      )}
    </>
  );
}