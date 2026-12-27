import { screen, waitFor } from "@testing-library/react";
import { expect, it } from "vitest";

import { fakeApi, show } from "@/test/fake-api";

import History from "../history/page";
import Paybill from "../paybill/page";
import SchoolDetails from "./page";

const NOT_SET = {
  shortcode: null,
  credentialsConfigured: false,
  confirmationUrl: null,
  validationUrl: null,
  urlRegistration: "not_registered",
  urlsRegisteredAt: null,
  urlRegistrationError: null,
};

it("saves only what was changed of the school's details, with an emptied one taken away", async () => {
  let school: object = { id: "s", name: "Mwangaza", county: "Kiambu", postalAddress: null, phone: "0720 111 222", email: null, showsPositions: true };
  const calls = fakeApi({
    "GET /school": () => ({ status: 200, body: school }),
    "PATCH /school": ({ body }) => {
      school = { ...school, ...body as object, county: null };
      return { status: 200, body: school };
    },
  });
  const { user } = show(<SchoolDetails />);
  await user.clear(await screen.findByLabelText("County"));
  await user.type(screen.getByLabelText("Phone"), "3 ");
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect((await screen.findByRole("status")).textContent).toBe("Saved.");
  // Whether it ranks its pupils is not touched, whatever another head has made of it since.
  expect(calls.find(call => call.to === "PATCH /school")?.body).toEqual({ county: "", phone: "0720 111 2223" });

  await user.type(screen.getByLabelText("County"), "Nairobi");
  expect(screen.queryByText("Saved.")).toBeNull();
  await user.clear(screen.getByLabelText("County"));
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(screen.getByText("Saved.")).toBeTruthy();
  expect(calls.filter(call => call.to === "PATCH /school")).toHaveLength(1);
});

it("sets the M-Pesa number up, and shows what Safaricom answered", async () => {
  const saved = { ...NOT_SET, shortcode: "600100", credentialsConfigured: true, confirmationUrl: "https://x/secret", validationUrl: "https://x/v" };
  let now: object = NOT_SET;
  const calls = fakeApi({
    "GET /mpesa/settings": () => ({ status: 200, body: now }),
    "PUT /mpesa/settings": () => {
      now = { ...saved, urlRegistration: "failed", urlRegistrationError: "Invalid credentials" };
      return { status: 200, body: { ...saved, urlRegistration: "pending" } };
    },
  });
  const { user } = show(<Paybill />);
  await user.type(await screen.findByLabelText("Paybill or till number"), "12");
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(screen.getByText(/five to ten digits/)).toBeTruthy();
  expect(calls.some(call => call.to.startsWith("PUT"))).toBe(false);

  await user.clear(screen.getByLabelText("Paybill or till number"));
  await user.type(screen.getByLabelText("Paybill or till number"), "600100");
  await user.type(screen.getByLabelText("Consumer key"), "key");
  await user.type(screen.getByLabelText("Consumer secret"), "secret");
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByText("Safaricom said: Invalid credentials")).toBeTruthy();
  expect(calls.find(call => call.to.startsWith("PUT"))?.body).toEqual({ shortcode: "600100", consumerKey: "key", consumerSecret: "secret", registerUrls: true });
});

it("turns the pages of the history, and starts at the newest when it is narrowed", async () => {
  const entry = {
    id: "e",
    schoolId: "s",
    actorId: "u",
    actorName: "Peter Owino",
    action: "payment.reversed",
    entityType: "payment",
    entityId: null,
    summary: "Reversed a payment of KES 5,000: Twice",
    detail: null,
    pupil: { id: "p1", name: "Wanjiku Kamau", admissionNumber: "2026/001" },
    at: "2026-12-27T09:00:00Z",
  };
  const calls = fakeApi({ "GET /audit-log": { status: 200, body: { entries: [entry], total: 120 } } });
  const { user } = show(<History />);
  expect(await screen.findByRole("link", { name: "Wanjiku Kamau, 2026/001" })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Next" }));
  await screen.findByText("51 to 100 of 120");
  await user.selectOptions(screen.getByLabelText("Show"), "Payments taken back");
  await waitFor(() => expect(calls.at(-1)?.query).toEqual({ action: "payment.reversed", limit: "50", offset: "0" }));
});
