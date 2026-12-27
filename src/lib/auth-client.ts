"use client";

import { phoneNumberClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

/**
 * Better Auth's own client. It is given no address, so it calls the one this
 * page was opened at, which is where the session cookie belongs.
 */
export const authClient = createAuthClient({
  plugins: [phoneNumberClient()],
  fetchOptions: {
    // Looked up at each call, and given up on when it hangs, as in api/client.ts.
    customFetchImpl: (input, init) => globalThis.fetch(input, { ...init, signal: AbortSignal.timeout(60_000) }),
  },
});
