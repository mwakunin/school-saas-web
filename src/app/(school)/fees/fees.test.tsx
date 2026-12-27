import { screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";

import { fakeApi, show } from "@/test/fake-api";
import { shape } from "@/test/school";

import RaiseBills from "../bills/page";
import GradeFees from "./grade/page";
import Fees from "./page";

const sheet = (termId: string, gradeLevelId: string, ...items: { name: string; amountCents: number; isOptional: boolean }[]) => ({
  id: `${termId}-${gradeLevelId}`,
  schoolId: "s",
  termId,
  gradeLevelId,
  boardingStatus: "day",
  items: items.map((item, index) => ({ ...item, id: `${termId}-${gradeLevelId}-${index}`, schoolId: "s", feeStructureId: "x" })),
  mandatoryTotalCents: items.filter(i => !i.isOptional).reduce((sum, i) => sum + i.amountCents, 0),
});
const TUITION = { name: "Tuition", amountCents: 1_200_000, isOptional: false };
const BUS = { name: "Transport", amountCents: 500_000, isOptional: true };

it("copies last term's fees, and passes over a grade that has its own by now", async () => {
  const saved: unknown[] = [];
  const calls = fakeApi({
    ...shape,
    "GET /fee-structures": ({ query }) => ({
      status: 200,
      body: query.termId === "t2" ? [sheet("t2", "g1", TUITION, BUS), sheet("t2", "g2", TUITION)] : saved,
    }),
    // Somebody set grade 1 a moment ago.
    "POST /fee-structures": ({ body }) => (body as { gradeLevelId: string }).gradeLevelId === "g1"
      ? { status: 409, body: { message: "That term, grade and boarding status already has a structure" } }
      : (saved.push(sheet("t3", "g2", TUITION)), { status: 201, body: {} }),
  });
  const { user } = show(<Fees />);
  await user.click(await screen.findByRole("button", { name: "Copy the fees" }));

  expect(await screen.findByRole("link", { name: /^12,000 ?for Grade 2, day pupils$/ })).toBeTruthy();
  const sent = calls.filter(call => call.to === "POST /fee-structures").map(call => call.body);
  expect(sent).toEqual([
    { termId: "t3", gradeLevelId: "g1", boardingStatus: "day", items: [TUITION, BUS] },
    { termId: "t3", gradeLevelId: "g2", boardingStatus: "day", items: [TUITION] },
  ]);
});

it("starts a grade's fees with the first one added", async () => {
  const calls = fakeApi({
    ...shape,
    "GET /fee-structures": { status: 200, body: [] },
    "POST /fee-structures": { status: 201, body: {} },
  });
  window.history.replaceState(null, "", "/fees/grade?term=t3&grade=g1&stay=boarder");
  const { user } = show(<GradeFees />);
  await user.click(await screen.findByRole("button", { name: "Add a fee" }));
  await user.click(screen.getByRole("button", { name: "Add it" }));
  expect(screen.getByText(/Name it as it should read/)).toBeTruthy();

  await user.type(screen.getByLabelText("Name"), "Tuition");
  await user.type(screen.getByLabelText("Amount in shillings"), "18,000");
  await user.click(screen.getByRole("button", { name: "Add it" }));
  await waitFor(() => expect(calls.find(call => call.to === "POST /fee-structures")?.body).toEqual({
    termId: "t3",
    gradeLevelId: "g1",
    boardingStatus: "boarder",
    items: [{ name: "Tuition", amountCents: 1_800_000, isOptional: false }],
  }));
});

it("says to look before adding a fee again when there was no answer", async () => {
  fakeApi({
    ...shape,
    "GET /fee-structures": { status: 200, body: [sheet("t3", "g1", TUITION)] },
    "POST /fee-structures/t3-g1/items": "nothing",
  });
  window.history.replaceState(null, "", "/fees/grade?term=t3&grade=g1&stay=day");
  const { user } = show(<GradeFees />);
  await user.click(await screen.findByRole("button", { name: "Add a fee" }));
  await user.type(screen.getByLabelText("Name"), "Lunch");
  await user.type(screen.getByLabelText("Amount in shillings"), "4000");
  await user.click(screen.getByRole("button", { name: "Add it" }));
  expect((await screen.findByRole("alert")).textContent).toContain("If the fee is there, it was added.");
});

it("shows who would be billed before raising anything, and who would be left out", async () => {
  const calls = fakeApi({
    ...shape,
    "POST /invoices/generate": ({ body }) => ({
      status: 200,
      body: {
        created: 2,
        skippedExisting: 1,
        totalBilledCents: 2_400_000,
        unbillable: (body as { dryRun: boolean }).dryRun
          ? [{ studentId: "p9", admissionNumber: "2026/009", name: "Amina Hassan", reason: "no_fee_structure" }]
          : [],
      },
    }),
  });
  const { user } = show(<RaiseBills />);
  await user.click(await screen.findByRole("button", { name: "See who would be billed" }));

  const found = await screen.findByRole("region", { name: "What would be billed" });
  expect(within(found).getByRole("heading").textContent).toBe("2 bills, KES\u00A024,000 in all");
  expect(within(found).getByText("Amina Hassan")).toBeTruthy();
  expect(calls.filter(call => call.to === "POST /invoices/generate").map(call => (call.body as { dryRun: boolean }).dryRun)).toEqual([true]);

  await user.click(within(found).getByRole("button", { name: "Raise 2 bills" }));
  expect((await screen.findByRole("status")).textContent).toContain("2 bills raised for Term 3, 2026");
});

it("looks again when the choices change after looking", async () => {
  fakeApi({ ...shape, "POST /invoices/generate": { status: 200, body: { created: 2, skippedExisting: 0, totalBilledCents: 100, unbillable: [] } } });
  const { user } = show(<RaiseBills />);
  await user.click(await screen.findByRole("button", { name: "See who would be billed" }));
  await screen.findByRole("button", { name: "Raise 2 bills" });
  await user.type(screen.getByLabelText("To be paid by"), "2099-01-01");
  expect(screen.queryByRole("button", { name: "Raise 2 bills" })).toBeNull();
});

const asked = () => screen.getByLabelText<HTMLSelectElement>("Copy them from");

it("can go on copying from where it stopped half way", async () => {
  const saved: unknown[] = [];
  let connected = false;
  const calls = fakeApi({
    ...shape,
    "GET /fee-structures": ({ query }) => ({
      status: 200,
      body: query.termId === "t2" ? [sheet("t2", "g1", TUITION), sheet("t2", "g2", TUITION)] : [...saved],
    }),
    "POST /fee-structures": ({ body }) => {
      const { gradeLevelId } = body as { gradeLevelId: string };
      if (gradeLevelId === "g2" && !connected)
        return "nothing";
      saved.push(sheet("t3", gradeLevelId, TUITION));
      return { status: 201, body: {} };
    },
  });
  const { user } = show(<Fees />);
  await user.click(await screen.findByRole("button", { name: "Copy the fees" }));

  expect(await screen.findByRole("heading", { name: "Some fees for Term 3, 2026 are not set yet" })).toBeTruthy();
  expect(screen.getByRole("alert").textContent).toMatch(/may or may not be done/);
  connected = true;
  await user.click(screen.getByRole("button", { name: "Copy the fees" }));

  await waitFor(() => expect(screen.queryByRole("button", { name: "Copy the fees" })).toBeNull());
  expect(calls.filter(call => call.to === "POST /fee-structures").map(call => (call.body as { gradeLevelId: string }).gradeLevelId)).toEqual(["g1", "g2", "g2"]);
});

it("offers the term before to copy from, also after looking at another term", async () => {
  fakeApi({ ...shape, "GET /fee-structures": { status: 200, body: [] } });
  const { user } = show(<Fees />);
  await screen.findByRole("button", { name: "Copy the fees" });
  expect(asked().value).toBe("t2");
  await user.selectOptions(screen.getByLabelText("Term"), "t2");
  await screen.findByRole("heading", { name: "Term 2, 2026 has no fees yet" });
  expect(asked().value).toBe("t1");
  await user.selectOptions(screen.getByLabelText("Term"), "t3");
  await screen.findByRole("heading", { name: "Term 3, 2026 has no fees yet" });
  expect(asked().value).toBe("t2");
});

it("does not ask for the fees of a grade nobody is in", async () => {
  fakeApi({
    ...shape,
    "GET /grade-levels": { status: 200, body: [1, 2, 9].map(sequence => ({ id: `g${sequence}`, schoolId: "s", name: `Grade ${sequence}`, sequence, phase: "primary" })) },
    "GET /fee-structures": { status: 200, body: [sheet("t3", "g1", TUITION), sheet("t3", "g2", TUITION)] },
  });
  show(<Fees />);
  expect(await screen.findByRole("rowheader", { name: "Grade 9" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Copy the fees" })).toBeNull();
});

it("keeps the other fees shut while one is being saved, so that it does not close them", async () => {
  let answer!: () => void;
  fakeApi({
    ...shape,
    "GET /fee-structures": { status: 200, body: [sheet("t3", "g1", TUITION, BUS)] },
    "PATCH /fee-items/t3-g1-0": () => new Promise((resolve) => {
      answer = () => resolve({ status: 200, body: {} });
    }),
  });
  window.history.replaceState(null, "", "/fees/grade?term=t3&grade=g1&stay=day");
  const { user } = show(<GradeFees />);
  await user.click(await screen.findByRole("button", { name: /^Change ?Tuition$/ }));
  await user.click(screen.getByRole("button", { name: "Save" }));

  const others = [screen.getByRole("button", { name: /^Change ?Transport$/ }), screen.getByRole("button", { name: "Add a fee" })];
  expect(others.map(button => button.matches(":disabled"))).toEqual([true, true]);
  answer();
  await waitFor(() => expect(screen.queryByRole("button", { name: "Save" })).toBeNull());
  expect(others.map(button => button.matches(":disabled"))).toEqual([false, false]);
});
