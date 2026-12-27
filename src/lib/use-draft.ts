import { useState } from "react";

/**
 * What somebody has typed and not saved, kept in this browser until it is, so
 * that a lost connection or a closed page does not lose an evening's marks.
 */
export function useDraft(name: string): [Record<string, string>, (change: (draft: Record<string, string>) => Record<string, string>) => void] {
  const place = `draft:${name}`;
  const [draft, setDraft] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(localStorage.getItem(place) ?? "{}");
    }
    catch {
      return {};
    }
  });
  return [draft, change => setDraft((old) => {
    const next = change(old);
    try {
      if (Object.keys(next).length > 0)
        localStorage.setItem(place, JSON.stringify(next));
      else
        localStorage.removeItem(place);
    }
    catch {
      // Full, or forbidden here. It is still on the page.
    }
    return next;
  })];
}
