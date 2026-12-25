"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import type { Match } from "@/lib/match";
import { lookUp } from "@/lib/resolve";

const KIND: Record<Match["kind"], string> = {
  model: "3D model",
  emoji: "Emoji",
  brand: "Brand",
  icon: "Icon",
};

/** What a row in the list does: use a match, or spell the text out in letters. */
type Option = { match: Match } | { letters: string };

interface Props {
  ideas: string[];
  onPick: (choice: Match | string, typed: string) => void;
}

function Picture({ match }: { match: Match }) {
  if (match.svg) {
    // As an image, so nothing inside the file can run.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`data:image/svg+xml,${encodeURIComponent(match.svg)}`} alt="" />;
  }
  return <span aria-hidden="true">{match.emoji ?? "◆"}</span>;
}

export default function SearchBox({ ideas, onPick }: Props) {
  const [text, setText] = useState("");
  const [found, setFound] = useState<{ query: string; options: Option[] }>({ query: "", options: [] });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  const query = text.trim();
  const { options } = found;
  const visible = open && query !== "" && options.length > 0;

  useEffect(() => {
    if (!open || !query) return;
    const control = new AbortController();
    const timer = setTimeout(async () => {
      const answer = await lookUp(query, control.signal);
      if (control.signal.aborted) return;
      const matches: Option[] = answer.matches.map((match) => ({ match }));
      const letters: Option = { letters: query };
      // The first row is always what Enter will do.
      setFound({ query, options: answer.sure ? [...matches, letters] : [letters, ...matches] });
      setActive(0);
    }, 90);
    return () => {
      clearTimeout(timer);
      control.abort();
    };
  }, [query, open]);

  const choose = async (typed: string, option?: Option) => {
    setOpen(false);
    let choice: Match | string = typed;
    if (option) {
      choice = "match" in option ? option.match : `"${option.letters}"`;
    } else {
      const answer = await lookUp(typed);
      if (answer.sure) choice = answer.matches[0];
    }
    onPick(choice, typed);
    // Swap what was typed for the name it was recognised as.
    const name = typeof choice === "string" ? typed : choice.name;
    setText(name);
    if (name.toLowerCase() !== typed.toLowerCase() && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      input.current?.animate([{ opacity: 0, transform: "translateY(14px)" }, {}], {
        duration: 450,
        easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
      });
    }
    requestAnimationFrame(() => {
      if (document.activeElement === input.current) input.current?.select();
    });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    // Someone who types quickly can press Enter before the list has caught up.
    if (query) void choose(query, visible && found.query === query ? options[active] : undefined);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") setOpen(false);
    if (!visible || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
    e.preventDefault();
    const step = e.key === "ArrowDown" ? 1 : -1;
    setActive((active + step + options.length) % options.length);
  };

  return (
    <>
      <form onSubmit={submit}>
        <label htmlFor="thing">Turn it into</label>
        <input
          id="thing"
          ref={input}
          role="combobox"
          aria-expanded={visible}
          aria-controls="matches"
          aria-autocomplete="list"
          aria-activedescendant={visible ? `match-${active}` : undefined}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
          onBlur={() => setOpen(false)}
          placeholder="a clown mask"
          maxLength={40}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="go"
        />
        <button type="submit">Spin it</button>
        <div id="matches" role="listbox" aria-label="Matches" className="matches" hidden={!visible}>
          {options.map((option, i) => (
            <div
              key={"match" in option ? option.match.id : "letters"}
              id={`match-${i}`}
              role="option"
              aria-selected={i === active}
              onPointerMove={() => setActive(i)}
              // Keep focus in the input, so the list doesn't close before the click lands.
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => void choose(query, option)}
            >
              {"match" in option ? (
                <>
                  <Picture match={option.match} />
                  <b>{option.match.name}</b>
                  <small>{KIND[option.match.kind]}</small>
                </>
              ) : (
                <>
                  <span aria-hidden="true">Aa</span>
                  <b>{option.letters}</b>
                  <small>3D letters</small>
                </>
              )}
            </div>
          ))}
        </div>
      </form>
      <ul>
        {ideas.map((idea) => (
          <li key={idea}>
            <button type="button" className="quiet" onClick={() => void choose(idea)}>
              {idea}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
