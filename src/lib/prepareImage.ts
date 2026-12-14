/**
 * Shrinks a big photo in the browser BEFORE it is uploaded, so a 12 MB phone photo goes up as a few hundred KB (much less data, much faster on
 * mobile). It only ever reduces what the server would reduce anyway (1600 px on the longest side), and keeps the picture upright. Small pictures,
 * and anything the browser can't handle, are sent exactly as they are.
 */
const LIMIT = 1600;
const SMALL = 1.5 * 1024 * 1024;

export async function prepareImage(file: File): Promise<{ blob: Blob; name: string }> {
  const original = { blob: file as Blob, name: file.name };
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return original;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, LIMIT / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size <= SMALL) { bmp.close(); return original; }
    const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) { bmp.close(); return original; }
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    const toBlob = (type: string, q: number) => new Promise<Blob | null>((res) => canvas.toBlob(res, type, q));
    let out = await toBlob("image/webp", 0.95); // very high quality; the server makes the final, smaller copy
    if (!out || out.type !== "image/webp") out = await toBlob("image/jpeg", 0.95); // browsers that can't write WebP
    if (!out || out.size >= file.size) return original;
    return { blob: out, name: file.name.replace(/\.[^.]+$/, "") + (out.type === "image/webp" ? ".webp" : ".jpg") };
  } catch {
    return original;
  }
}
