import { answer, Refusal } from "./api/answer";
import { api } from "./api/client";
import type { Listed } from "./register";
import type { SchoolClass, Stay } from "./school";

/** Where a class goes: into another one, or out of the school when there is no grade after theirs. */
export type Goal = { into: string } | { finished: true };

/** The classes a class usually goes up into: the next grade, in any later year. The one of the same name comes first. */
export function nextClasses(from: SchoolClass, classes: SchoolClass[]): SchoolClass[] {
  return classes
    .filter(one => one.year > from.year && one.gradeLevel.sequence === from.gradeLevel.sequence + 1)
    .toSorted((a, b) => a.year - b.year || Number(b.stream === from.stream) - Number(a.stream === from.stream) || a.stream.localeCompare(b.stream));
}

export interface Left {
  pupil: Listed;
  why: string;
}

/**
 * Moves pupils one at a time, and carries on past one the API refuses. A lost
 * connection stops it: whoever was moved has left the class by then, so
 * starting again takes only the rest. `onEach` hears how far it is and who was
 * refused so far, which is all that is known when it stops.
 */
export async function moveUp({ pupils, goal, on, onEach }: {
  pupils: Listed[];
  goal: Goal;
  /** The first day in the new class, or the last day here. */
  on: string;
  onEach: (count: number, left: Left[]) => void;
}): Promise<void> {
  const left: Left[] = [];
  for (const [done, pupil] of pupils.entries()) {
    const params = { path: { id: pupil.id } };
    const boardingStatus = (pupil.currentEnrollment?.boardingStatus ?? "day") as Stay;
    try {
      await ("into" in goal
        ? answer(api.POST("/students/{id}/enrollments", { params, body: { streamId: goal.into, boardingStatus, startedOn: on } }))
        : answer(api.POST("/students/{id}/exit", { params, body: { status: "graduated", exitedOn: on } })));
    }
    catch (error) {
      if (!(error instanceof Refusal) || error.status === 401 || error.status === 403 || error.status >= 500)
        throw error;
      left.push({ pupil, why: error.message });
    }
    onEach(done + 1, [...left]);
  }
}
