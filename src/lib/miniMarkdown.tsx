import type { ReactNode } from "react";
import { Link } from "react-router-dom";

/**
 * A small, SAFE text formatter for campaign messages. HR writes plain text with a few marks (the editor has buttons for them):
 *   **bold**   *italic*   ~~crossed out~~   [link words](https://…)   # Heading   - bullet   1. number   > quote   --- divider
 * Nothing is ever turned into raw HTML: the result is ordinary React elements, and a link only works if it starts with https://, mailto:, tel: or /.
 * Text with no marks (every older campaign) shows exactly as before: paragraphs and line breaks are kept.
 */

const SAFE = /^(https:\/\/|mailto:|tel:|\/(?!\/))/i;

type Rule = { re: RegExp; make: (m: RegExpExecArray, key: string, colour?: string) => ReactNode };

const rules: Rule[] = [
  { re: /\[([^\]\n]{1,200})\]\(([^)\s]{1,500})\)/, make: (m, key, colour) => link(m[1], m[2], key, colour) },
  { re: /\*\*\*(?=\S)(.+?)\*\*\*/, make: (m, key, colour) => <strong key={key} className="font-bold"><em>{inline(m[1].trimEnd(), key, colour)}</em></strong> }, // ***bold and italic***
  { re: /\*\*(?=\S)(.+?)\*\*/, make: (m, key, colour) => <strong key={key} className="font-bold">{inline(m[1].trimEnd(), key, colour)}</strong> }, // "**To qualify: **" (a space before the closing marks) still counts
  // italic: a space just before the closing mark ("*word *") still counts, like bold above
  { re: /(?<![*\w])\*(?=[^\s*])(.+?)(?<=[^*])\*(?![*\w])/, make: (m, key, colour) => <em key={key}>{inline(m[1].trimEnd(), key, colour)}</em> },
  { re: /(?<!\w)_(?=[^\s_])(.+?)(?<=[^_])_(?!\w)/, make: (m, key, colour) => <em key={key}>{inline(m[1].trimEnd(), key, colour)}</em> },
  { re: /~~(?=\S)(.+?)(?<=\S)~~/, make: (m, key, colour) => <s key={key}>{inline(m[1], key, colour)}</s> },
  { re: /`([^`\n]{1,200})`/, make: (m, key) => <code key={key} className="rounded bg-mist-100 px-1 py-0.5 text-[0.9em]">{m[1]}</code> },
];

function link(text: string, url: string, key: string, colour?: string): ReactNode {
  const words = inline(text, key, colour); // bold/italic inside link words works too
  const style = colour ? { color: colour } : undefined;
  const cls = "font-semibold underline underline-offset-2 hover:opacity-80";
  if (!SAFE.test(url)) return <span key={key}>{words}</span>; // an unsafe address is shown as plain words
  if (url.startsWith("/")) return <Link key={key} to={url} className={cls} style={style}>{words}</Link>;
  return <a key={key} href={url} target={url.toLowerCase().startsWith("https") ? "_blank" : undefined} rel="noopener noreferrer" className={cls} style={style}>{words}</a>;
}

/** Marks inside one line of text. */
function inline(text: string, keyPrefix = "i", colour?: string): ReactNode[] {
  const out: ReactNode[] = [];
  let rest = text;
  let n = 0;
  while (rest) {
    let best: { rule: Rule; m: RegExpExecArray } | null = null;
    for (const rule of rules) {
      const m = rule.re.exec(rest);
      if (m && (best === null || m.index < best.m.index)) best = { rule, m };
    }
    if (!best) { out.push(rest); break; }
    if (best.m.index > 0) out.push(rest.slice(0, best.m.index));
    out.push(best.rule.make(best.m, `${keyPrefix}-${n++}`, colour));
    rest = rest.slice(best.m.index + best.m[0].length);
  }
  return out;
}

type Block =
  | { t: "p"; lines: string[] }
  | { t: "h"; level: 1 | 2 | 3; text: string }
  | { t: "ul" | "ol"; items: string[] }
  | { t: "quote"; lines: string[] }
  | { t: "hr" };

function parseBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  let cur: Block | null = null;
  const flush = () => { if (cur) blocks.push(cur); cur = null; };
  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trimEnd();
    let m: RegExpExecArray | null;
    if (!line.trim()) { flush(); continue; }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { flush(); blocks.push({ t: "hr" }); continue; }
    if ((m = /^\s{0,3}(#{1,3})\s+(.+)$/.exec(line))) { flush(); blocks.push({ t: "h", level: m[1].length as 1 | 2 | 3, text: m[2] }); continue; }
    if ((m = /^\s*[-*•]\s+(.+)$/.exec(line))) {
      if (!cur || cur.t !== "ul") { flush(); cur = { t: "ul", items: [] }; }
      cur.items.push(m[1]);
      continue;
    }
    if ((m = /^\s*\d{1,3}[.)]\s+(.+)$/.exec(line))) {
      if (!cur || cur.t !== "ol") { flush(); cur = { t: "ol", items: [] }; }
      cur.items.push(m[1]);
      continue;
    }
    if ((m = /^\s*>\s?(.*)$/.exec(line))) {
      if (!cur || cur.t !== "quote") { flush(); cur = { t: "quote", lines: [] }; }
      cur.lines.push(m[1]);
      continue;
    }
    if (!cur || cur.t !== "p") { flush(); cur = { t: "p", lines: [] }; }
    cur.lines.push(line);
  }
  flush();
  return blocks;
}

const withBreaks = (lines: string[], key: string, colour?: string): ReactNode[] =>
  lines.flatMap((l, i) => (i === 0 ? inline(l, `${key}-${i}`, colour) : [<br key={`${key}-br${i}`} />, ...inline(l, `${key}-${i}`, colour)]));

/** The formatted message. `colour` tints links, bullets and quote bars. */
export default function MarkdownText({ text, colour, className = "" }: { text: string; colour?: string; className?: string }) {
  const blocks = parseBlocks(text);
  return (
    <div className={`space-y-3 text-sm leading-relaxed text-ink-700 ${className}`}>
      {blocks.map((b, i) => {
        const k = `b${i}`;
        switch (b.t) {
          case "h": {
            const size = b.level === 1 ? "text-lg" : b.level === 2 ? "text-base" : "text-sm";
            return <p key={k} className={`font-display font-bold tracking-tight ${size}`} style={{ color: "var(--color-ink-900)" }}>{inline(b.text, k, colour)}</p>;
          }
          case "ul":
            return <ul key={k} className="list-disc space-y-1 pl-5" style={colour ? { ["--tw-marker" as string]: colour } : undefined}>{b.items.map((it, j) => <li key={j} className="pl-1 marker:text-[var(--cm,inherit)]" style={{ ["--cm" as string]: colour }}>{inline(it, `${k}-${j}`, colour)}</li>)}</ul>;
          case "ol":
            return <ol key={k} className="list-decimal space-y-1 pl-5">{b.items.map((it, j) => <li key={j} className="pl-1">{inline(it, `${k}-${j}`, colour)}</li>)}</ol>;
          case "quote":
            return <blockquote key={k} className="border-l-4 pl-4 italic text-ink-600" style={{ borderColor: colour ? `${colour}88` : undefined }}>{withBreaks(b.lines, k, colour)}</blockquote>;
          case "hr":
            return <hr key={k} className="border-mist-200" />;
          default:
            return <p key={k}>{withBreaks(b.lines, k, colour)}</p>;
        }
      })}
    </div>
  );
}