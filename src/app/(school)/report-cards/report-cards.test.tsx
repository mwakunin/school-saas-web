import { act, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { changesTo, daysOpen, daysProblem, openFor, openProblem, type ReportCard, stillTyped } from "@/lib/report-cards";
import { comeBackLater, fakeApi, Leavable, show, spoken } from "@/test/fake-api";
import { schoolAnswers, signedIn, stream, term } from "@/test/school";
import { went } from "@/test/setup";

import ReportCards from "./page";
import TextCards from "./text/page";

const list = (body: unknown[]) => ({ status: 200, body });
const onRoll = (id: string, givenName: string, familyName: string) =>
  ({ enrollmentId: `e-${id}`, studentId: id, admissionNumber: `2024/${id}`, givenName, middleNames: null, familyName, startedOn: "2026-01-05", endedOn: null });
const result = (pupil: string) =>
  ({ id: pupil, schoolId: "s", enrollmentId: `e-${pupil}`, termId: "t1", learningAreaId: "maths", meanScore: "61.50", streamPosition: 1, gradePosition: 1, outOf: 3, overallLevel: null, levelReduction: "mode_ties_low", teacherComment: null, computedAt: "2026-03-20T08:00:00Z" });
const assessment = (id: string, publishedAt: string | null) =>
  ({ id, schoolId: "s", termId: "t1", learningAreaId: "maths", streamId: "4b", title: id, kind: "exam", maxScore: 100, weight: null, administeredOn: null, createdBy: null, publishedAt });
const card = (pupil: string, over: Partial<ReportCard> = {}): ReportCard => ({
  id: `card-${pupil}`,
  schoolId: "s",
  enrollmentId: `e-${pupil}`,
  termId: "t1",
  pdfUrl: null,
  classTeacherComment: null,
  headComment: null,
  attendancePresent: null,
  attendanceTotal: null,
  finalisedBy: "me",
  finalisedAt: "2026-03-21T08:00:00Z",
  releasedAt: null,
  isOutdated: false,
  snapshot: {
    student: { id: pupil, admissionNumber: `2024/${pupil}`, name: pupil },
    class: { streamName: "Blue", gradeLevelName: "Grade 4" },
    term: { number: 1, startsOn: "2026-01-05", endsOn: "2026-03-28" },
    showsPositions: true,
    learningAreas: [{ name: "Mathematics", sequence: 1, meanScore: 61.5, overallLevel: "meeting", streamPosition: 1, gradePosition: 1, outOf: 3, competencies: [] }],
  },
  ...over,
} as ReportCard);

const mine = { ...stream("4b", 4, "Blue"), classTeacherId: "me" };
const maths = { id: "maths", schoolId: "s", gradeLevelId: null, name: "Mathematics", code: null, isCore: true, sequence: 1 };
const base = {
  ...signedIn("admin"),
  ...schoolAnswers({ streams: [mine, stream("4g", 4, "Green")] as never }),
  "GET /streams/4b/roll": list([onRoll("a", "Amina", "Hassan"), onRoll("b", "Brian", "Otieno"), onRoll("c", "Chebet", "Rono")]),
  "GET /report-cards": list([]),
  "GET /term-results": list([result("a"), result("b")]),
  "GET /assessments": list([assessment("Opener", "2026-03-19T08:00:00Z")]),
  "GET /learning-areas": list([maths, { ...maths, id: "music", name: "Music", gradeLevelId: "g5" }]),
};

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  localStorage.clear();
});

const PATCH = (pupil: string) => `PATCH /report-cards/card-${pupil}`;
const box = (label: string) => screen.getByLabelText<HTMLInputElement>(label);

it("reads what is typed about attendance", () => {
  expect(daysOpen([{ attendanceTotal: 62 }, { attendanceTotal: 40 }, { attendanceTotal: 62 }, { attendanceTotal: null }])).toBe("62");
  expect(daysOpen([])).toBe("");
  expect(daysProblem(" ", "62")).toBeNull();
  expect(daysProblem("62", "62")).toBeNull();
  expect(daysProblem("63", "62")).toBe("More than 62");
  expect(daysProblem("5.5", "62")).toMatch(/whole days/);
  expect(openProblem("", false)).toBeNull();
  expect(openProblem("", true)).toMatch(/how many days/);
  expect(openProblem("0", true)).toMatch(/whole days/);
});

it("sends only what is new, and attendance always whole", () => {
  const saved = card("a", { classTeacherComment: "Good", attendancePresent: 58, attendanceTotal: 62 });
  expect(changesTo(saved, {}, "62")).toBeNull();
  expect(changesTo(saved, { "card-a:teacher": " Good " }, "62")).toBeNull();
  expect(changesTo(saved, { "card-a:teacher": "" }, "62")).toEqual({ classTeacherComment: null });
  expect(changesTo(saved, { "card-a:days": "60" }, "62")).toEqual({ attendancePresent: 60, attendanceTotal: 62 });
  expect(changesTo(saved, { "card-a:days": "" }, "62")).toEqual({ attendancePresent: null, attendanceTotal: null });
  expect(changesTo(saved, { open: "61" }, "62")).toEqual({ attendancePresent: 58, attendanceTotal: 61 });
  // Nobody's days are typed, so how long the school was open belongs on no card.
  expect(changesTo(card("b"), { open: "61" }, "")).toBeNull();
  // Somebody who came late keeps their own number of days when another pupil's is changed.
  const late = card("c", { attendancePresent: 20, attendanceTotal: 30 });
  expect(changesTo(late, { "card-a:days": "60" }, "62")).toBeNull();
  // And it is that number their days are checked against, as it is what is sent with them.
  expect(changesTo(late, { "card-c:days": "31" }, "62")).toEqual({ attendancePresent: 31, attendanceTotal: 30 });
  expect(daysProblem("31", openFor(late, {}, "62"))).toBe("More than 30");
  expect(openFor(late, { open: "61" }, "62")).toBe("61");
  expect(openFor(card("b"), {}, "62")).toBe("62");
  // As the school gives them back.
  expect(changesTo(saved, { "card-a:days": "058", "open": "062" }, "62")).toBeNull();
});

it("lets go of what is typed only once it is on every card it is for", () => {
  const typed = { "open": "062", "card-a:days": "058", "card-b:days": "60", "card-b:teacher": " Good " };
  const a = card("a", { attendancePresent: 58, attendanceTotal: 62 });
  // The other was refused, and has no number of days for the school yet.
  expect(stillTyped(typed, [a, card("b")])).toEqual({ "open": "062", "card-b:days": "60", "card-b:teacher": " Good " });
  expect(stillTyped(typed, [a, card("b", { attendancePresent: 60, attendanceTotal: 40, classTeacherComment: "Good" })])).toEqual({ open: "062" });
  expect(stillTyped(typed, [a, card("b", { attendancePresent: 60, attendanceTotal: 62, classTeacherComment: "Good" })])).toEqual({});
  // Nobody can write on a card its parents have, so it holds nothing back.
  expect(stillTyped({ open: "62" }, [a, card("b", { attendancePresent: 30, attendanceTotal: 40, releasedAt: "2026-03-25T08:00:00Z" })])).toEqual({});
});

it("checks the days of somebody who came late against their own number", async () => {
  const calls = fakeApi({
    ...base,
    "GET /report-cards": list([card("a", { attendancePresent: 58, attendanceTotal: 62 }), card("b", { attendancePresent: 60, attendanceTotal: 62 }), card("c", { attendancePresent: 20, attendanceTotal: 30 })]),
  });
  const { user } = show(<ReportCards />);
  await user.clear(await screen.findByLabelText("Days present, Chebet Rono"));
  await user.type(box("Days present, Chebet Rono"), "31");
  expect(screen.getByText("More than 30.")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Save 1 report card" }));
  expect(calls.some(call => call.to === PATCH("c"))).toBe(false);
});

it("makes the cards of those with results, and says who was refused and who has none", async () => {
  let made: ReportCard[] = [];
  const calls = fakeApi({
    ...base,
    "GET /assessments": list([assessment("Opener", "2026-03-22T08:00:00Z"), assessment("End", null), { ...assessment("Song", null), streamId: null, learningAreaId: "music" }]),
    "GET /report-cards": () => list(made),
    "POST /report-cards/finalise": ({ body }) => {
      if ((body as { enrollmentId: string }).enrollmentId === "e-b")
        return { status: 409, body: { message: "Already finalised" } };
      made = [card("a")];
      return { status: 201, body: made[0] };
    },
  });
  const { user } = show(<ReportCards />);
  expect(await screen.findByText("No report cards are made for Grade 4 Blue in Term 1, 2026 yet.")).toBeTruthy();
  expect(await screen.findByText(/No results, so no report card: Chebet Rono/)).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Make 2 report cards" }));
  expect(screen.getByText(/can be made again when a mark is put right/)).toBeTruthy();
  expect(screen.getByText(/1 assessment is still being marked/)).toBeTruthy();
  expect(calls.some(call => call.to.startsWith("POST"))).toBe(false);

  await user.click(screen.getByRole("button", { name: "Make 2 report cards" }));
  expect(await screen.findByText(/1 report card was not made/)).toBeTruthy();
  expect(screen.getByText(/Already finalised/)).toBeTruthy();
  expect(await screen.findByText("1 report card is made for 3 pupils. The parents have none of them yet.")).toBeTruthy();
  expect(calls.filter(call => call.to === "POST /report-cards/finalise").map(call => call.body)).toEqual([
    { enrollmentId: "e-a", termId: "t1" },
    { enrollmentId: "e-b", termId: "t1" },
  ]);
});

it("makes a card again when a mark was put right, and does not give it to the parents before that", async () => {
  let cards = [card("a", { isOutdated: true, headComment: "Keep it up" }), card("b"), card("c", { isOutdated: true })];
  const calls = fakeApi({
    ...base,
    "GET /report-cards": () => list(cards),
    "POST /report-cards/card-a/remake": () => {
      cards = [{ ...cards[0]!, isOutdated: false }, ...cards.slice(1)];
      return { status: 200, body: cards[0] };
    },
  });
  const { user } = show(<ReportCards />);
  expect(await screen.findByText(/Something on 2 report cards has changed since they were made/)).toBeTruthy();
  expect(screen.getAllByText("Changed since it was made.")).toHaveLength(2);
  await user.click(screen.getByRole("button", { name: "Let the parents see them" }));
  expect(screen.getByText("Not until they are made again: Amina Hassan, Chebet Rono.")).toBeTruthy();
  expect(screen.getAllByRole("checkbox").map(tick => (tick as HTMLInputElement).labels?.[0]?.textContent)).toEqual(["Brian Otieno"]);
  await user.click(screen.getByRole("button", { name: "Go back" }));

  // Chebet has no results any more.
  expect(await screen.findByText(/nothing to make it from again: Chebet Rono/)).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Make 1 report card again" }));
  expect(screen.getByText(/What is written on the ones made already stays/)).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Make 1 report card again" }));
  expect(await screen.findByText(/Something on 1 report card has changed since it was made/)).toBeTruthy();
  expect(calls.filter(call => call.to.startsWith("POST")).map(call => call.to)).toEqual(["POST /report-cards/card-a/remake"]);
  expect(box("Head’s comment, Amina Hassan").value).toBe("Keep it up");
});

it("makes the new and the changed ones in one go, and says who was refused", async () => {
  const calls = fakeApi({
    ...base,
    "GET /report-cards": list([card("b", { isOutdated: true })]),
    "POST /report-cards/finalise": { status: 201, body: card("a") },
    // Released from another computer meanwhile.
    "POST /report-cards/card-b/remake": { status: 409, body: { message: "The parents have this report card already" } },
  });
  const { user } = show(<ReportCards />);
  await user.click(await screen.findByRole("button", { name: "Make 1 report card, and 1 again" }));
  // Nothing on it could be given out, so there is nothing to press for that.
  expect(screen.queryByRole("button", { name: "Let the parents see them" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Make 1 report card, and 1 again" }));
  expect((await screen.findByRole("alert")).textContent).toBe("1 report card was not made:Brian Otieno: The parents have this report card already");
  expect(calls.filter(call => call.to.startsWith("POST")).map(call => call.to)).toEqual(["POST /report-cards/finalise", "POST /report-cards/card-b/remake"]);
});

it("tells the class teacher that the head has to make it again", async () => {
  fakeApi({ ...base, ...signedIn("teacher"), "GET /report-cards": list([card("a", { isOutdated: true })]) });
  show(<ReportCards />);
  expect(await screen.findByText(/It has to be made again before the parents can have it, which the head does\./)).toBeTruthy();
  expect(screen.queryByRole("button", { name: /again/ })).toBeNull();
  // They can go on writing meanwhile.
  expect(box("Class teacher’s comment, Amina Hassan")).toBeTruthy();
});

it("makes and gives out nothing until the results are worked out again", async () => {
  let resultsDueSince: string | null = "2026-03-22T08:00:00Z";
  fakeApi({
    ...base,
    "GET /terms": () => list([term(1, { resultsDueSince }), term(2)]),
    "GET /report-cards": list([card("a"), card("b", { isOutdated: true })]),
  });
  const { user } = show(<Leavable><ReportCards /></Leavable>);
  expect(await screen.findByText(/finished or opened again after the results of Term 1, 2026 were worked out\. Work them out again under/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: /^Make/ })).toBeNull();
  expect(screen.queryByRole("button", { name: "Let the parents see them" })).toBeNull();
  // Writing on them goes on.
  expect(box("Head’s comment, Amina Hassan")).toBeTruthy();

  resultsDueSince = null;
  await user.click(screen.getByRole("button", { name: "Go elsewhere" }));
  await user.click(screen.getByRole("button", { name: "Come back" }));
  expect(await screen.findByRole("button", { name: "Make 1 report card again" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Let the parents see them" })).toBeTruthy();
  expect(screen.queryByText(/Work them out again/)).toBeNull();
});

it("says what came of making the cards although marking is opened again meanwhile", async () => {
  let resultsDueSince: string | null = null;
  fakeApi({
    ...base,
    "GET /terms": () => list([term(1, { resultsDueSince })]),
    "POST /report-cards/finalise": ({ body }) => {
      if ((body as { enrollmentId: string }).enrollmentId === "e-b")
        return "nothing";
      resultsDueSince = "2026-03-22T08:00:00Z";
      return { status: 422, body: { message: "Some results are missing" } };
    },
  });
  const { user } = show(<ReportCards />);
  await user.click(await screen.findByRole("button", { name: "Make 2 report cards" }));
  await user.click(screen.getByRole("button", { name: "Make 2 report cards" }));
  expect(await screen.findByText(/Work them out again under/)).toBeTruthy();
  expect(screen.getByText(/Amina Hassan/).closest("li")?.textContent).toBe("Amina Hassan: Some results are missing");
  expect(screen.getByText(/Some may be made\.$/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: /^Make/ })).toBeNull();
});

it("gives out only what the head was shown, and asks afresh once any of it has changed", async () => {
  let resultsDueSince: string | null = null;
  let cards = [card("a"), card("b"), card("c", { isOutdated: true })];
  fakeApi({ ...base, "GET /terms": () => list([term(1, { resultsDueSince })]), "GET /report-cards": () => list(cards) });
  const { user } = show(<ReportCards />);
  const ticks = () => screen.getAllByRole<HTMLInputElement>("checkbox").map(one => `${one.labels![0]!.textContent} ${one.checked}`);
  await user.click(await screen.findByRole("button", { name: "Let the parents see them" }));
  await user.click(screen.getByRole("checkbox", { name: "Brian Otieno" }));

  // Another head makes the third again.
  cards = cards.map(one => ({ ...one, isOutdated: false }));
  comeBackLater(60_000);
  await waitFor(() => expect(screen.queryByText(/Not until they are made again/)).toBeNull());
  expect(ticks()).toEqual(["Amina Hassan true", "Brian Otieno false"]);

  // Then marking is opened again, and the results are worked out.
  resultsDueSince = "2026-03-22T08:00:00Z";
  comeBackLater(60_000);
  expect(await screen.findByText(/changed while this was open/)).toBeTruthy();
  resultsDueSince = null;
  comeBackLater(60_000);
  await waitFor(() => expect(screen.queryByText(/Work them out again/)).toBeNull());
  expect(screen.queryByRole("button", { name: /^Give the parents/ })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Go back" }));
  await user.click(screen.getByRole("button", { name: "Let the parents see them" }));
  expect(ticks()).toEqual(["Amina Hassan true", "Brian Otieno true", "Chebet Rono true"]);
});

it("says when it could not ask whether results are missing", async () => {
  let down = false;
  fakeApi({ ...base, "GET /terms": () => down ? { status: 500, body: {} } : list([term(1)]), "GET /report-cards": list([card("a")]) });
  show(<ReportCards />);
  await screen.findByLabelText("Head’s comment, Amina Hassan");
  down = true;
  comeBackLater(60_000);
  expect(await screen.findByText(/could not be refreshed/)).toBeTruthy();
});

it("asks again for the cards on coming back from working out the results", async () => {
  let outdated = false;
  fakeApi({ ...base, "GET /report-cards": () => list([card("a", { isOutdated: outdated })]) });
  const { user } = show(<Leavable><ReportCards /></Leavable>);
  await screen.findByLabelText("Head’s comment, Amina Hassan");
  outdated = true;
  await user.click(screen.getByRole("button", { name: "Go elsewhere" }));
  await user.click(screen.getByRole("button", { name: "Come back" }));
  expect(await screen.findByText("Changed since it was made.")).toBeTruthy();
});

it("has the class teacher write the days and their comment, and keeps them until they are saved", async () => {
  let fails = true;
  let cards = [card("a", { headComment: "Keep it up" }), card("b")];
  const calls = fakeApi({
    ...base,
    ...signedIn("teacher"),
    "GET /report-cards": () => list(cards),
    [PATCH("a")]: ({ body }) => {
      if (fails)
        return "nothing";
      cards = [{ ...cards[0]!, ...body as object }, cards[1]!];
      return { status: 200, body: cards[0] };
    },
  });
  const { user } = show(<Leavable><ReportCards /></Leavable>);
  await screen.findByRole("heading", { name: "Comments and attendance" });
  // The head's is the head's.
  expect(screen.queryByLabelText("Head’s comment, Amina Hassan")).toBeNull();
  expect(screen.getByText("Keep it up")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Let the parents see them" })).toBeNull();

  await user.type(box("Days present, Amina Hassan"), "70{Enter}");
  expect(document.activeElement).toBe(box("Days present, Brian Otieno"));
  await user.type(box("Class teacher’s comment, Amina Hassan"), "Reads well.");
  await user.click(screen.getByRole("button", { name: "Save 1 report card" }));
  expect(screen.getByText("Type how many days the school was open.")).toBeTruthy();
  await user.type(box("Days the school was open this term"), "62");
  expect(screen.getByText("More than 62.")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Save 1 report card" }));
  expect(document.activeElement).toBe(box("Days present, Amina Hassan"));
  expect(calls.some(call => call.to === PATCH("a"))).toBe(false);

  await user.clear(box("Days present, Amina Hassan"));
  await user.type(box("Days present, Amina Hassan"), "58");
  await user.click(screen.getByRole("button", { name: "Save 1 report card" }));
  await screen.findByText(/What you typed is kept on this computer/);
  await user.click(screen.getByRole("button", { name: "Go elsewhere" }));
  await user.click(screen.getByRole("button", { name: "Come back" }));

  expect((await screen.findByLabelText<HTMLTextAreaElement>("Class teacher’s comment, Amina Hassan")).value).toBe("Reads well.");
  fails = false;
  await user.click(screen.getByRole("button", { name: "Save 1 report card" }));
  expect(await screen.findByText("Saved.")).toBeTruthy();
  expect(calls.findLast(call => call.to === PATCH("a"))?.body).toEqual({
    classTeacherComment: "Reads well.",
    attendancePresent: 58,
    attendanceTotal: 62,
    was: { classTeacherComment: null, attendancePresent: null, attendanceTotal: null },
  });
  expect(screen.queryByRole("button", { name: /^Save/ })).toBeNull();
  expect(Object.keys(localStorage).filter(key => key.startsWith("draft:"))).toEqual([]);
});

it("sends one save at a time, and says so when the browser does not keep what is typed", async () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("Full", "QuotaExceededError");
  });
  let cards = [card("a")];
  let arrive = () => {};
  const calls = fakeApi({
    ...base,
    "GET /report-cards": () => list(cards),
    [PATCH("a")]: async ({ body }) => {
      await new Promise<void>(resolve => arrive = resolve);
      cards = [{ ...cards[0]!, ...body as object }];
      return { status: 200, body: cards[0] };
    },
  });
  const { user } = show(<ReportCards />);
  await user.type(await screen.findByLabelText("Head’s comment, Amina Hassan"), "Well");
  expect(screen.getByRole("alert").textContent).toContain("This browser cannot keep what you type");
  expect(screen.queryByText(/kept on this computer/)).toBeNull();
  await user.click(screen.getByRole("button", { name: "Save 1 report card" }));
  await user.type(box("Head’s comment, Amina Hassan"), " done");
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Saving 1 of 1…" }).disabled).toBe(true);
  await user.clear(box("Head’s comment, Amina Hassan"));
  // As it was, but the first is still on its way.
  expect(screen.queryByRole("button", { name: "Let the parents see them" })).toBeNull();
  await user.type(box("Head’s comment, Amina Hassan"), "Well done");
  await act(async () => arrive());

  await user.click(await screen.findByRole("button", { name: "Save 1 report card" }));
  await act(async () => arrive());
  expect(await screen.findByText("Saved.")).toBeTruthy();
  expect(calls.filter(call => call.to === PATCH("a")).map(call => call.body)).toEqual([{ headComment: "Well", was: { headComment: null } }, { headComment: "Well done", was: { headComment: "Well" } }]);
});

it("shows both when somebody else writes in a box that was typed in", async () => {
  let cards = [card("a", { attendancePresent: 58, attendanceTotal: 62 }), card("b")];
  const calls = fakeApi({
    ...base,
    "GET /report-cards": () => list(cards),
    [PATCH("a")]: ({ body }) => {
      cards = [{ ...cards[0]!, ...body as object }, cards[1]!];
      return { status: 200, body: cards[0] };
    },
  });
  const { user } = show(<ReportCards />);
  await user.type(await screen.findByLabelText("Class teacher’s comment, Amina Hassan"), "Reads well.");
  await user.type(box("Head’s comment, Amina Hassan"), "Well done.");
  await user.clear(box("Days the school was open this term"));
  await user.type(box("Days the school was open this term"), "61");

  cards = [{ ...cards[0]!, classTeacherComment: "Reads very well.", attendanceTotal: 60 }, cards[1]!];
  comeBackLater();
  expect(await screen.findByText("Changed to “Reads very well.” since you began.")).toBeTruthy();
  expect(screen.getByText("Changed to “60” since you began.")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Save 1 report card" }));
  expect(screen.getByText("Something needs putting right first.")).toBeTruthy();
  expect(document.activeElement).toBe(box("Days the school was open this term"));
  expect(calls.some(call => call.to === PATCH("a"))).toBe(false);

  await user.click(screen.getByRole("button", { name: spoken("Keep mine for the days the school was open") }));
  await user.click(screen.getByRole("button", { name: spoken("Use that for Class teacher’s comment, Amina Hassan") }));
  expect(box("Class teacher’s comment, Amina Hassan").value).toBe("Reads very well.");
  expect(document.activeElement).toBe(box("Class teacher’s comment, Amina Hassan"));
  await user.click(screen.getByRole("button", { name: "Save 1 report card" }));
  expect(await screen.findByText("Saved.")).toBeTruthy();
  expect(calls.find(call => call.to === PATCH("a"))?.body).toEqual({
    headComment: "Well done.",
    attendancePresent: 58,
    attendanceTotal: 61,
    was: { headComment: null, attendancePresent: 58, attendanceTotal: 60 },
  });
  expect(screen.queryByText(/since you began/)).toBeNull();
  expect(Object.keys(localStorage).filter(key => key.startsWith("draft:"))).toEqual([]);
});

it("says which card somebody else was quicker on, and shows what they wrote", async () => {
  let cards = [card("a"), card("b")];
  fakeApi({
    ...base,
    "GET /report-cards": () => list(cards),
    [PATCH("a")]: () => {
      cards = [{ ...cards[0]!, headComment: "Promoted." }, cards[1]!];
      return { status: 409, body: { message: "Somebody else wrote on this report card since you opened it." } };
    },
    [PATCH("b")]: ({ body }) => {
      cards = [cards[0]!, { ...cards[1]!, headComment: (body as { headComment: string }).headComment }];
      return { status: 200, body: cards[1] };
    },
  });
  const { user } = show(<ReportCards />);
  await user.type(await screen.findByLabelText("Head’s comment, Amina Hassan"), "Well done.");
  await user.type(box("Head’s comment, Brian Otieno"), "Good.");
  await user.click(screen.getByRole("button", { name: "Save 2 report cards" }));
  expect(await screen.findByText("Changed to “Promoted.” since you began.")).toBeTruthy();
  expect(screen.getByText(/1 report card is not done/)).toBeTruthy();
  expect(box("Head’s comment, Amina Hassan").value).toBe("Well done.");
  expect(screen.getAllByText(/since you began/)).toHaveLength(1);
});

it("gives a teacher of another class the cards to read and print, and nothing to write", async () => {
  fakeApi({ ...base, ...signedIn("teacher"), ...schoolAnswers({ streams: [stream("4b", 4, "Blue")] }), "GET /report-cards": list([card("a"), card("b", { releasedAt: "2026-03-25T08:00:00Z" })]) });
  show(<ReportCards />);
  const waiting = within(await screen.findByRole("table", { name: "Not with the parents yet, Grade 4 Blue" }));
  expect(waiting.getByRole("link", { name: spoken("Print the report card of Amina Hassan") }).getAttribute("href")).toBe("/api/report-cards/card-a/pdf");
  expect(screen.getByText(/prints with NOT RELEASED across it/)).toBeTruthy();
  expect(screen.getByRole("table", { name: "With the parents, Grade 4 Blue" })).toBeTruthy();
  expect(screen.getByRole("link", { name: "Print all 2" }).getAttribute("href")).toBe("/api/report-cards/pdf?termId=t1&streamId=4b");
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.queryByRole("link", { name: "Tell the parents by text" })).toBeNull();
});

it("has the head write last, and give the parents the cards they ticked", async () => {
  let cards = [card("a", { classTeacherComment: "Good" }), card("b")];
  const change = (id: string, over: object) => {
    cards = cards.map(one => one.id === id ? { ...one, ...over } : one);
    return { status: 200, body: cards.find(one => one.id === id) };
  };
  const calls = fakeApi({
    ...base,
    "GET /report-cards": () => list(cards),
    [PATCH("a")]: ({ body }) => change("card-a", body as object),
    // Somebody else had done it already.
    "POST /report-cards/card-a/release": () => {
      change("card-a", { releasedAt: "2026-03-25T08:00:00Z" });
      return { status: 409, body: { message: "Already released" } };
    },
  });
  const { user } = show(<ReportCards />);
  await user.type(await screen.findByLabelText("Head’s comment, Amina Hassan"), "Well done");
  // What is typed is saved before anybody sees it.
  expect(screen.queryByRole("button", { name: "Let the parents see them" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Save 1 report card" }));
  await user.click(await screen.findByRole("button", { name: "Let the parents see them" }));

  expect(screen.getByText("No comment from the class teacher: Brian Otieno.")).toBeTruthy();
  expect(screen.getByText(/cannot be taken back/)).toBeTruthy();
  await user.click(screen.getByRole("checkbox", { name: "Brian Otieno" }));
  expect(screen.queryByText(/No comment from the class teacher/)).toBeNull();
  await user.click(screen.getByRole("button", { name: "Give the parents 1 report card" }));

  expect(await screen.findByRole("table", { name: "With the parents, Grade 4 Blue" })).toBeTruthy();
  expect(screen.queryByText(/not done/)).toBeNull();
  expect(screen.getByLabelText("Head’s comment, Brian Otieno")).toBeTruthy();
  expect(calls.filter(call => call.to.endsWith("/release"))).toHaveLength(1);
  expect(screen.getByRole("link", { name: "Tell the parents by text" }).getAttribute("href")).toBe("/report-cards/text?term=t1&class=4b");
});

it("says who was refused although the connection was lost after them", async () => {
  const cards = [card("a"), card("b")];
  const refused = { status: 409, body: { message: "The class has changed" } };
  let made: ReportCard[] = [];
  fakeApi({
    ...base,
    "GET /report-cards": () => list(made),
    "POST /report-cards/finalise": ({ body }) => (body as { enrollmentId: string }).enrollmentId === "e-a" ? refused : "nothing",
    [PATCH("a")]: refused,
    [PATCH("b")]: "nothing",
    "POST /report-cards/card-a/release": { status: 404, body: { message: "The card is not there" } },
    "POST /report-cards/card-b/release": "nothing",
  });
  const making = show(<ReportCards />);
  await making.user.click(await screen.findByRole("button", { name: "Make 2 report cards" }));
  await making.user.click(screen.getByRole("button", { name: "Make 2 report cards" }));
  expect(await screen.findByText(/Some may be made/)).toBeTruthy();
  expect(screen.getByText(/The class has changed/)).toBeTruthy();
  making.unmount();

  made = cards;
  const { user } = show(<ReportCards />);
  await user.click(await screen.findByRole("button", { name: "Let the parents see them" }));
  await user.click(screen.getByRole("button", { name: "Give the parents 2 report cards" }));
  expect(await screen.findByText(/Some may be with the parents/)).toBeTruthy();
  expect(screen.getByText(/The card is not there/)).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Go back" }));

  await user.type(screen.getByLabelText("Head’s comment, Amina Hassan"), "Well done");
  await user.type(screen.getByLabelText("Head’s comment, Brian Otieno"), "Well done");
  await user.click(screen.getByRole("button", { name: "Save 2 report cards" }));
  expect(await screen.findByText(/What you typed is kept on this computer, and/)).toBeTruthy();
  expect(screen.getByText(/The class has changed/)).toBeTruthy();
});

it("texts the parents once, after showing what they would get", async () => {
  window.history.replaceState(null, "", "/report-cards/text?class=4b");
  const SEND = "POST /sms/results-notice";
  const looked = { dryRun: true, batchId: null, recipients: 1, queued: 0, estimatedSegments: 1, estimatedCostCents: 80, sample: [{ to: "+254700700185", body: "It is ready" }], skipped: [{ admissionNumber: "2024/b", reason: "no_report_card" }] };
  let presses = 0;
  const calls = fakeApi({
    ...base,
    [SEND]: ({ body }) => (body as { dryRun: boolean }).dryRun
      ? { status: 200, body: looked }
      : (presses += 1) === 1 ? "nothing" : { status: 200, body: { ...looked, dryRun: false, batchId: "batch-1" } },
  });
  const { user } = show(<TextCards />);
  expect((await screen.findByLabelText<HTMLSelectElement>("Whose parents")).value).toBe("4b");
  await user.click(screen.getByRole("button", { name: "See who would get it" }));
  expect(await screen.findByText("1 pupil has no report card their parents can see")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Send 1 text" }));
  await user.click(await screen.findByRole("button", { name: "Send it again" }));
  await waitFor(() => expect(went.push).toHaveBeenCalledWith("/reminders/batch-1"));
  const sent = calls.filter(call => call.to === SEND);
  expect(sent.map(call => call.body)).toMatchObject([{ dryRun: true, termId: "t1", streamId: "4b" }, { dryRun: false }, { dryRun: false }]);
  expect(sent[1]!.key).toBeTruthy();
  expect(sent[2]).toEqual(sent[1]);
});

it("points to past texts only for somebody who may open them", async () => {
  window.history.replaceState(null, "", "/report-cards/text");
  fakeApi(base);
  const head = show(<TextCards />);
  expect((await screen.findByRole("link", { name: "Past texts" })).getAttribute("href")).toBe("/reminders/sent");
  head.unmount();

  const calls = fakeApi({ ...base, ...signedIn("teacher") });
  show(<TextCards />);
  await screen.findByLabelText("Whose parents");
  await waitFor(() => expect(calls.some(call => call.to === "GET /me")).toBe(true));
  await new Promise(resolve => setTimeout(resolve, 50));
  expect(screen.queryByRole("link", { name: "Past texts" })).toBeNull();
});

it("does not pull somebody back from another page when the texts have gone", async () => {
  window.history.replaceState(null, "", "/report-cards/text?class=4b");
  const looked = { dryRun: true, batchId: null, recipients: 1, queued: 0, estimatedSegments: 1, estimatedCostCents: 80, sample: [], skipped: [] };
  const sent = Promise.withResolvers<{ status: number; body: unknown }>();
  fakeApi({
    ...base,
    "POST /sms/results-notice": ({ body }) => (body as { dryRun: boolean }).dryRun ? { status: 200, body: looked } : sent.promise,
  });
  const { user } = show(<Leavable><TextCards /></Leavable>);
  await user.click(await screen.findByRole("button", { name: "See who would get it" }));
  await user.click(await screen.findByRole("button", { name: "Send 1 text" }));
  await user.click(screen.getByRole("button", { name: "Go elsewhere" }));
  sent.resolve({ status: 200, body: { ...looked, dryRun: false, batchId: "batch-1" } });
  await new Promise(resolve => setTimeout(resolve, 50));
  expect(went.push).not.toHaveBeenCalled();

  // It must not look as though nothing had been sent.
  await user.click(screen.getByRole("button", { name: "Come back" }));
  expect(await screen.findByRole("button", { name: "Send it again" })).toBeTruthy();
});
