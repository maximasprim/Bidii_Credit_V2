import { useLayoutEffect, useRef } from "react";
import { Bold, Heading2, Italic, Link2, List, ListOrdered, Minus, Quote, Strikethrough } from "lucide-react";

function Tool({ label, Icon, run }: { label: string; Icon: typeof Bold; run: () => void }) {
  return (
    <button type="button" title={label} aria-label={label} className="rounded-md p-1.5 text-ink-700 hover:bg-mist-100 focus-visible:outline focus-visible:outline-2" onMouseDown={(e) => e.preventDefault()} onClick={run}><Icon size={16} aria-hidden="true" /></button>
  );
}

/** The text box for a campaign's message, with buttons for bold, italic, headings, lists, quotes and links. The text is kept as simple marks (see lib/miniMarkdown). */
export default function RichTextEditor({ value, onChange, maxLength = 4000, rows = 8 }: { value: string; onChange: (v: string) => void; maxLength?: number; rows?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const pending = useRef<[number, number] | null>(null);

  useLayoutEffect(() => {
    if (pending.current && ref.current) {
      ref.current.focus();
      ref.current.setSelectionRange(pending.current[0], pending.current[1]);
      pending.current = null;
    }
  });

  const apply = (next: string, a: number, b: number) => { pending.current = [a, b]; onChange(next.slice(0, maxLength)); };
  const sel = () => { const t = ref.current; return { s: t?.selectionStart ?? value.length, e: t?.selectionEnd ?? value.length }; };

  /** Puts marks around the selection, or takes them off if they are already there. Spaces at the edges of the selection stay outside the marks (so "*word *" never happens). */
  function wrap(mark: string, placeholder: string) {
    let { s, e } = sel();
    while (s < e && /\s/.test(value[s])) s++;
    while (e > s && /\s/.test(value[e - 1])) e--;
    const star = mark[0] === "*";
    const run = (from: number, step: number) => { let n = 0; for (let i = from; value[i] === "*"; i += step) n++; return n; };
    // Is the mark already there? For * and ** the stars are counted, because ** (bold) must not be mistaken for * (italic): 1 or 3 stars = italic, 2 or 3 = bold.
    const has = (l: number, r: number) => {
      if (!star) return value.slice(s - mark.length, s) === mark && value.slice(e, e + mark.length) === mark;
      const n = Math.min(l, r);
      return mark.length === 1 ? n % 2 === 1 : n >= 2;
    };
    const chosen = value.slice(s, e);
    // marks inside the selection, e.g. the user selected "**word**" including the stars
    const lead = star ? run(s, 1) : 0;
    const trail = star ? run(e - 1, -1) : 0;
    if (chosen.length >= mark.length * 2 && (star ? has(lead, trail) && lead + trail < chosen.length + 1 : chosen.startsWith(mark) && chosen.endsWith(mark))) {
      const inner = chosen.slice(mark.length, chosen.length - mark.length);
      return apply(value.slice(0, s) + inner + value.slice(e), s, s + inner.length);
    }
    if (has(star ? run(s - 1, -1) : 0, star ? run(e, 1) : 0)) {
      return apply(value.slice(0, s - mark.length) + chosen + value.slice(e + mark.length), s - mark.length, e - mark.length);
    }
    const text = chosen || placeholder;
    apply(value.slice(0, s) + mark + text + mark + value.slice(e), s + mark.length, s + mark.length + text.length);
  }

  /** Starts every selected line with a prefix (a heading, bullet, number or quote), or removes it if they all have it. */
  function prefix(make: (i: number) => string, test: RegExp) {
    const { s, e } = sel();
    const from = value.lastIndexOf("\n", s - 1) + 1;
    const toRaw = value.indexOf("\n", e);
    const to = toRaw === -1 ? value.length : toRaw;
    const lines = value.slice(from, to).split("\n");
    const all = lines.every((l) => !l.trim() || test.test(l));
    const out = lines.map((l, i) => (!l.trim() ? l : all ? l.replace(test, "") : make(i) + l.replace(/^(#{1,3}\s+|\s*[-*•]\s+|\s*\d{1,3}[.)]\s+|\s*>\s?)/, "")));
    const text = out.join("\n");
    apply(value.slice(0, from) + text + value.slice(to), from, from + text.length);
  }

  function link() {
    const { s, e } = sel();
    const words = value.slice(s, e) || "link words";
    const url = window.prompt("Where should the link go? Paste an address that starts with https://", "https://");
    if (!url || !/^(https:\/\/|mailto:|tel:|\/(?!\/))\S+$/i.test(url.trim())) { if (url) window.alert("The address must start with https://, mailto:, tel: or /"); return; }
    const md = `[${words}](${url.trim()})`;
    apply(value.slice(0, s) + md + value.slice(e), s, s + md.length);
  }

  function divider() {
    const { s } = sel();
    const lead = s > 0 && value[s - 1] !== "\n" ? "\n\n" : s > 0 ? "\n" : "";
    const ins = `${lead}---\n`;
    apply(value.slice(0, s) + ins + value.slice(s), s + ins.length, s + ins.length);
  }

  function key(e: React.KeyboardEvent) {
    if (!(e.ctrlKey || e.metaKey)) return;
    const k = e.key.toLowerCase();
    if (k === "b") { e.preventDefault(); wrap("**", "bold text"); } else if (k === "i") { e.preventDefault(); wrap("*", "italic text"); } else if (k === "k") { e.preventDefault(); link(); }
  }

  return (
    <div className="rounded-lg border border-mist-200 bg-surface focus-within:ring-1 focus-within:ring-mist-200">
      <div role="toolbar" aria-label="Text formatting" className="flex flex-wrap items-center gap-0.5 border-b border-mist-200 px-1.5 py-1">
        <Tool label="Bold (Ctrl+B)" Icon={Bold} run={() => wrap("**", "bold text")} />
        <Tool label="Italic (Ctrl+I)" Icon={Italic} run={() => wrap("*", "italic text")} />
        <Tool label="Cross out" Icon={Strikethrough} run={() => wrap("~~", "text")} />
        <span aria-hidden="true" className="mx-1 h-5 w-px bg-mist-200" />
        <Tool label="Heading" Icon={Heading2} run={() => prefix(() => "## ", /^#{1,3}\s+/)} />
        <Tool label="Bullet list" Icon={List} run={() => prefix(() => "- ", /^\s*[-*•]\s+/)} />
        <Tool label="Numbered list" Icon={ListOrdered} run={() => prefix((i) => `${i + 1}. `, /^\s*\d{1,3}[.)]\s+/)} />
        <Tool label="Quote" Icon={Quote} run={() => prefix(() => "> ", /^\s*>\s?/)} />
        <Tool label="Divider line" Icon={Minus} run={divider} />
        <span aria-hidden="true" className="mx-1 h-5 w-px bg-mist-200" />
        <Tool label="Link (Ctrl+K)" Icon={Link2} run={link} />
      </div>
      <textarea ref={ref} rows={rows} maxLength={maxLength} value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={key} aria-label="Full message"
        className="block w-full resize-y rounded-b-lg bg-transparent px-3 py-2 text-sm text-ink-700 focus:outline-none" />
      <p className="flex justify-between border-t border-mist-200 px-3 py-1.5 text-xs text-ink-500">
        <span>Select some words, then use the buttons. The preview on the right shows the result.</span>
        <span>{value.length}/{maxLength}</span>
      </p>
    </div>
  );
}