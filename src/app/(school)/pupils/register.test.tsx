import { screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import { fakeApi, show } from "@/test/fake-api";
import { listed, schoolAnswers, signedIn } from "@/test/school";

import Admit from "./new/page";
import Register from "./page";

const address = vi.hoisted(() => ({ search: "", push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(address.search),
  useRouter: () => ({ push: address.push }),
}));
beforeEach(() => {
  address.search = "";
  address.push.mockReset();
});

const some = (total: number) => ({ status: 200, body: { students: [listed("amina", "Amina")], total } });

it("lists who is here, a page and a class at a time", async () => {
  const calls = fakeApi({ ...signedIn("bursar"), ...schoolAnswers(), "GET /students": some(120) });
  const { user } = show(<Register />);
  expect((await screen.findByRole("link", { name: "Amina Hassan" })).getAttribute("href")).toBe("/pupils/amina");
  expect(calls.find(call => call.to === "GET /students")?.query).toEqual({ status: "active", limit: "50", offset: "0" });

  await user.click(screen.getByRole("button", { name: "Next" }));
  await waitFor(() => expect(calls.at(-1)?.query.offset).toBe("50"));
  await user.selectOptions(await screen.findByLabelText("Class"), "Grade 4 Blue");
  await waitFor(() => expect(calls.at(-1)?.query).toEqual({ streamId: "4b", status: "active", limit: "50", offset: "0" }));
});

it("searches everybody, those who left too, and takes a teacher to the record", async () => {
  address.search = "q=hassan";
  const calls = fakeApi({ ...signedIn("teacher"), ...schoolAnswers(), "GET /students": some(1) });
  show(<Register />);
  expect((await screen.findByRole("link", { name: "Amina Hassan" })).getAttribute("href")).toBe("/pupils/amina/record");
  expect(calls.find(call => call.to === "GET /students")?.query).toEqual({ q: "hassan", includeExited: "true", limit: "50", offset: "0" });
  expect(screen.queryByRole("link", { name: "Admit a pupil" })).toBeNull();
});

it("admits a pupil into a class, and says when the number is taken", async () => {
  let taken = true;
  const calls = fakeApi({
    ...schoolAnswers(),
    "POST /students": () => taken
      ? { status: 409, body: { message: "That admission number or UPI is already used at this school" } }
      : { status: 201, body: { id: "new" } },
  });
  const { user } = show(<Admit />);
  await user.click(await screen.findByRole("button", { name: "Admit the pupil" }));
  expect(screen.getByText("Choose the class they join.")).toBeTruthy();
  expect(calls.some(call => call.to === "POST /students")).toBe(false);

  await user.type(screen.getByLabelText("Admission number"), "2026/200");
  await user.type(screen.getByLabelText("First name"), "Otieno");
  await user.type(screen.getByLabelText("Family name"), "Okoth");
  await user.selectOptions(screen.getByLabelText("Class"), "Grade 4 Green");
  await user.clear(screen.getByLabelText("First day here"));
  await user.type(screen.getByLabelText("First day here"), "2026-05-04");
  await user.click(screen.getByRole("button", { name: "Admit the pupil" }));
  expect((await screen.findByRole("alert")).textContent).toContain("already used at this school");

  taken = false;
  await user.click(screen.getByRole("button", { name: "Admit the pupil" }));
  await waitFor(() => expect(address.push).toHaveBeenCalledWith("/pupils/new/record"));
  expect(calls.findLast(call => call.to === "POST /students")?.body).toEqual({
    admissionNumber: "2026/200",
    givenName: "Otieno",
    familyName: "Okoth",
    admittedOn: "2026-05-04",
    enrollment: { streamId: "4g", boardingStatus: "day" },
  });
});
