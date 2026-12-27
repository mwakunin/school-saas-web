import { useSearchParams } from "next/navigation";
import { useState } from "react";

/**
 * A choice that is kept in the page's address, so that loading it again, going
 * back to it or sending it to somebody opens on the same one.
 */
export function useKept(name: string): [string | null, (value: string) => void] {
  const asked = useSearchParams().get(name);
  const [chosen, setChosen] = useState(asked);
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
