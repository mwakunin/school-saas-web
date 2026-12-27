import { screen } from "@testing-library/react";
import { expect, it } from "vitest";

import { fakeApi, show } from "@/test/fake-api";

import AcceptInvitation from "./accept-invitation/page";
import ForgotPassword from "./forgot-password/page";
import ResetPassword from "./reset-password/page";

it("says where the link went, not what was typed since", async () => {
  let answer!: () => void;
  const calls = fakeApi({ "POST /auth/request-password-reset": () => new Promise((resolve) => {
    answer = () => resolve({ status: 200, body: {} });
  }) });
  const { user } = show(<ForgotPassword />);

  await user.type(screen.getByLabelText("Email"), "head@demo.school");
  await user.click(screen.getByRole("button", { name: "Send the link" }));
  await user.type(screen.getByLabelText("Email"), ".example");
  answer();
  await screen.findByText(/If head@demo.school has an account/);
  expect(calls[0]!.body).toEqual({ email: "head@demo.school" });
});

it("says a link may be on its way when nothing came back", async () => {
  fakeApi({ "POST /auth/request-password-reset": "nothing" });
  const { user } = show(<ForgotPassword />);
  await user.type(screen.getByLabelText("Email"), "head@demo.school");
  await user.click(screen.getByRole("button", { name: "Send the link" }));
  expect((await screen.findByRole("alert")).textContent).toMatch(/may or may not be on its way/);
});

it("says the password may be changed when nothing came back", async () => {
  window.history.replaceState(null, "", "/reset-password?token=x");
  fakeApi({ "POST /auth/reset-password": "nothing" });
  const { user } = show(<ResetPassword />);
  for (const field of screen.getAllByLabelText(/password/i))
    await user.type(field, "a-long-password");
  await user.click(screen.getByRole("button", { name: "Change my password" }));
  expect((await screen.findByRole("alert")).textContent).toMatch(/may or may not be changed/);
  expect(screen.getByRole("link", { name: "Try signing in" })).toBeTruthy();
});

it("says they may have joined when nothing came back", async () => {
  window.history.replaceState(null, "", "/accept-invitation?token=x");
  fakeApi({ "POST /invitations/accept": "nothing" });
  const { user } = show(<AcceptInvitation />);
  await user.click(screen.getByRole("button", { name: "Accept" }));
  expect((await screen.findByRole("alert")).textContent).toMatch(/may or may not have joined/);
});
