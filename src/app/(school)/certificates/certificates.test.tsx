import { screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { today } from "@/lib/dates";
import { comeBackLater, fakeApi, show, spoken } from "@/test/fake-api";
import { NEXT_YEAR, schoolAnswers, signedIn, stream, term, YEAR } from "@/test/school";

import Certificates from "./page";

const list = (body: unknown[]) => ({ status: 200, body });
const onRoll = (id: string, givenName: string, endedOn: string | null = null) =>
  ({ enrollmentId: `e-${id}`, studentId: id, admissionNumber: `2024/${id}`, givenName, middleNames: null, familyName: "Otieno", startedOn: "2026-01-05", endedOn });
const result = (pupil: string) => ({ id: pupil, enrollmentId: `e-${pupil}`, learningAreaId: "maths", meanScore: "61.50", computedAt: "2026-03-20T08:00:00Z" });
const certificate = (pupil: string) => ({ id: `c-${pupil}`, enrollmentId: `e-${pupil}`, termId: "t3", milestone: "grade_6", snapshot: {}, issuedAt: "2026-10-30T08:00:00Z", verificationCode: "x", verificationUrl: "x" });
const POST = "POST /transition-certificates";

const base = {
  ...signedIn("admin"),
  ...schoolAnswers({
    years: [YEAR, NEXT_YEAR],
    terms: [
      term(3, { startsOn: "2026-08-24", endsOn: today() }),
      { ...term(3, { startsOn: "2027-08-24", endsOn: "2100-10-30" }), id: "t3-next", academicYearId: NEXT_YEAR.id },
    ],
    streams: [stream("5b", 5, "Blue"), stream("6b", 6, "Blue"), stream("9e", 9, "East"), stream("6n", 6, "Next", NEXT_YEAR.id)],
  }),
  "GET /streams/6b/roll": list([onRoll("a", "Amina"), onRoll("b", "Brian"), onRoll("c", "Chebet", "2026-09-10"), onRoll("d", "Dan"), onRoll("e", "Edna")]),
  "GET /term-results": list(["a", "b", "c", "e"].map(result)),
};

afterEach(() => {
  vi.useRealTimers();
});

it("issues them to those who finished with results, and says who was refused", async () => {
  let issued = [certificate("e")];
  const calls = fakeApi({
    ...base,
    "GET /transition-certificates": () => list(issued),
    [POST]: ({ body }) => {
      if ((body as { enrollmentId: string }).enrollmentId === "e-b")
        return { status: 409, body: { message: "This child already has a certificate for this milestone." } };
      issued = [...issued, certificate("a")];
      return { status: 201, body: certificate("a") };
    },
  });
  const { user } = show(<Certificates />);
  // Only the classes that have finished, and only of the two grades it is for.
  expect(within(await screen.findByLabelText("Class")).getAllByRole("option").map(one => one.textContent)).toEqual(["Grade 6 Blue, 2026", "Grade 9 East, 2026"]);
  expect(screen.getByText(/Term 3, 2027 ends on/)).toBeTruthy();
  expect(await screen.findByText(/so no certificate: Dan Otieno/)).toBeTruthy();
  // Who left before the end has to be ticked by hand.
  expect(screen.getByRole<HTMLInputElement>("checkbox", { name: /^Chebet/ }).checked).toBe(false);
  expect(screen.getByText(/Left the class on/)).toBeTruthy();

  await user.type(screen.getByLabelText("Your comment, if any"), "Go well. ");
  await user.click(screen.getByRole("button", { name: "Issue 2 certificates" }));
  expect(await screen.findByText("1 certificate issued.")).toBeTruthy();
  expect(screen.getByText(/already has a certificate/)).toBeTruthy();
  expect(calls.filter(call => call.to === POST).map(call => call.body)).toEqual([
    { enrollmentId: "e-a", termId: "t3", headComment: "Go well." },
    { enrollmentId: "e-b", termId: "t3", headComment: "Go well." },
  ]);
  const table = within(await screen.findByRole("table", { name: "Certificates of Grade 6 Blue, 2026" }));
  expect((await table.findByRole("link", { name: spoken("Print the certificate of Amina Otieno") })).getAttribute("href")).toBe("/api/transition-certificates/c-a/pdf");
});

it("says who got theirs and who was refused when the connection is lost half way", async () => {
  let issued: unknown[] = [];
  fakeApi({
    ...base,
    "GET /transition-certificates": () => list(issued),
    [POST]: ({ body }) => {
      const { enrollmentId } = body as { enrollmentId: string };
      if (enrollmentId === "e-b")
        return { status: 409, body: { message: "This child already has a certificate for this milestone." } };
      if (enrollmentId === "e-e")
        return "nothing";
      issued = [certificate("a")];
      return { status: 201, body: certificate("a") };
    },
  });
  const { user } = show(<Certificates />);
  await user.click(await screen.findByRole("button", { name: "Issue 3 certificates" }));
  expect(await screen.findByText(/The last one it tried may be issued already/)).toBeTruthy();
  expect(screen.getByText("1 certificate issued.")).toBeTruthy();
  expect(screen.getByText(/already has a certificate/)).toBeTruthy();
});

it("wants somebody ticked", async () => {
  const calls = fakeApi({ ...base, "GET /term-results": list([result("a")]), "GET /transition-certificates": list([]) });
  const { user } = show(<Certificates />);
  await user.click(await screen.findByRole("checkbox", { name: /^Amina/ }));
  await user.click(screen.getByRole("button", { name: "Issue 0 certificates" }));
  expect(screen.getByText("Tick at least one pupil.")).toBeTruthy();
  expect(calls.some(call => call.to === POST)).toBe(false);
});

it("says when they can be issued, where no class has finished", async () => {
  fakeApi({ ...base, ...schoolAnswers({ terms: [term(3, { endsOn: "2100-10-30" })], streams: [stream("6b", 6, "Blue")] }) });
  show(<Certificates />);
  expect(await screen.findByText(/Term 3, 2026 ends on .*2100/)).toBeTruthy();
  expect(screen.queryByLabelText("Class")).toBeNull();
});

it("leaves out somebody who left early also when their results come later", async () => {
  let results = ["a", "b"].map(result);
  fakeApi({ ...base, "GET /term-results": () => list(results), "GET /transition-certificates": list([]) });
  const { user } = show(<Certificates />);
  await user.click(await screen.findByRole("checkbox", { name: /^Brian/ }));
  expect(screen.getByText(/so no certificate: Chebet Otieno/)).toBeTruthy();
  results = ["a", "b", "c", "e"].map(result);
  comeBackLater();
  expect((await screen.findByRole<HTMLInputElement>("checkbox", { name: /^Chebet/ })).checked).toBe(false);
  // What was ticked by hand stays, and who stayed to the end is in.
  expect(screen.getByRole<HTMLInputElement>("checkbox", { name: /^Brian/ }).checked).toBe(false);
  expect(screen.getByRole("button", { name: "Issue 2 certificates" })).toBeTruthy();
  await user.click(screen.getByRole("checkbox", { name: /^Chebet/ }));
  expect(screen.getByRole("button", { name: "Issue 3 certificates" })).toBeTruthy();
});

it("keeps the comment as it is while certificates are printed with it", async () => {
  const first = Promise.withResolvers<{ status: number; body: unknown }>();
  const calls = fakeApi({ ...base, "GET /transition-certificates": list([]), [POST]: () => first.promise });
  const { user } = show(<Certificates />);
  await user.type(await screen.findByLabelText("Your comment, if any"), "Go well.");
  await user.click(screen.getByRole("button", { name: "Issue 3 certificates" }));
  await user.type(screen.getByLabelText("Your comment, if any"), " And write.");
  first.resolve({ status: 201, body: certificate("a") });
  await screen.findByText("3 certificates issued.");
  expect(calls.filter(call => call.to === POST).map(call => (call.body as { headComment: string }).headComment)).toEqual(["Go well.", "Go well.", "Go well."]);
  expect(screen.getByLabelText<HTMLTextAreaElement>("Your comment, if any").value).toBe("Go well.");
});
