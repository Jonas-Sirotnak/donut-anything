import { cloudFromPatches, cylinder, ellipsoid, slab, tube, type Cloud, type Patch, type Quad, type RGB, type Vec } from "./cloud";

// Space: x right, y up, and the viewer looks from the -z side.
const TAU = Math.PI * 2;
const WHITE: RGB = [240, 243, 250];
const DARK: RGB = [70, 74, 92];
const RED: RGB = [255, 84, 76];
const BROWN: RGB = [150, 98, 60];

function donut(): Patch[] {
  const sprinkles: RGB[] = [[255, 236, 120], [130, 225, 255], [255, 255, 255], [150, 240, 170]];
  return [
    {
      // Same torus as donut.c: tube radius 1, ring radius 2.
      at: (u, v) => {
        const h = Math.cos(v * TAU) + 2;
        return [Math.cos(u * TAU) * h, Math.sin(u * TAU) * h, Math.sin(v * TAU)];
      },
      color: (u, v, p) => {
        const drip = 0.12 + 0.16 * Math.sin(u * TAU * 7) + 0.08 * Math.sin(u * TAU * 3 + 1);
        if (p[2] > drip) return [226, 160, 92];
        const row = Math.floor(v * 26);
        const x = u * 38 + (row % 2) * 0.5;
        const random = Math.abs(Math.sin(Math.floor(x) * 127.1 + row * 311.7) * 43758.5) % 1;
        if (p[2] < -0.3 && random > 0.7 && x % 1 < 0.7 && (v * 26) % 1 < 0.6) {
          return sprinkles[Math.floor(random * 97) % 4];
        }
        return [255, 128, 178];
      },
    },
  ];
}

function banana(): Patch[] {
  const path = (t: number): Vec => {
    const a = -Math.PI / 2 + (t - 0.5) * 2.5;
    return [Math.cos(a) * 1.5, Math.sin(a) * 1.5, 0];
  };
  const radius = (t: number, a: number) => {
    const body = 0.4 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(1, 0.06 + t * 0.94))), 0.45);
    const stem = t > 0.88 ? 0.1 : 0;
    const ends = Math.max(0, Math.min(1, t / 0.02, (1 - t) / 0.01));
    return Math.max(body, stem) * ends * (1 + 0.05 * Math.cos(5 * a));
  };
  return [
    tube(path, radius, (u, v) => {
      if (v < 0.035 || v > 0.975) return [122, 84, 48];
      if (v > 0.88) return [196, 206, 84];
      return [255, 218, 68];
    }),
  ];
}

function plane(): Patch[] {
  const blue: RGB = [92, 164, 255];
  const parts: Patch[] = [
    tube(
      (t) => [-1.7 + 3.4 * t, t < 0.3 ? 0.12 * (1 - t / 0.3) : 0, 0],
      (t) => {
        const tail = Math.min(1, Math.pow(Math.max(0, t) / 0.3, 0.6) + 0.05);
        const nose = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (t - 0.82) / 0.18), 2)));
        return 0.27 * tail * nose;
      },
      (u, v, p) => {
        if (v > 0.9 && v < 0.95 && p[1] > 0.05) return DARK;
        if (v > 0.25 && v < 0.86 && p[1] > 0.04 && p[1] < 0.12 && (v * 34) % 1 < 0.5) return DARK;
        return WHITE;
      },
    ),
  ];
  for (const s of [-1, 1]) {
    const wing = (y: number, tip: number): Quad => [
      [0.5, y, s * 0.15],
      [-0.3, y, s * 0.15],
      [-0.75, tip, s * 1.75],
      [-0.45, tip, s * 1.75],
    ];
    parts.push(...slab(wing(-0.11, 0.05), wing(-0.03, 0.08), blue));
    const tail = (y: number): Quad => [
      [-1.15, y, s * 0.05],
      [-1.55, y, s * 0.05],
      [-1.8, y, s * 0.68],
      [-1.6, y, s * 0.68],
    ];
    parts.push(...slab(tail(0.08), tail(0.14), blue));
    parts.push(cylinder([-0.3, -0.2, s * 0.72], [0.3, -0.2, s * 0.72], 0.1, 0.14, DARK));
  }
  const fin = (z: number): Quad => [
    [-1.0, 0.12, z],
    [-1.6, 0.12, z],
    [-1.88, 0.86, z],
    [-1.6, 0.86, z],
  ];
  parts.push(...slab(fin(-0.04), fin(0.04), RED));
  return parts;
}

function rocket(): Patch[] {
  const glass: RGB = [92, 190, 255];
  const parts: Patch[] = [
    tube(
      (t) => [0, -1.1 + 2.7 * t, 0],
      (t) => {
        const base = Math.min(1, Math.max(0, t) / 0.02);
        const body =
          t < 0.45
            ? 0.75 + 0.25 * Math.sin((t / 0.45) * (Math.PI / 2))
            : Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.45) / 0.55, 2)));
        return 0.5 * base * body;
      },
      (u, v) => (v > 0.74 ? RED : WHITE),
    ),
    cylinder([0, -1.3, 0], [0, -1.05, 0], 0.34, 0.24, DARK),
    ellipsoid([0, -1.5, 0], [0.24, 0.5, 0.24], (u, v) => (v < 0.6 ? [255, 214, 90] : [255, 138, 48])),
    ellipsoid([0, 0.35, -0.42], [0.2, 0.2, 0.12], glass),
    ellipsoid([0, 0.35, 0.42], [0.2, 0.2, 0.12], glass),
  ];
  for (let i = 0; i < 4; i++) {
    const a = ((i + 0.5) / 4) * TAU;
    const corner = (r: number, y: number, w: number): Vec => [
      Math.cos(a) * r - Math.sin(a) * w,
      y,
      Math.sin(a) * r + Math.cos(a) * w,
    ];
    const fin = (w: number): Quad => [
      corner(0.35, -0.2, w),
      corner(0.35, -1.0, w),
      corner(0.95, -1.45, w),
      corner(0.9, -0.85, w),
    ];
    parts.push(...slab(fin(-0.05), fin(0.05), RED));
  }
  return parts;
}

function heart(): Patch[] {
  return [
    {
      color: RED,
      at: (u, v) => {
        const a = u * TAU;
        const s = Math.sin(v * Math.PI);
        const x = 16 * Math.sin(a) ** 3;
        const y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
        return [x * s, y * s, 8 * Math.cos(v * Math.PI)];
      },
    },
  ];
}

function saturn(): Patch[] {
  const tilt = (p: Vec): Vec => [p[0] * 0.985 - p[1] * 0.17, p[0] * 0.17 + p[1] * 0.985, p[2]];
  const globe = ellipsoid([0, 0, 0], [1, 0.94, 1], WHITE);
  return [
    {
      at: (u, v) => tilt(globe.at(u, v)),
      color: (u, v) => (Math.sin(v * 34) > 0.3 ? [226, 172, 104] : [250, 214, 150]),
    },
    {
      at: (u, v) => {
        const r = 1.35 + 0.75 * v;
        return tilt([Math.cos(u * TAU) * r, 0, Math.sin(u * TAU) * r]);
      },
      color: (u, v) => (v > 0.55 && v < 0.66 ? [80, 72, 82] : [196, 176, 220]),
    },
  ];
}

function christmasTree(): Patch[] {
  const parts: Patch[] = [cylinder([0, -1.6, 0], [0, -1.1, 0], 0.2, 0.2, BROWN)];
  const baubles: RGB[] = [RED, [255, 214, 90], [110, 190, 255]];
  const tiers = [
    { y: -1.15, r: 1.05, h: 1.0 },
    { y: -0.5, r: 0.83, h: 0.95 },
    { y: 0.1, r: 0.6, h: 0.95 },
  ];
  tiers.forEach(({ y, r, h }, tier) => {
    parts.push(cylinder([0, y, 0], [0, y + h, 0], r, 0.02, [66, 190, 104]));
    for (let i = 0; i < 6; i++) {
      const a = ((i + tier * 0.5) / 6) * TAU;
      const at: Vec = [Math.cos(a) * r * 0.93, y + 0.06, Math.sin(a) * r * 0.93];
      parts.push(ellipsoid(at, [0.1, 0.1, 0.1], baubles[(i + tier) % 3]));
    }
  });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5 + 0.25) * TAU;
    parts.push(cylinder([0, 1.2, 0], [Math.cos(a) * 0.3, 1.2 + Math.sin(a) * 0.3, 0], 0.11, 0.01, [255, 224, 96]));
  }
  return parts;
}

function snowman(): Patch[] {
  const parts: Patch[] = [
    ellipsoid([0, -0.95, 0], [0.8, 0.72, 0.8], WHITE),
    ellipsoid([0, 0.05, 0], [0.58, 0.54, 0.58], WHITE),
    ellipsoid([0, 0.85, 0], [0.42, 0.4, 0.42], WHITE),
    cylinder([0, 0.84, -0.38], [0, 0.8, -0.85], 0.08, 0.01, [255, 146, 46]),
    cylinder([0, 1.14, 0], [0, 1.2, 0], 0.5, 0.5, DARK),
    cylinder([0, 1.2, 0], [0, 1.65, 0], 0.3, 0.32, (u, v) => (v < 0.35 ? RED : DARK)),
    cylinder([0.5, 0.15, 0], [1.15, 0.6, 0], 0.05, 0.03, BROWN),
    cylinder([-0.5, 0.15, 0], [-1.15, 0.6, 0], 0.05, 0.03, BROWN),
    {
      // Scarf
      color: RED,
      at: (u, v) => {
        const r = 0.38 + 0.11 * Math.cos(v * TAU);
        return [Math.cos(u * TAU) * r, 0.5 + 0.11 * Math.sin(v * TAU), Math.sin(u * TAU) * r];
      },
    },
  ];
  for (const x of [-0.15, 0.15]) parts.push(ellipsoid([x, 0.96, -0.37], [0.06, 0.06, 0.06], DARK));
  for (const y of [-0.1, 0.15]) parts.push(ellipsoid([0, y, -0.57], [0.06, 0.06, 0.06], DARK));
  return parts;
}

function mug(): Patch[] {
  const teal: RGB = [86, 206, 196];
  const wall = (r: number): Patch => ({
    color: teal,
    at: (u, v) => [Math.cos(u * TAU) * r, -0.9 + 1.8 * v, Math.sin(u * TAU) * r],
  });
  const disc = (y: number, r0: number, r1: number, color: RGB): Patch => ({
    color,
    at: (u, v) => {
      const r = r0 + (r1 - r0) * v;
      return [Math.cos(u * TAU) * r, y, Math.sin(u * TAU) * r];
    },
  });
  const handle = (t: number): Vec => {
    const a = (t - 0.5) * Math.PI;
    return [0.74 + Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0];
  };
  return [
    wall(0.8),
    wall(0.68),
    disc(-0.9, 0, 0.8, teal),
    disc(0.9, 0.68, 0.8, teal),
    disc(0.68, 0, 0.68, [150, 92, 52]),
    tube(handle, () => 0.12, teal),
  ];
}

const square = (r: number, y: number): Quad => [
  [-r, y, -r],
  [r, y, -r],
  [r, y, r],
  [-r, y, r],
];

const cube = () => slab(square(1, -1), square(1, 1), [150, 130, 255]);

const sphere = () => [ellipsoid([0, 0, 0], [1, 1, 1], [110, 200, 255])];

const pyramid = () =>
  slab(square(1.2, -0.8), square(0.01, 0.95), (u, v, p) =>
    ((p[1] + 1) * 6) % 1 < 0.14 ? [170, 124, 62] : [244, 200, 112],
  );

const MODELS: { names: string[]; build: () => Patch[] }[] = [
  { names: ["donut", "doughnut", "torus"], build: donut },
  { names: ["banana"], build: banana },
  { names: ["plane", "airplane", "aeroplane", "jet", "aircraft"], build: plane },
  { names: ["rocket", "spaceship", "rocket ship"], build: rocket },
  { names: ["heart", "love"], build: heart },
  { names: ["saturn", "planet"], build: saturn },
  { names: ["christmas tree", "xmas tree", "christmas", "xmas"], build: christmasTree },
  { names: ["snowman"], build: snowman },
  { names: ["coffee", "mug", "cup", "coffee cup", "coffee mug"], build: mug },
  { names: ["cube", "box"], build: cube },
  { names: ["sphere", "ball", "orb"], build: sphere },
  { names: ["pyramid"], build: pyramid },
];

export const MODEL_NAMES = MODELS.map((m) => m.names);

const cache = new Map<string, Cloud>();

/** The hand-built model for a word, if there is one. */
export function findModel(word: string): { name: string; cloud: Cloud } | null {
  const model = MODELS.find((m) => m.names.includes(word));
  if (!model) return null;
  const name = model.names[0];
  let cloud = cache.get(name);
  if (!cloud) {
    cloud = cloudFromPatches(model.build());
    cache.set(name, cloud);
  }
  return { name, cloud };
}
