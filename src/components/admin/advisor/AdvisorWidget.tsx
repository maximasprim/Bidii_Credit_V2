import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, ArrowLeft, Brain, History, Loader2, MessageSquarePlus, Send, Sparkles, Trash2, X } from "lucide-react";
import {
  advisorChat, advisorChats, advisorDeleteChat, advisorForget, advisorForgetAll, advisorNotes, advisorSend, advisorStatus,
  type AdvisorChatSummary, type AdvisorLink, type AdvisorMessage, type AdvisorNote,
} from "../../../lib/advisorApi";

const ink = { color: "var(--color-ink-900)" } as const;
const SUGGESTIONS = [
  "Where do I find my loan applications?",
  "How am I doing this year?",
  "What needs my attention today?",
  "Summarise my tasks",
];

/** Bold and bullet lists only, built as React nodes, so nothing the model writes is ever inserted as HTML. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? <strong key={i}>{part.slice(2, -2)}</strong> : <span key={i}>{part}</span>,
  );
}

function Rich({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length) {
      blocks.push(<ul key={`l${blocks.length}`} className="my-1 list-disc space-y-0.5 pl-5">{list.map((t, i) => <li key={i}>{inline(t)}</li>)}</ul>);
      list = [];
    }
  };
  for (const raw of text.split("\n")) {
    const line = raw.trimEnd();
    const m = /^\s*(?:[-*•]|\d+[.)])\s+(.*)$/.exec(line);
    if (m) list.push(m[1]);
    else {
      flush();
      if (line.trim()) blocks.push(<p key={`p${blocks.length}`} className="my-1">{inline(line.replace(/^#{1,4}\s+/, ""))}</p>);
    }
  }
  flush();
  return <>{blocks}</>;
}

type View = "chat" | "history" | "notes";
const msg = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");

export default function AdvisorWidget() {
  const [enabled, setEnabled] = useState(false);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("chat");
  const [messages, setMessages] = useState<AdvisorMessage[]>([]);
  const [convId, setConvId] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chats, setChats] = useState<AdvisorChatSummary[]>([]);
  const [notes, setNotes] = useState<AdvisorNote[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const navigate = useNavigate();
  const endRef = useRef<HTMLDivElement>(null);
  const lastSent = useRef("");

  useEffect(() => {
    let live = true;
    advisorStatus().then((s) => live && setEnabled(!!s.enabled)).catch(() => live && setEnabled(false));
    return () => { live = false; };
  }, []);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages, busy, open, view]);

  // Phones show the panel full-screen, so it closes when the person is taken to a page; on larger screens it stays beside the page.
  const goTo = useCallback((to: string) => {
    navigate(to);
    if (window.innerWidth < 640) setOpen(false);
  }, [navigate]);

  const send = useCallback(async (value: string) => {
    const q = value.trim();
    if (!q || busy) return;
    lastSent.current = q;
    setError(null);
    setText("");
    setMessages((m) => [...m, { id: `u${Date.now()}`, role: "user", content: q, created_at: null }]);
    setBusy(true);
    try {
      const r = await advisorSend(q, convId);
      setConvId(r.conversation_id);
      setMessages((m) => [...m, { id: `a${Date.now()}`, role: "assistant", content: r.reply, links: r.links, created_at: null }]);
      if (r.go && r.links.length === 1) goTo(r.links[0].to);
    } catch (e) {
      setError(msg(e));
    } finally {
      setBusy(false);
    }
  }, [busy, convId, goTo]);

  const newChat = () => { setMessages([]); setConvId(null); setError(null); setView("chat"); };

  const showHistory = async () => {
    setView("history"); setLoadingList(true);
    try { setChats((await advisorChats()).items); } catch (e) { setError(msg(e)); } finally { setLoadingList(false); }
  };
  const showNotes = async () => {
    setView("notes"); setLoadingList(true);
    try { setNotes((await advisorNotes()).items); } catch (e) { setError(msg(e)); } finally { setLoadingList(false); }
  };
  const openChat = async (id: string) => {
    setLoadingList(true);
    try {
      const c = await advisorChat(id);
      setMessages(c.messages); setConvId(c.id); setError(null); setView("chat");
    } catch (e) { setError(msg(e)); } finally { setLoadingList(false); }
  };
  const removeChat = async (id: string) => {
    try { await advisorDeleteChat(id); setChats((c) => c.filter((x) => x.id !== id)); if (id === convId) newChat(); } catch (e) { setError(msg(e)); }
  };
  const removeNote = async (id: string) => {
    try { await advisorForget(id); setNotes((n) => n.filter((x) => x.id !== id)); } catch (e) { setError(msg(e)); }
  };
  const clearNotes = async () => {
    try { await advisorForgetAll(); setNotes([]); } catch (e) { setError(msg(e)); }
  };

  if (!enabled) return null;

  const title = view === "history" ? "Past chats" : view === "notes" ? "What I remember" : "Bidii Staff Advisor";

  return (
    <>
      <style>{`
        @keyframes av-pop{from{opacity:0;transform:translateY(12px) scale(.97)}to{opacity:1;transform:none}}
        @keyframes av-dot{0%,80%,100%{opacity:.25;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}
        @keyframes av-ring{0%{transform:scale(1);opacity:.6}100%{transform:scale(1.8);opacity:0}}
        @keyframes av-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
        @keyframes av-shine{0%{transform:translateX(-130%) skewX(-20deg)}60%,100%{transform:translateX(230%) skewX(-20deg)}}
        @keyframes av-blink{0%,100%{transform:scale(1)}50%{transform:scale(1.35)}}
        .av-panel{animation:av-pop .22s ease both}.av-dot{animation:av-dot 1.2s infinite}
        .av-fab{animation:av-bob 3.2s ease-in-out infinite}
        .av-ring{animation:av-ring 2.2s ease-out infinite}.av-ring2{animation-delay:1.1s}
        .av-shine{animation:av-shine 4.5s ease-in-out 1s infinite}.av-badge{animation:av-blink 1.6s ease-in-out infinite}
        @media (prefers-reduced-motion:reduce){.av-panel,.av-fab,.av-dot,.av-ring,.av-shine,.av-badge{animation:none}}
      `}</style>

      {!open && (
        <button type="button" onClick={() => setOpen(true)} aria-label="Open the Bidii Advisor"
          className="av-fab fixed bottom-4 right-4 z-40 flex h-11 w-11 items-center justify-center rounded-full text-white shadow-lg transition-transform hover:scale-105"
          style={{ background: "linear-gradient(135deg,var(--color-navy-800),var(--color-navy-700))" }}>
          <span aria-hidden="true" className="av-ring pointer-events-none absolute inset-0 rounded-full" style={{ boxShadow: "0 0 0 2px var(--color-navy-700)" }} />
          <span aria-hidden="true" className="av-ring av-ring2 pointer-events-none absolute inset-0 rounded-full" style={{ boxShadow: "0 0 0 2px var(--color-ember-500)" }} />
          <span aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-full"><span className="av-shine absolute inset-y-0 left-0 w-1/3" style={{ background: "linear-gradient(90deg,transparent,rgba(255,255,255,.3),transparent)" }} /></span>
          <Sparkles size={19} className="relative" />
          <span className="av-badge absolute right-0 top-0 h-2.5 w-2.5 rounded-full border-2 border-white" style={{ background: "var(--color-ember-500)" }} />
        </button>
      )}

      {open && (
        <section role="dialog" aria-label="Bidii Advisor"
          className="av-panel fixed inset-0 z-50 flex flex-col overflow-hidden border border-mist-200 bg-surface shadow-2xl sm:inset-auto sm:bottom-5 sm:right-5 sm:h-[600px] sm:max-h-[calc(100vh-2.5rem)] sm:w-[400px] sm:rounded-3xl">
          <header className="flex shrink-0 items-center gap-2 px-4 py-3 text-white" style={{ background: "linear-gradient(135deg,var(--color-navy-800),var(--color-navy-700))" }}>
            {view !== "chat" ? (
              <button type="button" onClick={() => setView("chat")} aria-label="Back to chat" className="rounded-lg p-1.5 hover:bg-white/10"><ArrowLeft size={18} /></button>
            ) : (
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15"><Sparkles size={16} /></span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{title}</p>
              {view === "chat" && <p className="truncate text-[11px] opacity-75">Sees only what your role allows</p>}
            </div>
            {view === "chat" && (
              <>
                <button type="button" onClick={newChat} aria-label="New chat" title="New chat" className="rounded-lg p-1.5 hover:bg-white/10"><MessageSquarePlus size={18} /></button>
                <button type="button" onClick={showHistory} aria-label="Past chats" title="Past chats" className="rounded-lg p-1.5 hover:bg-white/10"><History size={18} /></button>
                <button type="button" onClick={showNotes} aria-label="What the advisor remembers" title="What I remember" className="rounded-lg p-1.5 hover:bg-white/10"><Brain size={18} /></button>
              </>
            )}
            <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="rounded-lg p-1.5 hover:bg-white/10"><X size={18} /></button>
          </header>

          {view === "chat" && (
            <>
              <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
                {messages.length === 0 && (
                  <div className="space-y-3">
                    <p className="text-sm" style={ink}>Hi, I'm your Bidii Advisor. Ask me where to find something, how to do it, or what the figures you can see are telling you.</p>
                    <div className="flex flex-wrap gap-2">
                      {SUGGESTIONS.map((s) => (
                        <button key={s} type="button" onClick={() => send(s)} className="rounded-full border border-mist-200 bg-mist-50 px-3 py-1.5 text-xs font-medium text-ink-700 hover:bg-mist-100">{s}</button>
                      ))}
                    </div>
                  </div>
                )}
                {messages.map((m) => (
                  <div key={m.id} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
                    <div className={`max-w-[88%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${m.role === "user" ? "text-white" : "border border-mist-200 bg-mist-50"}`}
                      style={m.role === "user" ? { background: "var(--color-navy-800)" } : ink}>
                      {m.role === "user" ? m.content : <Rich text={m.content} />}
                      {m.role === "assistant" && m.links && m.links.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {m.links.map((l: AdvisorLink) => (
                            <button key={l.to} type="button" onClick={() => goTo(l.to)}
                              className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold text-white" style={{ background: "var(--color-navy-800)" }}>
                              {l.label}<ArrowRight size={12} />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {busy && (
                  <div className="flex justify-start" aria-label="The advisor is thinking">
                    <div className="flex gap-1 rounded-2xl border border-mist-200 bg-mist-50 px-4 py-3">
                      {[0, 1, 2].map((i) => <span key={i} className="av-dot h-1.5 w-1.5 rounded-full bg-ink-500" style={{ animationDelay: `${i * 0.15}s` }} />)}
                    </div>
                  </div>
                )}
                {error && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800" role="alert">
                    {error}{" "}
                    <button type="button" className="font-semibold underline" onClick={() => { setMessages((m) => m.slice(0, -1)); void send(lastSent.current); }}>Try again</button>
                  </div>
                )}
                <div ref={endRef} />
              </div>
              <form className="shrink-0 border-t border-mist-200 p-3" onSubmit={(e) => { e.preventDefault(); void send(text); }}>
                <div className="flex items-end gap-2">
                  <textarea value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={2000} placeholder="Ask the advisor…" aria-label="Your question"
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(text); } }}
                    className="max-h-28 min-h-[40px] flex-1 resize-none rounded-xl border border-mist-200 bg-surface px-3 py-2 text-sm outline-none focus:border-navy-700" />
                  <button type="submit" disabled={busy || !text.trim()} aria-label="Send"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white disabled:opacity-40" style={{ background: "var(--color-navy-800)" }}>
                    {busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                  </button>
                </div>
                <p className="mt-2 text-center text-[10px] text-ink-500">AI can make mistakes. Check important figures on the page itself.</p>
              </form>
            </>
          )}

          {view === "history" && (
            <div className="flex-1 overflow-y-auto p-3">
              {loadingList ? <p className="p-4 text-sm text-ink-500">Loading…</p> : chats.length === 0 ? <p className="p-4 text-sm text-ink-500">No saved chats yet.</p> : (
                <ul className="space-y-2">
                  {chats.map((c) => (
                    <li key={c.id} className="flex items-center gap-2 rounded-xl border border-mist-200 bg-surface p-2">
                      <button type="button" onClick={() => openChat(c.id)} className="min-w-0 flex-1 px-2 py-1 text-left">
                        <p className="truncate text-sm font-medium" style={ink}>{c.title}</p>
                        <p className="text-[11px] text-ink-500">{c.updated_at ? new Date(c.updated_at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : ""}</p>
                      </button>
                      <button type="button" onClick={() => removeChat(c.id)} aria-label={`Delete chat ${c.title}`} className="rounded-lg p-2 text-ink-500 hover:bg-mist-100"><Trash2 size={15} /></button>
                    </li>
                  ))}
                </ul>
              )}
              {error && <p className="p-2 text-xs text-red-700" role="alert">{error}</p>}
            </div>
          )}

          {view === "notes" && (
            <div className="flex-1 overflow-y-auto p-3">
              <p className="px-2 pb-3 text-xs text-ink-500">Notes I keep only when you ask me to remember something ("remember that I prefer short answers"). Delete any you like.</p>
              {loadingList ? <p className="p-4 text-sm text-ink-500">Loading…</p> : notes.length === 0 ? <p className="p-4 text-sm text-ink-500">Nothing saved.</p> : (
                <>
                  <ul className="space-y-2">
                    {notes.map((n) => (
                      <li key={n.id} className="flex items-center gap-2 rounded-xl border border-mist-200 bg-surface p-3">
                        <p className="min-w-0 flex-1 text-sm" style={ink}>{n.note}</p>
                        <button type="button" onClick={() => removeNote(n.id)} aria-label="Forget this note" className="rounded-lg p-2 text-ink-500 hover:bg-mist-100"><Trash2 size={15} /></button>
                      </li>
                    ))}
                  </ul>
                  <button type="button" onClick={clearNotes} className="mt-3 w-full rounded-xl border border-mist-200 py-2 text-xs font-semibold text-ink-700 hover:bg-mist-100">Forget everything</button>
                </>
              )}
              {error && <p className="p-2 text-xs text-red-700" role="alert">{error}</p>}
            </div>
          )}
        </section>
      )}
    </>
  );
}
