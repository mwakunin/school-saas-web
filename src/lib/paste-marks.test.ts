import { expect, it } from "vitest";

import type { OnRoll } from "./marks";
import { type Pasted, place, readCells } from "./paste-marks";

const pupil = (enrollmentId: string, admissionNumber: string): OnRoll =>
  ({ enrollmentId, admissionNumber, studentId: enrollmentId, givenName: enrollmentId, middleNames: null, familyName: "", startedOn: "2026-01-05", endedOn: null });
const roll = [pupil("a", "2024/007"), pupil("b", "2024/011"), pupil("c", "2025/002")];
const first = { row: 0, column: 0 };

/** One mark out of 30, or levels for these parts. */
const marks = (sheet: string[][], at = first) => place(sheet, roll, [null], at, 30) as Pasted;
const levels = (sheet: string[][], parts: string[], at = first) => place(sheet, roll, parts, at, null) as Pasted;
const whyNot = (pasted: object) => (pasted as { why: string }).why;

it("leaves one pasted figure to its box, and splits a column", () => {
  expect(readCells("23")).toBeNull();
  expect(readCells("23\n")).toBeNull();
  expect(readCells("23\r\n\r\n19\r\n")).toEqual([["23"], [""], ["19"]]);
  // The last pupils of a copied column can have nothing.
  expect(readCells("23\r\n\r\n\r\n")).toEqual([["23"], [""], [""]]);
});

it("puts a pasted column down the class from where it was pasted", () => {
  expect(marks([["23"], [""], ["4"], [""]], { row: 1, column: 0 })).toMatchObject({
    boxes: { "b:": "23", "c:": "" },
    pupils: 1,
    byNumber: false,
    // The blank one under it is no pupil.
    over: 1,
  });
  // Across too. A column with nothing in it is not too many.
  expect(levels([["ME", "EE", ""]], ["p", "q", "r"], { row: 0, column: 1 })).toMatchObject({ boxes: { "a:q": "ME", "a:r": "EE" }, columns: [1, 3] });
});

it("puts nothing in by place from a sheet that does not fit", () => {
  expect(whyNot(marks([["Amina", "23"], ["Brian", "19"]]))).toContain("The sheet has 2 columns, and from this box on there is one.");
  expect(whyNot(levels([["1", "2", "3"]], ["p", "q", "r"], { row: 0, column: 1 }))).toContain("from this box on there are 2");
  // One pupil of this class in another class's sheet.
  const other = [["2024/007", "12"], ["2023/100", "28"], ["2023/101", "3"], ["2023/102", "9"]];
  expect(whyNot(marks(other))).toContain("Only 1 of the 4 rows in the sheet starts with an admission number from this class.");
  // The same pupil on every row is still one pupil.
  expect(whyNot(marks([["2024/007", "12"], ["2024/007", "13"], ["2024/007", "14"]]))).toContain("Only 1 of the 3 rows");
});

it("goes by admission number when the sheet has them, whatever its order", () => {
  const sheet = [["Adm no", "Name", "Marks"], ["2025-002", "Chebet", "12"], ["2024/007", "Amina", "28"], ["2024/999", "Gone", "3"], ["", "", ""]];
  expect(marks(sheet)).toEqual({
    boxes: { "c:": "12", "a:": "28" },
    pupils: 2,
    columns: [0, 1],
    byNumber: true,
    strangers: ["2024/999"],
    twice: [],
    several: false,
    over: 0,
  });
});

it("puts in nothing for a pupil the sheet has twice", () => {
  expect(marks([["2024/007", "12"], ["2024/007", "21"], ["2024/011", "9"], ["2025/002", ""]])).toMatchObject({ boxes: { "b:": "9", "c:": "" }, pupils: 1, twice: ["2024/007"] });
});

it("takes the last column of figures for a mark, and says when there were more", () => {
  expect(marks([["2024/007", "Amina", "11", "17", "28", "Good"], ["2024/011", "Brian", "9", "40", "49", ""]])).toMatchObject({ boxes: { "a:": "28", "b:": "49" }, several: true });
  // Nothing in it is a mark, and it is shown for what it is.
  expect(marks([["2024/007", "Amina"], ["2024/011", "Brian"]]).boxes).toEqual({ "a:": "Amina", "b:": "Brian" });
});

it("does not take the names for levels", () => {
  expect(levels([["2024/007", "Amina", "3", ""], ["2024/011", "Brian", "", "4"]], ["p", "q", "r"])).toMatchObject({ boxes: { "a:p": "3", "a:q": "", "b:p": "", "b:q": "4" }, columns: [0, 2] });
});

it("puts part of a numbered sheet where it was pasted, and the whole of one from the first column", () => {
  const two = [["2024/007", "3", "4"], ["2024/011", "2", "1"]];
  expect(levels(two, ["p", "q", "r"], { row: 0, column: 1 }).boxes).toEqual({ "a:q": "3", "a:r": "4", "b:q": "2", "b:r": "1" });
  expect(levels(two, ["p", "q"], { row: 0, column: 1 }).boxes).toEqual({ "a:p": "3", "a:q": "4", "b:p": "2", "b:q": "1" });
  expect(whyNot(levels(two, ["p", "q", "r"], { row: 0, column: 2 }))).toContain("The sheet has 2 columns of levels, and from this box on there is one.");
  // All the strands, where one is on the page.
  expect(whyNot(levels(two, ["p"]))).toContain("2 columns of levels");
  expect(whyNot(levels([["2024/007", "3", "4", "1"], ["2024/011", "2", "1", "1"]], ["p", "q"]))).toContain("3 columns of levels");
});
