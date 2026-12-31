/**
 * Browser Sprite Strip Loader, Auto Frame-Count Detector (1 or 8),
 * and 1-Click Corner Flood-Fill Background Remover (white/chroma -> alpha).
 */

export class SpriteAssetCache {
  private readonly cache = new Map<string, HTMLImageElement>();
  private readonly pending = new Map<string, Promise<HTMLImageElement>>();

  get(src: string): HTMLImageElement | undefined {
    const img = this.cache.get(src);
    if (img && img.complete && img.naturalWidth > 0) return img;
    if (!this.pending.has(src) && typeof Image !== "undefined") {
      void this.load(src);
    }
    return undefined;
  }

  load(src: string): Promise<HTMLImageElement> {
    const existing = this.cache.get(src);
    if (existing && existing.complete && existing.naturalWidth > 0) {
      return Promise.resolve(existing);
    }
    const inflight = this.pending.get(src);
    if (inflight) return inflight;

    const promise = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        this.cache.set(src, img);
        this.pending.delete(src);
        resolve(img);
      };
      img.onerror = (err) => {
        this.pending.delete(src);
        reject(err);
      };
      img.src = src;
    });

    this.pending.set(src, promise);
    return promise;
  }

  async preloadAll(urls: string[]): Promise<void> {
    const unique = [...new Set(urls.filter(Boolean))];
    await Promise.allSettled(unique.map((u) => this.load(u)));
  }
}

/**
 * Infers whether an uploaded horizontal sprite strip has 1 or 8 frames
 * based on its aspect ratio relative to a canonical single-frame aspect ratio.
 */
export function detectStripFrameCount(
  imageWidth: number,
  imageHeight: number,
  expectedFrameWidth: number,
  expectedFrameHeight: number,
): 1 | 8 {
  if (imageWidth <= 0 || imageHeight <= 0) return 1;
  const imgAspect = imageWidth / imageHeight;
  const singleAspect = expectedFrameWidth / Math.max(1, expectedFrameHeight);
  const ratio = imgAspect / singleAspect;
  // If strip is >= 3.8x wider than a single cell, treat it as an 8-frame strip
  return ratio >= 3.8 ? 8 : 1;
}

/**
 * Removes solid outer backgrounds (e.g. pure white from Midjourney / Nano Banana / DALL-E)
 * using 4-corner BFS flood fill so interior white details (like jacket buttons or eyes!) stay intact.
 */
export async function removeSolidBackgroundToDataUrl(
  src: string,
  tolerance = 38,
): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = "anonymous";
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = src;
  });

  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");
  ctx.drawImage(img, 0, 0);

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // Sample corner pixel (0,0) as key background color
  const bgR = data[0];
  const bgG = data[1];
  const bgB = data[2];
  const bgA = data[3];

  // Already transparent at corner — return untouched
  if (bgA < 16) {
    return { dataUrl: canvas.toDataURL("image/png"), width: w, height: h };
  }

  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const isBgMatch = (idx: number): boolean => {
    const off = idx * 4;
    if (data[off + 3] < 16) return true;
    const dr = Math.abs(data[off] - bgR);
    const dg = Math.abs(data[off + 1] - bgG);
    const db = Math.abs(data[off + 2] - bgB);
    return dr <= tolerance && dg <= tolerance && db <= tolerance;
  };

  const enqueue = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const idx = y * w + x;
    if (visited[idx]) return;
    if (!isBgMatch(idx)) return;
    visited[idx] = 1;
    queue[tail++] = idx;
  };

  // Seed along all 4 outer edges so separated horizontal frames get keyed cleanly too!
  for (let x = 0; x < w; x++) {
    enqueue(x, 0);
    enqueue(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    enqueue(0, y);
    enqueue(w - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    data[idx * 4 + 3] = 0;
    const x = idx % w;
    const y = (idx - x) / w;
    enqueue(x + 1, y);
    enqueue(x - 1, y);
    enqueue(x, y + 1);
    enqueue(x, y - 1);
  }

  ctx.putImageData(imgData, 0, 0);
  return { dataUrl: canvas.toDataURL("image/png"), width: w, height: h };
}

/**
 * Exports a part's current strip as a crisp transparent PNG Blob (2x scaled for sharp editing),
 * OR as an AI Reference Sheet + Guide PNG with numbered cells & action labels underneath.
 */
export async function exportPartStripPng(params: {
  src: string;
  frames: number;
  frameWidth: number;
  frameHeight: number;
  labels?: string[];
  includeGuide?: boolean;
  scale?: number;
}): Promise<Blob> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = "anonymous";
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = params.src;
  });

  const scale = params.scale ?? 2;
  const count = Math.max(1, Math.floor(params.frames));
  const cellW = Math.round(params.frameWidth * scale);
  const cellH = Math.round(params.frameHeight * scale);
  const labelBarH = params.includeGuide ? 28 : 0;
  const totalW = cellW * count;
  const totalH = cellH + labelBarH;

  const canvas = document.createElement("canvas");
  canvas.width = totalW;
  canvas.height = totalH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");

  if (params.includeGuide) {
    // Crisp white canvas for Image AI reference + subtle alternating cell tints
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, totalW, totalH);
    for (let i = 0; i < count; i++) {
      const x = i * cellW;
      ctx.fillStyle = i % 2 === 0 ? "#fafafa" : "#f4f4f5";
      ctx.fillRect(x, 0, cellW, cellH);
      ctx.strokeStyle = "#d4d4d8";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(x + 1, 1, cellW - 2, cellH - 2);
      ctx.setLineDash([]);
    }
  }

  // Draw the full strip cleanly into the cells
  ctx.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight, 0, 0, totalW, cellH);

  if (params.includeGuide) {
    ctx.fillStyle = "#18181b";
    ctx.fillRect(0, cellH, totalW, labelBarH);
    ctx.font = '600 13px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = "#fafafa";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < count; i++) {
      const label = params.labels?.[i] ?? `${i}`;
      ctx.fillText(label, i * cellW + cellW / 2, cellH + labelBarH / 2);
    }
  }

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Failed to export PNG blob"));
    }, "image/png");
  });
}
