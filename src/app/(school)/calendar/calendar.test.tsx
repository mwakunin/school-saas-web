import { screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";

import { openYear, termProblems } from "@/lib/calendar";
import { fakeApi, show, spoken } from "@/test/fake-api";
import { shape } from "@/test/school";

import Calendar from "./page";

const member = (userId: string, name: string, role: string, isActive = true) =>
  ({ id: `m-${userId}-${role}`, userId, name, email: null, role, isActive, createdAt: "2026-01-01T00:00:00Z" });
const STAFF = {
  "GET /memberships": {
    status: 200,
    body: [member("u1", "Faith Rotich", "teacher"), member("u1", "Faith Rotich", "admin"), member("u2", "Gone Away", "teacher", false), member("u3", "A Parent", "guardian")],
  },
};
const YEAR_27 = { id: "y27", schoolId: "s", year: 2027, isCurrent: false };

it("copies the days a year on, the classes, and only teachers who are still here", async () => {
  let years: unknown[] = shape["GET /academic-years"].body;
  const calls = fakeApi({
    ...shape,
    ...STAFF,
    "GET /academic-years": () => ({ status: 200, body: years }),
    "GET /streams": { status: 200, body: shape["GET /streams"].body.map(one => ({ ...one as object, classTeacherId: (one as { id: string }).id === "c1" ? "u1" : "u2" })) },
    "POST /academic-years": () => {
      years = [YEAR_27, ...years];
      return { status: 201, body: YEAR_27 };
    },
    // An earlier try got as far as the first term.
    "POST /terms": ({ body }) => (body as { number: number }).number === 1 ? { status: 409, body: { message: "There already" } } : { status: 201, body: {} },
    "POST /streams": { status: 201, body: {} },
  });
  const { user } = show(<Calendar />);
  await user.click(await screen.findByRole("button", { name: "Set up 2027" }));
  await user.click(within(screen.getByRole("form")).getByRole("button", { name: "Set up 2027" }));
  await waitFor(() => expect(screen.queryByRole("form")).toBeNull());

  const sent = (to: string) => calls.filter(call => call.to === to).map(call => call.body);
  expect(sent("POST /academic-years")).toEqual([{ year: 2027 }]);
  expect(sent("POST /terms")).toEqual([
    { academicYearId: "y27", number: 1, startsOn: "2027-01-04", endsOn: "2027-04-02" },
    { academicYearId: "y27", number: 2, startsOn: "2027-04-26", endsOn: "2027-07-30" },
    { academicYearId: "y27", number: 3, startsOn: "2027-08-23", endsOn: "2027-10-29" },
  ]);
  expect(sent("POST /streams")).toEqual([
    { academicYearId: "y27", gradeLevelId: "g1", name: "Blue", classTeacherId: "u1" },
    { academicYearId: "y27", gradeLevelId: "g2", name: "East" },
  ]);
  expect(screen.getByLabelText<HTMLSelectElement>("Year").value).toBe("y27");
});

it("will not let a term start before the last one ends", async () => {
  const calls = fakeApi({ ...shape, ...STAFF });
  const { user } = show(<Calendar />);
  await user.click(await screen.findByRole("button", { name: spoken("Change the days of term 2") }));
  await user.clear(screen.getByLabelText("First day"));
  await user.type(screen.getByLabelText("First day"), "2026-04-01");
  await user.click(screen.getByRole("button", { name: "Save" }));
  const wrong = screen.getByLabelText("First day");
  expect(wrong.getAttribute("aria-invalid")).toBe("true");
  expect(document.getElementById(wrong.getAttribute("aria-describedby")!)?.textContent).toBe("Term 2 starts before term 1 ends.");
  expect(calls.some(call => call.to.startsWith("PATCH"))).toBe(false);
});

it("finishes the year it began when setting it up stopped half way", async () => {
  let years: unknown[] = shape["GET /academic-years"].body;
  let broken = true;
  const there = { id: "t27", schoolId: "s", academicYearId: "y27", number: 1, startsOn: "2027-01-04", endsOn: "2027-04-02", isCurrent: false };
  const calls = fakeApi({
    ...shape,
    ...STAFF,
    "GET /academic-years": () => ({ status: 200, body: years }),
    "GET /terms": () => ({ status: 200, body: years.length > 1 ? [...shape["GET /terms"].body, there] : shape["GET /terms"].body }),
    "POST /academic-years": () => {
      const known = years.length > 1;
      years = [YEAR_27, ...shape["GET /academic-years"].body];
      return known ? { status: 409, body: { message: "That year already exists" } } : { status: 201, body: YEAR_27 };
    },
    "POST /terms": ({ body }) => broken ? "nothing" : (body as { number: number }).number === 1 ? { status: 409, body: { message: "There already" } } : { status: 201, body: {} },
    "POST /streams": { status: 201, body: {} },
  });
  const { user } = show(<Calendar />);
  await user.click(await screen.findByRole("button", { name: "Set up 2027" }));
  await user.click(within(screen.getByRole("form")).getByRole("button", { name: "Set up 2027" }));
  await screen.findByText(/There was no answer/);
  await screen.findByRole("option", { name: "2027" });

  broken = false;
  const day = within(screen.getByRole("group", { name: "Term 1" })).getByLabelText("First day");
  await user.clear(day);
  await user.type(day, "2027-01-11");
  await user.click(within(screen.getByRole("form")).getByRole("button", { name: "Set up 2027" }));
  await waitFor(() => expect(screen.queryByRole("form")).toBeNull());
  expect(calls.filter(call => call.to === "POST /academic-years").map(call => call.body)).toEqual([{ year: 2027 }, { year: 2027 }]);
  expect(calls.filter(call => call.to === "POST /streams")).toHaveLength(2);
  // Its days were changed after the first try had saved them.
  expect(screen.getByText(/^These were in 2027 already.*: Term 1\. Look/)).toBeTruthy();
});

it("names the classes that were there already with another teacher, and only those", async () => {
  const there = (id: string, gradeLevelId: string, classTeacherId: string | null, academicYearId = "y27") => ({ id, gradeLevelId, academicYearId, name: "East", classTeacherId });
  fakeApi({
    "GET /academic-years": { status: 200, body: [YEAR_27] },
    "GET /streams": { status: 200, body: [there("a", "g1", "u1"), there("b", "g2", null), there("c", "g2", "u1", "y26")] },
    "POST /academic-years": { status: 409, body: { message: "That year already exists" } },
    "POST /streams": { status: 409, body: { message: "There already" } },
  });
  const asked = [1, 2].map(grade => ({ gradeLevelId: `g${grade}`, stream: "East", name: `Grade ${grade} East`, classTeacherId: null }));
  expect(await openYear({ year: 2027, terms: [], classes: asked })).toEqual({ id: "y27", kept: ["Grade 1 East"] });
});

it("says which day of a term is wrong", () => {
  const term = (number: number, startsOn: string, endsOn: string) => ({ number, startsOn, endsOn });
  expect([...termProblems([term(1, "", ""), term(2, "2027-05-01", ""), term(3, "2027-09-01", "2027-08-01")])]).toEqual([
    [1, { day: "startsOn", says: "Choose the first day." }],
    [2, { day: "endsOn", says: "Choose the last day." }],
    [3, { day: "endsOn", says: "The last day has to be after the first." }],
  ]);
});

it("moves the school to a term of another year in one go", async () => {
  const calls = fakeApi({
    ...shape,
    ...STAFF,
    "GET /academic-years": { status: 200, body: [YEAR_27, ...shape["GET /academic-years"].body] },
    "GET /terms": {
      status: 200,
      body: [...shape["GET /terms"].body, { id: "t27", schoolId: "s", academicYearId: "y27", number: 1, startsOn: "2027-01-04", endsOn: "2027-04-02", isCurrent: false }],
    },
    "PATCH /terms/t27": { status: 200, body: {} },
  });
  window.history.replaceState(null, "", "/calendar?year=y27");
  const { user } = show(<Calendar />);
  await user.click(await screen.findByRole("button", { name: spoken("Move to this term, Term 1, 2027") }));
  await user.click(screen.getByRole("button", { name: "Move to Term 1, 2027" }));
  await waitFor(() => expect(calls.filter(call => call.to.startsWith("PATCH")).map(call => [call.to, call.body])).toEqual([["PATCH /terms/t27", { isCurrent: true }]]));
});

it("puts one person in charge of a class, offered once however many roles they have", async () => {
  const calls = fakeApi({ ...shape, ...STAFF, "PATCH /streams/c1": { status: 200, body: {} } });
  const { user } = show(<Calendar />);
  await user.click(await screen.findByRole("button", { name: spoken("Change Grade 1 Blue") }));
  const teacher = screen.getByLabelText("Class teacher");
  expect(within(teacher).getAllByRole("option").map(option => option.textContent)).toEqual(["Nobody yet", "Faith Rotich"]);
  await user.selectOptions(teacher, "Faith Rotich");
  await user.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(calls.find(call => call.to === "PATCH /streams/c1")?.body).toEqual({ name: "Blue", classTeacherId: "u1" }));
});
