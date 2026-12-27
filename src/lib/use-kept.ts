import { useSearchParams } from "next/navigation";
import { useState } from "react";

/**
 * A choice that is kept in the page's address, so that loading it again, going
 * back to it or sending it to somebody opens on the same one. A link to the
 * page without it, such as the one in the header, lets go of it.
 */
export function useKept(name: string): [string | null, (value: string) => void] {
  const asked = useSearchParams().get(name);
  const [chosen, setChosen] = useState(asked);
  // The address follows a choice a moment later, so the choice is drawn from here until the address says another.
  const [before, setBefore] = useState(asked);
  if (asked !== before) {
    setBefore(asked);
    setChosen(asked);
  }
  return [chosen, (value) => {
    setChosen(value);
    const address = new URL(window.location.href);
    if (value)
      address.searchParams.set(name, value);
    else
      address.searchParams.delete(name);
    window.history.replaceState(null, "", address);
  }];
}
