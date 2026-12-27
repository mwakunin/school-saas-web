import { screen, within } from "@testing-library/react";
import { expect, it } from "vitest";

import { averageOf } from "@/lib/results";
import { fakeApi, show } from "@/test/fake-api";
import { schoolAnswers, signedIn, stream } from "@/test/school";

import Results from "./page";

const list = (body: unknown[]) => ({ status: 200, body });
const subject = (id: string, name: string, code: string, sequence: number) => ({ id, schoolId: "s", gradeLevelId: null, name, code, isCore: true, sequence });
const onRoll = (id: string, givenName: string, familyName: string, endedOn: string | null = null) =>
  ({ enrollmentId: `e-${id}`, studentId: id, admissionNumber: `2024/${id}`, givenName, middleNames: null, familyName, startedOn: "2026-01-05", endedOn });
const result = (pupil: string, learningAreaId: string, meanScore: string | null, overallLevel: string | null = null) =>
  ({ id: `${pupil} ${learningAreaId}`, schoolId: "s", enrollmentId: `e-${pupil}`, termId: "t1", learningAreaId, meanScore, streamPosition: 1, gradePosition: 1, outOf: 3, overallLevel, levelReduction: "lowest", teacherComment: null, computedAt: "2026-03-20T08:00:00Z" });
const assessment = (id: string, title: string, publishedAt: string | null) =>
  ({ id, schoolId: "s", termId: "t1", learningAreaId: "maths", streamId: "4b", title, kind: "exam", maxScore: 100, weight: null, administeredOn: null, createdBy: null, publishedAt });
const placed = (position: number, pupil: string, name: string, overallMean: number) =>
  ({ position, enrollmentId: `e-${pupil}`, studentId: pupil, admissionNumber: `2024/${pupil}`, name, streamName: "Blue", gradeLevelName: "Grade 4", overallMean, learningAreas: 2 });

const details = (showsPositions: boolean) => ({ status: 200, body: { id: "s", name: "St Mary’s", showsPositions } });
const base = {
  ...signedIn("admin"),
  ...schoolAnswers({ streams: [stream("4b", 4, "Blue"), stream("4g", 4, "Green")] }),
  "GET /school": details(true),
  "GET /learning-areas": list([subject("maths", "Mathematics", "MAT", 1), subject("eng", "English", "ENG", 2), subject("art", "Art", "ART", 3), subject("re", "Religious Education", "RE", 4)]),
  "GET /streams/4b/roll": list([onRoll("a", "Amina", "Hassan"), onRoll("b", "Brian", "Otieno"), onRoll("c", "Chebet", "Rono", "2026-01-20"), onRoll("d", "Dan", "Wafula")]),
  "GET /assessments": list([assessment("opener", "Opener", "2026-03-19T08:00:00Z")]),
  "GET /term-results": list([
    result("a", "maths", "61.50"),
    result("a", "eng", "70.00"),
    result("a", "art", null, "meeting"),
    result("b", "maths", "80.00"),
    result("b", "eng", "71.00"),
    result("c", "maths", "40.00"),
  ]),
  "GET /merit-list": list([placed(1, "b", "Brian Otieno", 75.5), placed(2, "a", "Amina Hassan", 65.75), placed(3, "c", "Chebet Rono", 40)]),
};

const names = () => within(screen.getByRole("table")).getAllByRole("link").map(link => link.textContent);

it("averages subjects without counting a missing one", () => {
  expect(averageOf(["61.50", null, "70.00", undefined])).toBe(65.75);
  expect(averageOf([null])).toBeNull();
});

it("puts a class in order, whoever left during the term and whoever has no marks included", async () => {
  fakeApi(base);
  const { user } = show(<Results />);
  await screen.findByRole("table");
  expect(names()).toEqual(["Brian Otieno", "Amina Hassan", "Chebet Rono", "Dan Wafula"]);
  expect(screen.getByText("Left the class during the term")).toBeTruthy();
  const amina = within(screen.getByRole("row", { name: /Amina/ }));
  expect(amina.getAllByRole("cell").map(cell => cell.textContent)).toEqual(["2", "61.50", "70.00", "MEMeeting expectation", "65.75"]);
  // Nobody has a result in it.
  expect(screen.queryByRole("columnheader", { name: "Religious Education" })).toBeNull();
  expect(within(screen.getByRole("row", { name: /Class average/ })).getAllByRole("cell").map(cell => cell.textContent)).toEqual(["", "60.50", "70.50", "–", "60.42"]);

  await user.selectOptions(screen.getByLabelText("In order of"), "Name");
  expect(names()).toEqual(["Amina Hassan", "Brian Otieno", "Chebet Rono", "Dan Wafula"]);
});

it("never asks for or shows an order where the school publishes none", async () => {
  const calls = fakeApi({ ...base, "GET /school": details(false) });
  show(<Results />);
  await screen.findByRole("table");
  expect(names()[0]).toBe("Amina Hassan");
  expect(screen.queryByText("Place")).toBeNull();
  expect(screen.queryByText(/in order/)).toBeNull();
  expect(calls.some(call => call.to === "GET /merit-list")).toBe(false);
});

it("says what is not counted, and works it out by the rule used before", async () => {
  const calls = fakeApi({
    ...base,
    "GET /assessments": list([assessment("opener", "Opener", "2026-03-19T08:00:00Z"), assessment("mid", "Mid-term", "2026-03-21T08:00:00Z"), assessment("end", "End of term", null)]),
    "POST /term-results/compute": { status: 200, body: { enrolments: 4, results: 6, positionsRanked: 6, cleared: 0 } },
  });
  const { user } = show(<Results />);
  expect(await screen.findByText(/Finished since then: Mid-term \(Mathematics\)/)).toBeTruthy();
  expect(screen.getByText(/still being marked: End of term \(Mathematics\)/)).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Work out the results of Term 1, 2026" }));
  expect(screen.getByText(/Parents who use their pages see/)).toBeTruthy();
  expect(screen.getByRole<HTMLSelectElement>("combobox", { name: /level, from its strands/ }).value).toBe("lowest");
  await user.click(screen.getByRole("button", { name: "Work them out" }));
  expect(await screen.findByText("Worked out for the 4 pupils of Term 1, 2026.")).toBeTruthy();
  expect(calls.find(call => call.to === "POST /term-results/compute")?.body).toEqual({ termId: "t1", levelReduction: "lowest" });
  // What is on the page is asked for again.
  expect(calls.filter(call => call.to === "GET /term-results").length).toBeGreaterThan(1);
});

it("shows a teacher a whole grade, and gives them nothing to work out", async () => {
  const calls = fakeApi({ ...base, ...signedIn("teacher"), "GET /term-results": list([]) });
  const { user } = show(<Results />);
  expect(await screen.findByText(/not worked out yet for Grade 4 Blue. 1 assessment is finished. The head works them out/)).toBeTruthy();
  expect(screen.queryByRole("button")).toBeNull();
  await user.selectOptions(screen.getByLabelText("Class"), "All of Grade 4, in order");
  expect(await screen.findByRole("table", { name: "Grade 4 in order, Term 1, 2026" })).toBeTruthy();
  expect(calls.findLast(call => call.to === "GET /merit-list")?.query).toEqual({ termId: "t1", gradeLevelId: "g4" });
  expect(new URLSearchParams(window.location.search).get("class")).toBe("grade:g4");
});
