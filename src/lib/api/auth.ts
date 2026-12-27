import { authClient } from "../auth-client";
import { tellOtherTabs } from "../session";
import { NoAnswer, refusalFrom } from "./answer";

/** What Better Auth's client was told, in this app's terms: it throws a lost connection, and returns a no. */
async function told<T>(call: Promise<{ data: T | null; error: { status: number } | null }>): Promise<T> {
  let settled;
  try {
    settled = await call;
  }
  catch {
    throw new NoAnswer();
  }
  if (settled.error)
    throw refusalFrom(settled.error.status, settled.error);
  return settled.data as T;
}

export async function signIn(email: string, password: string): Promise<void> {
  await told(authClient.signIn.email({ email, password }));
  tellOtherTabs();
}

/** Texts a code to a phone number. */
export const textCode = (phoneNumber: string) => told(authClient.phoneNumber.sendOtp({ phoneNumber }));

/** Signs in with the code that was texted. Somebody new gets an account for the number. */
export async function signInWithCode(phoneNumber: string, code: string): Promise<void> {
  await told(authClient.phoneNumber.verify({ phoneNumber, code }));
  tellOtherTabs();
}

export async function signOut(): Promise<void> {
  await told(authClient.signOut());
  tellOtherTabs();
}

export const askForReset = (email: string) => told(authClient.requestPasswordReset({ email }));
export const resetPassword = (token: string, newPassword: string) => told(authClient.resetPassword({ token, newPassword }));

/** The API's own limits (src/lib/auth.ts). */
export const PASSWORD = { min: 10, max: 128 };
