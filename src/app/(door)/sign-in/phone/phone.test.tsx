import { screen, waitFor } from "@testing-library/react";
import { expect, it } from "vitest";

import { fakeApi, show } from "@/test/fake-api";
import { went } from "@/test/setup";

import PhoneSignInPage from "./page";

const SEND = "POST /auth/phone-number/send-otp";
const VERIFY = "POST /auth/phone-number/verify";
const ok = { status: 200, body: {} };

async function askForCode(user: ReturnType<typeof show>["user"], number = "0712 345 678") {
  await user.type(await screen.findByLabelText("Your phone number"), number);
  await user.click(screen.getByRole("button", { name: "Text me a code" }));
}

it("signs somebody in with a code sent to their phone", async () => {
  const calls = fakeApi({ [SEND]: ok, [VERIFY]: ok });
  window.history.replaceState(null, "", "/sign-in/phone?next=%2Fchildren%2Famina");
  const { user } = show(<PhoneSignInPage />);
  await askForCode(user);
  expect((await screen.findByRole("status")).textContent).toBe("We have texted a code to 0712\u00A0345\u00A0678. It works for 5 minutes.");
  await user.type(screen.getByLabelText("The code in the text"), "123 456");
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  await waitFor(() => expect(went.replace).toHaveBeenCalledWith("/children/amina"));
  expect(calls.map(call => [call.to, call.body])).toEqual([
    [SEND, { phoneNumber: "0712 345 678" }],
    [VERIFY, { phoneNumber: "0712 345 678", code: "123456" }],
  ]);
});

it("does not text a number that is not one", async () => {
  const calls = fakeApi({});
  const { user } = show(<PhoneSignInPage />);
  await askForCode(user, "0712 345");
  expect(await screen.findByText(/Type a Kenyan mobile number/)).toBeTruthy();
  expect(calls).toEqual([]);
});

it("says a wrong code in plain words, and texts another when asked", async () => {
  let sent = 0;
  fakeApi({
    [SEND]: () => (sent += 1) === 1 ? ok : { status: 429, body: { code: "TOO_MANY_CODES", message: "We have already texted this number. Use the last code we sent, or wait before asking for another." } },
    [VERIFY]: { status: 400, body: { code: "INVALID_OTP", message: "Invalid OTP" } },
  });
  const { user } = show(<PhoneSignInPage />);
  await askForCode(user);
  await user.type(await screen.findByLabelText("The code in the text"), "000000");
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  expect((await screen.findByRole("alert")).textContent).toBe("That is not the code we texted. Check it and try again.");
  expect(went.replace).not.toHaveBeenCalled();

  await user.click(screen.getByRole("button", { name: "Text me a new code" }));
  await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/^We have already texted this number/));
  // The first code still stands, so its field stays.
  expect(screen.getByLabelText("The code in the text")).toBeTruthy();
});

it("sends them to the office where codes cannot be texted", async () => {
  fakeApi({ [SEND]: { status: 404 } });
  const { user } = show(<PhoneSignInPage />);
  await askForCode(user);
  expect((await screen.findByRole("alert")).textContent).toBe("This school cannot text you a code yet. Ask the office to help you sign in.");
});

it("goes by the number the code was sent to, whatever is typed meanwhile", async () => {
  const texted = Promise.withResolvers<typeof ok>();
  const again = Promise.withResolvers<typeof ok>();
  let asked = 0;
  const calls = fakeApi({ [SEND]: () => (asked += 1) === 1 ? texted.promise : again.promise, [VERIFY]: ok });
  const { user } = show(<PhoneSignInPage />);
  await askForCode(user);
  await user.type(screen.getByLabelText("Your phone number"), "{Backspace}9");
  texted.resolve(ok);
  expect((await screen.findByRole("status")).textContent).toContain("0712\u00A0345\u00A0678");

  // A new code puts an end to the one before it, so nothing else is done until it has gone.
  await user.click(screen.getByRole("button", { name: "Text me a new code" }));
  await user.type(screen.getByLabelText("The code in the text"), "111111{Enter}");
  for (const name of ["Sign in", "Use another number"])
    expect(screen.getByRole<HTMLButtonElement>("button", { name }).disabled).toBe(true);
  again.resolve(ok);
  expect(await screen.findByText(/texted a new code to 0712/)).toBeTruthy();
  await user.type(screen.getByLabelText("The code in the text"), "222222{Enter}");
  await waitFor(() => expect(went.replace).toHaveBeenCalledWith("/"));
  expect(calls.map(call => call.body)).toEqual([{ phoneNumber: "0712 345 678" }, { phoneNumber: "0712 345 678" }, { phoneNumber: "0712 345 678", code: "222222" }]);
});

it("remembers where they were going when they use their email after all", async () => {
  fakeApi({});
  window.history.replaceState(null, "", "/sign-in/phone?next=%2Fchildren%2Famina");
  show(<PhoneSignInPage />);
  expect((await screen.findByRole("link", { name: "Sign in with your email" })).getAttribute("href")).toBe("/sign-in?next=%2Fchildren%2Famina");
});
