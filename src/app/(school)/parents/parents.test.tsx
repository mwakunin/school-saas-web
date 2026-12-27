import { screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { Providers } from "@/app/providers";
import type { Parent } from "@/lib/register";
import { fakeApi, show } from "@/test/fake-api";

import ParentRecord from "./[id]/page";
import ParentsList from "./page";

vi.mock("next/navigation", () => ({ useParams: () => ({ id: "mum" }), useSearchParams: () => new URLSearchParams(window.location.search) }));

const mum: Parent = {
  id: "mum",
  schoolId: "s",
  userId: null,
  name: "Halima Hassan",
  phone: "+254712345678",
  altPhone: null,
  email: "halima@example.com",
  nationalId: null,
  occupation: "Nurse",
  students: [{ id: "amina", admissionNumber: "2024/007", givenName: "Amina", familyName: "Hassan", status: "active", relationship: "Mother", isPrimary: true, receivesInvoices: true, canCollect: true }],
};
const GET = "GET /guardians/mum";

it("finds somebody by a number as easily as by a name", async () => {
  const calls = fakeApi({ "GET /guardians": { status: 200, body: [mum] } });
  const { user } = show(<ParentsList />);
  await user.type(await screen.findByLabelText("Find"), "0712 345 678{Enter}");
  await waitFor(() => expect(calls.at(-1)?.query).toEqual({ phone: "0712 345 678" }));
  await user.clear(screen.getByLabelText("Find"));
  await user.type(screen.getByLabelText("Find"), "halima{Enter}");
  await waitFor(() => expect(calls.at(-1)?.query).toEqual({ q: "halima" }));
});

it("does not say nobody matches while it is still looking", async () => {
  let answer!: () => void;
  fakeApi({
    "GET /guardians": ({ query }) => query.q === "halima"
      ? new Promise((resolve) => {
          answer = () => resolve({ status: 200, body: [mum] });
        })
      : { status: 200, body: [] },
  });
  const { user } = show(<ParentsList />);
  await screen.findByText("Nobody yet.");
  await user.type(screen.getByLabelText("Find"), "halima{Enter}");
  expect((await screen.findByRole("status")).textContent).toBe("Loading…");
  answer();
  expect(await screen.findByRole("link", { name: "Halima Hassan" })).toBeTruthy();
});

it("empties the search box when the link in the header lets go of the search", async () => {
  window.history.replaceState(null, "", "/parents?who=halima");
  const calls = fakeApi({ "GET /guardians": { status: 200, body: [mum] } });
  const { rerender } = show(<ParentsList />);
  expect((await screen.findByLabelText<HTMLInputElement>("Find")).value).toBe("halima");
  window.history.replaceState(null, "", "/parents");
  rerender(<Providers><ParentsList /></Providers>);
  expect(screen.getByLabelText<HTMLInputElement>("Find").value).toBe("");
  await waitFor(() => expect(calls.at(-1)?.query).toEqual({}));
});

it("changes a number, and takes off the record what was emptied", async () => {
  const calls = fakeApi({ [GET]: { status: 200, body: mum }, "PATCH /guardians/mum": { status: 200, body: mum } });
  const { user } = show(<ParentRecord />);
  await user.click(await screen.findByRole("button", { name: "Change the details" }));
  await user.clear(screen.getByLabelText("Mobile number"));
  await user.type(screen.getByLabelText("Mobile number"), "0733 000 222");
  await user.clear(screen.getByLabelText("Work"));
  await user.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(calls.find(call => call.to === "PATCH /guardians/mum")?.body).toEqual({
    name: "Halima Hassan",
    phone: "0733 000 222",
    altPhone: null,
    email: "halima@example.com",
    nationalId: null,
    occupation: null,
  }));
});

it("connects an account and takes it off again", async () => {
  let userId: string | null = null;
  const now = () => ({ status: 200, body: { ...mum, userId } });
  const calls = fakeApi({
    [GET]: now,
    "POST /guardians/mum/link": () => {
      userId = "u1";
      return now();
    },
    "POST /guardians/mum/unlink": () => {
      userId = null;
      return now();
    },
  });
  const { user } = show(<ParentRecord />);
  await user.click(await screen.findByRole("button", { name: "Connect an account by email" }));
  await user.click(screen.getByRole("button", { name: "Connect it" }));
  await user.click(await screen.findByRole("button", { name: "Take the account off" }));
  await user.click(screen.getByRole("button", { name: "Take it off" }));
  expect(await screen.findByRole("button", { name: "Connect an account by email" })).toBeTruthy();
  expect(calls.filter(call => call.to.startsWith("POST")).map(call => call.body)).toEqual([{ email: "halima@example.com" }, { userId: "u1" }]);
});
