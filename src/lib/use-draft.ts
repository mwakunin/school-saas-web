import { useEffect, useRef, useState } from "react";

type Boxes = Record<string, string>;

/** Null where this browser lets nothing be read. */
function load(place: string): Boxes | null {
  let text: string | null;
  try {
    text = localStorage.getItem(place);
  }
  catch {
    return null;
  }
  try {
    return JSON.parse(text ?? "{}");
  }
  catch {
    return {};
  }
}

/** Whether it is kept. A browser can be full, or forbid it. */
function keep(place: string, boxes: Boxes): boolean {
  try {
    if (Object.keys(boxes).length > 0)
      localStorage.setItem(place, JSON.stringify(boxes));
    else
      localStorage.removeItem(place);
    return true;
  }
  catch {
    return false;
  }
}

/**
 * What somebody has typed and not saved, kept in this browser until it is, so
 * that a lost connection or a closed page does not lose an evening's marks.
 * The last of the three is false when the browser would not keep it, and then
 * it is only on the page.
 */
export function useDraft(name: string): [Boxes, (how: (old: Boxes) => Boxes) => void, boolean] {
  const place = `draft:${name}`;
  const [draft, setDraft] = useState(() => ({ boxes: load(place) ?? {}, kept: true }));
  const latest = useRef(draft);

  // The same sheet can be open in another tab.
  useEffect(() => {
    const listen = (event: StorageEvent) => {
      if (event.key !== place && event.key !== null)
        return;
      latest.current = { boxes: load(place) ?? latest.current.boxes, kept: true };
      setDraft(latest.current);
    };
    window.addEventListener("storage", listen);
    return () => window.removeEventListener("storage", listen);
  }, [place]);

  return [draft.boxes, (how) => {
    // From what is kept and not from what is on this page, so that what the other tab has typed since stays.
    const old = (latest.current.kept && load(place)) || latest.current.boxes;
    const boxes = how(old);
    latest.current = { boxes, kept: keep(place, boxes) };
    setDraft(latest.current);
  }, draft.kept];
}

/**
 * A draft that also remembers what each box said when somebody began to type
 * in it. When what is saved has changed since, one of the two is about to be
 * lost, and only a person can say which.
 *
 * `saved` is what the boxes say when nothing is typed, and `read` how something
 * typed reads once it is saved.
 */
export function useWatchedDraft(name: string, saved: Boxes, read: (box: string, text: string) => string) {
  const [draft, change, kept] = useDraft(name);
  const [began, setBegan] = useDraft(`${name}:began`);
  const now = (box: string) => saved[box] ?? "";

  const typed: Boxes = {};
  const crossed = new Set<string>();
  for (const [box, text] of Object.entries(draft)) {
    const was = began[box] ?? now(box);
    // Typed and put back as it was, which says nothing about what it is now.
    if (was !== now(box) && read(box, text) === was)
      continue;
    typed[box] = text;
    if (was !== now(box) && read(box, text) !== now(box))
      crossed.add(box);
  }

  const changeAll = (how: (old: Boxes) => Boxes) => {
    let left: Boxes = {};
    change(old => left = how(Object.fromEntries(Object.entries(old).filter(([box]) => box in typed || !(box in draft)))));
    setBegan(old => Object.fromEntries(Object.keys(left).map(box => [box, (box in typed ? old[box] : undefined) ?? now(box)])));
  };

  return {
    typed,
    kept,
    change: changeAll,
    /** Boxes that say something else now than when somebody began to type in them. */
    crossed,
    /** What is saved stays in it, and what was typed goes. */
    takeTheirs: (box: string) => changeAll(old => Object.fromEntries(Object.entries(old).filter(([one]) => one !== box))),
    /** What was typed stays, by somebody who has seen what is saved. */
    keepMine: (box: string) => setBegan(old => ({ ...old, [box]: now(box) })),
    /** After a save: what arrived is no longer something else that was found there. */
    arrived: (sent: Boxes, saved: Boxes) => setBegan(old => Object.fromEntries(Object.entries(old).map(([box, was]) =>
      [box, sent[box] !== undefined && read(box, sent[box]) === (saved[box] ?? "") ? saved[box] ?? "" : was]))),
  };
}
