import { screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { comeBackLater, fakeApi, show } from "@/test/fake-api";
import { params } from "@/test/setup";

import CheckDocument from "./page";

const CHECK = "GET /verify/abc";
const document = {
  school: { name: "St Mary’s", county: "Kiambu", renamedTo: null },
  student: { name: "Amina Hassan", admissionNumber: "2024/007" },
  issuedAt: "2026-04-05T08:00:00Z",
  term: { number: 1, year: 2026 },
  className: "Grade 4 Blue",
  status: "valid",
  statusReason: null,
};
const facts = () => Object.fromEntries(screen.getAllByRole("term").map(name => [name.textContent, name.nextElementSibling!.textContent]));

beforeEach(() => {
  params.code = "abc";
});
afterEach(() => {
  vi.useRealTimers();
});

it("shows what a genuine report card says, to compare with the paper", async () => {
  fakeApi({ [CHECK]: { status: 200, body: {
    ...document,
    documentType: "report_card",
    summary: {
      showsPositions: true,
      classTeacherComment: "Reads well.",
      headComment: null,
      attendancePresent: 58,
      attendanceTotal: 62,
      learningAreas: [{ name: "Mathematics", sequence: 1, meanScore: 60, overallLevel: null, streamPosition: 4, gradePosition: 9, outOf: 28, competencies: [] }],
    },
  } } });
  show(<CheckDocument />);
  expect(await screen.findByText("Yes. St Mary’s issued this report card.")).toBeTruthy();
  expect(facts()).toEqual({ "School": "St Mary’s, Kiambu County", "Pupil": "Amina Hassan", "Admission number": "2024/007", "Class": "Grade 4 Blue", "Term": "Term 1, 2026", "Issued on": "5 Apr 2026" });
  expect(screen.getAllByRole("row")[1]!.textContent).toBe("Mathematics60.004 of 289 in grade");
  expect(screen.getByText("Present 58 of 62 days.")).toBeTruthy();
});

it("warns about a receipt for a payment that was reversed", async () => {
  fakeApi({ [CHECK]: { status: 200, body: {
    ...document,
    documentType: "payment_receipt",
    className: null,
    term: null,
    status: "withdrawn",
    statusReason: "The cheque bounced",
    summary: { amountCents: 1500000, method: "cheque", reference: "000123" },
  } } });
  show(<CheckDocument />);
  expect((await screen.findByRole("alert")).textContent).toBe("St Mary’s issued this receipt, but it no longer counts.The school’s reason: The cheque bounced");
  expect(facts()).toMatchObject({ "Amount": "KES\u00A015,000", "Paid by": "Cheque", "Reference": "000123", "Paid on": "5 Apr 2026" });
});

it("shows a certificate, and what its school is called now", async () => {
  fakeApi({ [CHECK]: { status: 200, body: {
    ...document,
    documentType: "transition_certificate",
    school: { ...document.school, renamedTo: "St Mary’s Academy" },
    className: "Grade 6 Blue",
    summary: {
      student: { upiNumber: null, dateOfBirth: "2014-12-13" },
      milestone: "grade_6",
      headComment: "Well done.",
      learningAreas: [{ name: "English", sequence: 10, meanScore: 45, overallLevel: null }],
    },
  } } });
  show(<CheckDocument />);
  await screen.findByText("Yes. St Mary’s issued this transition certificate.");
  expect(facts()).toMatchObject({ "School": "St Mary’s, Kiambu County (now called St Mary’s Academy)", "Goes on to": "Junior school", "Date of birth": "13 Dec 2014" });
  expect(screen.getAllByRole("row")[1]!.textContent).toBe("English45.00");
  expect(screen.getByText("The head wrote: Well done.")).toBeTruthy();
});

it("says so when no school issued it, and does not when it could not ask", async () => {
  fakeApi({ [CHECK]: { status: 404, body: { message: "No document with that code was issued by any school here.", verified: false } } });
  const { unmount } = show(<CheckDocument />);
  expect((await screen.findByRole("alert")).textContent).toContain("No school here has issued a document with this code.");
  unmount();

  fakeApi({ [CHECK]: { status: 429, body: { message: "Too many requests. Please slow down and try again shortly." } } });
  show(<CheckDocument />);
  expect((await screen.findByRole("alert")).textContent).toContain("Too many requests");
  expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
});

it("looks again whether it still counts, when somebody comes back to the page", async () => {
  const receipt = { ...document, documentType: "payment_receipt", className: null, term: null, summary: { amountCents: 1500000, method: "cheque", reference: "000123" } };
  let said: { status: number; body: unknown } = { status: 200, body: receipt };
  fakeApi({ [CHECK]: () => said });
  show(<CheckDocument />);
  await screen.findByText("Yes. St Mary’s issued this receipt.");

  said = { status: 429, body: { message: "Too many requests" } };
  comeBackLater();
  expect(await screen.findByText(/could not be refreshed, and may be out of date/)).toBeTruthy();

  said = { status: 200, body: { ...receipt, status: "withdrawn", statusReason: "The cheque bounced" } };
  comeBackLater();
  expect(await screen.findByText("St Mary’s issued this receipt, but it no longer counts.")).toBeTruthy();
  expect(screen.queryByText(/^Yes\./)).toBeNull();
});
