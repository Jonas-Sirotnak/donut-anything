"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import AsciiStage from "@/components/AsciiStage";
import SearchBox from "@/components/SearchBox";
import type { Match } from "@/lib/match";
import { resolveShape, type Shape } from "@/lib/resolve";

const IDEAS = ["banana", "clown mask", "github", "plane", "number 1", "spotify", "skateboard"];

const HOW: Record<Shape["kind"], string> = {
  model: "Built by hand",
  emoji: "Inflated from",
  brand: "Inflated from the logo",
  icon: "Inflated from a game-icons.net icon",
  text: "Cast from the letters",
};

/** The average color of a shape, weighted towards its vivid parts, to tint the page. */
function accentOf(shape: Shape | null): string {
  if (!shape) return "255 128 178";
  const { col } = shape.cloud;
  const sum = [0, 0, 0];
  let weight = 0;
  for (let i = 0; i < col.length; i += 300) {
    const w = 4 + Math.max(col[i], col[i + 1], col[i + 2]) - Math.min(col[i], col[i + 1], col[i + 2]);
    for (let k = 0; k < 3; k++) sum[k] += col[i + k] * w;
    weight += w;
  }
  const mean = sum.map((v) => v / weight);
  const lift = Math.max(1, 225 / Math.max(...mean));
  return mean.map((v) => Math.min(255, Math.round(v * lift))).join(" ");
}

export default function Home() {
  const [shape, setShape] = useState<Shape | null>(null);
  const [typed, setTyped] = useState("");
  const [color, setColor] = useState(true);
  const latest = useRef(0);

  const show = useCallback(async (choice: Match | string, typedText = "") => {
    const id = ++latest.current;
    const next = await resolveShape(choice);
    if (!next || id !== latest.current) return;
    setShape(next);
    setTyped(typedText);
    if (typedText) {
      const link = typeof choice === "string" ? choice : choice.id;
      history.replaceState(null, "", `?q=${encodeURIComponent(link)}`);
    }
  }, []);

  // Always open on the donut, then move on to whatever a shared link asks for.
  useEffect(() => {
    const query = new URLSearchParams(location.search).get("q")?.slice(0, 60);
    const intro = setTimeout(() => void show("donut"), 0);
    const follow = query ? setTimeout(() => void show(query), 1800) : undefined;
    return () => {
      clearTimeout(intro);
      clearTimeout(follow);
    };
  }, [show]);

  const swapped = shape && shape.kind !== "text" && typed && typed.toLowerCase() !== shape.label.toLowerCase();

  return (
    <main style={{ "--accent": accentOf(shape) } as CSSProperties}>
      <AsciiStage
        cloud={shape?.cloud ?? null}
        tumble={!shape || (shape.kind === "model" && shape.label.toLowerCase() === "donut")}
        color={color}
      />

      <header>
        <h1>Donut anything</h1>
        <button type="button" className="quiet" onClick={() => setColor(!color)}>
          Color {color ? "on" : "off"}
        </button>
      </header>

      <section>
        <p className="caption" aria-live="polite">
          {shape && (
            <>
              {swapped && <s>{typed}</s>} <strong>{shape.label}</strong> {HOW[shape.kind]}{" "}
              {shape.kind === "emoji" && (shape.emoji ?? "the flag")}
            </>
          )}
        </p>
        <SearchBox ideas={IDEAS} onPick={(choice, text) => void show(choice, text)} />
      </section>
    </main>
  );
}
