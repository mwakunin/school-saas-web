import { queryOptions } from "@tanstack/react-query";

import { answer, unlessThere } from "./api/answer";
import { api } from "./api/client";
import type { paths } from "./api/schema";
import type { Stay } from "./school";

export const FEES = ["fees"] as const;

/** What one grade pays in one term, as a day pupil or a boarder. */
export type FeeSheet = paths["/fee-structures"]["get"]["responses"][200]["content"]["application/json"][number];
export type Fee = FeeSheet["items"][number];

export const feesFor = (termId: string) => queryOptions({
  queryKey: [...FEES, termId],
  queryFn: () => answer(api.GET("/fee-structures", { params: { query: { termId } } })),
});

export const feeSheet = (sheets: FeeSheet[], gradeLevelId: string, stay: Stay) =>
  sheets.find(sheet => sheet.gradeLevelId === gradeLevelId && sheet.boardingStatus === stay);

/** Fees a family is charged only if they take them, such as transport. */
export const extrasOf = (sheet: FeeSheet | undefined) => sheet?.items.filter(item => item.isOptional) ?? [];

/**
 * Gives one term the fees of another, a grade at a time. A grade that has its
 * own by now keeps them, so stopping half way and starting again is safe.
 * Answers how many it gave.
 */
export async function copyFees(from: FeeSheet[], to: FeeSheet[], termId: string): Promise<number> {
  let given = 0;
  for (const sheet of from) {
    const stay = sheet.boardingStatus as Stay;
    if (sheet.items.length === 0 || feeSheet(to, sheet.gradeLevelId, stay))
      continue;
    const added = await unlessThere(answer(api.POST("/fee-structures", {
      body: {
        termId,
        gradeLevelId: sheet.gradeLevelId,
        boardingStatus: stay,
        items: sheet.items.map(({ name, amountCents, isOptional }) => ({ name, amountCents, isOptional })),
      },
    })));
    if (added)
      given++;
  }
  return given;
}
