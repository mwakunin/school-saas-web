import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { comeBackLater, fakeApi, show, spoken } from "@/test/fake-api";
import { signedIn } from "@/test/school";
import { params, went } from "@/test/setup";

import OneChild from "./[id]/layout";
import Fees from "./[id]/page";
import Results from "./[id]/results/page";
import MyChildren from "./page";

const ok = (body: unknown) => ({ status: 200, body });
const child = (studentId: string, name: string, balanceCents: number, className: string | null = "Grade 4 Blue") =>
  ({ studentId, admissionNumber: "2024/007", name, className, relationship: "mother", balanceCents });
const AMINA = child("amina", "Amina Hassan", 450000);
const YUSUF = child("yusuf", "Yusuf Hassan", 0, null);

const fees = {
  balanceCents: 450000,
  billedCents: 950000,
  paidCents: 500000,
  payToPaybill: "600123" as string | null,
  payToAccount: "2024/007",
  invoices: [
    { id: "b2", termId: "t2", termNumber: 2, year: 2026, totalCents: 950000, lines: [{ description: "Tuition", amountCents: 1000000 }, { description: "Bursary", amountCents: -50000 }], issuedOn: "2026-04-27", dueOn: "2026-05-15", voidedAt: null },
    { id: "b1", termId: "t1", termNumber: 1, year: 2026, totalCents: 900000, lines: [{ description: "Tuition", amountCents: 900000 }], issuedOn: "2026-01-05", dueOn: null, voidedAt: "2026-01-20T08:00:00Z" },
  ],
  payments: [
    { id: "p1", amountCents: 500000, method: "mpesa", receivedAt: "2026-05-04T09:00:00Z", reference: "SGH7K2", reversedAt: null },
    { id: "p0", amountCents: 700000, method: "cash", receivedAt: "2026-05-02T09:00:00Z", reference: null, reversedAt: "2026-05-03T09:00:00Z" },
  ],
};
const mark = (name: string, meanScore: number | null, overallLevel: string | null = null) => ({ name, meanScore, overallLevel, streamPosition: meanScore && 3, outOf: meanScore && 28 });
const released = {
  id: "card",
  termId: "t1",
  releasedAt: "2026-04-05T08:00:00Z",
  classTeacherComment: "Reads well.",
  headComment: null,
  attendancePresent: 58,
  attendanceTotal: 62,
  verificationUrl: null,
  snapshot: {
    class: { gradeLevelName: "Grade 4", streamName: "Blue" },
    term: { number: 1, startsOn: "2026-01-05", endsOn: "2026-04-03" },
    showsPositions: true,
    learningAreas: [{ ...mark("Mathematics", 60), sequence: 1, gradePosition: 9, competencies: [] }],
  },
};

const base = {
  ...signedIn("guardian"),
  "GET /portal/children": ok([AMINA, YUSUF]),
  "GET /portal/children/amina/fees": ok(fees),
  "GET /portal/children/amina/results": ok([
    { termId: "t2", termNumber: 2, year: 2026, learningAreas: [mark("Mathematics", 71.5), mark("Art", null, "meeting")] },
    { termId: "t1", termNumber: 1, year: 2026, learningAreas: [mark("Mathematics", 61)] },
  ]),
  "GET /portal/children/amina/report-cards": ok([released]),
};

beforeEach(() => {
  params.id = "amina";
  window.history.replaceState(null, "", "/children/amina");
});

afterEach(() => {
  vi.useRealTimers();
});

it("lists a family's children with what each owes", async () => {
  fakeApi(base);
  show(<MyChildren />);
  const table = within(await screen.findByRole("table", { name: "My children at this school" }));
  expect(table.getAllByRole("row").slice(1).map(row => row.textContent)).toEqual([
    "Amina HassanGrade 4 BlueKES\u00A04,500",
    "Yusuf HassanNot in a class nowNothing owed",
  ]);
  expect(went.replace).not.toHaveBeenCalled();
});

it("goes straight to an only child", async () => {
  fakeApi({ ...base, "GET /portal/children": ok([AMINA]) });
  show(<MyChildren />);
  await waitFor(() => expect(went.replace).toHaveBeenCalledWith("/children/amina"));
});

it("offers to look for the children of a parent linked to none", async () => {
  let linked = false;
  const calls = fakeApi({
    ...base,
    "GET /portal/children": () => linked ? ok([AMINA, YUSUF]) : { status: 409, body: { message: "Not linked" } },
    "POST /portal/claim": () => {
      linked = true;
      return ok({ linked: 1, alreadyLinked: 0, children: 2, matchedOn: ["phone"], ambiguous: false });
    },
  });
  const { user } = show(<MyChildren />);
  await user.click(await screen.findByRole("button", { name: "Find my children" }));
  expect(await screen.findByRole("link", { name: "Amina Hassan" })).toBeTruthy();
  expect(calls.filter(call => call.to === "POST /portal/claim")).toHaveLength(1);
});

it("says what is owed, where to send it, and what it is for", async () => {
  fakeApi(base);
  show(<OneChild><Fees /></OneChild>);
  expect(await screen.findByRole("heading", { name: "Amina Hassan" })).toBeTruthy();
  const pay = within((await screen.findByText("Business number")).closest("dl")!);
  expect(pay.getByText("600123")).toBeTruthy();
  expect(pay.getByText("2024/007")).toBeTruthy();

  const rows = within(screen.getByRole("table", { name: /Bills by term/ })).getAllByRole("row").slice(1).map(row => row.textContent);
  expect(rows[0]).toBe("Term 2, 2026Tuition10,000Bursary-500Pay by 15 May 20269,500");
  expect(rows[1]).toContain("Cancelled on 20 Jan 2026, so there is nothing to pay for it");

  // A payment that was taken off again has no receipt to show anybody.
  expect(screen.getAllByRole("link", { name: /^Receipt/ }).map(link => link.getAttribute("href"))).toEqual(["/api/portal/children/amina/payments/p1/receipt"]);
  expect(screen.getByRole("link", { name: spoken("Receipt for KES\u00A05,000 on 4 May 2026") })).toBeTruthy();
  expect(screen.getByText(/^Taken off on 3 May 2026/)).toBeTruthy();
});

it("sends a family to the office where the school has no paybill yet", async () => {
  fakeApi({ ...base, "GET /portal/children/amina/fees": ok({ ...fees, payToPaybill: null }) });
  show(<Fees />);
  expect(await screen.findByText("Ask the school office how to pay.")).toBeTruthy();
});

it("shows the report card for a term that has one, and the marks so far for one that has not", async () => {
  fakeApi(base);
  show(<Results />);
  const now = within(await screen.findByRole("table", { name: "Results for Term 2, 2026" }));
  expect(now.getAllByRole("row").slice(1).map(row => row.textContent)).toEqual(["Mathematics71.503 of 28", "ArtMEMeeting expectation"]);
  expect(screen.getByText(/The report card is not out yet/)).toBeTruthy();

  // What the card said that day, not what the marks have come to since.
  const card = within(screen.getByRole("table", { name: "Report card, Term 1, 2026", hidden: true }));
  expect(card.getAllByRole("row", { hidden: true })[1]!.textContent).toBe("Mathematics60.003 of 289 in grade");
  expect(screen.queryByRole("table", { name: "Results for Term 1, 2026", hidden: true })).toBeNull();
  expect(screen.getByText("Present 58 of 62 days.")).toBeTruthy();
  expect(screen.getByRole("link", { name: spoken("Print or keep it (Term 1, 2026)"), hidden: true }).getAttribute("href")).toBe("/api/portal/children/amina/report-cards/card/pdf");
});

it("shows nothing of a child who is not theirs", async () => {
  params.id = "somebody-else";
  fakeApi(base);
  show(<OneChild>the fees</OneChild>);
  expect(await screen.findByText(/not one of your children/)).toBeTruthy();
  expect(screen.queryByText("the fees")).toBeNull();
});

it.each([
  ["fees", <Fees key="fees" />, "Balance"],
  ["results", <Results key="results" />, "Term 2, 2026"],
])("takes a child's %s off the page once the school has taken the child off their account", async (page, shown, heading) => {
  let theirs = true;
  const whileTheirs = (body: unknown) => () => theirs ? ok(body) : { status: 404, body: { message: "Not Found" } };
  fakeApi({
    ...base,
    // The list still has her when the page is refused, and cannot be asked for again just then.
    "GET /portal/children": () => theirs ? ok([AMINA, YUSUF]) : { status: 429, body: { message: "Too many requests" } },
    "GET /portal/children/amina/fees": whileTheirs(fees),
    "GET /portal/children/amina/results": whileTheirs([{ termId: "t2", termNumber: 2, year: 2026, learningAreas: [mark("Mathematics", 71.5)] }]),
    "GET /portal/children/amina/report-cards": whileTheirs([]),
  });
  show(<OneChild>{shown}</OneChild>);
  await screen.findByRole("heading", { name: heading });
  theirs = false;
  comeBackLater();
  expect(await screen.findByText(/not one of your children/), page).toBeTruthy();
  expect(screen.queryByRole("heading", { name: heading })).toBeNull();
});
