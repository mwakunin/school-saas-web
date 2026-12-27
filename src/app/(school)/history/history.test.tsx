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

it("says when the page asked for is past the end", async () => {
  window.history.replaceState(null, "", "/history?from=200");
  fakeApi({ ...signedIn("admin"), "GET /audit-log": log(60) });
  show(<History />);
  expect(await screen.findByText("The list ends before this page: it has 60 now.")).toBeTruthy();
  expect(screen.queryByText(NONE)).toBeNull();
});
