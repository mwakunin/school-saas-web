import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { useWatchedDraft } from "./use-draft";

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

const PLACE = "draft:sheet";
/** The sheet in a tab of its own, with what is saved when it opens. */
const tab = (saved: Record<string, string> = {}) =>
  renderHook(({ saved }) => useWatchedDraft("sheet", saved, (_box, text) => text.trim()), { initialProps: { saved } });
type Tab = ReturnType<typeof tab>;
const type = ({ result }: Tab, box: string, text: string) => act(() => result.current.change(old => ({ ...old, [box]: text })));
/** A browser tells every tab but the one that wrote. */
const told = () => act(() => void window.dispatchEvent(new StorageEvent("storage", { key: PLACE })));

it("keeps what each of two tabs types into the same sheet", () => {
  const [one, other] = [tab(), tab()];
  type(one, "a", "24");
  type(other, "b", "19");
  expect(other.result.current.typed).toEqual({ a: "24", b: "19" });

  told();
  expect(one.result.current.typed).toEqual({ a: "24", b: "19" });
  act(() => one.result.current.change(() => ({})));
  expect(localStorage.length).toBe(0);
});

it("says when the browser does not keep it, and still has it on the page", () => {
  const sheet = tab();
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("Full", "QuotaExceededError");
  });
  type(sheet, "a", "24");
  type(sheet, "b", "19");
  expect(sheet.result.current.typed).toEqual({ a: "24", b: "19" });
  expect(sheet.result.current.kept).toBe(false);
});

it("still knows what a box said when another tab types in it, before it is told of that", () => {
  const behind = tab({ a: "12" });
  const [asking, ahead] = [tab({ a: "21" }), tab({ a: "21" })];
  type(behind, "a", "14");
  type(ahead, "b", "7");
  expect([...ahead.result.current.crossed]).toEqual(["a"]);

  // One tab asks which of the two stays, and by the time somebody says so there is a third.
  told();
  type(behind, "a", "15");
  act(() => asking.result.current.takeTheirs("a"));
  expect(asking.result.current.typed).toEqual({ a: "15", b: "7" });
});

it("does not lose what is typed while a save is being finished", () => {
  const sheet = tab({ a: "12", b: "7" });
  type(sheet, "b", "8");
  type(sheet, "b", "7");
  sheet.rerender({ saved: { a: "12", b: "9" } });
  // As a save does, which goes on from the page as it was when it was answered.
  const { change } = sheet.result.current;
  type(sheet, "b", "6");
  act(() => change(old => old));
  expect(sheet.result.current.typed).toEqual({ b: "6" });
});

it("lets go of what an earlier version kept", () => {
  localStorage.setItem(PLACE, JSON.stringify({ a: "24" }));
  expect(tab().result.current.typed).toEqual({});
});

it("remembers what a box said when typing in it began, also for a page that is opened later", () => {
  const sheet = (a: string) => renderHook(({ a }) => useWatchedDraft("sheet", { a, b: "7" }, (_box, text) => text.trim()), { initialProps: { a } });
  const first = sheet("12");
  act(() => first.result.current.change(old => ({ ...old, a: "14 " })));
  first.rerender({ a: "14" });
  // They say the same, so there is nothing to choose.
  expect([...first.result.current.crossed]).toEqual([]);
  first.unmount();

  const later = sheet("21").result;
  expect([...later.current.crossed]).toEqual(["a"]);
  expect(later.current.typed).toEqual({ a: "14 " });
  act(() => later.current.keepMine("a"));
  expect([...later.current.crossed]).toEqual([]);
  expect([...sheet("22").result.current.crossed]).toEqual(["a"]);
  act(() => later.current.takeTheirs("a"));
  expect(later.current.typed).toEqual({});
  expect(localStorage.length).toBe(0);
});

it("starts afresh in a box that was put back as it was before somebody else changed it", () => {
  const sheet = renderHook(({ a }) => useWatchedDraft("sheet", { a }, (_box, text) => text), { initialProps: { a: "12" } });
  const type = (a: string) => act(() => sheet.result.current.change(old => ({ ...old, a })));
  type("1");
  type("12");
  sheet.rerender({ a: "21" });
  expect(sheet.result.current.typed).toEqual({});
  // Whoever types now has seen the 21.
  type("22");
  expect(sheet.result.current.typed).toEqual({ a: "22" });
  expect([...sheet.result.current.crossed]).toEqual([]);
});
