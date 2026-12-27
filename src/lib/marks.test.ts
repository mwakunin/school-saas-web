import { expect, it } from "vitest";

import { type OnRoll, partsOf, place, readBox, readCells, savedBoxes, tidied, toScores, unsaved } from "./marks";

const pupil = (enrollmentId: string, admissionNumber: string): OnRoll =>
  ({ enrollmentId, admissionNumber, studentId: enrollmentId, givenName: enrollmentId, middleNames: null, familyName: "", startedOn: "2026-01-05", endedOn: null });
const roll = [pupil("a", "2024/007"), pupil("b", "2024/011"), pupil("c", "2025/002")];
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

it("sends only what differs, and keeps the comment on it", () => {
  const marked = { maxScore: 30, scores: [score("a", { rawScore: "24.00", comment: "Neat" }), score("b", { isAbsent: true }), score("c", { rawScore: "9.00" })] };
  const typed = { "a:": "25", "b:": "ABS", "c:": "" };
  const boxes = unsaved(typed, savedBoxes(marked), 30);
  expect(toScores(boxes, marked)).toEqual([
    { enrollmentId: "a", isAbsent: false, rawScore: 25, comment: "Neat" },
    { enrollmentId: "c", isAbsent: false },
  ]);
});

it("leaves one pasted figure to its box, and splits a column", () => {
  expect(readCells("23")).toBeNull();
  expect(readCells("23\n")).toBeNull();
  expect(readCells("23\r\n\r\n19\r\n")).toEqual([["23"], [""], ["19"]]);
});

it("puts a pasted column down the class from where it was pasted", () => {
  expect(place([["23"], ["19"], ["4"]], roll, [null], { row: 1, column: 0 })).toEqual({
    boxes: { "b:": "23", "c:": "19" },
    pupils: 2,
    byNumber: false,
    strangers: [],
    over: 1,
  });
  // Across too, and no further than the last column.
  expect(place([["ME", "EE", "1"]], roll, ["p", "q", "r"], { row: 0, column: 1 }).boxes).toEqual({ "a:q": "ME", "a:r": "EE" });
});

it("goes by admission number when the sheet has them, whatever its order", () => {
  const sheet = [["Adm no", "Name", "Marks"], ["2025-002", "Chebet", "12"], ["2024/007", "Amina", "28"], ["2024/999", "Gone", "3"], ["Average", "", "14"]];
  // Half the rows have to be this class's, or the first column is something else.
  expect(place(sheet.slice(0, 4), roll, [null], { row: 0, column: 0 })).toEqual({
    boxes: { "c:": "12", "a:": "28" },
    pupils: 2,
    byNumber: true,
    strangers: ["2024/999"],
    over: 0,
  });
});
