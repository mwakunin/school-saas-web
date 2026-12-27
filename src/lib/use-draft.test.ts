import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { useDraft, useWatchedDraft } from "./use-draft";

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

const tab = () => renderHook(() => useDraft("sheet")).result;

it("keeps what each of two tabs types into the same sheet", () => {
  const [one, other] = [tab(), tab()];
  act(() => one.current[1](old => ({ ...old, a: "24" })));
  act(() => other.current[1](old => ({ ...old, b: "19" })));
  expect(other.current[0]).toEqual({ a: "24", b: "19" });

  // A browser tells every tab but the one that wrote.
  act(() => void window.dispatchEvent(new StorageEvent("storage", { key: "draft:sheet" })));
  expect(one.current[0]).toEqual({ a: "24", b: "19" });
  act(() => one.current[1](() => ({})));
  expect(localStorage.length).toBe(0);
});

it("says when the browser does not keep it, and still has it on the page", () => {
  const sheet = tab();
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("Full", "QuotaExceededError");
  });
  act(() => sheet.current[1](old => ({ ...old, a: "24" })));
  act(() => sheet.current[1](old => ({ ...old, b: "19" })));
  expect(sheet.current[0]).toEqual({ a: "24", b: "19" });
  expect(sheet.current[2]).toBe(false);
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
