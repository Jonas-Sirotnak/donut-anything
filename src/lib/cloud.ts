/** Every shape is the same number of points, so any shape can morph into any other. */
export const POINTS = 60000;

export type Vec = [number, number, number];
export type RGB = [number, number, number];
export type Quad = [Vec, Vec, Vec, Vec];

export interface Cloud {
  pos: Float32Array;
  nor: Float32Array;
  col: Float32Array;
}

/** A surface patch: maps (u, v) in the unit square to a point in space. */
export interface Patch {
  at: (u: number, v: number) => Vec;
  color: RGB | ((u: number, v: number, p: Vec) => RGB);
}

const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Vec): Vec => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export function emptyCloud(): Cloud {
  return {
    pos: new Float32Array(POINTS * 3),
    nor: new Float32Array(POINTS * 3),
    col: new Float32Array(POINTS * 3),
  };
}

/** Index of the first cumulative weight above `target`. */
export function pick(cumulative: Float64Array, target: number): number {
  let lo = 0;
  let hi = cumulative.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cumulative[mid] > target) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

const GRID = 24;

/** Scatter points evenly (by surface area) over a set of patches. */
export function cloudFromPatches(patches: Patch[]): Cloud {
  const cells = GRID * GRID;
  const cumulative = new Float64Array(patches.length * cells);
  let total = 0;
  patches.forEach((patch, p) => {
    for (let i = 0; i < cells; i++) {
      const u = (i % GRID) / GRID;
      const v = Math.floor(i / GRID) / GRID;
      const s = 1 / GRID;
      const d1 = sub(patch.at(u + s, v + s), patch.at(u, v));
      const d2 = sub(patch.at(u, v + s), patch.at(u + s, v));
      total += Math.hypot(...cross(d1, d2)) / 2;
      cumulative[p * cells + i] = total;
    }
  });

  const cloud = emptyCloud();
  const e = 1e-3;
  for (let n = 0; n < POINTS; n++) {
    const hit = pick(cumulative, ((n + Math.random()) / POINTS) * total);
    const patch = patches[Math.floor(hit / cells)];
    const cell = hit % cells;
    const u = ((cell % GRID) + Math.random()) / GRID;
    const v = (Math.floor(cell / GRID) + Math.random()) / GRID;
    const p = patch.at(u, v);
    const du = sub(patch.at(clamp01(u + e), v), patch.at(clamp01(u - e), v));
    const dv = sub(patch.at(u, clamp01(v + e)), patch.at(u, clamp01(v - e)));
    cloud.pos.set(p, n * 3);
    cloud.nor.set(unit(cross(du, dv)), n * 3);
    cloud.col.set(typeof patch.color === "function" ? patch.color(u, v, p) : patch.color, n * 3);
  }
  return finish(cloud);
}

/** Center, scale to radius 1, and order points so that morphs flow instead of scrambling. */
export function finish(cloud: Cloud): Cloud {
  const { pos } = cloud;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i++) {
    min[i % 3] = Math.min(min[i % 3], pos[i]);
    max[i % 3] = Math.max(max[i % 3], pos[i]);
  }
  for (let i = 0; i < pos.length; i++) pos[i] -= (min[i % 3] + max[i % 3]) / 2;
  let radius = 0;
  for (let i = 0; i < pos.length; i += 3) {
    radius = Math.max(radius, Math.hypot(pos[i], pos[i + 1], pos[i + 2]));
  }
  for (let i = 0; i < pos.length; i++) pos[i] /= radius || 1;

  const key = new Float32Array(POINTS);
  for (let n = 0; n < POINTS; n++) {
    const band = Math.floor((pos[n * 3 + 1] + 1) * 16);
    key[n] = band * 10 + Math.atan2(pos[n * 3 + 2], pos[n * 3]);
  }
  const order = Uint32Array.from({ length: POINTS }, (_, n) => n).sort((a, b) => key[a] - key[b]);
  const sorted = emptyCloud();
  order.forEach((from, to) => {
    for (let k = 0; k < 3; k++) {
      sorted.pos[to * 3 + k] = pos[from * 3 + k];
      sorted.nor[to * 3 + k] = cloud.nor[from * 3 + k];
      sorted.col[to * 3 + k] = cloud.col[from * 3 + k];
    }
  });
  return sorted;
}

/* Building blocks for the hand-made models. */

const TAU = Math.PI * 2;

export const ellipsoid = (c: Vec, r: Vec, color: Patch["color"]): Patch => ({
  color,
  at: (u, v) => {
    const s = Math.sin(v * Math.PI);
    return [
      c[0] + r[0] * s * Math.cos(u * TAU),
      c[1] + r[1] * Math.cos(v * Math.PI),
      c[2] + r[2] * s * Math.sin(u * TAU),
    ];
  },
});

/** Two axes at right angles to a direction. */
function frame(dir: Vec): [Vec, Vec] {
  const side = unit(cross(dir, Math.abs(dir[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
  return [side, cross(dir, side)];
}

const around = (p: Vec, [side, up]: [Vec, Vec], angle: number, r: number): Vec => {
  const c = Math.cos(angle) * r;
  const s = Math.sin(angle) * r;
  return [p[0] + c * side[0] + s * up[0], p[1] + c * side[1] + s * up[1], p[2] + c * side[2] + s * up[2]];
};

/** A tube swept along a path. `radius` gets the position along it and the angle around it. */
export const tube = (
  path: (t: number) => Vec,
  radius: (t: number, angle: number) => number,
  color: Patch["color"],
): Patch => ({
  color,
  at: (u, v) => {
    const axes = frame(unit(sub(path(v + 1e-3), path(v - 1e-3))));
    return around(path(v), axes, u * TAU, radius(v, u * TAU));
  },
});

/** Closed cylinder or cone from a to b. */
export const cylinder = (a: Vec, b: Vec, ra: number, rb: number, color: Patch["color"]): Patch => {
  const axes = frame(unit(sub(b, a)));
  const cap = 1 / 12;
  return {
    color,
    at: (u, v) => {
      const t = clamp01((v - cap) / (1 - 2 * cap));
      const r = (ra + (rb - ra) * t) * clamp01(Math.min(v, 1 - v) / cap);
      const p: Vec = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
      return around(p, axes, u * TAU, r);
    },
  };
};

/** A six-sided solid from two opposite faces. */
export const slab = (lo: Quad, hi: Quad, color: Patch["color"]): Patch[] => {
  const sides = [0, 1, 2, 3].map((i): Quad => [lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i]]);
  return [lo, hi, ...sides].map(([a, b, c, d]) => ({
    color,
    at: (u, v) => {
      const mix = (k: number) => (a[k] * (1 - u) + b[k] * u) * (1 - v) + (d[k] * (1 - u) + c[k] * u) * v;
      return [mix(0), mix(1), mix(2)];
    },
  }));
};
