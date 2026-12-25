import { emptyCloud, finish, pick, POINTS, type Cloud, type RGB } from "./cloud";

/**
 * Turn a flat picture (an emoji or some letters) into a solid, like blowing up a foil balloon.
 *
 * Solving the Poisson equation "laplacian(h) = -4" inside the silhouette and taking sqrt(h)
 * as the thickness gives an exact sphere for a disc, and a smooth pillow for anything else.
 */
function inflate(
  ctx: CanvasRenderingContext2D,
  depth: number,
  tint?: (x: number, y: number) => RGB,
): Cloud | null {
  const { width: W, height: H } = ctx.canvas;
  const px = ctx.getImageData(0, 0, W, H).data;
  const inside = new Uint8Array(W * H);
  let count = 0;
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      if (px[(y * W + x) * 4 + 3] > 110) {
        inside[y * W + x] = 1;
        count++;
      }
    }
  }
  if (count < 20) return null;

  const h = new Float32Array(W * H);
  for (let pass = 0; pass < 260; pass++) {
    for (let i = W; i < W * (H - 1); i++) {
      if (inside[i]) h[i] += 1.9 * ((h[i - 1] + h[i + 1] + h[i - W] + h[i + W] + 4) / 4 - h[i]);
    }
  }
  const z = h.map((v) => Math.sqrt(Math.max(0, v)) * depth);
  // The outline is a small wall joining front to back, and without it the shape would have a slit.
  const isRim = (i: number) => !(inside[i - 1] && inside[i + 1] && inside[i - W] && inside[i + W]);

  // Steep sides have more surface than they show from the front, so they get more points.
  const cumulative = new Float64Array(W * H);
  let total = 0;
  for (let i = 0; i < W * H; i++) {
    if (inside[i]) {
      const gx = (z[i + 1] - z[i - 1]) / 2;
      const gy = (z[i + W] - z[i - W]) / 2;
      total += Math.min(8, Math.hypot(1, gx, gy)) + (isRim(i) ? z[i] : 0);
    }
    cumulative[i] = total;
  }

  const cloud = emptyCloud();
  for (let n = 0; n < POINTS; n++) {
    const i = pick(cumulative, ((n + Math.random()) / POINTS) * total);
    const x = i % W;
    const y = Math.floor(i / W);
    const fx = Math.random() - 0.5;
    const fy = Math.random() - 0.5;
    const gx = (z[i + 1] - z[i - 1]) / 2;
    const gy = (z[i + W] - z[i - W]) / 2;
    const side = n % 2 ? 1 : -1;
    const rim = isRim(i);
    const height = rim ? z[i] * Math.random() : Math.max(0, z[i] + gx * fx + gy * fy);
    const facing = rim ? 0.2 : 1;
    const len = Math.hypot(gx, gy, facing);
    cloud.pos.set([x + fx, -(y + fy), side * height], n * 3);
    cloud.nor.set([-gx / len, gy / len, (side * facing) / len], n * 3);
    // Lift dark colors a little so black emoji still show up on a dark page.
    const lift = (k: number) => 38 + px[i * 4 + k] * 0.85;
    cloud.col.set(tint ? tint(x / W, y / H) : [lift(0), lift(1), lift(2)], n * 3);
  }
  return finish(cloud);
}

function createContext(w: number, h: number): CanvasRenderingContext2D {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  const ctx = el.getContext("2d", { willReadFrequently: true })!;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  return ctx;
}

export function cloudFromEmoji(emoji: string): Cloud | null {
  const ctx = createContext(180, 180);
  ctx.font = '130px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  ctx.fillText(emoji, 90, 94);
  return inflate(ctx, 0.75);
}

export async function cloudFromSvg(svg: string): Promise<Cloud | null> {
  const image = new Image();
  image.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  try {
    await image.decode();
  } catch {
    return null;
  }
  const size = 168;
  const scale = size / Math.max(image.width, image.height, 1);
  const w = image.width * scale;
  const h = image.height * scale;
  const ctx = createContext(size + 12, size + 12);
  ctx.drawImage(image, (size + 12 - w) / 2, (size + 12 - h) / 2, w, h);
  return inflate(ctx, 0.8);
}

/** Break text into a few lines of similar length. */
function wrap(text: string): string[] {
  const words = text.split(" ");
  const target = Math.max(7, Math.ceil(text.length / 3), ...words.map((w) => w.length));
  const lines: string[] = [];
  for (const word of words) {
    const last = lines.at(-1);
    if (last !== undefined && last.length + 1 + word.length <= target) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

export function cloudFromText(text: string): Cloud | null {
  const lines = wrap(text);
  const font = (size: number) => `900 ${size}px "Arial Black", "Segoe UI Black", Arial, sans-serif`;
  const measure = createContext(1, 1);
  measure.font = font(100);
  const widest = Math.max(1, ...lines.map((l) => measure.measureText(l).width));
  const size = Math.min(150, (250 / widest) * 100);
  const ctx = createContext(
    Math.ceil((widest * size) / 100) + 12,
    Math.ceil(lines.length * size * 1.12 + size * 0.4),
  );
  ctx.font = font(size);
  lines.forEach((line, i) => ctx.fillText(line, ctx.canvas.width / 2, size * (0.76 + i * 1.12)));
  return inflate(ctx, 1, (x, y) => [80 + 130 * x, 225 - 105 * x - 20 * y, 255]);
}
