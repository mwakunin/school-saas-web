import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

import { Refusal } from "./api/answer";

/**
 * Sends somebody who is not signed in to sign in and back, from the first
 * thing a set of pages asks the API. Returns the status it was refused with,
 * or null when it was not.
 */
export function useDoor(error: unknown): number | null {
  const router = useRouter();
  const path = usePathname();
  const status = error instanceof Refusal ? error.status : null;

  useEffect(() => {
    if (status === 401)
      router.replace(`/sign-in?next=${encodeURIComponent(path + window.location.search)}`);
  }, [status, path, router]);

  useEffect(() => {
    // The Back button can bring a page back from the browser's memory as it
    // was, after its owner signed out of a shared computer.
    const comeBack = (event: PageTransitionEvent) => {
      if (event.persisted)
        window.location.reload();
    };
    window.addEventListener("pageshow", comeBack);
    return () => window.removeEventListener("pageshow", comeBack);
  }, []);

  return status;
}
