import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { useDraft } from "./use-draft";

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
