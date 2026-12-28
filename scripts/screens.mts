/**
 * Opens every screen in a real browser against the demo school, saves a
 * picture of each at desk and phone width in screenshots/, and fails on
 * anything axe finds, on a page wider than the phone, and on errors in the
 * console.
 *
 *   pnpm seed:demo, pnpm dev in the API, and pnpm dev here, then
 *   pnpm screens
 *
 * The operator's pages want OPERATOR_EMAIL and OPERATOR_PASSWORD: the seed
 * forgets the password it makes. The check of a printed document wants the
 * code of one, in DOCUMENT. Both are left out otherwise.
 *
 * ONLY=mpesa runs the screens with that in their name, and AT_ONCE=4 more of
 * them side by side.
 *
 * It changes nothing: it opens forms and previews, and sends none of them.
 */
import { mkdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { type BrowserContext, chromium, type Page } from "playwright-core";

const {
  WEB_URL = "http://demo.localhost:3000",
  PASSWORD = "demo-password-2026",
  CHROMIUM = "/usr/bin/chromium",
  AT_ONCE = "2",
  ONLY,
  OPERATOR_EMAIL,
  OPERATOR_PASSWORD = "",
  DOCUMENT,
} = process.env;

/** The address without a school in front, where the operator's pages and the check of a document are. */
const ROOT_URL = WEB_URL.replace(/\/\/[^.]+\./, "//");

const SIZES = [
  { name: "desk", width: 1280, height: 800 },
  { name: "phone", width: 360, height: 740 },
];

/** Whose window a page is opened in. The head has a second one, where nothing typed in the first is waiting. */
type Person = "head" | "head-again" | "bursar" | "teacher" | "parent" | "operator";

interface Screen {
  name: string;
  path: string;
  /** Whose page it is. The bursar's unless it says otherwise. */
  as?: Person | "nobody";
  /** Text that is there once the page has its figures. */
  ready: RegExp;
  /** Opens something on the page first. */
  then?: (page: Page) => Promise<unknown>;
}

const SHEET = [
  "admission_number,given_name,family_name,admitted_on,grade,stream,guardian_name,guardian_phone",
  "2026/901,Achieng',Odhiambo,2026-01-06,Grade 1,Blue,Mary Odhiambo,0712 345 678",
  "2026/902,Kiprono,Rono,06/13/2026,Grade 12,Blue,Sarah Rono,12345",
].join("\n");

const SCREENS: Screen[] = [
  { name: "sign-in", path: "/sign-in", ready: /Sign in/, as: "nobody" },
  { name: "sign-in-phone", path: "/sign-in/phone", ready: /Text me a code/, as: "nobody" },
  { name: "forgot-password", path: "/forgot-password", ready: /Send the link/, as: "nobody" },
  { name: "reset-password", path: "/reset-password?token=x", ready: /Change my password/, as: "nobody" },
  { name: "accept-invitation", path: "/accept-invitation?token=x", ready: /Accept/, as: "nobody" },
  { name: "balances", path: "/", ready: /pupils? owes?/ },
  { name: "class", path: "/", ready: /pupils? owes?/, then: page => open(page, page.locator("tbody a").first(), /of \d+ pupils/) },
  { name: "find-pupil", path: "/pupils?q=wan", ready: /^\d+ pupils?$/ },
  { name: "account", path: "/pupils?q=2019%2F006", ready: /match(es)?/, then: page => open(page, page.locator("tbody a").first(), /Payments/) },
  {
    name: "record-payment",
    path: "/pupils?q=2019%2F006",
    ready: /match(es)?/,
    then: async (page) => {
      await open(page, page.locator("tbody a").first(), /Payments/);
      await page.getByRole("button", { name: "Record a payment" }).click();
      await page.getByRole("button", { name: /^Record/ }).click();
      await page.getByText("Type the amount").waitFor();
    },
  },
  { name: "mpesa", path: "/mpesa", ready: /waiting for a pupil|payment is waiting/ },
  {
    name: "mpesa-someone-else",
    path: "/mpesa",
    ready: /waiting for a pupil/,
    then: async (page) => {
      await page.getByRole("button", { name: /Someone else|Find the pupil/ }).first().click();
      await page.getByLabel("Find the pupil").fill("otieno");
      await page.getByRole("button", { name: /^Match to .*Otieno/ }).first().waitFor();
    },
  },
  { name: "mpesa-matched", path: "/mpesa?show=matched", ready: /Showing|Payments matched/ },
  { name: "mpesa-aside", path: "/mpesa?show=aside", ready: /set aside/i },
  {
    name: "reminders",
    path: "/reminders",
    ready: /See who would get it/,
    then: async (page) => {
      await page.getByRole("button", { name: "See who would get it" }).click();
      await page.getByRole("button", { name: /^Send \d+/ }).waitFor();
    },
  },
  { name: "reminders-sent", path: "/reminders/sent", ready: /What became of them|has not sent any texts/ },
  { name: "fees", path: "/fees", ready: /Raise the bills/ },
  { name: "fees-grade", path: "/fees", ready: /Raise the bills/, then: page => open(page, page.locator("tbody a").first(), /on every bill/) },
  {
    name: "fees-change",
    path: "/fees",
    ready: /Raise the bills/,
    then: async (page) => {
      await open(page, page.locator("tbody a").first(), /on every bill/);
      await page.getByRole("button", { name: /^Change/ }).first().click();
      await page.getByRole("button", { name: "Remove this fee" }).waitFor();
    },
  },
  {
    name: "bills",
    path: "/bills",
    ready: /See who would be billed/,
    then: async (page) => {
      await page.getByRole("button", { name: "See who would be billed" }).click();
      await page.getByRole("region", { name: "What would be billed" }).waitFor();
    },
  },
  {
    name: "change-bill",
    path: "/pupils?q=2019%2F006",
    ready: /match(es)?/,
    then: async (page) => {
      await open(page, page.locator("tbody a").first(), /Payments/);
      await page.locator("summary").first().click();
      await page.getByRole("button", { name: "Change this bill" }).first().click();
      await page.getByRole("button", { name: /^Transport|^Lunch/ }).first().waitFor();
    },
  },
  { name: "register", path: "/pupils", ready: /\d+ pupils/ },
  { name: "register-teacher", path: "/pupils", as: "teacher", ready: /\d+ pupils/ },
  { name: "admit", path: "/pupils/new", ready: /Day pupil/, then: press("Admit the pupil") },
  { name: "record", path: "/pupils?q=2019%2F006", ready: /match(es)?/, then: toRecord },
  { name: "record-teacher", path: "/pupils?q=2019%2F006", as: "teacher", ready: /match(es)?/, then: page => open(page, page.locator("tbody a").first(), /First day here/) },
  { name: "record-move", path: "/pupils?q=2019%2F006", ready: /match(es)?/, then: page => toRecord(page).then(() => press("Change class or boarding")(page)) },
  { name: "record-leaving", path: "/pupils?q=2019%2F006", ready: /match(es)?/, then: page => toRecord(page).then(() => press("They are leaving")(page)) },
  { name: "record-parent", path: "/pupils?q=2019%2F006", ready: /match(es)?/, then: page => toRecord(page).then(() => press(/^Change what/)(page)) },
  {
    name: "record-add-parent",
    path: "/pupils?q=2019%2F006",
    ready: /match(es)?/,
    then: async (page) => {
      await toRecord(page);
      await press("Add a parent or guardian")(page);
      await page.getByLabel("Their mobile number").fill("0799 999 991");
      await page.getByRole("button", { name: "Next", exact: true }).click();
      await page.getByRole("button", { name: "Add to the record" }).waitFor();
    },
  },
  { name: "record-details", path: "/pupils?q=2019%2F006", ready: /match(es)?/, then: page => toRecord(page).then(() => press("Change the details")(page)) },
  { name: "parents", path: "/parents", ready: /by name/ },
  { name: "parent", path: "/parents", ready: /by name/, then: page => open(page, page.locator("tbody a").first(), /Take the account off|Connect an account/) },
  {
    name: "move-up",
    path: "/move-up",
    ready: /Which class/,
    then: async (page) => {
      await page.getByLabel("Which class").selectOption({ index: 1 });
      await page.getByText(/in a later year yet|Who is/).first().waitFor();
    },
  },
  { name: "marks", path: "/marks", as: "teacher", ready: /Out of/ },
  { name: "marks-new", path: "/marks", as: "teacher", ready: /Out of/, then: press("Set up an assessment") },
  { name: "mark-sheet", path: "/marks", as: "teacher", ready: /Being marked/, then: page => open(page, page.locator("tbody a").first(), /pupils marked/) },
  {
    name: "mark-sheet-typed",
    path: "/marks",
    // What is typed is kept in the window, so not the teacher's, who finishes this one below.
    as: "head",
    ready: /Out of/,
    then: async (page) => {
      await page.getByLabel("Class", { exact: true }).selectOption({ label: "Grade 4 Blue" });
      await page.getByRole("heading", { name: "Being marked" }).waitFor();
      await open(page, page.locator("tbody a").first(), /pupils marked/);
      const boxes = page.getByRole("textbox", { name: /mark out of/ });
      await boxes.nth(0).fill("610");
      await boxes.nth(1).fill("55");
      await boxes.nth(2).focus();
      await page.getByText("More than 100").waitFor();
    },
  },
  {
    name: "mark-sheet-finish",
    path: "/marks",
    as: "teacher",
    ready: /Being marked/,
    then: async (page) => {
      await open(page, page.locator("tbody a").first(), /pupils marked/);
      await press("Finish marking")(page);
    },
  },
  {
    name: "mark-sheet-done",
    path: "/marks",
    as: "teacher",
    ready: /Finished/,
    then: async (page) => {
      await open(page, page.getByRole("region", { name: "Finished" }).locator("tbody a").first(), /pupils marked/);
      await press(/^Open it again/)(page);
    },
  },
  { name: "results", path: "/results", as: "head", ready: /Class average/ },
  { name: "results-work-out", path: "/results", as: "head", ready: /Class average/, then: press(/^Work out the results/) },
  {
    name: "results-grade",
    path: "/results",
    as: "teacher",
    ready: /Class average/,
    then: async (page) => {
      await page.getByLabel("Class", { exact: true }).selectOption({ label: "All of Grade 4, in order" });
      await page.getByRole("table", { name: /Grade 4 in order/ }).waitFor();
    },
  },
  { name: "report-cards", path: "/report-cards", as: "head", ready: /No report cards are made/, then: page => finishedCards(page, "Grade 4 Blue") },
  { name: "report-cards-make", path: "/report-cards", as: "head", ready: /No report cards are made/, then: press(/^Make \d+/) },
  {
    name: "report-cards-write",
    path: "/report-cards",
    as: "head",
    ready: /No report cards are made/,
    then: async (page) => {
      await finishedCards(page, "Grade 1 Blue");
      await page.getByRole("textbox", { name: /^Days present/ }).nth(0).fill("70");
      await page.getByRole("textbox", { name: /^Head’s comment/ }).nth(1).fill("A good term. Keep reading at home.");
    },
  },
  {
    name: "report-cards-release",
    path: "/report-cards",
    as: "head-again",
    ready: /No report cards are made/,
    then: async (page) => {
      await finishedCards(page, "Grade 1 Blue");
      await press("Let the parents see them")(page);
    },
  },
  {
    name: "report-cards-text",
    path: "/report-cards/text",
    as: "head",
    ready: /See who would get it/,
    then: async (page) => {
      await page.getByLabel("Term", { exact: true }).selectOption({ index: 1 });
      await page.getByRole("button", { name: "See who would get it" }).click();
      await page.getByRole("region", { name: "What would be sent" }).waitFor();
    },
  },
  { name: "certificates", path: "/certificates", as: "head", ready: /Issued/ },
  {
    name: "pupil-results",
    path: "/results",
    as: "teacher",
    ready: /Class average/,
    then: async (page) => {
      await open(page, page.locator("tbody a").first(), /With the parents since/);
      await page.getByText("Read it here").first().click();
    },
  },
  { name: "subjects", path: "/subjects", as: "head", ready: /Kiswahili/ },
  { name: "subject", path: "/subjects", as: "head", ready: /Kiswahili/, then: page => open(page, page.getByRole("link", { name: "Mathematics" }), /Add a strand/) },
  {
    name: "subject-strand",
    path: "/subjects",
    as: "head",
    ready: /Kiswahili/,
    then: async (page) => {
      await open(page, page.getByRole("link", { name: "Mathematics" }), /Add a strand/);
      await press(/^Change Sub-strand/)(page);
    },
  },
  { name: "calendar", path: "/calendar", as: "head", ready: /Class teacher|No class teacher|Teacher/ },
  { name: "calendar-new-year", path: "/calendar", as: "head", ready: /Move to this term/, then: press(/^Set up/) },
  { name: "calendar-term", path: "/calendar", as: "head", ready: /Move to this term/, then: press(/^Change the days/) },
  { name: "calendar-class", path: "/calendar", as: "head", ready: /Move to this term/, then: press(/^Change Grade/) },
  { name: "staff", path: "/staff", as: "head", ready: /No invitations are waiting|Send again/ },
  { name: "staff-invite", path: "/staff", as: "head", ready: /No invitations are waiting|Send again/, then: press("Invite somebody") },
  { name: "staff-off", path: "/staff", as: "head", ready: /No invitations are waiting|Send again/, then: press(/^Switch off/) },
  { name: "details", path: "/details", as: "head", ready: /Name of the school/ },
  { name: "paybill", path: "/paybill", as: "head", ready: /Payments go to|Paybill or till number/ },
  { name: "history", path: "/history", as: "head", ready: /1 to 50 of/ },
  { name: "import", path: "/import", ready: /Your sheet/ },
  {
    name: "import-problems",
    path: "/import",
    ready: /Your sheet/,
    then: async (page) => {
      await page.getByLabel("Your sheet").setInputFiles({ name: "grade 1.csv", mimeType: "text/csv", buffer: Buffer.from(SHEET) });
      await page.getByText(/things to put right/).waitFor();
    },
  },
  { name: "children", path: "/children", as: "parent", ready: /Balance/ },
  { name: "child-fees", path: "/children", as: "parent", ready: /Balance/, then: page => open(page, page.locator("tbody a").first(), /Business number|how to pay/) },
  {
    name: "child-results",
    path: "/children",
    as: "parent",
    ready: /Balance/,
    then: async (page) => {
      await open(page, page.locator("tbody a").first(), /How to pay/);
      await open(page, page.getByRole("link", { name: "Results" }), /marks so far|Report card for/);
      await page.locator("summary").nth(1).click();
      await page.getByText(/^Present \d+/).first().waitFor();
    },
  },
  { name: "platform", path: `${ROOT_URL}/platform`, as: "operator", ready: /\d+ schools?:/ },
  {
    name: "platform-add",
    path: `${ROOT_URL}/platform`,
    as: "operator",
    ready: /\d+ schools?:/,
    then: async (page) => {
      await page.getByRole("button", { name: "Add a school" }).click();
      await page.getByLabel("Name of the school").fill("St Mary’s Academy");
      await page.getByLabel("First school year").fill("20");
      await page.getByRole("button", { name: "Add the school" }).click();
      await page.getByText(/^Type a year/).waitFor();
    },
  },
  { name: "platform-school", path: `${ROOT_URL}/platform`, as: "operator", ready: /\d+ schools?:/, then: page => open(page, page.locator("tbody a").last(), /No invitations are|link works until/) },
  { name: "verify", path: `${ROOT_URL}/verify/${DOCUMENT}`, as: "nobody", ready: /^Compare|no longer counts/ },
];

/** Presses a button, for a form that opens in place. */
function press(name: string | RegExp) {
  return (page: Page) => page.getByRole("button", { name }).first().click();
}

async function open(page: Page, link: ReturnType<Page["locator"]>, ready: RegExp) {
  await link.click();
  await page.getByText(ready).first().waitFor();
}

/** The report cards a class has for the last term that is over. */
async function finishedCards(page: Page, name: string) {
  await page.getByLabel("Term", { exact: true }).selectOption({ index: 1 });
  await page.getByLabel("Class", { exact: true }).selectOption({ label: name });
  await page.getByRole("link", { name: /^Print all/ }).waitFor();
}

/** From the office's list of matches to the first pupil's record. */
async function toRecord(page: Page) {
  await open(page, page.locator("tbody a").first(), /Payments/);
  await open(page, page.getByRole("link", { name: "Record" }), /First day here/);
}

const jobs = SCREENS
  .filter(s => (s.as !== "operator" || OPERATOR_EMAIL) && (s.name !== "verify" || DOCUMENT))
  .filter(s => !ONLY || new RegExp(ONLY).test(s.name))
  .flatMap(screen => SIZES.map(size => ({ screen, size })));
if (jobs.length === 0) {
  console.error(`No screen has "${ONLY}" in its name. They are: ${SCREENS.map(s => s.name).join(", ")}.`);
  process.exit(1);
}

if (!(Number.isInteger(Number(AT_ONCE)) && Number(AT_ONCE) > 0)) {
  console.error(`AT_ONCE is how many screens to look at together, so it cannot be "${AT_ONCE}".`);
  process.exit(1);
}

mkdirSync("screenshots", { recursive: true });
const browser = await chromium.launch({ executablePath: CHROMIUM });
const wrong: string[] = [];

/** Each person's own window, signed in the first time one of their pages is opened. */
const windows = new Map<string, Promise<BrowserContext>>();
function windowOf(person: Person | "nobody" = "bursar") {
  const signIn = async () => {
    const context = await browser.newContext({ baseURL: WEB_URL, reducedMotion: "reduce" });
    if (person === "nobody")
      return context;
    const entry = await context.newPage();
    const operator = person === "operator";
    await entry.goto(operator ? `${ROOT_URL}/sign-in?next=/platform` : "/sign-in");
    await entry.getByLabel("Email").fill(operator ? OPERATOR_EMAIL! : `${person.replace("-again", "")}@demo.school`);
    await entry.getByLabel("Password").fill(operator ? OPERATOR_PASSWORD : PASSWORD);
    await entry.getByRole("button", { name: "Sign in" }).click();
    await entry.getByRole("button", { name: "Sign out" }).waitFor();
    await entry.close();
    return context;
  };
  return windows.get(person) ?? windows.set(person, signIn()).get(person)!;
}

async function look({ screen, size: { name: size, width, height } }: typeof jobs[number]) {
  const where = `${screen.name} (${size})`;
  const picture = `screenshots/${screen.name}-${size}`;
  const page = await (await windowOf(screen.as)).newPage();
  page.on("console", message => message.type() === "error" && wrong.push(`${where}: console: ${message.text()}`));
  page.on("pageerror", error => wrong.push(`${where}: ${error.message}`));
  try {
    await page.setViewportSize({ width, height });
    await page.goto(screen.path);
    await page.waitForFunction(() => Object.keys(document.body.querySelector("button, a, input") ?? document.body.querySelector("main") ?? {}).some(key => key.startsWith("__reactProps")));
    await page.getByText(screen.ready).first().waitFor({ timeout: 15_000 });
    await screen.then?.(page);
    await page.evaluate(() => document.fonts.ready);
    // The whole page in one window. A `fullPage` picture of a tall page on a phone repeats its top.
    await page.setViewportSize({ width, height: Math.max(height, await page.evaluate(() => document.documentElement.scrollHeight)) });
    await page.screenshot({ path: `${picture}.png` });
    await page.setViewportSize({ width, height });
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (over > 0)
      wrong.push(`${where}: ${over}px wider than the screen`);
    const { violations, incomplete } = await new AxeBuilder({ page }).exclude("nextjs-portal").analyze();
    for (const v of violations)
      wrong.push(`${where}: ${v.id}: ${v.help}: ${v.nodes.slice(0, 3).map(n => n.target.join(" ")).join("; ")}`);
    // axe is unsure about text the same colour as what is behind it, in case it is hidden on purpose. Here it never is.
    for (const node of incomplete.flatMap(v => v.nodes).filter(n => n.any.some(c => c.data?.messageKey === "equalRatio")))
      wrong.push(`${where}: cannot be seen: ${node.html}`);
  }
  catch (error) {
    wrong.push(`${where}: ${(error as Error).message.split("\n")[0]}`);
    await page.screenshot({ path: `${picture}-failed.png`, fullPage: true }).catch(() => {});
  }
  await page.close();
}

// Two at a time unless told otherwise. More of them only slow each other down on an ordinary laptop.
const waiting = jobs.values();
await Promise.all(Array.from({ length: Number(AT_ONCE) }, async () => {
  for (const job of waiting)
    await look(job);
}));

await browser.close();
console.log(wrong.length === 0 ? "Every screen is right." : wrong.sort().join("\n"));
process.exitCode = wrong.length === 0 ? 0 : 1;
