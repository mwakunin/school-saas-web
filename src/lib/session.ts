import { Refusal } from "./api/answer";

/**
 * Every tab of a browser shares one session, so signing in or out in one of
 * them changes who the others are asking as. They are told, and start afresh:
 * what one person was shown or had begun must not pass to the next.
 */
export const SESSION_CHANNEL = "session";

// A channel does not hear itself, so one for the whole tab means other tabs only.
const channel = typeof window === "undefined" ? null : new BroadcastChannel(SESSION_CHANNEL);

/** How many times somebody has signed in or out in this browser, as far as this tab knows. */
let changes = 0;
channel?.addEventListener("message", () => changes++);

export function tellOtherTabs(): void {
  changes++;
  channel?.postMessage(null);
}

/**
 * For a job of many requests. Call what it gives before each of them: it throws
 * once somebody has signed in or out since, because the rest would be done in
 * the name of whoever is signed in now.
 */
export function sameSession(): () => void {
  const began = changes;
  return () => {
    if (changes !== began)
      throw new Refusal("Somebody signed in or out in another tab, so this stopped. What was done until then stays done.", 401);
  };
}

/** Returns how to stop listening. */
export function whenAnotherTabChangesIt(start: () => void): () => void {
  channel?.addEventListener("message", start);
  return () => channel?.removeEventListener("message", start);
}
