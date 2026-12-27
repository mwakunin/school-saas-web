import { type QueryClient, queryOptions } from "@tanstack/react-query";

import { answer, Refusal } from "./api/answer";
import { api } from "./api/client";
import type { paths } from "./api/schema";
import type { CardSnapshot } from "./report-cards";

/** What a parent sees of their own children. */
export const PORTAL = ["portal"] as const;

type Got<Path extends "/portal/children" | "/portal/children/{id}/fees" | "/portal/children/{id}/results" | "/portal/children/{id}/report-cards"> =
  paths[Path]["get"]["responses"][200]["content"]["application/json"];

export type Child = Got<"/portal/children">[number];
export type ChildFees = Got<"/portal/children/{id}/fees">;
export type TermMarks = Got<"/portal/children/{id}/results">[number];
export interface ChildCard extends Omit<Got<"/portal/children/{id}/report-cards">[number], "snapshot"> {
  snapshot: CardSnapshot;
}

/** The children of whoever is signed in, or null for a parent the school has linked to none. */
export const myChildren = queryOptions({
  queryKey: [...PORTAL, "children"],
  queryFn: async () => {
    try {
      return await answer(api.GET("/portal/children"));
    }
    catch (error) {
      if (error instanceof Refusal && error.status === 409)
        return null;
      throw error;
    }
  },
});

const of = (id: string) => ({ params: { path: { id } } });

/**
 * Null once the school no longer shows this person the child, so that what was
 * on the page goes too: a refusal alone would leave it there. The list of
 * children is asked for again.
 */
const whileTheirs = <T>(ask: () => Promise<T>) => async ({ client }: { client: QueryClient }): Promise<T | null> => {
  try {
    return await ask();
  }
  catch (error) {
    if (!(error instanceof Refusal && error.status === 404))
      throw error;
    void client.invalidateQueries({ queryKey: myChildren.queryKey });
    return null;
  }
};

export const feesOf = (id: string) => queryOptions({
  queryKey: [...PORTAL, "fees", id],
  queryFn: whileTheirs(() => answer(api.GET("/portal/children/{id}/fees", of(id)))),
});

export const marksOf = (id: string) => queryOptions({
  queryKey: [...PORTAL, "marks", id],
  queryFn: whileTheirs(() => answer(api.GET("/portal/children/{id}/results", of(id)))),
});

/** Only the report cards the school has released. */
export const cardsOf = (id: string) => queryOptions({
  queryKey: [...PORTAL, "cards", id],
  queryFn: whileTheirs(async () => await answer(api.GET("/portal/children/{id}/report-cards", of(id))) as unknown as ChildCard[]),
});

/** To open in a tab of its own, and keep or print. */
export const receiptFile = (childId: string, paymentId: string) => `/api/portal/children/${childId}/payments/${paymentId}/receipt`;
export const childCardFile = (childId: string, cardId: string) => `/api/portal/children/${childId}/report-cards/${cardId}/pdf`;

const CONTACT = { phone: "phone number", email: "email address" };

/**
 * Looks for the children of whoever is signed in, by the phone number or email
 * they have proved is theirs. Returns why none were found, or null when they
 * were.
 */
export async function findMyChildren(): Promise<string | null> {
  let found;
  try {
    found = await answer(api.POST("/portal/claim"));
  }
  catch (error) {
    if (error instanceof Refusal && error.status === 404)
      return "There is no school at this address. Check it against the one your school gave you.";
    if (error instanceof Refusal && error.status === 403)
      return "The school has ended your access. Ask the office about it.";
    throw error;
  }
  if (found.children > 0)
    return null;
  if (found.linked + found.alreadyLinked > 0)
    return "The school knows you as a parent, but has not said who your children are. Ask the office to add you to them.";
  if (found.ambiguous)
    return "More than one parent at this school has your phone number or email address, so we cannot tell which is you. Ask the office to connect your account.";
  if (found.matchedOn.length === 0)
    return "Your account has no phone number or email address that we know is yours. Sign in with a code sent to your phone, or ask the office to connect your account.";
  return `The school has no parent with your ${found.matchedOn.map(one => CONTACT[one]).join(" or ")}. Ask the office to write it on your child’s record, then look again.`;
}
