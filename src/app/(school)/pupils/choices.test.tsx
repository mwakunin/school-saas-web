import { screen, waitFor } from "@testing-library/react";
import { expect, it } from "vitest";

import { Providers } from "@/app/providers";
import { fakeApi, show } from "@/test/fake-api";
import { listed, schoolAnswers, signedIn } from "@/test/school";

import Register from "./page";

const some = (total: number, ...students: unknown[]) => ({ status: 200, body: { students, total } });

it("shows every class again when the link in the header lets go of one", async () => {
  window.history.replaceState(null, "", "/pupils?class=4b");
  const calls = fakeApi({ ...signedIn("bursar"), ...schoolAnswers(), "GET /students": some(1, listed("amina", "Amina")) });
  const { rerender } = show(<Register />);
  await screen.findByRole("option", { name: "Grade 4 Blue" });
  expect(screen.getByLabelText<HTMLSelectElement>("Class").value).toBe("4b");

  window.history.replaceState(null, "", "/pupils");
  rerender(<Providers><Register /></Providers>);
  expect(screen.getByLabelText<HTMLSelectElement>("Class").value).toBe("");
  await waitFor(() => expect(calls.at(-1)?.query).toEqual({ status: "active", limit: "50", offset: "0" }));
});

it("says when the page asked for is past the end, and goes back to the last one", async () => {
  window.history.replaceState(null, "", "/pupils?from=200");
  const calls = fakeApi({ ...signedIn("bursar"), ...schoolAnswers(), "GET /students": some(60) });
  const { user } = show(<Register />);
  expect(await screen.findByText("The list ends before this page: it has 60 now.")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Previous" }));
  expect(await screen.findByText("51 to 60 of 60")).toBeTruthy();
  expect(calls.at(-1)?.query.offset).toBe("50");
});

it("says when the classes could not be loaded, and tries again", async () => {
  let down = true;
  const school = schoolAnswers();
  fakeApi({
    ...signedIn("bursar"),
    ...school,
    "GET /streams": () => down ? { status: 500, body: { message: "Down" } } : school["GET /streams"],
    "GET /students": some(1, listed("amina", "Amina")),
  });
  const { user } = show(<Register />);
  expect(await screen.findByText(/^The classes could not be loaded/)).toBeTruthy();
  down = false;
  await user.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("option", { name: "Grade 4 Blue" })).toBeTruthy();
  expect(screen.queryByText(/^The classes could not be loaded/)).toBeNull();
});

it("does not show one class as another while that one loads", async () => {
  const other = Promise.withResolvers<void>();
  window.history.replaceState(null, "", "/pupils?class=4b");
  fakeApi({
    ...signedIn("bursar"),
    ...schoolAnswers(),
    "GET /students": async ({ query }) => {
      if (query.streamId === "4b")
        return some(60, listed("amina", "Amina"));
      await other.promise;
      return some(1, listed("brian", "Brian"));
    },
  });
  const { user } = show(<Register />);
  expect(await screen.findByText("60 pupils")).toBeTruthy();
  await user.selectOptions(await screen.findByLabelText("Class"), "Grade 5 Blue");
  expect(screen.getByText("Loading…")).toBeTruthy();
  expect(screen.queryByRole("link", { name: "Amina Hassan" })).toBeNull();
  expect(screen.queryByText(/60/)).toBeNull();
  other.resolve();
  expect(await screen.findByRole("link", { name: "Brian Hassan" })).toBeTruthy();
  expect(screen.getByText("1 pupil")).toBeTruthy();
});

it("does not say a class is empty while it is still looking", async () => {
  let answer!: () => void;
  window.history.replaceState(null, "", "/pupils?class=4b");
  fakeApi({
    ...signedIn("bursar"),
    ...schoolAnswers(),
    "GET /students": ({ query }) => query.streamId === "4b"
      ? some(0)
      : new Promise((resolve) => {
          answer = () => resolve(some(1, listed("amina", "Amina")));
        }),
  });
  const { user } = show(<Register />);
  await screen.findByText("No pupils to show.");
  await user.selectOptions(await screen.findByLabelText("Class"), "Grade 5 Blue");
  expect(screen.queryByText("No pupils to show.")).toBeNull();
  answer();
  expect(await screen.findByRole("link", { name: "Amina Hassan" })).toBeTruthy();
});
