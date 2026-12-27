import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import { fakeApi, show } from "@/test/fake-api";
import { schoolAnswers, signedIn, stream } from "@/test/school";
import { went } from "@/test/setup";

import OneAssessment from "./[id]/page";
import Marks from "./page";

vi.mock("next/navigation", async () => {
  const { went } = await import("@/test/setup");
  return { useParams: () => ({ id: "cat" }), useRouter: () => went, useSearchParams: () => new URLSearchParams(window.location.search) };
});

beforeEach(() => localStorage.clear());

const maths = { id: "maths", schoolId: "s", gradeLevelId: null, name: "Mathematics", code: null, isCore: true, sequence: 1 };
const music = { ...maths, id: "music", name: "Music", gradeLevelId: "g5" };
const cat = { id: "cat", schoolId: "s", termId: "t1", learningAreaId: "maths", streamId: "4g", title: "Opener CAT", kind: "cat", maxScore: 30, weight: null, administeredOn: "2026-01-20", createdBy: null, publishedAt: null };
const onRoll = (id: string, admissionNumber: string, givenName: string, familyName: string) =>
  ({ enrollmentId: `e-${id}`, studentId: id, admissionNumber, givenName, middleNames: null, familyName, startedOn: "2026-01-05", endedOn: null });
const roll = [onRoll("amina", "2024/007", "Amina", "Hassan"), onRoll("brian", "2024/011", "Brian", "Otieno"), onRoll("chebet", "2025/002", "Chebet", "Rono")];
const score = (enrollmentId: string, over: object) =>
  ({ id: enrollmentId, schoolId: "s", assessmentId: "cat", enrollmentId, competencyId: null, rawScore: null, level: null, isAbsent: false, comment: null, enteredBy: null, enteredAt: "2026-01-21T08:00:00Z", ...over });
const list = (body: unknown) => ({ status: 200, body });

const base = {
  ...signedIn("teacher"),
  ...schoolAnswers({ streams: [stream("4b", 4, "Blue"), { ...stream("4g", 4, "Green"), classTeacherId: "me" as never }] }),
  "GET /learning-areas": list([maths, music]),
  "GET /learning-areas/maths": list({ ...maths, strands: [] }),
  "GET /streams/4g/roll": list(roll),
};

/** An API that remembers the marks it is given. */
function withMarks(assessment: object, scores: ReturnType<typeof score>[] = []) {
  let now = scores;
  let publishedAt: string | null = (assessment as typeof cat).publishedAt;
  const one = () => ({ status: 200, body: { ...assessment, publishedAt, isPublished: publishedAt !== null, scores: now } });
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
  };
}

const box = (name: string) => screen.findByRole<HTMLInputElement>("textbox", { name: `${name}, mark out of 30` });
const paste = (into: HTMLElement, text: string) => act(async () => {
  fireEvent.paste(into, { clipboardData: { getData: () => text } });
});

it("opens on the teacher's own class, and sets an assessment up for it", async () => {
  const calls = fakeApi({ ...base, "GET /assessments": list([cat, { ...cat, id: "other", streamId: "4b", title: "Not theirs" }]), "POST /assessments": { status: 201, body: { ...cat, id: "new", scores: [], isPublished: false } } });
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
  expect(document.activeElement).toBe(await box("Chebet Rono"));

  await user.clear(await box("Chebet Rono"));
  await user.click(screen.getByRole("checkbox", { name: "Chebet Rono was absent" }));
  await user.click(screen.getByRole("button", { name: "Save 2 changes" }));
  expect(await screen.findByText("Saved.")).toBeTruthy();
  expect(calls.find(call => call.to.startsWith("PUT"))?.body).toEqual({ scores: [{ enrollmentId: "e-amina", isAbsent: false, rawScore: 24 }, { enrollmentId: "e-chebet", isAbsent: true }] });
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

it("takes a column from a spreadsheet, and gives it back", async () => {
  fakeApi({ ...base, ...withMarks(cat) });
  const { user } = show(<OneAssessment />);
  await paste(await box("Amina Hassan"), "2025/002\t9\n2024/007\t28\n2023/500\t11\n");
  expect(screen.getByText("Marks for 2 pupils put in by admission number.")).toBeTruthy();
  expect(screen.getByText("Not in Grade 4 Green: 2023/500.")).toBeTruthy();
  expect([(await box("Amina Hassan")).value, (await box("Brian Otieno")).value, (await box("Chebet Rono")).value]).toEqual(["28", "", "9"]);
  await user.click(screen.getByRole("button", { name: "Take them out again" }));
  expect((await box("Amina Hassan")).value).toBe("");
});

it("gives levels strand by strand", async () => {
  const strand = (id: string, code: string, children: unknown[] = []) => ({ id, code, title: `About ${code}`, children, parentId: null, sequence: 1, isPlaceholder: false });
  const calls = fakeApi({
    ...base,
    ...withMarks({ ...cat, kind: "observation", maxScore: null }),
    "GET /learning-areas/maths": list({ ...maths, strands: [strand("n", "1", [strand("n1", "1.1"), strand("n2", "1.2")])] }),
  });
  const { user } = show(<OneAssessment />);
  await user.click(await screen.findByRole("textbox", { name: "Amina Hassan, 1.1 About 1.1" }));
  await user.keyboard("3{ArrowRight}EE{Enter}");
  expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Amina Hassan, 1.1 About 1.1" }).value).toBe("ME");
  await user.click(screen.getByRole("button", { name: "Save 2 changes" }));
  await screen.findByText("Saved.");
  expect(calls.find(call => call.to.startsWith("PUT"))?.body).toEqual({
    scores: [
      { enrollmentId: "e-amina", competencyId: "n1", isAbsent: false, level: "meeting" },
      { enrollmentId: "e-amina", competencyId: "n2", isAbsent: false, level: "exceeding" },
    ],
  });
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
