import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { type Call, comeBackLater, fakeApi, show, spoken } from "@/test/fake-api";
import { schoolAnswers, signedIn, stream } from "@/test/school";
import { went } from "@/test/setup";

import OneAssessment from "./[id]/page";
import Marks from "./page";

vi.mock("next/navigation", async () => {
  const { went } = await import("@/test/setup");
  return { useParams: () => ({ id: "cat" }), useRouter: () => went, useSearchParams: () => new URLSearchParams(window.location.search) };
});

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const maths = { id: "maths", schoolId: "s", gradeLevelId: null, name: "Mathematics", code: null, isCore: true, sequence: 1 };
const music = { ...maths, id: "music", name: "Music", gradeLevelId: "g5" };
const cat = { id: "cat", schoolId: "s", termId: "t1", learningAreaId: "maths", streamId: "4g", title: "Opener CAT", kind: "cat", maxScore: 30, weight: null, administeredOn: "2026-01-20", createdBy: null, publishedAt: null, voidedAt: null };
const onRoll = (id: string, admissionNumber: string, givenName: string, familyName: string) =>
  ({ enrollmentId: `e-${id}`, studentId: id, admissionNumber, givenName, middleNames: null, familyName, startedOn: "2026-01-05", endedOn: null });
const roll = [onRoll("amina", "2024/007", "Amina", "Hassan"), onRoll("brian", "2024/011", "Brian", "Otieno"), onRoll("chebet", "2025/002", "Chebet", "Rono")];
const score = (enrollmentId: string, over: object) =>
  ({ id: enrollmentId, schoolId: "s", assessmentId: "cat", enrollmentId, competencyId: null, rawScore: null, level: null, isAbsent: false, comment: null, enteredBy: null, enteredAt: "2026-01-21T08:00:00Z", ...over });
const list = (body: unknown) => ({ status: 200, body });
const strand = (id: string, code: string, children: unknown[] = []) => ({ id, code, title: `About ${code}`, children, parentId: null, sequence: 1, isPlaceholder: false });
/** Maths with two strands, of two sub-strands and of one. */
const strands = { "GET /learning-areas/maths": list({ ...maths, strands: [strand("n", "1", [strand("n1", "1.1"), strand("n2", "1.2")]), strand("g", "2", [strand("g1", "2.1")])] }) };
/** Where this teacher's own typing is kept. */
const KEPT = "draft:marks:me:cat";
/** What this teacher typed another day, in boxes that were empty. */
const typedBefore = (boxes: Record<string, string>) =>
  localStorage.setItem(KEPT, JSON.stringify(Object.fromEntries(Object.entries(boxes).map(([box, text]) => [box, { text, was: "" }]))));

/** What a box said that had nothing in it. */
const NOTHING = { rawScore: null, level: null, isAbsent: false, comment: null };
/** The assessments of a term, and those that were removed from it. */
const listed = (all: object[], removed: object[] = []) => ({ query }: Call) => list(query.voided ? removed : all);

const base = {
  ...signedIn("teacher"),
  ...schoolAnswers({ streams: [stream("4b", 4, "Blue"), { ...stream("4g", 4, "Green"), classTeacherId: "me" as never }, stream("5b", 5, "Blue")] }),
  "GET /learning-areas": list([maths, music]),
  "GET /learning-areas/maths": list({ ...maths, strands: [] }),
  "GET /streams/4g/roll": list(roll),
};

/** An API that remembers the marks it is given. */
function withMarks(assessment: object, scores: ReturnType<typeof score>[] = []) {
  let now = scores;
  let publishedAt: string | null = (assessment as typeof cat).publishedAt;
  let voidedAt: string | null = (assessment as typeof cat).voidedAt;
  const one = () => ({ status: 200, body: { ...assessment, publishedAt, voidedAt, isPublished: publishedAt !== null, scores: now } });
  return {
    "GET /assessments/cat": one,
    "PUT /assessments/cat/scores": ({ body }: { body: unknown }) => {
      const rows = (body as { scores: { enrollmentId: string; competencyId?: string; rawScore?: number; level?: string; isAbsent: boolean }[] }).scores;
      const added = rows.map(row => score(row.enrollmentId, { competencyId: row.competencyId ?? null, rawScore: row.rawScore === undefined ? null : row.rawScore.toFixed(2), level: row.level ?? null, isAbsent: row.isAbsent }));
      now = [...now.filter(old => !added.some(row => row.enrollmentId === old.enrollmentId && row.competencyId === old.competencyId)), ...added];
      return { status: 200, body: { saved: rows.length, updated: 0 } };
    },
    "POST /assessments/cat/publish": () => {
      publishedAt = "2026-01-22T08:00:00Z";
      return one();
    },
    "POST /assessments/cat/unpublish": () => {
      publishedAt = null;
      return one();
    },
    "POST /assessments/cat/void": () => {
      voidedAt = "2026-01-22T08:00:00Z";
      return one();
    },
    "POST /assessments/cat/restore": () => {
      voidedAt = null;
      return one();
    },
  };
}

const box = (name: string) => screen.findByRole<HTMLInputElement>("textbox", { name: `${name}, mark out of 30` });
const level = (name: string, code: string) => screen.findByRole<HTMLInputElement>("textbox", { name: `${name}, ${code} About ${code}` });
const paste = (into: HTMLElement, text: string) => act(async () => {
  fireEvent.paste(into, { clipboardData: { getData: () => text } });
});

it("opens on the teacher's own class, and sets an assessment up for it", async () => {
  const calls = fakeApi({ ...base, "GET /assessments": listed([cat, { ...cat, id: "other", streamId: "4b", title: "Not theirs" }]), "POST /assessments": { status: 201, body: { ...cat, id: "new", scores: [], isPublished: false } } });
  const { user } = show(<Marks />);
  await waitFor(() => expect(screen.getByRole<HTMLSelectElement>("combobox", { name: "Class" }).selectedOptions[0]?.text).toBe("Grade 4 Green"));
  expect(await screen.findByRole("link", { name: "Opener CAT" })).toBeTruthy();
  expect(screen.queryByText("Not theirs")).toBeNull();

  await user.click(screen.getByRole("button", { name: "Set up an assessment" }));
  // Music is Grade 5's.
  expect(within(screen.getByLabelText("Subject")).queryByText("Music")).toBeNull();
  await user.click(screen.getByRole("button", { name: "Set it up" }));
  expect(screen.getByText("Choose the subject.")).toBeTruthy();
  await user.selectOptions(screen.getByLabelText("Subject"), "Mathematics");
  await user.selectOptions(screen.getByLabelText("Kind"), "Observation");
  expect(screen.queryByLabelText("Out of")).toBeNull();
  await user.selectOptions(screen.getByLabelText("Kind"), "Exam");
  await user.type(screen.getByLabelText("Name"), "Mid-term");
  await user.clear(screen.getByLabelText("Out of"));
  await user.type(screen.getByLabelText("Out of"), "50");
  await user.type(screen.getByLabelText("Weight"), "2");
  await user.click(screen.getByRole("button", { name: "Set it up" }));
  await waitFor(() => expect(went.push).toHaveBeenCalledWith("/marks/new"));
  expect(calls.find(call => call.to === "POST /assessments")?.body).toMatchObject({ termId: "t1", streamId: "4g", learningAreaId: "maths", title: "Mid-term", kind: "exam", maxScore: 50, weight: 2 });
});

it("lists one for a whole grade only where its subject is taught", async () => {
  fakeApi({ ...base, "GET /assessments": listed([{ ...cat, streamId: null, title: "Maths for all" }, { ...cat, id: "song", learningAreaId: "music", streamId: null, title: "Song" }]) });
  show(<Marks />);
  expect(await screen.findByRole("link", { name: "Maths for all" })).toBeTruthy();
  expect(screen.queryByText("Song")).toBeNull();
});

it("does not hold levels up for a weight that is not asked for", async () => {
  const calls = fakeApi({ ...base, "GET /assessments": list([]), "POST /assessments": { status: 201, body: { ...cat, id: "new", scores: [], isPublished: false } } });
  const { user } = show(<Marks />);
  await screen.findByText(/Nothing is set up for Grade 4 Green/);
  await user.click(screen.getByRole("button", { name: "Set up an assessment" }));
  await user.selectOptions(screen.getByLabelText("Subject"), "Mathematics");
  await user.type(screen.getByLabelText("Name"), "Counting");
  await user.type(screen.getByLabelText("Weight"), "a lot");
  await user.selectOptions(screen.getByLabelText("Pupils get"), "A level for each sub-strand");
  await user.click(screen.getByRole("button", { name: "Set it up" }));
  await waitFor(() => expect(went.push).toHaveBeenCalledWith("/marks/new"));
  expect(calls.find(call => call.to === "POST /assessments")?.body).not.toHaveProperty("weight");
});

it("moves down with Enter, and saves only what was typed", async () => {
  const calls = fakeApi({ ...base, ...withMarks(cat, [score("e-brian", { rawScore: "12.00" })]) });
  const { user } = show(<OneAssessment />);
  await user.click(await box("Amina Hassan"));
  await user.keyboard("24{Enter}");
  expect(document.activeElement).toBe(await box("Brian Otieno"));
  await user.keyboard("{ArrowDown}31{ArrowUp}");
  expect(screen.getByText("More than 30.")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Save 2 changes" }));
  expect(calls.some(call => call.to.startsWith("PUT"))).toBe(false);
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Chebet Rono, mark out of 30" })));

  await user.clear(await box("Chebet Rono"));
  await user.click(screen.getByRole("checkbox", { name: "Chebet Rono was absent" }));
  await user.click(screen.getByRole("button", { name: "Save 2 changes" }));
  expect(await screen.findByText("Saved.")).toBeTruthy();
  expect(calls.find(call => call.to.startsWith("PUT"))?.body).toEqual({ scores: [{ enrollmentId: "e-amina", isAbsent: false, rawScore: 24, was: NOTHING }, { enrollmentId: "e-chebet", isAbsent: true, was: NOTHING }] });
  expect(screen.getByText("2 of 3 pupils marked, 1 absent. The average is 18 out of 30.")).toBeTruthy();
  expect(localStorage.length).toBe(0);
});

it("keeps what was typed when there is no answer, and when the page is closed", async () => {
  fakeApi({ ...base, ...withMarks(cat), "PUT /assessments/cat/scores": "nothing" });
  const { user, unmount } = show(<OneAssessment />);
  await user.type(await box("Amina Hassan"), "24");
  await user.click(screen.getByRole("button", { name: "Save 1 change" }));
  expect((await screen.findByRole("alert")).textContent).toContain("kept on this computer");
  unmount();

  const calls = fakeApi({ ...base, ...withMarks(cat) });
  show(<OneAssessment />);
  expect((await box("Amina Hassan")).value).toBe("24");
  await user.click(screen.getByRole("button", { name: "Save 1 change" }));
  await screen.findByText("Saved.");
  expect(calls.filter(call => call.to.startsWith("PUT"))).toHaveLength(1);
});

it("sends one save at a time, and does not finish during one", async () => {
  let arrive = () => {};
  const answers = withMarks(cat);
  const calls = fakeApi({
    ...base,
    ...answers,
    "PUT /assessments/cat/scores": async (call) => {
      await new Promise<void>(resolve => arrive = resolve);
      return answers["PUT /assessments/cat/scores"](call);
    },
  });
  const { user } = show(<OneAssessment />);
  await user.type(await box("Amina Hassan"), "24");
  await user.click(screen.getByRole("button", { name: "Save 1 change" }));
  await user.type(await box("Brian Otieno"), "19");
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Saving…" }).disabled).toBe(true);
  // Nothing left to save as far as the page knows, but the first one is still on its way.
  await user.clear(await box("Amina Hassan"));
  await user.clear(await box("Brian Otieno"));
  expect(screen.queryByRole("button", { name: "Finish marking" })).toBeNull();
  await user.type(await box("Brian Otieno"), "19");
  await act(async () => arrive());

  await user.click(await screen.findByRole("button", { name: "Save 2 changes" }));
  await act(async () => arrive());
  await screen.findByText("Saved.");
  expect(calls.filter(call => call.to.startsWith("PUT")).map(call => call.body)).toEqual([
    { scores: [{ enrollmentId: "e-amina", isAbsent: false, rawScore: 24, was: NOTHING }] },
    { scores: [{ enrollmentId: "e-amina", isAbsent: false, was: { ...NOTHING, rawScore: 24 } }, { enrollmentId: "e-brian", isAbsent: false, rawScore: 19, was: NOTHING }] },
  ]);
});

it("says so when the browser does not keep what is typed", async () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("Full", "QuotaExceededError");
  });
  fakeApi({ ...base, ...withMarks(cat), "PUT /assessments/cat/scores": "nothing" });
  const { user } = show(<OneAssessment />);
  await user.type(await box("Amina Hassan"), "24");
  expect(screen.getByRole("alert").textContent).toContain("This browser cannot keep what you type");
  await user.click(screen.getByRole("button", { name: "Save 1 change" }));
  expect(await screen.findByText(/There was no answer/)).toBeTruthy();
  expect(screen.queryByText(/kept on this computer/)).toBeNull();
});

it("says how much was saved before it went wrong", async () => {
  // Enough for two calls, from other classes of the grade.
  typedBefore(Object.fromEntries(Array.from({ length: 501 }, (_, at) => [`e-${at}:`, "20"])));
  const answers = withMarks({ ...cat, streamId: null });
  let puts = 0;
  fakeApi({ ...base, ...answers, "PUT /assessments/cat/scores": call => ++puts === 1 ? answers["PUT /assessments/cat/scores"](call) : { status: 409, body: { message: "Marking is finished." } } });
  const { user } = show(<OneAssessment />);
  await user.click(await screen.findByRole("button", { name: "Save 501 changes" }));
  expect(await screen.findByText(/500 changes had been saved before that/)).toBeTruthy();
  expect(await screen.findByRole("button", { name: "Save 1 change" })).toBeTruthy();
});

it("takes a column from a spreadsheet, and gives it back", async () => {
  fakeApi({ ...base, ...withMarks(cat) });
  const { user } = show(<OneAssessment />);
  await paste(await box("Amina Hassan"), "2025/002\t9\n2024/007\t28\n2023/500\t11\n");
  expect(screen.getByText("Marks for 2 pupils put in by admission number.")).toBeTruthy();
  expect(screen.getByText("Not in Grade 4 Green: 2023/500.")).toBeTruthy();
  expect([(await box("Amina Hassan")).value, (await box("Brian Otieno")).value, (await box("Chebet Rono")).value]).toEqual(["28", "", "9"]);
  await user.type(await box("Brian Otieno"), "17");
  await user.click(screen.getByRole("button", { name: "Take them out again" }));
  // What was typed after it is not part of it.
  expect([(await box("Amina Hassan")).value, (await box("Brian Otieno")).value, (await box("Chebet Rono")).value]).toEqual(["", "17", ""]);
});

it("puts in nothing from a sheet that does not fit, and says what a paste emptied", async () => {
  fakeApi({ ...base, ...withMarks(cat, [score("e-amina", { rawScore: "20.00" })]) });
  const { user } = show(<OneAssessment />);
  await paste(await box("Amina Hassan"), "2023/001\t9\n2023/002\t28\n2024/011\t11\n");
  expect(screen.getByRole("alert").textContent).toContain("Nothing was put in. Only 1 of the 3 rows");
  expect((await box("Amina Hassan")).value).toBe("20");
  await user.type(await box("Brian Otieno"), "17");
  expect(screen.queryByRole("alert")).toBeNull();

  await paste(await box("Amina Hassan"), "\n12\n13\n");
  expect(screen.getByText(/^Marks for 2 pupils put in, from Amina Hassan down/)).toBeTruthy();
  expect(screen.getByText("1 box that had something is empty now, as in the sheet.")).toBeTruthy();
});

it("gives levels strand by strand", async () => {
  const calls = fakeApi({
    ...base,
    ...withMarks({ ...cat, kind: "observation", maxScore: null }),
    ...strands,
  });
  const { user } = show(<OneAssessment />);
  await user.click(await level("Amina Hassan", "1.1"));
  await user.keyboard("3{ArrowRight}EE{Enter}");
  expect((await level("Amina Hassan", "1.1")).value).toBe("ME");
  await user.click(screen.getByRole("button", { name: "Save 2 changes" }));
  await screen.findByText("Saved.");
  expect(calls.find(call => call.to.startsWith("PUT"))?.body).toEqual({
    scores: [
      { enrollmentId: "e-amina", competencyId: "n1", isAbsent: false, level: "meeting", was: NOTHING },
      { enrollmentId: "e-amina", competencyId: "n2", isAbsent: false, level: "exceeding", was: NOTHING },
    ],
  });
});

it("goes to a box that needs putting right in a strand that is not on the page", async () => {
  const calls = fakeApi({ ...base, ...withMarks({ ...cat, kind: "observation", maxScore: null }), ...strands });
  const { user } = show(<OneAssessment />);
  await user.type(await level("Brian Otieno", "1.2"), "7");
  await user.selectOptions(screen.getByLabelText("Strand"), "2 About 2");
  await user.type(await level("Amina Hassan", "2.1"), "4");
  await user.click(screen.getByRole("button", { name: "Save 2 changes" }));
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Brian Otieno, 1.2 About 1.2" })));
  expect(calls.some(call => call.to.startsWith("PUT"))).toBe(false);
});

it("says when the box that needs putting right is another class's", async () => {
  typedBefore({ "e-elsewhere:": "31", "e-amina:": "12" });
  fakeApi({ ...base, ...withMarks({ ...cat, streamId: null }) });
  show(<OneAssessment />);
  expect(await screen.findByText("1 box needs putting right first, in another class.")).toBeTruthy();
});

it("lets go of marks typed before it was set up for levels", async () => {
  typedBefore({ "e-amina:": "3", "e-brian:n1": "2" });
  const calls = fakeApi({ ...base, ...withMarks({ ...cat, maxScore: null }), ...strands });
  const { user } = show(<OneAssessment />);
  await user.click(await screen.findByRole("button", { name: "Save 1 change" }));
  await screen.findByText("Saved.");
  expect(calls.find(call => call.to.startsWith("PUT"))?.body).toEqual({ scores: [{ enrollmentId: "e-brian", competencyId: "n1", isAbsent: false, level: "approaching", was: NOTHING }] });
  expect(localStorage.length).toBe(0);
});

it("counts a level in any strand before it finishes, and says that it finishes for the whole grade", async () => {
  fakeApi({ ...base, ...withMarks({ ...cat, maxScore: null, streamId: null }, [score("e-amina", { competencyId: "n1", level: "meeting" })]), ...strands });
  const { user } = show(<OneAssessment />);
  await user.selectOptions(await screen.findByLabelText("Strand"), "2 About 2");
  await user.click(screen.getByRole("button", { name: "Finish marking" }));
  expect(screen.getByText(/2 pupils have no level: Brian Otieno, Chebet Rono/)).toBeTruthy();
  expect(screen.getByText(/finishes it for every class that has it. Only Grade 4 Green/)).toBeTruthy();
});

it("offers one for a whole grade only to the classes that have its subject", async () => {
  fakeApi({ ...base, ...withMarks({ ...cat, streamId: null, learningAreaId: "music" }), "GET /learning-areas/music": list({ ...music, strands: [] }), "GET /streams/5b/roll": list([roll[0]]) });
  show(<OneAssessment />);
  expect(await box("Amina Hassan")).toBeTruthy();
  expect(screen.getByRole<HTMLSelectElement>("combobox", { name: "Class" }).textContent).toBe("Grade 5 Blue");
});

it("finishes with a word about who has no mark, and opens again", async () => {
  fakeApi({ ...base, ...withMarks(cat, [score("e-amina", { rawScore: "20.00" }), score("e-brian", { isAbsent: true })]) });
  const { user } = show(<OneAssessment />);
  await user.click(await screen.findByRole("button", { name: "Finish marking" }));
  expect(screen.getByText(/1 pupil has no mark: Chebet Rono/)).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Marking is finished" }));
  await user.click(await screen.findByRole("button", { name: "Open it again to change a mark" }));
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.getByText(/Mathematics results are taken down/)).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Open it again" }));
  expect(await box("Amina Hassan")).toBeTruthy();
});

it("shows both when somebody else changes a mark that was typed over, and saves neither until one is chosen", async () => {
  const answers = withMarks(cat, [score("e-amina", { rawScore: "12.00" }), score("e-brian", { rawScore: "15.00" }), score("e-chebet", { rawScore: "9.00" })]);
  const others = (scores: object[]) => void answers["PUT /assessments/cat/scores"]({ body: { scores } });
  const calls = fakeApi({ ...base, ...answers });
  const { user } = show(<OneAssessment />);
  const type = async (name: string, mark: string) => {
    await user.clear(await box(name));
    await user.type(await box(name), mark);
  };
  await type("Amina Hassan", "14");
  await type("Brian Otieno", "16");
  // Typed over, and put back as it was.
  await type("Chebet Rono", "10");
  await type("Chebet Rono", "9");
  await user.tab();

  others([{ enrollmentId: "e-amina", rawScore: 21, isAbsent: false }, { enrollmentId: "e-brian", isAbsent: true }, { enrollmentId: "e-chebet", rawScore: 11, isAbsent: false }]);
  comeBackLater();
  expect(await screen.findByText("Changed to “21” since you began.")).toBeTruthy();
  expect(screen.getByText("Changed to “ABS” since you began.")).toBeTruthy();
  // Nothing was meant by that one, so it says what it is now.
  expect((await box("Chebet Rono")).value).toBe("11");
  expect((await box("Amina Hassan")).getAttribute("aria-invalid")).toBe("true");

  await user.click(screen.getByRole("button", { name: "Save 2 changes" }));
  expect(calls.some(call => call.to.startsWith("PUT"))).toBe(false);
  expect(screen.getByText("2 boxes need putting right first.")).toBeTruthy();

  await user.click(screen.getByRole("button", { name: spoken("Use that for Brian Otieno") }));
  expect((await box("Brian Otieno")).value).toBe("ABS");
  expect(document.activeElement).toBe(await box("Brian Otieno"));
  await user.click(screen.getByRole("button", { name: spoken("Keep mine for Amina Hassan") }));
  await user.click(screen.getByRole("button", { name: "Save 1 change" }));
  await screen.findByText("Saved.");
  expect(calls.find(call => call.to.startsWith("PUT"))?.body).toEqual({ scores: [{ enrollmentId: "e-amina", isAbsent: false, rawScore: 14, was: { ...NOTHING, rawScore: 21 } }] });
  expect(localStorage.length).toBe(0);
});

it("finds out from the API that somebody else was quicker", async () => {
  const answers = withMarks(cat);
  let quicker = true;
  fakeApi({
    ...base,
    ...answers,
    "PUT /assessments/cat/scores": (call) => {
      if (!quicker)
        return answers["PUT /assessments/cat/scores"](call);
      quicker = false;
      answers["PUT /assessments/cat/scores"]({ body: { scores: [{ enrollmentId: "e-amina", rawScore: 21, isAbsent: false }] } });
      return { status: 409, body: { message: "Somebody else changed one of these marks." } };
    },
  });
  const { user } = show(<OneAssessment />);
  await user.type(await box("Amina Hassan"), "14");
  await user.click(screen.getByRole("button", { name: "Save 1 change" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Somebody else changed one of these marks.");
  await user.click(await screen.findByRole("button", { name: spoken("Keep mine for Amina Hassan") }));
  expect(screen.queryByRole("alert")).toBeNull();
  await user.click(screen.getByRole("button", { name: "Save 1 change" }));
  expect(await screen.findByText("Saved.")).toBeTruthy();
});

it("does not take a teacher's own save for somebody else's", async () => {
  let arrive = () => {};
  const answers = withMarks(cat, [score("e-amina", { rawScore: "12.00" })]);
  fakeApi({
    ...base,
    ...answers,
    "PUT /assessments/cat/scores": async (call) => {
      await new Promise<void>(resolve => arrive = resolve);
      return answers["PUT /assessments/cat/scores"](call);
    },
  });
  const { user } = show(<OneAssessment />);
  await user.clear(await box("Amina Hassan"));
  await user.type(await box("Amina Hassan"), "24");
  await user.click(screen.getByRole("button", { name: "Save 1 change" }));
  // Back to what it was at first, while the other one is on its way.
  await user.clear(await box("Amina Hassan"));
  await user.type(await box("Amina Hassan"), "12");
  await act(async () => arrive());
  expect(await screen.findByRole("button", { name: "Save 1 change" })).toBeTruthy();
  expect((await box("Amina Hassan")).value).toBe("12");
  expect(screen.queryByText(/since you began/)).toBeNull();
});

it("says which sub-strand somebody else changed, or emptied", async () => {
  const answers = withMarks({ ...cat, kind: "observation", maxScore: null }, [score("e-amina", { competencyId: "n1", level: "meeting" }), score("e-amina", { competencyId: "n2", level: "meeting" })]);
  fakeApi({ ...base, ...answers, ...strands });
  const { user } = show(<OneAssessment />);
  for (const code of ["1.1", "1.2"]) {
    await user.clear(await level("Amina Hassan", code));
    await user.type(await level("Amina Hassan", code), "2");
  }
  answers["PUT /assessments/cat/scores"]({ body: { scores: [{ enrollmentId: "e-amina", competencyId: "n1", level: "exceeding", isAbsent: false }, { enrollmentId: "e-amina", competencyId: "n2", isAbsent: false }] } });
  comeBackLater();
  expect(await screen.findByText("1.1: Changed to “EE” since you began.")).toBeTruthy();
  expect(screen.getByText("1.2: Emptied since you began.")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: spoken("Leave it empty for Amina Hassan, 1.2") }));
  expect((await level("Amina Hassan", "1.2")).value).toBe("");
});

it("removes one that was set up by mistake, and puts it back with its marks", async () => {
  fakeApi({ ...base, ...withMarks(cat, [score("e-amina", { rawScore: "20.00" }), score("e-brian", {})]) });
  const { user } = show(<OneAssessment />);
  await user.click(await screen.findByRole("button", { name: "Remove it" }));
  const form = within(screen.getByRole("form", { name: "Remove it" }));
  expect(form.getByText(/It can be put back, with the 1 mark on it\./)).toBeTruthy();
  await user.click(form.getByRole("button", { name: "Remove it" }));

  expect(await screen.findByText("Removed")).toBeTruthy();
  // To be read, and nothing else.
  expect(screen.getByText("20")).toBeTruthy();
  for (const gone of [screen.queryByRole("textbox"), screen.queryByRole("button", { name: "Finish marking" }), screen.queryByRole("button", { name: /Open it again/ })])
    expect(gone).toBeNull();

  await user.click(screen.getByRole("button", { name: "Put it back" }));
  expect((await box("Amina Hassan")).value).toBe("20");
  expect(screen.queryByRole("button", { name: "Put it back" })).toBeNull();
});

it("closes the form once it is removed, although no answer came to say so", async () => {
  const marks = withMarks(cat);
  fakeApi({ ...base, ...marks, "POST /assessments/cat/void": () => {
    marks["POST /assessments/cat/void"]();
    return "nothing";
  } });
  const { user } = show(<OneAssessment />);
  await user.click(await screen.findByRole("button", { name: "Remove it" }));
  await user.click(within(screen.getByRole("form", { name: "Remove it" })).getByRole("button", { name: "Remove it" }));

  expect(await screen.findByText("Removed")).toBeTruthy();
  expect(screen.queryByRole("form", { name: "Remove it" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Put it back" }));
  await box("Amina Hassan");
  expect(screen.queryByRole("form", { name: "Remove it" })).toBeNull();
});

it("does not offer to remove one that is finished, and lists the removed ones apart", async () => {
  fakeApi({ ...base, ...withMarks({ ...cat, publishedAt: "2026-01-22T08:00:00Z" }) });
  const { unmount } = show(<OneAssessment />);
  await screen.findByRole("button", { name: "Open it again to change a mark" });
  expect(screen.queryByRole("button", { name: "Remove it" })).toBeNull();
  unmount();

  fakeApi({ ...base, "GET /assessments": listed([cat], [{ ...cat, id: "twice", title: "Opener CAT again", voidedAt: "2026-01-22T08:00:00Z" }]) });
  show(<Marks />);
  const removed = within(await screen.findByRole("region", { name: "Removed" }));
  expect(removed.getByRole("link", { name: "Opener CAT again" }).getAttribute("href")).toBe("/marks/twice");
  expect(removed.queryByText("Opener CAT")).toBeNull();
});
