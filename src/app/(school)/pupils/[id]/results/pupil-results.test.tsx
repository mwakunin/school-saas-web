import { screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { comeBackLater, fakeApi, show } from "@/test/fake-api";
import { pupil, schoolAnswers, signedIn, stream, term, YEAR } from "@/test/school";
import { params } from "@/test/setup";

import PupilResults from "./page";

beforeEach(() => {
  params.id = "amina";
});
afterEach(() => {
  vi.useRealTimers();
});

const list = (body: unknown[]) => ({ status: 200, body });
const LAST_YEAR = { id: "y25", schoolId: "s", year: 2025, isCurrent: false };
const subject = (id: string, name: string, sequence: number) => ({ id, schoolId: "s", gradeLevelId: null, name, code: null, isCore: true, sequence });
const result = (learningAreaId: string, meanScore: string | null, overallLevel: string | null = null) =>
  ({ id: learningAreaId, schoolId: "s", enrollmentId: "e", termId: "t", learningAreaId, meanScore, streamPosition: meanScore && 3, gradePosition: 5, outOf: 28, overallLevel, levelReduction: "lowest", teacherComment: null, computedAt: "2026-03-20T08:00:00Z" });
const card = {
  id: "card",
  enrollmentId: "e",
  termId: "t1",
  classTeacherComment: "Reads well.",
  headComment: null,
  attendancePresent: 58,
  attendanceTotal: 62,
  releasedAt: "2026-04-05T08:00:00Z",
  snapshot: {
    showsPositions: true,
    learningAreas: [
      { name: "Mathematics", sequence: 1, meanScore: 60, overallLevel: null, streamPosition: 4, gradePosition: 9, outOf: 28, competencies: [] },
      { name: "Art", sequence: 2, meanScore: null, overallLevel: "meeting", streamPosition: null, gradePosition: null, outOf: null, competencies: [{ title: "Drawing", code: "1.1", level: "exceeding" }] },
    ],
  },
};

const before = { ...pupil.enrollments[0]!, id: "e-25", streamId: "3b", startedOn: "2025-01-06", endedOn: "2025-10-30", stream: { id: "3b", name: "Blue", gradeLevel: { id: "g3", name: "Grade 3", sequence: 3, phase: "primary" as const } } };
const base = {
  ...signedIn("teacher"),
  ...schoolAnswers({
    years: [YEAR, LAST_YEAR],
    terms: [
      term(1, { startsOn: "2026-01-05", endsOn: "2026-04-03" }),
      term(2, { startsOn: "2026-04-27", endsOn: "2026-07-31" }),
      term(3, { startsOn: "2100-08-24", endsOn: "2100-10-30" }),
      { ...term(3, { startsOn: "2025-08-24", endsOn: "2025-10-30" }), id: "t3-25", academicYearId: LAST_YEAR.id },
    ],
    streams: [stream("4b", 4, "Blue"), stream("3b", 3, "Blue", LAST_YEAR.id)],
  }),
  "GET /students/amina": { status: 200, body: { ...pupil, enrollments: [before, ...pupil.enrollments] } },
  "GET /learning-areas": list([subject("maths", "Mathematics", 1), subject("art", "Art", 2), subject("re", "Religious Education", 3)]),
  "GET /school": { status: 200, body: { id: "s", showsPositions: true } },
  "GET /term-results": ({ query }: { query: Record<string, string> }) =>
    list(query.termId === "t1" ? [result("maths", "61.50"), result("art", null, "meeting")] : query.termId === "t2" ? [result("maths", "70.00")] : []),
  "GET /report-cards": ({ query }: { query: Record<string, string> }) => list(query.termId === "t1" ? [card] : []),
};

it("puts a year's terms side by side, with the report cards made in it", async () => {
  const calls = fakeApi(base);
  show(<PupilResults />);
  const table = within(await screen.findByRole("table", { name: "Results in Grade 4 Blue, 2026" }));
  // The third term has not begun.
  expect(table.getAllByRole("columnheader").map(one => one.textContent)).toEqual(["Subject", "Term 1", "Term 2"]);
  expect(table.getAllByRole("row").slice(1).map(row => row.textContent)).toEqual([
    "Mathematics61.503 of 2870.003 of 28",
    "ArtMEMeeting expectation–",
    "Average61.5070.00",
  ]);

  const made = within(screen.getByRole("region", { name: "Report card, Term 1, 2026" }));
  expect(made.getByText(/With the parents since 5 Apr 2026/)).toBeTruthy();
  expect(made.getByRole("link", { name: "Print it" }).getAttribute("href")).toBe("/api/report-cards/card/pdf");
  expect(made.getAllByRole("row").slice(2).map(row => row.textContent)).toEqual(["ArtMEMeeting expectation", "1.1 DrawingEEExceeding expectation"]);
  expect(made.getByText("Present 58 of 62 days.")).toBeTruthy();
  expect(made.getByText("Reads well.")).toBeTruthy();
  expect(made.queryByText("Head")).toBeNull();
  expect(calls.filter(call => call.to === "GET /term-results").every(call => call.query.enrollmentId === "e")).toBe(true);
});

it("goes back to a class of an earlier year", async () => {
  fakeApi(base);
  const { user } = show(<PupilResults />);
  await user.selectOptions(await screen.findByLabelText("Class"), "Grade 3 Blue, 2025");
  expect(await screen.findByText(/no results for Grade 3 Blue, 2025 yet/)).toBeTruthy();
});

it("leaves places out where the school publishes none", async () => {
  fakeApi({ ...base, "GET /school": { status: 200, body: { id: "s", showsPositions: false } }, "GET /report-cards": list([]) });
  show(<PupilResults />);
  await screen.findByRole("table");
  expect(screen.queryByText(/of 28/)).toBeNull();
});

it("says so when a term of it could not be brought up to date", async () => {
  let down = false;
  fakeApi({
    ...base,
    "GET /report-cards": call => down && call.query.termId === "t2" ? { status: 429, body: { message: "Too many requests" } } : base["GET /report-cards"](call),
  });
  show(<PupilResults />);
  await screen.findAllByRole("table");
  expect(screen.queryByText(/could not be refreshed/)).toBeNull();
  down = true;
  comeBackLater();
  expect(await screen.findByText(/could not be refreshed/)).toBeTruthy();
});
