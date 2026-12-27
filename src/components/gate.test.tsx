import { useQuery } from "@tanstack/react-query";
import { screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { signIn } from "@/lib/api/auth";
import { SESSION_CHANNEL } from "@/lib/session";

import { comeBackLater, fakeApi, show } from "@/test/fake-api";
import { went } from "@/test/setup";

import { Gate, Role } from "./gate";
import { SignOut } from "./sign-out";

const me = (...roles: string[]) => ({ status: 200, body: { name: "Peter Owino", roles, school: { id: "s", name: "Mwangaza Junior Academy" } } });

const inside = <Gate><Role>the books</Role></Gate>;

it("lets the office in", async () => {
  fakeApi({ "GET /me": me("teacher", "bursar") });
  show(inside);
  expect(await screen.findByText("the books")).toBeTruthy();
});

it("sends somebody signed out to sign in, and back to where they were going", async () => {
  fakeApi({ "GET /me": { status: 401, body: { message: "Unauthorized" } } });
  window.history.replaceState(null, "", "/pupils?q=wan");
  show(<Gate>the books</Gate>);
  await waitFor(() => expect(went.replace).toHaveBeenCalledWith("/sign-in?next=%2Fpupils%3Fq%3Dwan"));
  expect(screen.queryByText("the books")).toBeNull();
});

it("does not draw a page for somebody whose role does not include it", async () => {
  fakeApi({ "GET /me": me("guardian") });
  window.history.replaceState(null, "", "/mpesa");
  show(inside);
  expect(await screen.findByRole("heading", { name: "Not one of your pages" })).toBeTruthy();
  expect(screen.queryByText("the books")).toBeNull();
});

/** A page that holds what the office may see. */
function Books() {
  const books = useQuery({ queryKey: ["books"], queryFn: () => answer(api.GET("/academic-years")), retry: false });
  return <p>{books.data ? "the books" : "nothing yet"}</p>;
}

it("lets go of everything when somebody else signs in on another tab", async () => {
  let person = "bursar";
  let asked = 0;
  fakeApi({
    "GET /me": () => ({ ...me(person), body: { ...me(person).body, name: person } }),
    "GET /academic-years": () => ({ status: (asked += 1) === 1 ? 200 : 500, body: [] }),
  });
  show(<Gate><Books /></Gate>);
  await screen.findByText("the books");

  person = "admin";
  const other = new BroadcastChannel(SESSION_CHANNEL);
  other.postMessage(null);

  // The same role, so only a fresh start tells one person's work from another's.
  await screen.findByText("nothing yet");
  other.close();
  expect(screen.queryByText("the books")).toBeNull();
});

it("tells the other tabs when somebody signs in", async () => {
  fakeApi({ "POST /auth/sign-in/email": { status: 200, body: {} } });
  const other = new BroadcastChannel(SESSION_CHANNEL);
  const told = new Promise(resolve => other.addEventListener("message", () => resolve("told")));
  await signIn("bursar@demo.school", "a-password");
  expect(await told).toBe("told");
  other.close();
});

it("asks again who this is when something it shows is refused", async () => {
  let asked = 0;
  fakeApi({
    "GET /me": () => me((asked += 1) === 1 ? "bursar" : "guardian"),
    "GET /academic-years": { status: 403, body: { message: "Forbidden" } },
  });
  window.history.replaceState(null, "", "/mpesa");
  show(<Gate><Role><Books /></Role></Gate>);
  expect(await screen.findByRole("heading", { name: "Not one of your pages" })).toBeTruthy();
});

it("lets go of a page once somebody has no role here any more", async () => {
  let gone = false;
  const none = { status: 404, body: { message: "Not Found" } };
  fakeApi({
    "GET /me": () => gone ? none : me("bursar"),
    "GET /academic-years": () => gone ? none : { status: 200, body: [] },
  });
  show(<Gate><Books /></Gate>);
  await screen.findByText("the books");
  gone = true;
  // Who this is was asked a moment ago, and would not be asked again by itself.
  comeBackLater(60_000);
  expect(await screen.findByRole("heading", { name: "You have no access here yet" })).toBeTruthy();
  expect(screen.queryByText("the books")).toBeNull();
  vi.useRealTimers();
});

it("does not say who is signed in when signing out gets no answer", async () => {
  fakeApi({ "GET /me": me("guardian"), "POST /auth/sign-out": "nothing" });
  const { user } = show(<Gate><SignOut /></Gate>);
  await user.click(await screen.findByRole("button", { name: "Sign out" }));
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("may still be signed in");
  expect(alert.textContent).not.toContain("You are still signed in");
});

it("says so to somebody with no access, or at an address with no school", async () => {
  fakeApi({ "GET /me": { status: 404, body: { message: "No school found for this address" } } });
  show(<Gate>the books</Gate>);
  expect(await screen.findByRole("heading", { name: "You have no access here yet" })).toBeTruthy();
});

it("finds the children of a parent who has just signed in for the first time", async () => {
  let linked = false;
  fakeApi({
    "GET /me": () => linked ? me("guardian") : { status: 404, body: { message: "Not Found" } },
    "POST /portal/claim": () => {
      linked = true;
      return { status: 200, body: { linked: 1, alreadyLinked: 0, children: 1, matchedOn: ["phone"], ambiguous: false } };
    },
  });
  const { user } = show(inside);
  await user.click(await screen.findByRole("button", { name: "Find my children" }));
  await waitFor(() => expect(went.replace).toHaveBeenCalledWith("/children"));
});

const none = { linked: 0, alreadyLinked: 0, children: 0, matchedOn: [], ambiguous: false };

it.each([
  ["no parent has their number", { status: 200, body: { ...none, matchedOn: ["phone"] } }, /no parent with your phone number\./],
  ["two parents share it", { status: 200, body: { ...none, matchedOn: ["phone"], ambiguous: true } }, /cannot tell which is you/],
  ["the school ended their access", { status: 403, body: { message: "Your access to this school's portal has been ended." } }, /has ended your access/],
  ["there is no school there", { status: 404, body: { message: "Not Found" } }, /no school at this address\. Check/],
])("says why no children were found when %s", async (_, answer, why) => {
  fakeApi({ "GET /me": { status: 404, body: { message: "Not Found" } }, "POST /portal/claim": answer });
  const { user } = show(<Gate>the books</Gate>);
  await user.click(await screen.findByRole("button", { name: "Find my children" }));
  expect(await screen.findByText(why)).toBeTruthy();
  expect(screen.queryByText("the books")).toBeNull();
});

it("offers to sign out again when they chose to stay on the page", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  fakeApi({ "GET /me": me("guardian"), "POST /auth/sign-out": { status: 200, body: {} } });
  const { user } = show(<Gate><SignOut /></Gate>);
  await user.click(await screen.findByRole("button", { name: "Sign out" }));
  await screen.findByRole("button", { name: "Signing out…" });
  // A browser that asks "Leave this page?" and is told no goes nowhere, as here.
  await vi.advanceTimersByTimeAsync(6_000);
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Sign out" }).disabled).toBe(false);
  vi.useRealTimers();
});
