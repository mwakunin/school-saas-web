import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it } from "vitest";

import { subdomainFor } from "@/lib/platform";
import { type Call, fakeApi, show } from "@/test/fake-api";
import { params, went } from "@/test/setup";

import PlatformLayout from "./layout";
import Schools from "./page";
import OneSchool from "./schools/[id]/page";

const school = (id: string, name: string, status: string) => ({
  id,
  name,
  subdomain: id,
  county: "Kiambu",
  postalAddress: null,
  phone: "+254720111222",
  email: null,
  logoUrl: null,
  mpesaShortcode: null,
  mpesaCallbackToken: "a-secret-part-of-an-address",
  mpesaUrlsRegisteredAt: null,
  levelThresholds: {},
  showsPositions: true,
  status,
  createdAt: "2026-05-04T08:00:00Z",
});
const ok = (body: unknown) => ({ status: 200, body });
const MARYS = school("marys", "St Mary’s", "trial");
const DEMO = school("demo", "Mwangaza Junior Academy", "demo");

beforeEach(() => window.history.replaceState(null, "", "/platform"));

it("lists the schools, and gives away no secret of theirs", async () => {
  fakeApi({ "GET /superadmin/schools": ok([DEMO, MARYS]) });
  const { container } = show(<PlatformLayout><Schools /></PlatformLayout>);
  expect(await screen.findByText("2 schools: 1 on trial, 1 demo")).toBeTruthy();
  const rows = within(screen.getByRole("table", { name: "Schools" })).getAllByRole("row").slice(1);
  expect(rows.map(row => row.textContent)).toEqual([
    `Mwangaza Junior Academydemo.${window.location.host}Kiambu4 May 2026Demo`,
    `St Mary’smarys.${window.location.host}Kiambu4 May 2026On trial`,
  ]);
  expect(container.innerHTML).not.toContain("a-secret-part");
});

it("sends somebody signed out to sign in, and turns away whoever does not run the system", async () => {
  let status = 401;
  fakeApi({ "GET /superadmin/schools": () => ({ status, body: { message: "Forbidden" } }) });
  const { unmount } = show(<PlatformLayout>the schools</PlatformLayout>);
  await waitFor(() => expect(went.replace).toHaveBeenCalledWith("/sign-in?next=%2Fplatform"));
  unmount();

  status = 403;
  show(<PlatformLayout>the schools</PlatformLayout>);
  expect(await screen.findByRole("heading", { name: "Not one of your pages" })).toBeTruthy();
  expect(screen.queryByText("the schools")).toBeNull();
});

it("adds a school at an address made from its name, and opens it", async () => {
  const all = [DEMO];
  const calls = fakeApi({
    "GET /superadmin/schools": () => ok(all),
    "POST /superadmin/schools": () => {
      all.push(MARYS);
      return { status: 201, body: { school: MARYS, seeded: { academicYear: 2027, terms: 3, gradeLevels: 9 } } };
    },
  });
  const { user } = show(<PlatformLayout><Schools /></PlatformLayout>);
  await user.click(await screen.findByRole("button", { name: "Add a school" }));
  await user.type(screen.getByLabelText("Name of the school"), "St Mary’s Academy");
  expect((screen.getByLabelText("Its address here") as HTMLInputElement).value).toBe("st-marys-academy");
  await user.clear(screen.getByLabelText("Its address here"));
  await user.type(screen.getByLabelText("Its address here"), "Marys-");
  await user.clear(screen.getByLabelText("First school year"));
  await user.type(screen.getByLabelText("First school year"), "2027");
  await user.click(screen.getByRole("button", { name: "Add the school" }));
  expect(await screen.findByText(/no hyphen at either end/)).toBeTruthy();

  await user.type(screen.getByLabelText("Its address here"), "{Backspace}");
  await user.click(screen.getByRole("button", { name: "Add the school" }));
  await waitFor(() => expect(went.push).toHaveBeenCalledWith("/platform/schools/marys"));
  expect(calls.filter(call => call.to === "POST /superadmin/schools").map(call => call.body)).toEqual([
    { name: "St Mary’s Academy", subdomain: "marys", status: "trial", academicYear: 2027 },
  ]);
});

it("asks before it suspends a school, and lets it back in", async () => {
  params.id = "marys";
  let status = "active";
  const change = ({ body }: Call) => {
    status = (body as { status: string }).status;
    return ok({ ...MARYS, status });
  };
  const calls = fakeApi({
    "GET /superadmin/schools": () => ok([DEMO, { ...MARYS, status }]),
    "GET /superadmin/schools/marys/invitations": ok([]),
    "PATCH /superadmin/schools/marys/status": change,
  });
  const { user } = show(<PlatformLayout><OneSchool /></PlatformLayout>);
  await user.click(await screen.findByRole("button", { name: "Suspend it" }));
  expect(calls.some(call => call.to.startsWith("PATCH"))).toBe(false);
  await user.click(within(screen.getByRole("form", { name: "Suspend St Mary’s?" })).getByRole("button", { name: "Suspend it" }));
  expect(await screen.findByText(/^Nobody at the school can open it/)).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Make it active" }));
  await waitFor(() => expect(screen.queryByText(/^Nobody at the school can open it/)).toBeNull());
  expect(status).toBe("active");
});

it("invites the head of a school that has nobody yet", async () => {
  params.id = "marys";
  const calls = fakeApi({
    "GET /superadmin/schools": ok([MARYS]),
    "GET /superadmin/schools/marys/invitations": ok([]),
    "POST /superadmin/schools/marys/invitations": { status: 201, body: {} },
  });
  const { user } = show(<PlatformLayout><OneSchool /></PlatformLayout>);
  await user.click(await screen.findByRole("button", { name: "Invite somebody" }));
  await user.type(screen.getByLabelText("Name"), "Jane Wanjiru");
  await user.type(screen.getByLabelText("Email"), "jane@marys.test");
  await user.click(screen.getByRole("button", { name: "Send the invitation" }));
  await waitFor(() => expect(calls.find(call => call.to === "POST /superadmin/schools/marys/invitations")?.body)
    .toEqual({ name: "Jane Wanjiru", email: "jane@marys.test", role: "admin" }));
});

it("leaves the demo school as it is", async () => {
  params.id = "demo";
  fakeApi({ "GET /superadmin/schools": ok([DEMO]), "GET /superadmin/schools/demo/invitations": ok([]) });
  show(<PlatformLayout><OneSchool /></PlatformLayout>);
  await screen.findByRole("heading", { name: "Mwangaza Junior Academy" });
  expect(screen.queryByRole("button", { name: "Suspend it" })).toBeNull();
});

it.each([
  ["St Mary's Academy", "st-marys-academy"],
  ["  Ngong’ Hills & Sons ", "ngong-hills-sons"],
  ["Écoles", "ecoles"],
])("makes an address of %s", (name, address) => expect(subdomainFor(name)).toBe(address));
