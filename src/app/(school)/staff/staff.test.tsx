import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { fakeApi, show, spoken } from "@/test/fake-api";

import Staff from "./page";

const member = (id: string, name: string, role: string, isActive = true) =>
  ({ id, userId: id, name, email: `${id}@school.test`, role, isActive, createdAt: "2026-01-01T00:00:00Z" });
const invitation = (over: object) => ({
  id: "i1",
  email: "mary@school.test",
  name: "Mary Odhiambo",
  role: "teacher",
  status: "pending",
  emailStatus: "sent",
  expiresAt: "2027-01-03T09:00:00Z",
  acceptedAt: null,
  createdAt: "2026-12-27T09:00:00Z",
  ...over,
});
const none = { status: 200, body: [] };

afterEach(() => {
  vi.useRealTimers();
});

it("asks before switching somebody off, and shows why the school refuses", async () => {
  const calls = fakeApi({
    "GET /memberships": { status: 200, body: [member("head", "Margaret Kimani", "admin"), member("mum", "A Parent", "guardian")] },
    "GET /invitations": none,
    "PATCH /memberships/head": { status: 409, body: { message: "This is the last administrator" } },
  });
  const { user } = show(<Staff />);
  await user.click(await screen.findByRole("button", { name: spoken("Switch off Margaret Kimani, head") }));
  expect(screen.queryByText("A Parent")).toBeNull();
  expect(calls.some(call => call.to.startsWith("PATCH"))).toBe(false);

  await user.click(within(screen.getByRole("form")).getByRole("button", { name: "Switch off" }));
  expect((await screen.findByRole("alert")).textContent).toBe("This is the last administrator");
});

it("gives access back", async () => {
  const calls = fakeApi({
    "GET /memberships": { status: 200, body: [member("t", "Faith Rotich", "teacher", false)] },
    "GET /invitations": none,
    "PATCH /memberships/t": { status: 200, body: {} },
  });
  const { user } = show(<Staff />);
  await user.click(await screen.findByRole("button", { name: spoken("Give back Faith Rotich’s access as teacher") }));
  await waitFor(() => expect(calls.find(call => call.to === "PATCH /memberships/t")?.body).toEqual({ isActive: true }));
});

it("invites somebody, and says where each invitation has got to", async () => {
  let invited: unknown[] = [];
  const calls = fakeApi({
    "GET /memberships": none,
    "GET /invitations": () => ({ status: 200, body: invited }),
    "POST /invitations": ({ body }) => {
      invited = [invitation(body as object), invitation({ id: "i2", name: "Late", status: "expired" }), invitation({ id: "i3", name: "Typo", emailStatus: "failed" })];
      return { status: 201, body: invited[0] };
    },
    "POST /invitations/i2/resend": { status: 200, body: {} },
  });
  const { user } = show(<Staff />);
  await user.click(await screen.findByRole("button", { name: "Invite somebody" }));
  await user.type(screen.getByLabelText("Name"), "Mary Odhiambo");
  await user.type(screen.getByLabelText("Email"), "mary");
  await user.click(screen.getByRole("button", { name: "Send the invitation" }));
  expect(screen.getByText(/Type their email address/)).toBeTruthy();

  await user.type(screen.getByLabelText("Email"), "@school.test");
  await user.click(screen.getByRole("radio", { name: /^Bursar/ }));
  await user.click(screen.getByRole("button", { name: "Send the invitation" }));
  expect(await screen.findByText("Sent. The link works until 3 Jan 2027.")).toBeTruthy();
  expect(screen.getByText(/^Ran out on/)).toBeTruthy();
  expect(screen.getByText(/could not be delivered/)).toBeTruthy();
  expect(calls.find(call => call.to === "POST /invitations")?.body).toEqual({ name: "Mary Odhiambo", email: "mary@school.test", role: "bursar" });

  await user.click(screen.getByRole("button", { name: spoken("Send again to Late") }));
  expect((await screen.findByRole("status")).textContent).toBe("The invitation to Late is on its way again.");
});

it("lets nobody else be switched off until the answer about the first is there", async () => {
  let answer!: () => void;
  fakeApi({
    "GET /memberships": { status: 200, body: [member("head", "Margaret Kimani", "admin"), member("t", "Faith Rotich", "teacher"), member("old", "Peter Owino", "bursar", false)] },
    "GET /invitations": none,
    "PATCH /memberships/head": () => new Promise((resolve) => {
      answer = () => resolve({ status: 409, body: { message: "This is the last administrator" } });
    }),
    "PATCH /memberships/old": { status: 409, body: { message: "They have another role now" } },
  });
  const { user } = show(<Staff />);
  await user.click(await screen.findByRole("button", { name: spoken("Switch off Margaret Kimani, head") }));
  await user.click(within(screen.getByRole("form")).getByRole("button", { name: "Switch off" }));
  await user.click(screen.getByRole("button", { name: spoken("Switch off Faith Rotich, teacher") }));
  answer();
  expect((await screen.findByRole("alert")).textContent).toBe("This is the last administrator");

  // What is said about somebody is not said under the name of another.
  await user.click(screen.getByRole("button", { name: spoken("Give back Peter Owino’s access as bursar") }));
  expect((await screen.findByRole("alert")).textContent).toBe("They have another role now");
  expect(screen.queryByRole("form")).toBeNull();
});

it("says what became of the last thing done to an invitation, and when the list is out of date", async () => {
  let down = false;
  fakeApi({
    "GET /memberships": none,
    "GET /invitations": () => down ? { status: 500, body: {} } : { status: 200, body: [invitation({})] },
    "POST /invitations/i1/resend": { status: 409, body: { message: "Sent a moment ago" } },
    "POST /invitations/i1/revoke": () => {
      down = true;
      return { status: 409, body: { message: "They have accepted it" } };
    },
  });
  const { user } = show(<Staff />);
  await user.click(await screen.findByRole("button", { name: spoken("Send again to Mary Odhiambo") }));
  expect((await screen.findByRole("alert")).textContent).toBe("Sent a moment ago");
  await user.click(screen.getByRole("button", { name: spoken("Withdraw the invitation to Mary Odhiambo") }));
  expect(await screen.findByText("They have accepted it")).toBeTruthy();
  expect(screen.queryByText("Sent a moment ago")).toBeNull();
  expect(await screen.findByText(/could not be refreshed/)).toBeTruthy();
});

it("does not go on saying that an invitation is on its way once its email has failed", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  let emailStatus = "sent";
  const calls = fakeApi({
    "GET /memberships": none,
    "GET /invitations": () => ({ status: 200, body: [invitation({ emailStatus })] }),
    "POST /invitations/i1/resend": () => {
      emailStatus = "queued";
      return { status: 200, body: invitation({ emailStatus }) };
    },
  });
  const { user } = show(<Staff />);
  await user.click(await screen.findByRole("button", { name: spoken("Send again to Mary Odhiambo") }));
  expect((await screen.findByRole("status")).textContent).toBe("The invitation to Mary Odhiambo is on its way again.");
  expect(await screen.findByText(/^On its way\./)).toBeTruthy();

  emailStatus = "failed";
  await vi.advanceTimersByTimeAsync(5_500);
  expect(await screen.findByText(/could not be delivered/)).toBeTruthy();
  expect(screen.queryByRole("status")).toBeNull();
  // Nothing is left to wait for.
  const asked = calls.length;
  await vi.advanceTimersByTimeAsync(20_000);
  expect(calls).toHaveLength(asked);
});
