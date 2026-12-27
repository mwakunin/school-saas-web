import { answer } from "./api/answer";
import { api } from "./api/client";
import { oneByOne, type Refused } from "./one-by-one";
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

/**
 * Moves pupils one at a time. Whoever was moved has left the class, so after a
 * lost connection only the rest are in it.
 */
export function moveUp({ pupils, goal, on, onEach }: {
  pupils: Listed[];
  goal: Goal;
  /** The first day in the new class, or the last day here. */
  on: string;
  onEach: (count: number, left: Refused<Listed>[]) => void;
}): Promise<Refused<Listed>[]> {
  return oneByOne(pupils, (pupil) => {
    const params = { path: { id: pupil.id } };
    const boardingStatus = (pupil.currentEnrollment?.boardingStatus ?? "day") as Stay;
    return "into" in goal
      ? answer(api.POST("/students/{id}/enrollments", { params, body: { streamId: goal.into, boardingStatus, startedOn: on } }))
      : answer(api.POST("/students/{id}/exit", { params, body: { status: "graduated", exitedOn: on } }));
  }, onEach);
}
