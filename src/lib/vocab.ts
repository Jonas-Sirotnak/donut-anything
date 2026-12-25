// Server only: these datasets are far too big to send to the browser.
import { icons as colorLogos } from "@iconify-json/logos";
import { icons as extraBrands } from "@iconify-json/simple-icons";
import { icons as flags } from "@iconify-json/flag";
import { icons as gameIcons } from "@iconify-json/game-icons";
import emojiKeywords from "emojilib";
import * as simpleIcons from "simple-icons";
import brandData from "simple-icons/icons.json";
import type { Answer, Match } from "./match";
import { MODEL_NAMES } from "./models";
import { BRAND_NICKNAMES, PREFERRED } from "./preferred";

interface Name {
  words: string[];
  joined: string;
  bonus: number;
  /** Shown in place of the official name when this is the name that matched. */
  label?: string;
}

interface Entry {
  id: string;
  name: string;
  kind: Match["kind"];
  names: Name[];
  keywords: string[];
  art: () => Pick<Match, "emoji" | "svg">;
}

/** Between equally good matches, prefer the ones that look best. */
const BONUS = { model: 0.15, preferred: 0.12, emoji: 0.08, brand: 0.05, icon: 0 };

/** Words that describe a thing without naming it, so "clown mask" and "red car" still land. */
const FILLER = new Set(
  (
    "mask face head symbol sign thing object icon emoji picture 3d big small little tiny huge giant cute cool old new " +
    "red orange yellow green blue purple pink black white brown gold golden silver grey gray"
  ).split(" "),
);
const BRAND_WORDS = new Set(["logo", "brand", "company", "app", "website"]);

function toWords(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f'’]/g, "")
    .replace(/\+/g, " plus ")
    .replace(/#/g, " sharp ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
}

const toName = (text: string, bonus: number): Name => {
  const words = toWords(text);
  return { words, joined: words.join(""), bonus };
};

const titleCase = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/* Pictures */

interface IconSet {
  icons: Record<string, { body: string; width?: number; height?: number; left?: number; top?: number }>;
  width?: number;
  height?: number;
}

function svgFrom(set: IconSet, key: string, color: string): string {
  const icon = set.icons[key];
  const w = icon.width ?? set.width ?? 16;
  const h = icon.height ?? set.height ?? 16;
  const box = `${icon.left ?? 0} ${icon.top ?? 0} ${w} ${h}`;
  const names = 'xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"';
  return `<svg ${names} viewBox="${box}" width="${w}" height="${h}">${icon.body.replaceAll("currentColor", color)}</svg>`;
}

function brightness(hex: string): number {
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
  return 0.3 * r + 0.59 * g + 0.11 * b;
}

/** Black logos would vanish on the dark page, so they get a light version. */
const visible = (hex: string) => (brightness(hex) < 62 ? "#eceef5" : `#${hex}`);

const logoKeys = new Map(Object.keys(colorLogos.icons).map((key) => [key.replaceAll("-", ""), key]));

/** The full-color logo, if there is a compact one that isn't just black. */
function colorLogo(slug: string): string | null {
  for (const key of [logoKeys.get(`${slug}icon`), logoKeys.get(slug)]) {
    if (!key) continue;
    const icon = colorLogos.icons[key];
    const ratio = (icon.width ?? colorLogos.width ?? 256) / (icon.height ?? colorLogos.height ?? 256);
    const colors = [...icon.body.matchAll(/#([\da-f]{6}|[\da-f]{3})\b/gi)].map((m) => brightness(m[1]));
    const named = /(?:fill|stop-color)="(?:red|gold|orange|tomato)"/.test(icon.body);
    if (ratio > 0.55 && ratio < 1.7 && (named || colors.some((b) => b > 62 && b < 245))) {
      return svgFrom(colorLogos, key, "#fff");
    }
  }
  return null;
}

/** Windows has no flag emoji, so flags come from pictures instead. */
function flagFor(emoji: string): string | null {
  const letters = [...emoji].map((c) => c.codePointAt(0)! - 0x1f1e6);
  if (letters.length !== 2 || letters.some((n) => n < 0 || n > 25)) return null;
  const key = `${letters.map((n) => String.fromCharCode(97 + n)).join("")}-4x3`;
  return key in flags.icons ? svgFrom(flags, key, "#fff") : null;
}

/* Entries */

function build(): Entry[] {
  const entries: Entry[] = [];

  for (const names of MODEL_NAMES) {
    entries.push({
      id: `model:${names[0]}`,
      name: titleCase(names[0]),
      kind: "model",
      names: names.map((n) => toName(n, BONUS.model)),
      keywords: [],
      art: () => ({}),
    });
  }

  const nicknames = new Map<string, string[]>();
  for (const [word, emoji] of Object.entries(PREFERRED)) {
    nicknames.set(emoji, [...(nicknames.get(emoji) ?? []), word]);
  }
  for (const [emoji, words] of Object.entries(emojiKeywords as unknown as Record<string, string[]>)) {
    const [first = emoji, ...keywords] = words.map((w) => w.toLowerCase().replaceAll("_", " "));
    const flag = flagFor(emoji);
    const name = flag ? first.replace(/^flag:? /, "") : first;
    entries.push({
      id: `emoji:${emoji}`,
      name: titleCase(name),
      kind: "emoji",
      names: [
        toName(name, BONUS.emoji),
        ...(nicknames.get(emoji) ?? []).map((n) => ({ ...toName(n, BONUS.preferred), label: titleCase(n) })),
      ],
      keywords,
      art: () => (flag ? { svg: flag } : { emoji }),
    });
  }

  const bySlug = new Map(Object.values(simpleIcons).map((icon) => [icon.slug, icon]));
  const brands = brandData as { title: string; slug: string; hex: string; aliases?: { aka?: string[] } }[];
  for (const { title, slug, hex, aliases } of brands) {
    const path = bySlug.get(slug)?.path;
    if (!path) continue;
    entries.push({
      id: `brand:${slug}`,
      name: title,
      kind: "brand",
      names: [title, slug, ...(aliases?.aka ?? []), ...(BRAND_NICKNAMES[slug] ?? [])].map((n) => toName(n, BONUS.brand)),
      keywords: [],
      art: () => ({
        svg:
          colorLogo(slug) ??
          `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24"><path fill="${visible(hex)}" d="${path}"/></svg>`,
      }),
    });
  }
  // Logos the main set has dropped, such as Amazon and Adobe. These come with only a short name.
  for (const slug of Object.keys(extraBrands.icons)) {
    if (bySlug.has(slug)) continue;
    const name = (logoKeys.get(slug)?.replaceAll("-", " ") ?? slug).replace(/^(adobe|affinity|amazon|aws|azure|google|microsoft|windows|xbox)(?=\w)/, "$1 ");
    entries.push({
      id: `brand:${slug}`,
      name: slug === "openai" ? "OpenAI" : name.split(" ").map(titleCase).join(" "),
      kind: "brand",
      names: [name, ...(BRAND_NICKNAMES[slug] ?? [])].map((n) => toName(n, BONUS.brand)),
      keywords: [],
      art: () => ({ svg: colorLogo(slug) ?? svgFrom(extraBrands, slug, "#eceef5") }),
    });
  }

  for (const key of Object.keys(gameIcons.icons)) {
    const name = key.replaceAll("-", " ").replace(/ \d+$/, "");
    let hue = 0;
    for (const c of key) hue = (hue * 31 + c.charCodeAt(0)) % 360;
    entries.push({
      id: `icon:${key}`,
      name: titleCase(name),
      kind: "icon",
      names: [toName(name, BONUS.icon)],
      keywords: [],
      art: () => ({ svg: svgFrom(gameIcons, key, `hsl(${hue}, 80%, 72%)`) }),
    });
  }
  return entries;
}

let cached: Entry[] | null = null;
const vocabulary = () => (cached ??= build());

/* Matching */

/** Are two words the same apart from a typo or two? Swapped neighbours count as one typo. */
function isTypo(a: string, b: string): boolean {
  if (a[0] !== b[0] || Math.min(a.length, b.length) < 4 || Math.max(a.length, b.length) < 5) return false;
  const allowed = Math.max(a.length, b.length) >= 8 ? 2 : 1;
  if (Math.abs(a.length - b.length) > allowed) return false;
  let before: number[] = [];
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        next[j] = Math.min(next[j], before[j - 2] + 1);
      }
    }
    before = row;
    row = next;
  }
  return row[b.length] <= allowed;
}

function singular(word: string): string {
  if (word.length < 4) return word;
  if (word.endsWith("ies")) return word.slice(0, -3) + "y";
  if (/(ch|sh|x|ss)es$/.test(word)) return word.slice(0, -2);
  return /[^s]s$/.test(word) ? word.slice(0, -1) : word;
}

function wordScore(word: string, isLast: boolean, name: Name, keywords: string[]): number {
  let best = 0;
  for (const other of name.words) {
    if (word === other) return 1;
    if (singular(word) === singular(other)) best = Math.max(best, 0.97);
    else if (isTypo(word, other)) best = Math.max(best, 0.85);
    else if (isLast && word.length >= 3 && other.startsWith(word)) {
      // Three letters are enough to suggest something, but not to be sure of it.
      const start = word.length === 3 ? 0.4 : 0.55;
      best = Math.max(best, start + (0.35 * word.length) / other.length);
    }
  }
  // Earlier keywords describe an emoji better than later ones.
  const at = best < 0.78 ? keywords.indexOf(word) : -1;
  return at < 0 ? best : Math.max(best, 0.78 - Math.min(0.06, at * 0.01));
}

/** How well a name fits what was typed, from 0 to 1. */
function nameScore(query: string[], joined: string, name: Name, keywords: string[]): number {
  if (joined === name.joined) return 1;
  let whole = 0;
  if (isTypo(joined, name.joined)) whole = 0.88;
  else if (joined.length >= 2 && name.joined.startsWith(joined)) {
    whole = 0.5 + (0.35 * joined.length) / name.joined.length;
  }
  const onlyFiller = query.every((w) => FILLER.has(w));
  let total = 0;
  let sum = 0;
  query.forEach((word, i) => {
    const weight = FILLER.has(word) && !onlyFiller ? 0.15 : 1;
    total += weight;
    sum += weight * wordScore(word, i === query.length - 1, name, keywords);
  });
  const extra = Math.max(0, name.words.length - query.length);
  return Math.max(whole, (sum / total) * 0.98 - Math.min(0.15, extra * 0.05));
}

const SURE = 0.7;
const MAYBE = 0.45;

const toMatch = (e: Entry, name = e.name): Match => ({ id: e.id, name, kind: e.kind, ...e.art() });

export function search(text: string, limit = 6): Answer {
  const direct = vocabulary().find((e) => e.id === text || e.id === `emoji:${text}`);
  if (direct) return { sure: true, matches: [toMatch(direct)] };

  let query = toWords(text);
  if (query.length > 1 && ["a", "an", "the", "my"].includes(query[0])) query = query.slice(1);
  const named = query.filter((w) => !BRAND_WORDS.has(w));
  const brandsOnly = named.length > 0 && named.length < query.length;
  if (brandsOnly) query = named;
  // Plain numbers look best as big digits.
  if (!query.some((w) => /\p{L}/u.test(w))) return { sure: false, matches: [] };

  const joined = query.join("");
  const found: { entry: Entry; label?: string; fit: number; rank: number }[] = [];
  for (const entry of vocabulary()) {
    if (brandsOnly && entry.kind !== "brand") continue;
    let fit = 0;
    let rank = 0;
    let label: string | undefined;
    for (const name of entry.names) {
      const score = nameScore(query, joined, name, entry.keywords);
      if (score + name.bonus > rank) {
        fit = score;
        rank = score + name.bonus;
        label = name.label;
      }
    }
    if (fit >= MAYBE) found.push({ entry, label, fit, rank });
  }
  found.sort((a, b) => b.rank - a.rank || a.entry.name.length - b.entry.name.length);

  const seen = new Set<string>();
  const top = found.filter(({ entry }) => {
    const key = `${entry.kind}:${entry.name}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { sure: (top[0]?.fit ?? 0) >= SURE, matches: top.slice(0, limit).map((f) => toMatch(f.entry, f.label)) };
}
