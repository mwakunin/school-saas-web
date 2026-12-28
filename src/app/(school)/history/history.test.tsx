import { screen } from "@testing-library/react";
import { expect, it } from "vitest";

import { fakeApi, show } from "@/test/fake-api";
import { signedIn } from "@/test/school";

import History from "./page";

const NONE = "Nothing of this kind has happened yet.";
const log = (total: number, ...entries: unknown[]) => ({ status: 200, body: { entries, total } });

it("does not say nothing has happened while it is still looking", async () => {
  let answer!: () => void;
  fakeApi({
    ...signedIn("admin"),
    "GET /audit-log": ({ query }) => query.action
      ? log(0)
      : new Promise((resolve) => {
          answer = () => resolve(log(1, { id: "one", summary: "Changed the paybill", pupil: null, actorName: "Grace Njeri", at: "2026-03-20T08:00:00Z" }));
        }),
  });
  window.history.replaceState(null, "", "/history?of=payment.reversed");
  const { user } = show(<History />);
  await screen.findByText(NONE);
  await user.selectOptions(screen.getByLabelText("Show"), "Everything");
  expect(screen.queryByText(NONE)).toBeNull();
  answer();
  expect(await screen.findByText("Changed the paybill")).toBeTruthy();
});

it("does not show one page as another while that one loads", async () => {
  window.history.replaceState(null, "", "/history");
  const next = Promise.withResolvers<void>();
  const line = (id: string, summary: string) => ({ id, summary, pupil: null, actorName: "Grace Njeri", at: "2026-03-20T08:00:00Z" });
  fakeApi({
    ...signedIn("admin"),
    "GET /audit-log": async ({ query }) => {
      if (query.offset === "0")
        return log(60, line("one", "Changed the paybill"));
      await next.promise;
      return log(60, line("two", "Reversed a payment"));
    },
  });
  const { user } = show(<History />);
  await screen.findByText("Changed the paybill");
  await user.click(screen.getByRole("button", { name: "Next" }));
  expect(screen.getByText("Loading…")).toBeTruthy();
  expect(screen.queryByText("Changed the paybill")).toBeNull();
  expect(screen.queryByText(/ of 60$/)).toBeNull();
  next.resolve();
  expect(await screen.findByText("Reversed a payment")).toBeTruthy();
  expect(screen.getByText("51 to 60 of 60")).toBeTruthy();
});

it("says when the page asked for is past the end", async () => {
  window.history.replaceState(null, "", "/history?from=200");
  fakeApi({ ...signedIn("admin"), "GET /audit-log": log(60) });
  show(<History />);
  expect(await screen.findByText("The list ends before this page: it has 60 now.")).toBeTruthy();
  expect(screen.queryByText(NONE)).toBeNull();
});
