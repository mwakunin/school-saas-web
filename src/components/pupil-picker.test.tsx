import { screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { fakeApi, show } from "@/test/fake-api";

import { PupilPicker } from "./pupil-picker";

const pupil = (n: number) => ({ id: `p${n}`, givenName: `Pupil${n}`, familyName: "Otieno", admissionNumber: `2026/${n}`, status: "active", currentEnrollment: null });

const picker = () => show(<PupilPicker label="Find the pupil" action="Match to" busy={false} onPick={vi.fn()} />);

it("says when there are more than it shows", async () => {
  fakeApi({ "GET /students": { status: 200, body: { students: Array.from({ length: 9 }, (_, i) => pupil(i)), total: 9 } } });
  const { user } = picker();

  await user.type(screen.getByLabelText("Find the pupil"), "otieno");
  expect(await screen.findAllByRole("button", { name: /^Match to/ })).toHaveLength(8);
  expect(screen.getByText(/the first 8 of 9/)).toBeTruthy();
});

it("does not say nobody matches a name before it has looked", async () => {
  fakeApi({ "GET /students": ({ query }) => query.q === "zz" ? { status: 200, body: { students: [], total: 0 } } : new Promise(() => {}) });
  const { user } = picker();
  const field = screen.getByLabelText("Find the pupil");

  await user.type(field, "zz");
  await screen.findByText("No pupil matches “zz”.");
  await user.clear(field);
  await user.type(field, "wanjiku");
  await vi.waitFor(() => expect(screen.queryByText(/No pupil matches/)).toBeNull());
  await new Promise(resolve => setTimeout(resolve, 400));
  expect(screen.queryByText(/No pupil/)).toBeNull();
});
