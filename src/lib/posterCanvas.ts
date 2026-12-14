import type { CampaignTheme, PosterLayout } from "./surveyApi";

export const POSTER_W = 1080;
export const POSTER_H = 1350;

export interface PosterSpec { headline: string; tagline: string; cta: string; colour: string; layout: PosterLayout; photo?: CanvasImageSource & { width: number; height: number } | null }

const FONT = '"Inter", "Segoe UI", system-ui, -apple-system, sans-serif';

function mix(hex: string, to: number, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.round(v + (to - v) * amount);
  return `rgb(${ch((n >> 16) & 255)}, ${ch((n >> 8) & 255)}, ${ch(n & 255)})`;
}

/** Splits text into lines that fit `maxWidth`. */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const test = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(test).width > maxWidth) { lines.push(line); line = word; } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

/** Largest font size (down to `min`) at which the text fits in `maxLines` lines. */
function fit(ctx: CanvasRenderingContext2D, text: string, weight: number, max: number, min: number, maxWidth: number, maxLines: number): { size: number; lines: string[] } {
  for (let size = max; size >= min; size -= 4) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    const lines = wrap(ctx, text, maxWidth);
    if (lines.length <= maxLines) return { size, lines };
  }
  ctx.font = `${weight} ${min}px ${FONT}`;
  return { size: min, lines: wrap(ctx, text, maxWidth).slice(0, maxLines) };
}

function cover(ctx: CanvasRenderingContext2D, img: NonNullable<PosterSpec["photo"]>, x: number, y: number, w: number, h: number) {
  const s = Math.max(w / img.width, h / img.height);
  const dw = img.width * s, dh = img.height * s;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

function pill(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, bg: string, fg: string) {
  ctx.font = `700 40px ${FONT}`;
  const w = ctx.measureText(text).width + 88, h = 92;
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + 44, y + h / 2 + 2);
}

function lines(ctx: CanvasRenderingContext2D, ls: string[], x: number, y: number, size: number, gap: number, align: CanvasTextAlign = "left"): number {
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ls.forEach((l, i) => ctx.fillText(l, x, y + i * (size * gap)));
  return y + ls.length * size * gap;
}

/** Draws a 1080 x 1350 poster. Everything is drawn from the wording and colour, so it always matches the campaign. */
export function drawPoster(canvas: HTMLCanvasElement, p: PosterSpec): void {
  canvas.width = POSTER_W;
  canvas.height = POSTER_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const W = POSTER_W, H = POSTER_H, M = 90;
  ctx.clearRect(0, 0, W, H);

  if (p.layout === "bold") {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, p.colour);
    g.addColorStop(1, mix(p.colour, 0, 0.45));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    if (p.photo) {
      cover(ctx, p.photo, 0, 0, W, H);
      const o = ctx.createLinearGradient(0, 0, 0, H);
      o.addColorStop(0, "rgba(0,0,0,0.15)");
      o.addColorStop(1, "rgba(0,0,0,0.78)");
      ctx.fillStyle = o;
      ctx.fillRect(0, 0, W, H);
    } else {
      ctx.fillStyle = "rgba(255,255,255,0.10)";
      ctx.beginPath(); ctx.arc(W - 120, 220, 330, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.07)";
      ctx.beginPath(); ctx.arc(160, H - 520, 260, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = "#fff";
    ctx.font = `800 34px ${FONT}`;
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    ctx.fillText("BIDII CREDIT", M, 120);
    const t = fit(ctx, p.headline, 800, 140, 64, W - M * 2, 5);
    const tagLines = p.tagline ? (ctx.font = `500 46px ${FONT}`, wrap(ctx, p.tagline, W - M * 2).slice(0, 4)) : [];
    const block = t.lines.length * t.size * 1.08 + (tagLines.length ? tagLines.length * 46 * 1.35 + 40 : 0) + (p.cta ? 92 + 60 : 0);
    let y = H - 130 - block + t.size;
    ctx.fillStyle = "#fff";
    ctx.font = `800 ${t.size}px ${FONT}`;
    y = lines(ctx, t.lines, M, y, t.size, 1.08);
    if (tagLines.length) {
      ctx.font = `500 46px ${FONT}`;
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      y = lines(ctx, tagLines, M, y + 20, 46, 1.35);
    }
    if (p.cta) pill(ctx, p.cta, M, y + 20, "#fff", mix(p.colour, 0, 0.25));
    return;
  }

  if (p.layout === "split") {
    const topH = 700;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, W, H);
    const g = ctx.createLinearGradient(0, 0, W, topH);
    g.addColorStop(0, p.colour);
    g.addColorStop(1, mix(p.colour, 0, 0.4));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, topH);
    if (p.photo) cover(ctx, p.photo, 0, 0, W, topH);
    else {
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.beginPath(); ctx.arc(W - 160, 180, 300, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(220, topH - 80, 200, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = p.colour;
    ctx.fillRect(0, topH, W, 16);
    ctx.fillStyle = "#fff";
    ctx.font = `800 34px ${FONT}`;
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    if (!p.photo) ctx.fillText("BIDII CREDIT", M, 120); else { ctx.fillStyle = "rgba(0,0,0,0.5)"; ctx.fillRect(M - 20, 70, 290, 70); ctx.fillStyle = "#fff"; ctx.fillText("BIDII CREDIT", M, 120); }
    const t = fit(ctx, p.headline, 800, 104, 56, W - M * 2, 3);
    ctx.fillStyle = "#14202b";
    ctx.font = `800 ${t.size}px ${FONT}`;
    let y = lines(ctx, t.lines, M, topH + 70 + t.size, t.size, 1.1);
    if (p.tagline) {
      ctx.font = `500 40px ${FONT}`;
      ctx.fillStyle = "#475569";
      y = lines(ctx, wrap(ctx, p.tagline, W - M * 2).slice(0, 3), M, y + 10, 40, 1.35);
    }
    if (p.cta) pill(ctx, p.cta, M, Math.min(y + 10, H - 92 - 60), p.colour, "#fff");
    return;
  }

  // frame
  ctx.fillStyle = "#fffaf3";
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = p.colour;
  ctx.lineWidth = 28;
  ctx.strokeRect(48, 48, W - 96, H - 96);
  ctx.lineWidth = 4;
  ctx.strokeRect(92, 92, W - 184, H - 184);
  let top = 190;
  if (p.photo) {
    ctx.save();
    ctx.beginPath(); ctx.roundRect(M + 40, 150, W - (M + 40) * 2, 480, 28); ctx.clip();
    cover(ctx, p.photo, M + 40, 150, W - (M + 40) * 2, 480);
    ctx.restore();
    top = 700;
  }
  ctx.fillStyle = p.colour;
  ctx.font = `800 32px ${FONT}`;
  ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  if (!p.photo) ctx.fillText("BIDII CREDIT", W / 2, top);
  const t = fit(ctx, p.headline, 800, p.photo ? 96 : 124, 54, W - 300, p.photo ? 3 : 5);
  ctx.fillStyle = mix(p.colour, 0, 0.35);
  ctx.font = `800 ${t.size}px ${FONT}`;
  let y = lines(ctx, t.lines, W / 2, (p.photo ? top : top + 90) + t.size * 0.6, t.size, 1.1, "center");
  if (p.tagline) {
    ctx.font = `500 40px ${FONT}`;
    ctx.fillStyle = "#475569";
    y = lines(ctx, wrap(ctx, p.tagline, W - 300).slice(0, 3), W / 2, y + 10, 40, 1.35, "center");
  }
  if (p.cta) {
    ctx.font = `700 40px ${FONT}`;
    const w = ctx.measureText(p.cta).width + 88;
    pill(ctx, p.cta, (W - w) / 2, Math.min(y + 14, H - 92 - 150), p.colour, "#fff");
  }
}

export const posterColour = (map: Record<CampaignTheme, string>, t: CampaignTheme) => map[t] ?? map.ember;
