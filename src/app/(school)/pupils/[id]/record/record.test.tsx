import { screen, waitFor, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import type { Pupil, PupilParent } from "@/lib/register";
import { fakeApi, show, spoken } from "@/test/fake-api";
import { pupil, schoolAnswers, signedIn } from "@/test/school";

import PupilRecord from "./page";

vi.mock("next/navigation", () => ({ useParams: () => ({ id: "amina" }) }));

const GET = "GET /students/amina";
const mum: PupilParent = {
  id: "mum",
  schoolId: "s",
  userId: null,
  name: "Halima Hassan",
  phone: "+254712345678",
  altPhone: null,
  email: null,
  nationalId: null,
  occupation: null,
  relationship: "Mother",
  isPrimary: true,
  receivesInvoices: true,
  canCollect: true,
};
const ofPupil = (over: Partial<Pupil> = {}) => ({ status: 200, body: { ...pupil, ...over } });
const bodyOf = (calls: ReturnType<typeof fakeApi>, to: string) => calls.find(call => call.to === to)?.body;

it("shows a teacher the record, with nothing to change", async () => {
  fakeApi({ ...signedIn("teacher"), [GET]: ofPupil({ guardians: [{ ...mum, canCollect: false }] }) });
  show(<PupilRecord />);
  expect(await screen.findByRole("heading", { name: "Amina Hassan", level: 1 })).toBeTruthy();
  expect(screen.getByText("May not collect the child")).toBeTruthy();
  expect(screen.getByText("Not recorded yet: UPI number, birth certificate number.")).toBeTruthy();
  expect(screen.queryAllByRole("button")).toEqual([]);
});

it("moves a pupil, and not to the class they are in or before they joined it", async () => {
  const calls = fakeApi({ ...signedIn("bursar"), ...schoolAnswers(), [GET]: ofPupil(), "POST /students/amina/enrollments": ofPupil() });
  const { user } = show(<PupilRecord />);
  await user.click(await screen.findByRole("button", { name: "Change class or boarding" }));
  const form = within(await screen.findByRole("form", { name: "Change class or boarding" }));
  await user.click(form.getByRole("button", { name: "Save" }));
  expect(form.getByText(/They are in this class already/)).toBeTruthy();

  await user.selectOptions(form.getByLabelText("Class"), "Grade 4 Green");
  await user.click(form.getByRole("radio", { name: "Boarder" }));
  await user.clear(form.getByLabelText("From"));
  await user.type(form.getByLabelText("From"), "2026-01-05");
  await user.click(form.getByRole("button", { name: "Save" }));
  expect(form.getByText(/Choose a later day/)).toBeTruthy();
  expect(calls.some(call => call.to.startsWith("POST"))).toBe(false);

  await user.clear(form.getByLabelText("From"));
  await user.type(form.getByLabelText("From"), "2026-02-02");
  await user.click(form.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(bodyOf(calls, "POST /students/amina/enrollments")).toEqual({ streamId: "4g", boardingStatus: "boarder", startedOn: "2026-02-02" }));
});

it("records why and when a pupil left", async () => {
  const calls = fakeApi({ ...signedIn("bursar"), [GET]: ofPupil(), "POST /students/amina/exit": ofPupil() });
  const { user } = show(<PupilRecord />);
  await user.click(await screen.findByRole("button", { name: "They are leaving" }));
  await user.click(screen.getByRole("button", { name: "Record it" }));
  expect(screen.getByText("Choose the reason.")).toBeTruthy();
  await user.selectOptions(screen.getByLabelText("Why"), "Moved to another school");
  await user.clear(screen.getByLabelText("Last day"));
  await user.type(screen.getByLabelText("Last day"), "2026-03-06");
  await user.click(screen.getByRole("button", { name: "Record it" }));
  await waitFor(() => expect(bodyOf(calls, "POST /students/amina/exit")).toEqual({ status: "transferred_out", exitedOn: "2026-03-06" }));
});

it("takes a pupil back in from the day after they left at the earliest", async () => {
  const left = { status: "withdrawn", exitedOn: "2026-06-05", enrollments: [{ ...pupil.enrollments[0]!, endedOn: "2026-06-05" }], currentEnrollment: null };
  const calls = fakeApi({ ...signedIn("bursar"), ...schoolAnswers(), [GET]: ofPupil(left), "POST /students/amina/readmit": ofPupil() });
  const { user } = show(<PupilRecord />);
  expect(await screen.findByText("Withdrawn by the family")).toBeTruthy();
  await user.click(await screen.findByRole("button", { name: "Take back in" }));
  const form = within(await screen.findByRole("form"));
  await user.selectOptions(form.getByLabelText("Class"), "Grade 5 Blue");
  await user.clear(form.getByLabelText("First day"));
  await user.type(form.getByLabelText("First day"), "2026-06-05");
  await user.click(form.getByRole("button", { name: "Take back in" }));
  expect(form.getByText("Their last day was 5 Jun 2026. Choose a later one.")).toBeTruthy();

  await user.clear(form.getByLabelText("First day"));
  await user.type(form.getByLabelText("First day"), "2026-06-08");
  await user.click(form.getByRole("button", { name: "Take back in" }));
  await waitFor(() => expect(bodyOf(calls, "POST /students/amina/readmit")).toEqual({ enrollment: { streamId: "5b", boardingStatus: "day", startedOn: "2026-06-08" } }));
});

it("adds the person who already has the number, not a second one of them", async () => {
  const calls = fakeApi({
    ...signedIn("bursar"),
    [GET]: ofPupil(),
    "GET /guardians": { status: 200, body: [{ ...mum }] },
    "POST /students/amina/guardians": ofPupil({ guardians: [mum] }),
  });
  const { user } = show(<PupilRecord />);
  await user.click(await screen.findByRole("button", { name: "Add a parent or guardian" }));
  await user.type(screen.getByLabelText("Their mobile number"), "0712");
  await user.click(screen.getByRole("button", { name: "Next" }));
  expect(screen.getByText(/Type a Kenyan mobile number/)).toBeTruthy();
  await user.type(screen.getByLabelText("Their mobile number"), " 345 678");
  await user.click(screen.getByRole("button", { name: "Next" }));

  expect(await screen.findByRole("form", { name: "Halima Hassan" })).toBeTruthy();
  await user.type(screen.getByLabelText("What they are to the child"), "Mother");
  await user.click(screen.getByRole("button", { name: "Add to the record" }));
  await waitFor(() => expect(bodyOf(calls, "POST /students/amina/guardians")).toEqual({
    guardianId: "mum",
    relationship: "Mother",
    isPrimary: true,
    receivesInvoices: true,
    canCollect: true,
  }));
});

it("writes down somebody new", async () => {
  const calls = fakeApi({
    ...signedIn("bursar"),
    [GET]: ofPupil({ guardians: [mum] }),
    "GET /guardians": { status: 200, body: [] },
    "POST /students/amina/guardians": ofPupil(),
  });
  const { user } = show(<PupilRecord />);
  await user.click(await screen.findByRole("button", { name: "Add a parent or guardian" }));
  await user.type(screen.getByLabelText("Their mobile number"), "0722 000 111{Enter}");
  await user.click(await screen.findByRole("button", { name: "Add to the record" }));
  expect(screen.getByText("Type their name.")).toBeTruthy();
  await user.type(screen.getByLabelText("Name"), "Aunt Zainab");
  await user.click(screen.getByRole("checkbox", { name: "Gets the bills and fee reminders" }));
  await user.click(screen.getByRole("button", { name: "Add to the record" }));
  await waitFor(() => expect(bodyOf(calls, "POST /students/amina/guardians")).toEqual({
    guardian: { name: "Aunt Zainab", phone: "0722 000 111" },
    isPrimary: false,
    receivesInvoices: false,
    canCollect: true,
  }));
});

it("asks before taking somebody off the record", async () => {
  let guardians = [mum];
  fakeApi({
    ...signedIn("bursar"),
    [GET]: () => ofPupil({ guardians }),
    "DELETE /students/amina/guardians/mum": () => {
      guardians = [];
      return ofPupil();
    },
  });
  const { user } = show(<PupilRecord />);
  await user.click(await screen.findByRole("button", { name: spoken("Remove Halima Hassan") }));
  await user.click(within(screen.getByRole("form")).getByRole("button", { name: "Remove" }));
  expect(await screen.findByText(/Nobody yet/)).toBeTruthy();
});

it("keeps the number as it was sent while it looks for who has it", async () => {
  let answer!: () => void;
  fakeApi({
    ...signedIn("bursar"),
    [GET]: ofPupil(),
    "GET /guardians": () => new Promise((resolve) => {
      answer = () => resolve({ status: 200, body: [mum] });
    }),
  });
  const { user } = show(<PupilRecord />);
  await user.click(await screen.findByRole("button", { name: "Add a parent or guardian" }));
  await user.type(screen.getByLabelText("Their mobile number"), "0712 345 678{Enter}");
  await screen.findByRole("button", { name: "Looking…" });
  await user.clear(screen.getByLabelText("Their mobile number")).catch(() => undefined);
  await user.type(screen.getByLabelText("Their mobile number"), "0722 000 111");
  answer();
  expect(await screen.findByText(/^0712 345 678 is on record as Halima Hassan’s/)).toBeTruthy();
});

it("keeps the forms of the other parents shut while one is being saved, so that it does not close them", async () => {
  let answer!: () => void;
  const uncle = { ...mum, id: "uncle", name: "Yusuf Ali", isPrimary: false };
  fakeApi({
    ...signedIn("bursar"),
    [GET]: ofPupil({ guardians: [mum, uncle] }),
    "PATCH /students/amina/guardians/mum": () => new Promise((resolve) => {
      answer = () => resolve({ status: 200, body: {} });
    }),
  });
  const { user } = show(<PupilRecord />);
  await user.click(await screen.findByRole("button", { name: spoken("Change what Halima Hassan does") }));
  await user.click(within(screen.getByRole("form")).getByRole("button", { name: "Save" }));

  const others = ["Change what Yusuf Ali does", "Remove Yusuf Ali", "Add a parent or guardian"].map(name => screen.getByRole("button", { name: spoken(name) }));
  expect(others.map(button => button.matches(":disabled"))).toEqual([true, true, true]);
  answer();
  await waitFor(() => expect(screen.queryByRole("form")).toBeNull());
  expect(others.map(button => button.matches(":disabled"))).toEqual([false, false, false]);
});
