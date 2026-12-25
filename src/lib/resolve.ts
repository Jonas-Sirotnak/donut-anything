import type { Cloud } from "./cloud";
import { cloudFromEmoji, cloudFromSvg, cloudFromText } from "./inflate";
import type { Answer, Match } from "./match";
import { findModel } from "./models";

export interface Shape {
  label: string;
  kind: Match["kind"] | "text";
  emoji?: string;
  cloud: Cloud;
}

const NOTHING: Answer = { sure: false, matches: [] };
const DIGITS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

/** "number 1" and "number one" both mean the digit itself. */
function asNumber(text: string): string | null {
  const number = text.toLowerCase().match(/^(?:the )?number (\S+)$/)?.[1];
  if (!number) return null;
  const digit = DIGITS.indexOf(number);
  if (digit >= 0) return String(digit);
  return /^-?[\d.,]+$/.test(number) ? number : null;
}

const unquote = (text: string) => text.match(/^["'“„](.+?)["'”“]$/)?.[1];

/** Ask the vocabulary what a piece of text could mean. */
export async function lookUp(text: string, signal?: AbortSignal): Promise<Answer> {
  if (unquote(text) || asNumber(text)) return NOTHING;
  try {
    const response = await fetch(`/api/vocab?q=${encodeURIComponent(text.toLowerCase())}`, { signal });
    return response.ok ? await response.json() : NOTHING;
  } catch {
    // Without the vocabulary, words still work as letters.
    return NOTHING;
  }
}

async function shapeFromMatch(match: Match): Promise<Shape | null> {
  const cloud =
    match.kind === "model"
      ? findModel(match.id.slice("model:".length))?.cloud
      : match.svg
        ? await cloudFromSvg(match.svg)
        : match.emoji && cloudFromEmoji(match.emoji);
  return cloud ? { label: match.name, kind: match.kind, emoji: match.emoji, cloud } : null;
}

function shapeFromText(text: string): Shape | null {
  const label = unquote(text) ?? asNumber(text) ?? text;
  const cloud = cloudFromText(label);
  return cloud && { label, kind: "text", cloud };
}

/** Build the shape for a match from the vocabulary, or for plain text. Quotes force plain letters. */
export async function resolveShape(choice: Match | string): Promise<Shape | null> {
  if (typeof choice !== "string") return (await shapeFromMatch(choice)) ?? shapeFromText(choice.name);
  const text = choice.trim().replace(/\s+/g, " ");
  if (!text) return null;
  const model = findModel(text.toLowerCase());
  if (model) return { label: model.name, kind: "model", cloud: model.cloud };
  const answer = await lookUp(text);
  return (answer.sure && (await shapeFromMatch(answer.matches[0]))) || shapeFromText(text);
}
