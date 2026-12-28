import { expect, it } from "vitest";

import { fakeApi } from "@/test/fake-api";

import { partsOf, readBox, savedBoxes, saveScores, tidied, toScores, unsaved } from "./marks";

const score = (enrollmentId: string, over: object) =>
  ({ id: "x", schoolId: "s", assessmentId: "m", enrollmentId, competencyId: null, rawScore: null, level: null, isAbsent: false, comment: null, enteredBy: null, enteredAt: "", ...over });

it("reads a mark however it is written, and says what is wrong with one", () => {
  expect(["23", " 23.5 ", "23,5", "23/30", "0", "abs", "Absent", ""].map(typed => tidied(typed, 30))).toEqual(["23", "23.5", "23.5", "23", "0", "ABS", "ABS", ""]);
  expect(readBox("31", 30)).toEqual({ is: "wrong", why: "More than 30" });
  expect(["-3", "2 3", "23/40", "ME", "12.345"].map(typed => readBox(typed, 30).is)).toEqual(["wrong", "wrong", "wrong", "wrong", "wrong"]);
});

it("reads a level by its number, its letters or its name", () => {
  expect(["1", "ae", "Meeting expectations", "exceeding", "Below"].map(typed => tidied(typed, null))).toEqual(["BE", "AE", "ME", "EE", "BE"]);
  expect(["5", "0", "good"].map(typed => readBox(typed, null).is)).toEqual(["wrong", "wrong", "wrong"]);
});

it("gives a level to each sub-strand, and to a strand that has none", () => {
  const strand = (id: string, code: string | null, title: string, children: ReturnType<typeof partsOf> | object[] = []) =>
    ({ id, code, title, children, parentId: null, sequence: 1, isPlaceholder: false }) as Parameters<typeof partsOf>[0][number];
  const parts = partsOf([strand("n", "1", "Numbers", [strand("n1", "1.1", "Whole numbers"), strand("n2", null, "Fractions (placeholder)")]), strand("g", null, "Geometry")]);
  expect(parts.map(({ id, code, title }) => [id, code, title])).toEqual([["n1", "1.1", "Whole numbers"], ["n2", "1.2", "Fractions"], ["g", "2", "Geometry"]]);
});

it("sends only what differs, with what was there, and keeps the comment on it", () => {
  const marked = { maxScore: 30, scores: [score("a", { rawScore: "24.00", comment: "Neat" }), score("b", { isAbsent: true }), score("c", { rawScore: "9.00" })] };
  const typed = { "a:": "25", "b:": "ABS", "c:": "" };
  const boxes = unsaved(typed, savedBoxes(marked), 30);
  expect(toScores(boxes, marked)).toEqual([
    { enrollmentId: "a", isAbsent: false, rawScore: 25, comment: "Neat", was: { rawScore: 24, level: null, isAbsent: false, comment: "Neat" } },
    { enrollmentId: "c", isAbsent: false, was: { rawScore: 9, level: null, isAbsent: false, comment: null } },
  ]);
});

it("says that somebody was absent, or at which level, when that is changed", () => {
  const marked = { maxScore: null, scores: [score("a", { isAbsent: true }), score("b", { level: "meeting" })] };
  expect(toScores([["a:", "EE"], ["b:", "ABS"]], marked)).toMatchObject([
    { enrollmentId: "a", level: "exceeding", was: { rawScore: null, level: null, isAbsent: true } },
    { enrollmentId: "b", isAbsent: true, was: { rawScore: null, level: "meeting", isAbsent: false } },
  ]);
});

it("says how many are saved when a later part is refused", async () => {
  let calls = 0;
  fakeApi({ "PUT /assessments/m/scores": () => ++calls === 1 ? { status: 200, body: { saved: 500, updated: 0 } } : { status: 409, body: { message: "This assessment is published." } } });
  const sent: number[] = [];
  const all = Array.from({ length: 501 }, (_, at) => ({ enrollmentId: `e${at}`, isAbsent: true }));
  await expect(saveScores("m", all, count => sent.push(count))).rejects.toThrow("This assessment is published.");
  expect(sent).toEqual([500]);
});
