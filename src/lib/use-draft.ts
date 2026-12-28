import { useEffect, useRef, useState } from "react";

type Boxes = Record<string, string>;

/** Something typed, and what its box said when somebody began to type in it. */
interface Typing {
  text: string;
  was: string;
}
type Typings = Record<string, Typing>;

/** Null where this browser lets nothing be read. */
function load(place: string): Typings | null {
  let text: string | null;
  try {
    text = localStorage.getItem(place);
  }
  catch {
    return null;
  }
  try {
    const all: Typings = JSON.parse(text ?? "{}");
    // An earlier version of this page kept something else here.
    return Object.fromEntries(Object.entries(all).filter(([, typing]) => typeof typing.text === "string"));
  }
  catch {
    return {};
  }
}

/** Whether it is kept. A browser can be full, or forbid it. */
function keep(place: string, typings: Typings): boolean {
  try {
    if (Object.keys(typings).length > 0)
      localStorage.setItem(place, JSON.stringify(typings));
    else
      localStorage.removeItem(place);
    return true;
  }
  catch {
    return false;
  }
}

/**
 * What is kept in one place in this browser, and how to change it. The last of
 * the three is false when the browser would not keep it, and then it is only
 * on the page.
 */
function useStored(place: string): [Typings, (how: (old: Typings) => Typings) => void, boolean] {
  const [draft, setDraft] = useState(() => ({ typings: load(place) ?? {}, kept: true }));
  const latest = useRef(draft);

  // The same sheet can be open in another tab.
  useEffect(() => {
    const listen = (event: StorageEvent) => {
      if (event.key !== place && event.key !== null)
        return;
      latest.current = { typings: load(place) ?? latest.current.typings, kept: true };
      setDraft(latest.current);
    };
    window.addEventListener("storage", listen);
    return () => window.removeEventListener("storage", listen);
  }, [place]);

  return [draft.typings, (how) => {
    // From what is kept and not from what is on this page, so that what the other tab has typed since stays.
    const old = (latest.current.kept && load(place)) || latest.current.typings;
    const typings = how(old);
    latest.current = { typings, kept: keep(place, typings) };
    setDraft(latest.current);
  }, draft.kept];
}

/**
 * What somebody has typed and not saved, kept in this browser until it is, so
 * that a lost connection or a closed page does not lose an evening's marks.
 *
 * It also remembers what each box said when somebody began to type in it. When
 * what is saved has changed since, one of the two is about to be lost, and
 * only a person can say which. The two are kept as one thing, since what was
 * typed looks safe to save without the other.
 *
 * `saved` is what the boxes say when nothing is typed, and `read` how something
 * typed reads once it is saved.
 *
 * What changes it can come from a page that was drawn some time ago, such as
 * the end of a save. So it looks at what is kept then, and not at what the page
 * showed.
 */
export function useWatchedDraft(name: string, saved: Boxes, read: (box: string, text: string) => string) {
  const [draft, update, kept] = useStored(`draft:${name}`);
  const now = (box: string) => saved[box] ?? "";

  /** Without what was typed and put back as it was, which says nothing about what it is now. */
  const going = (typings: Typings) => Object.entries(typings).filter(([box, { text, was }]) => was === now(box) || read(box, text) !== was);
  const texts = (typings: [string, Typing][]): Boxes => Object.fromEntries(typings.map(([box, { text }]) => [box, text]));

  return {
    typed: texts(going(draft)),
    /** Whether the browser keeps it. */
    kept,
    change: (how: (old: Boxes) => Boxes) => update((all) => {
      const old = going(all);
      const began = new Map(old.map(([box, { was }]) => [box, was]));
      return Object.fromEntries(Object.entries(how(texts(old))).map(([box, text]) => [box, { text, was: began.get(box) ?? now(box) }]));
    }),
    /** Boxes that say something else now than when somebody began to type in them. */
    crossed: new Set(going(draft).filter(([box, { text, was }]) => was !== now(box) && read(box, text) !== now(box)).map(([box]) => box)),
    /** What is saved stays in it, and what was typed goes, if it is still what this page shows. */
    takeTheirs: (box: string) => update(all => Object.fromEntries(Object.entries(all).filter(([one, { text }]) => one !== box || text !== draft[box]?.text))),
    /** What was typed stays, by somebody who has seen what is saved. */
    keepMine: (box: string) => update(all => all[box] ? { ...all, [box]: { ...all[box], was: now(box) } } : all),
    /** After a save: what arrived is no longer something else that was found there. */
    arrived: (sent: Boxes, saved: Boxes) => update(all => Object.fromEntries(Object.entries(all).map(([box, typing]) =>
      [box, sent[box] !== undefined && read(box, sent[box]) === (saved[box] ?? "") ? { ...typing, was: saved[box] ?? "" } : typing]))),
  };
}
