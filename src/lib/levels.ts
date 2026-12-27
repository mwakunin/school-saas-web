import type { paths } from "./api/schema";

type Result = paths["/term-results"]["get"]["responses"][200]["content"]["application/json"][number];

/** A level of the CBE curriculum, as the API names it. */
export type Level = NonNullable<Result["overallLevel"]>;

/** From the lowest up, with the letters schools write for them. */
export const LEVELS: { level: Level; letters: string; name: string }[] = [
  { level: "below_expectation", letters: "BE", name: "Below expectation" },
  { level: "approaching", letters: "AE", name: "Approaching expectation" },
  { level: "meeting", letters: "ME", name: "Meeting expectation" },
  { level: "exceeding", letters: "EE", name: "Exceeding expectation" },
];

export const levelNamed = (level: string | null) => LEVELS.find(one => one.level === level);
