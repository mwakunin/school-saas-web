import { Refusal } from "./api/answer";
import { sameSession } from "./session";

/** Somebody a job was refused for, and why. */
export interface Refused<T> {
  one: T;
  why: string;
}

/**
 * Does something for each, one at a time, and carries on past one the API
 * refuses. A lost connection stops it, and so does anybody signing in or out:
 * what was done stays done, so starting again has only the rest to do. `onEach`
 * hears how far it is and who was refused so far, which is all that is known
 * when it stops.
 */
export async function oneByOne<T>(all: T[], act: (one: T) => Promise<unknown>, onEach: (count: number, refused: Refused<T>[]) => void): Promise<Refused<T>[]> {
  const refused: Refused<T>[] = [];
  const checkSession = sameSession();
  for (const [before, one] of all.entries()) {
    checkSession();
    try {
      await act(one);
    }
    catch (error) {
      if (!(error instanceof Refusal) || error.status === 401 || error.status === 403 || error.status >= 500)
        throw error;
      refused.push({ one, why: error.message });
    }
    onEach(before + 1, [...refused]);
  }
  return refused;
}
