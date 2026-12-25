/** One thing from the vocabulary, as sent to the browser. */
export interface Match {
  /** For example "brand:github". Works in the address too: ?q=brand:github */
  id: string;
  name: string;
  kind: "model" | "emoji" | "brand" | "icon";
  /** The picture. Hand-built models have neither. */
  emoji?: string;
  svg?: string;
}

export interface Answer {
  /** True when the first match is good enough to use without asking. */
  sure: boolean;
  matches: Match[];
}
