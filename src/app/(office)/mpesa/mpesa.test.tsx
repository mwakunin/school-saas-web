import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import type { Transaction } from "@/lib/mpesa";
import { fakeApi, show } from "@/test/fake-api";

import Mpesa from "./page";

const aside = {
  id: "tx-1",
  schoolId: "school",
  transactionId: "SJ461CB76",
  shortcode: "600000",
  accountReference: "SHOP RENT",
  msisdn: "254722583019",
  payerName: "Nathan Abdi",
  amountCents: 480_000,
  transactedAt: "2026-12-19T13:00:00Z",
  status: "rejected",
  statusReason: "Canteen rent",
  receivedAt: "2026-12-19T13:00:05Z",
  suggestions: [],
  matchedTo: null,
} satisfies Transaction;

const listOf = (transactions: Transaction[], unmatchedCount = 0) =>
  ({ status: 200, body: { transactions, total: transactions.length, unmatchedCount, unmatchedCents: unmatchedCount * 100_000 } });

const MATCH = "POST /mpesa/transactions/match";
const pass = (allocated: number, nextCursor: string | null) =>
  ({ status: 200, body: { examined: 50, allocated, stillUnmatched: 50 - allocated, remaining: nextCursor ? 50 : 0, nextCursor } });

it("says what was matched before it stopped, and not that nothing was", async () => {
  fakeApi({
    "GET /mpesa/transactions": listOf([], 60),
    [MATCH]: ({ body }) => (body as { after?: string }).after ? { status: 500, body: { requestId: "abc" } } : pass(12, "next"),
  });
  const { user } = show(<Mpesa />);

  await user.click(await screen.findByRole("button", { name: "Try matching again" }));
  await screen.findByText(/12 payments were matched by admission number, and then it stopped/);
  expect(screen.queryByText(/nothing was saved/)).toBeNull();
});

it("says so when it fails before anything was matched", async () => {
  fakeApi({ "GET /mpesa/transactions": listOf([], 60), [MATCH]: { status: 500, body: { requestId: "abc" } } });
  const { user } = show(<Mpesa />);

  await user.click(await screen.findByRole("button", { name: "Try matching again" }));
  expect((await screen.findByRole("alert")).textContent).toMatch(/nothing was saved/);
});

it("does not say every payment has a pupil, since one set aside has none", async () => {
  fakeApi({ "GET /mpesa/transactions": listOf([]) });
  show(<Mpesa />);
  expect(await screen.findByRole("heading", { name: "No M-Pesa payment is waiting" })).toBeTruthy();
});

describe("putting back the last one set aside", () => {
  beforeEach(() => window.history.replaceState(null, "", "/mpesa?show=aside"));

  it.each([
    ["got no answer", "nothing" as const, /KES\s4,800 may or may not be put back/],
    ["was done by somebody else first", { status: 409, body: { message: "Only a confirmation that was set aside can be re-queued" } }, /Only a confirmation/],
  ])("still says so when it %s", async (_, said, words) => {
    let there = true;
    fakeApi({
      "GET /mpesa/transactions": () => listOf(there ? [aside] : []),
      "POST /mpesa/transactions/tx-1/requeue": () => {
        there = false;
        return said;
      },
    });
    const { user } = show(<Mpesa />);

    await user.click(await screen.findByRole("button", { name: "Put back" }));
    await screen.findByText("Nothing has been set aside.");
    expect(screen.getByText(words)).toBeTruthy();
  });
});
