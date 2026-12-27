import { Refusal } from "./api/answer";

/** Somebody a job was refused for, and why. */
export interface Refused<T> {
  one: T;
  why: string;
}

/**
 * Does something for each, one at a time, and carries on past one the API
 * refuses. A lost connection, or being signed out, stops it: what was done
 * stays done, so starting again has only the rest to do.
 */
export async function oneByOne<T>(all: T[], act: (one: T) => Promise<unknown>, onDone: (count: number) => void): Promise<Refused<T>[]> {
  const refused: Refused<T>[] = [];
  for (const [before, one] of all.entries()) {
    try {
      await act(one);
    }
    catch (error) {
      if (!(error instanceof Refusal) || error.status === 401 || error.status === 403 || error.status >= 500)
        throw error;
      refused.push({ one, why: error.message });
    }
    onDone(before + 1);
  }
  return refused;
}
