import { screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import type { Account } from "@/lib/account";
import { fakeApi, show } from "@/test/fake-api";
import { shape } from "@/test/school";

import PupilAccount from "./page";

vi.mock("next/navigation", () => ({ useParams: () => ({ id: "mark" }) }));

const bill = (termNumber: number, outstandingCents: number) => ({
  id: `bill-${termNumber}`,
  year: 2026,
  termNumber,
  issuedOn: "2026-01-05",
  dueOn: null,
  voidedAt: null,
  totalCents: 2_500_000,
  paidCents: 2_500_000 - outstandingCents,
  outstandingCents,
  lines: [],
});
const placed = { id: "part-1", invoiceId: "bill-1", year: 2026, termNumber: 1, amountCents: 1_000_000 };
const payment = {
  id: "pay-1",
  method: "cash" as const,
  amountCents: 3_000_000,
  reference: null,
  receivedAt: "2026-06-01T09:00:00Z",
  reversedAt: null as string | null,
  reversalReason: null as string | null,
  unallocatedCents: 2_000_000,
  allocations: [placed],
};
const account: Account = {
  student: { id: "mark", admissionNumber: "2019/006", name: "Mark Noor", status: "active", gradeLevelName: "Grade 8", streamName: "East" },
  contacts: [],
  billedCents: 5_000_000,
  paidCents: 3_000_000,
  balanceCents: 2_000_000,
  invoices: [bill(1, 1_500_000), bill(2, 2_500_000)],
  payments: [payment],
};
const reversed: Account = { ...account, payments: [{ ...payment, reversedAt: "2026-06-02T09:00:00Z", reversalReason: "Bounced", unallocatedCents: 0, allocations: [] }] };
const ACCOUNT = "GET /students/mark/account";
const REVERSE = "POST /payments/pay-1/reverse";

async function reverseIt(user: ReturnType<typeof show>["user"]) {
  await user.click(await screen.findByRole("button", { name: "Reverse" }));
  await user.type(screen.getByLabelText("Why, for the record"), "Bounced");
  await user.click(screen.getByRole("button", { name: "Reverse the payment" }));
}

it.each([
  ["got no answer", "nothing" as const],
  ["was beaten to it", { status: 409, body: { message: "This payment is already reversed" } }],
])("shows a reversal that was done, though this one %s", async (_, said) => {
  let now = account;
  fakeApi({
    [ACCOUNT]: () => ({ status: 200, body: now }),
    [REVERSE]: () => {
      now = reversed;
      return said;
    },
  });
  const { user } = show(<PupilAccount />);
  await reverseIt(user);

  expect(await screen.findByText(/^Reversed on 2 Jun 2026/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Reverse the payment" })).toBeNull();
});

it("says a reversal may be done when nothing came back, and can be pressed again", async () => {
  fakeApi({ [ACCOUNT]: { status: 200, body: account }, [REVERSE]: "nothing" });
  const { user } = show(<PupilAccount />);
  await reverseIt(user);

  expect((await screen.findByRole("alert")).textContent).toMatch(/may or may not be done/);
  expect(screen.getByRole("button", { name: "Reverse the payment" })).toBeTruthy();
});

it("offers the terms a payment has not gone to, since the API refuses the others", async () => {
  const calls = fakeApi({ [ACCOUNT]: { status: 200, body: account }, "POST /payments/pay-1/allocations": { status: 201, body: {} } });
  const { user } = show(<PupilAccount />);

  await user.click(await screen.findByRole("button", { name: "Put it to a term" }));
  expect(screen.queryByLabelText("Term 1, 2026")).toBeNull();
  expect(screen.getByText(/To put more to Term 1, 2026, take it off there first/)).toBeTruthy();
  expect(screen.getByLabelText<HTMLInputElement>("Term 2, 2026").value).toBe("20,000");
  await user.click(screen.getByRole("button", { name: "Put it to these terms" }));
  await waitFor(() => expect(calls.find(call => call.to.endsWith("/allocations"))?.body)
    .toEqual({ allocations: [{ invoiceId: "bill-2", amountCents: 2_000_000 }] }));
});

it("does not offer to place it when every bill that is owed has part of it", async () => {
  fakeApi({ [ACCOUNT]: { status: 200, body: { ...account, invoices: [bill(1, 1_500_000)] } } });
  show(<PupilAccount />);
  await screen.findByText(/is a credit, not put to a term/);
  expect(screen.queryByRole("button", { name: "Put it to a term" })).toBeNull();
});

const second = { ...payment, id: "pay-2", amountCents: 700_000, unallocatedCents: 0, allocations: [
  { id: "part-2", invoiceId: "bill-1", year: 2026, termNumber: 1, amountCents: 300_000 },
  { id: "part-3", invoiceId: "bill-2", year: 2026, termNumber: 2, amountCents: 400_000 },
] };

it("keeps the other forms shut while one is being saved, so that it does not close them", async () => {
  let answer!: () => void;
  fakeApi({
    [ACCOUNT]: { status: 200, body: { ...account, payments: [payment, second] } },
    [REVERSE]: () => new Promise((resolve) => {
      answer = () => resolve({ status: 200, body: {} });
    }),
  });
  const { user } = show(<PupilAccount />);
  await user.click((await screen.findAllByRole("button", { name: "Reverse" }))[0]!);
  await user.type(screen.getByLabelText("Why, for the record"), "Bounced");
  await user.click(screen.getByRole("button", { name: "Reverse the payment" }));

  const others = [...screen.getAllByRole("button", { name: /^Take it off/ }), ...screen.getAllByRole("button", { name: "Reverse" }), screen.getByRole("button", { name: "Put it to a term" })];
  expect(others.map(button => button.matches(":disabled"))).toEqual(others.map(() => true));
  answer();
  await waitFor(() => expect(screen.queryByLabelText("Why, for the record")).toBeNull());
  expect(others.every(button => !button.matches(":disabled"))).toBe(true);
});

it("does not carry the reason for one part over to another", async () => {
  fakeApi({ [ACCOUNT]: { status: 200, body: { ...account, payments: [second] } } });
  const { user } = show(<PupilAccount />);

  await user.click(await screen.findByRole("button", { name: /^Take it off.*Term 1/ }));
  await user.type(screen.getByLabelText("Why, for the record"), "Wrong term");
  await user.click(screen.getByRole("button", { name: /^Take it off.*Term 2/ }));
  expect(screen.getByLabelText<HTMLInputElement>("Why, for the record").value).toBe("");
});

it("shows what is left when somebody else used the credit first", async () => {
  let now = account;
  fakeApi({
    [ACCOUNT]: () => ({ status: 200, body: now }),
    "POST /payments/pay-1/allocations": () => {
      now = { ...account, payments: [{ ...payment, unallocatedCents: 500_000 }] };
      return { status: 422, body: { error: { issues: [{ message: "Only 5,000 of this payment is left" }] } } };
    },
  });
  const { user } = show(<PupilAccount />);

  await user.click(await screen.findByRole("button", { name: "Put it to a term" }));
  await user.click(screen.getByRole("button", { name: "Put it to these terms" }));
  await screen.findByText(/That is KES\s15,000 more than there is/);
  expect(screen.getByRole("alert").textContent).toBe("Only 5,000 of this payment is left");
  // What was typed stays, for them to correct.
  expect(screen.getByLabelText<HTMLInputElement>("Term 2, 2026").value).toBe("20,000");
});

it.each([
  ["a change", "Change this bill", "POST /invoices/bill-1/lines", async (user: ReturnType<typeof show>["user"]) => {
    await user.type(screen.getByLabelText("What it is for"), "Lunch");
    await user.type(screen.getByLabelText("Amount in shillings"), "4000");
    await user.click(screen.getByRole("button", { name: "Add it to the bill" }));
  }],
  ["a cancelled bill", "Cancel this bill", "POST /invoices/bill-1/void", async (user: ReturnType<typeof show>["user"]) => {
    await user.type(screen.getByLabelText("Why, for the record"), "Never came");
    await user.click(screen.getByRole("button", { name: "Cancel the bill" }));
  }],
] as const)("keeps the forms of the other bills shut while %s is being saved", async (_, open, write, send) => {
  let answer!: () => void;
  fakeApi({
    ...shape,
    "GET /fee-structures": { status: 200, body: [] },
    [ACCOUNT]: { status: 200, body: account },
    [write]: () => new Promise((resolve) => {
      answer = () => resolve({ status: 200, body: {} });
    }),
  });
  const { user } = show(<PupilAccount />);
  await user.click((await screen.findAllByRole("button", { name: open }))[0]!);
  await send(user);

  const others = [...screen.getAllByRole("button", { name: /^(Change|Cancel) this bill$/ }), screen.getByRole("button", { name: "Reverse" })];
  expect(others).toHaveLength(5);
  expect(others.every(button => button.matches(":disabled"))).toBe(true);
  answer();
  await waitFor(() => expect(others.some(button => button.matches(":disabled"))).toBe(false));
  expect(screen.queryByRole("button", { name: /^(Add it to|Cancel) the bill$/ })).toBeNull();
});
