import { act, render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ReactNode, useState } from "react";
import { vi } from "vitest";

import { Providers } from "@/app/providers";

export interface Call {
  /** "POST /payments" */
  to: string;
  query: Record<string, string>;
  key: string | null;
  body: unknown;
}

type Said = { status: number; body?: unknown } | "nothing";
type Answers = Record<string, Said | ((call: Call) => Said | Promise<Said>)>;

/**
 * Stands in for the API at the network's edge, so everything above `fetch` is
 * the real thing. An unexpected call fails, and "nothing" is a connection that
 * dropped.
 */
export function fakeApi(answers: Answers): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", async (input: Request | string | URL, init?: RequestInit) => {
    const request = input instanceof Request
      ? input
      : new Request(new URL(input, window.location.href), { method: init?.method, headers: init?.headers, body: init?.body });
    const { pathname, searchParams } = new URL(request.url);
    const text = await request.text();
    const call: Call = {
      to: `${request.method} ${pathname.replace(/^\/api/, "")}`,
      query: Object.fromEntries(searchParams),
      key: request.headers.get("idempotency-key"),
      body: text ? JSON.parse(text) : undefined,
    };
    calls.push(call);
    const answer = answers[call.to];
    if (!answer)
      throw new Error(`Nobody expected ${call.to}`);
    const said = typeof answer === "function" ? await answer(call) : answer;
    if (said === "nothing")
      throw new TypeError("Failed to fetch");
    return Response.json(said.body ?? {}, { status: said.status });
  });
  return calls;
}

export function show(page: ReactNode) {
  return { user: userEvent.setup(), ...render(<Providers>{page}</Providers>) };
}

/** Somebody comes back to the page after a while, and it asks again for what it shows. */
export function comeBackLater(after = 10 * 60_000) {
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + after });
  act(() => void window.dispatchEvent(new Event("visibilitychange")));
}

/**
 * The name of something whose last words only a screen reader is given. The
 * library that works names out here drops the space before those words, which
 * browsers keep.
 */
export const spoken = (name: string) =>
  new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replaceAll(" ", " ?")}$`);

/** A page that can be left for another and come back to, without loading the app again. */
export function Leavable({ children }: { children: ReactNode }) {
  const [away, setAway] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setAway(!away)}>{away ? "Come back" : "Go elsewhere"}</button>
      {!away && children}
    </>
  );
}
