import { screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";

import { fakeApi, show } from "@/test/fake-api";

import PastTexts from "./page";

const batch = (batchId: string, over: object) => ({
  batchId,
  kind: "fees",
  queuedAt: "2026-12-26T17:36:00Z",
  requestedByName: "Grace Wambui",
  messages: 21,
  costCents: 1_680,
  byStatus: { delivered: 21 },
  sample: "Dear parent, the fee balance for Mark is KES 12,000.",
  ...over,
});

it("lists every time parents were texted, with what became of it", async () => {
  fakeApi({ "GET /sms/batches": { status: 200, body: { total: 4, batches: [
    batch("b1", { byStatus: { delivered: 10, sent: 8, failed: 2, unknown: 1 } }),
    batch("b2", { kind: "results", requestedByName: null }),
    batch("b3", { byStatus: { rejected: 21 } }),
    batch("b4", { byStatus: { sending: 1, queued: 20 } }),
  ] } } });
  show(<PastTexts />);

  const [some, all, none, going] = (await screen.findAllByRole("row")).slice(1);
  expect(within(some!).getByRole("link").getAttribute("href")).toBe("/reminders/b1");
  expect(some!.textContent).toMatch(/Fee reminders.*by Grace Wambui.*18 of 21 texts sent.*2 not delivered.*1 may have gone.*KES\s16.80/);
  expect(all!.textContent).toMatch(/Report cards.*21 of 21 texts sent/);
  expect(all!.textContent).not.toMatch(/ by |not delivered/);
  expect(none!.textContent).toMatch(/None was sent/);
  expect(none!.textContent).not.toMatch(/0 of 21/);
  expect(going!.textContent).toMatch(/21 still to go/);
});

it("says so when there are none", async () => {
  fakeApi({ "GET /sms/batches": { status: 200, body: { total: 0, batches: [] } } });
  show(<PastTexts />);
  expect(await screen.findByText("The school has not sent any texts yet.")).toBeTruthy();
});

it("goes to older ones, and does not pass the newer off as them while they load", async () => {
  const older = Promise.withResolvers<void>();
  const calls = fakeApi({ "GET /sms/batches": async ({ query }) => {
    if (query.offset === "50")
      await older.promise;
    return { status: 200, body: { total: 51, batches: [batch(query.offset === "50" ? "old" : "new", {})] } };
  } });
  const { user } = show(<PastTexts />);
  expect(await screen.findByText("1 to 50 of 51")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Next" }));
  expect(screen.getByText("Loading…")).toBeTruthy();
  expect(screen.queryByRole("table")).toBeNull();
  expect(screen.queryByText(/ of 51$/)).toBeNull();

  older.resolve();
  await waitFor(() => expect(screen.getByRole("rowheader").querySelector("a")!.getAttribute("href")).toBe("/reminders/old"));
  expect(screen.getByText("51 to 51 of 51")).toBeTruthy();
  expect(screen.queryByText("Loading…")).toBeNull();
  expect(calls.at(-1)!.query).toMatchObject({ limit: "50", offset: "50" });
});
