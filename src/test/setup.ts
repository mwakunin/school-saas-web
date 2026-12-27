import { cleanup, configure } from "@testing-library/react";
import { afterEach, vi } from "vitest";

afterEach(cleanup);

/** How long a test waits for something to appear. A busy computer needs more than the usual second. */
configure({ asyncUtilTimeout: 5_000 });

/** Where the app was sent, for a test to look at. */
export const went = { push: vi.fn(), replace: vi.fn() };

/** The parts of the address in brackets, as in `[id]`, for a test to fill in. */
export const params: Record<string, string> = {};

vi.mock("next/navigation", async () => {
  const { went, params } = await import("./setup");
  return {
    useRouter: () => went,
    usePathname: () => window.location.pathname,
    useSearchParams: () => new URLSearchParams(window.location.search),
    useParams: () => params,
  };
});

afterEach(() => {
  went.push.mockReset();
  went.replace.mockReset();
  window.history.replaceState(null, "", "/");
  for (const name of Object.keys(params))
    delete params[name];
});
