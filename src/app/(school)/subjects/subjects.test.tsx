import { screen, waitFor, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { fakeApi, show, spoken } from "@/test/fake-api";
import { schoolAnswers, signedIn } from "@/test/school";

import OneSubject from "./[id]/page";
import Subjects from "./page";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useParams: () => ({ id: "maths" }), useRouter: () => ({ push }) }));

const maths = { id: "maths", schoolId: "s", gradeLevelId: null, name: "Mathematics", code: "MAT", isCore: true, sequence: 30 };
const strand = (id: string, code: string, title: string, children: unknown[] = []) =>
  ({ id, code, title, children, parentId: null, sequence: Number(code.split(".").at(-1)), isPlaceholder: title.includes("(placeholder)") });
const detail = { ...maths, strands: [strand("n", "1", "Numbers", [strand("n1", "1.1", "Sub-strand 1.1 (placeholder)")])] };
const ONE = { status: 200, body: detail };

it("starts a school off, and adds one of its own after the last", async () => {
  let list: unknown[] = [];
  const calls = fakeApi({
    ...signedIn("admin"),
    ...schoolAnswers(),
    "GET /learning-areas": () => ({ status: 200, body: list }),
    "POST /curriculum/seed": () => {
      list = [maths];
      return { status: 201, body: { learningAreasCreated: 1, competenciesCreated: 2, skippedExisting: 0 } };
    },
    "POST /learning-areas": { status: 201, body: maths },
  });
  const { user } = show(<Subjects />);
  await user.click(await screen.findByRole("button", { name: "Add the usual subjects" }));
  // Every grade of this school is a primary one.
  await user.click(screen.getByRole("button", { name: "Add them" }));
  expect((await screen.findByRole("status")).textContent).toContain("1 subject added");
  expect(calls.find(call => call.to === "POST /curriculum/seed")?.body).toEqual({ phase: "primary" });

  await user.click(screen.getByRole("button", { name: "Add a subject" }));
  await user.type(screen.getByLabelText("Name"), "French");
  await user.selectOptions(screen.getByLabelText("Taught in"), "Grade 5 only");
  await user.click(screen.getByRole("checkbox", { name: "Only some pupils take it" }));
  await user.click(screen.getByRole("button", { name: "Add the subject" }));
  await waitFor(() => expect(calls.find(call => call.to === "POST /learning-areas")?.body).toEqual({ name: "French", gradeLevelId: "g5", isCore: false, sequence: 31 }));
});

it("puts the school's own words where an example was", async () => {
  const calls = fakeApi({ ...signedIn("admin"), ...schoolAnswers(), "GET /learning-areas/maths": ONE, "PATCH /competencies/n1": ONE });
  const { user } = show(<OneSubject />);
  expect(await screen.findByText(/report cards print these words/)).toBeTruthy();
  await user.click(screen.getByRole("button", { name: spoken("Change Sub-strand 1.1") }));
  const words = screen.getByLabelText<HTMLInputElement>("What it is called");
  expect(words.value).toBe("Sub-strand 1.1");
  await user.clear(words);
  await user.type(words, "Whole numbers");
  await user.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(calls.find(call => call.to.startsWith("PATCH"))?.body).toEqual({ title: "Whole numbers", code: "1.1" }));
});

it("adds under a strand, and says why one cannot go", async () => {
  const calls = fakeApi({
    ...signedIn("admin"),
    ...schoolAnswers(),
    "GET /learning-areas/maths": ONE,
    "POST /learning-areas/maths/competencies": { status: 201, body: detail },
    "DELETE /competencies/n": { status: 409, body: { message: "Remove its sub-strands first" } },
  });
  const { user } = show(<OneSubject />);
  await user.click(await screen.findByRole("button", { name: spoken("Add under it, Numbers") }));
  await user.type(screen.getByLabelText("Number"), "1.2");
  await user.type(screen.getByLabelText("What it is called"), "Fractions");
  await user.click(screen.getByRole("button", { name: "Add it" }));
  await waitFor(() => expect(calls.find(call => call.to.startsWith("POST"))?.body).toEqual({ title: "Fractions", code: "1.2", parentId: "n", sequence: 2 }));

  await user.click(await screen.findByRole("button", { name: spoken("Remove Numbers") }));
  await user.click(within(screen.getByRole("form")).getByRole("button", { name: "Remove" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Remove its sub-strands first");
});

it("shows a teacher the strands, with nothing to change", async () => {
  fakeApi({ ...signedIn("teacher"), ...schoolAnswers(), "GET /learning-areas/maths": ONE });
  show(<OneSubject />);
  expect(await screen.findByText(/Numbers/)).toBeTruthy();
  expect(screen.queryAllByRole("button")).toEqual([]);
});
