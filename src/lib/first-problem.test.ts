import { expect, it } from "vitest";

import { toFirstProblem } from "./first-problem";

it("goes to the first problem, but not away from somebody who is typing already", async () => {
  document.body.innerHTML = "<form><button>Save</button><input id='name' aria-invalid><input id='amount' aria-invalid></form>";
  const form = document.querySelector("form")!;
  const [save, name] = [form.querySelector("button")!, form.querySelector("input")!];
  const frame = () => new Promise(requestAnimationFrame);

  save.focus();
  toFirstProblem(form);
  await frame();
  expect(document.activeElement).toBe(name);

  // The first letter puts that box right, before the page has gone there.
  save.focus();
  toFirstProblem(form);
  name.focus();
  name.removeAttribute("aria-invalid");
  await frame();
  expect(document.activeElement).toBe(name);
});
