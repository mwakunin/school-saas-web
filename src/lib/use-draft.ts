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
