import { screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { fakeApi, show } from "@/test/fake-api";
import { listed, NEXT_YEAR, schoolAnswers, signedIn, stream, term, YEAR } from "@/test/school";

import MoveUp from "./page";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));

const here = [listed("a", "Amina"), listed("b", "Baraka"), listed("c", "Chebet")];
const inBlue = { status: 200, body: { students: here, total: 3 } };
const twoYears = schoolAnswers({
  years: [YEAR, NEXT_YEAR],
  terms: [term(3), term(1, { id: "n1", academicYearId: NEXT_YEAR.id, startsOn: "2027-01-04", endsOn: "2027-04-02" })],
  streams: [stream("4b", 4, "Blue"), stream("5b", 5, "Blue"), stream("5g", 5, "Green", NEXT_YEAR.id), stream("5b27", 5, "Blue", NEXT_YEAR.id)],
});

it("moves everybody but the ones who stay into the same class a grade up, and says who could not go", async () => {
  const calls = fakeApi({
    ...signedIn("bursar"),
    ...twoYears,
    "GET /students": inBlue,
    "POST /students/a/enrollments": { status: 201 },
    "POST /students/c/enrollments": { status: 409, body: { message: "These dates overlap an existing enrollment" } },
  });
  const { user } = show(<MoveUp />);
  await user.selectOptions(await screen.findByLabelText("Which class"), "4b");
  await user.click(await screen.findByRole("checkbox", { name: /Baraka/ }));
  await user.click(screen.getByRole("button", { name: "Move 2 pupils" }));

  expect((await screen.findByRole("status")).textContent).toBe("1 pupil moved into Grade 5 Blue, 2027.");
  expect((await screen.findByRole("alert")).textContent).toContain("Chebet Hassan: These dates overlap");
  expect(calls.filter(call => call.to.startsWith("POST")).map(call => call.body)).toEqual([
    { streamId: "5b27", boardingStatus: "day", startedOn: "2027-01-04" },
    { streamId: "5b27", boardingStatus: "day", startedOn: "2027-01-04" },
  ]);
});

it("lets the last grade finish, on the last day of the year", async () => {
  const calls = fakeApi({
    ...signedIn("bursar"),
    ...twoYears,
    "GET /students": { status: 200, body: { students: here.slice(0, 1), total: 1 } },
    "POST /students/a/exit": { status: 200 },
  });
  const { user } = show(<MoveUp />);
  await user.selectOptions(await screen.findByLabelText("Which class"), "5b");
  await user.click(await screen.findByRole("button", { name: "Record that 1 pupil has finished" }));
  await waitFor(() => expect(calls.find(call => call.to === "POST /students/a/exit")?.body).toEqual({ status: "graduated", exitedOn: "2026-09-28" }));
});

it("says what is missing when next year has no class to go into", async () => {
  fakeApi({ ...signedIn("bursar"), ...schoolAnswers(), "GET /students": inBlue });
  const { user } = show(<MoveUp />);
  await user.selectOptions(await screen.findByLabelText("Which class"), "4b");
  expect(await screen.findByText(/Ask the head to add the year/)).toBeTruthy();
});
