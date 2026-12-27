import { queryOptions } from "@tanstack/react-query";

import { answer } from "./api/answer";
import { api } from "./api/client";
import type { paths } from "./api/schema";
import { onDay } from "./dates";
import { MONEY } from "./queries";

export type Account = paths["/students/{id}/account"]["get"]["responses"][200]["content"]["application/json"];
export type Bill = Account["invoices"][number];
export type Payment = Account["payments"][number];

export const accountOf = (studentId: string) => queryOptions({
  queryKey: [...MONEY, "account", studentId],
  queryFn: () => answer(api.GET("/students/{id}/account", { params: { path: { id: studentId } } })),
});

/** The writes that put an account right, on a bill or a payment. The forms for them wait for each other. */
export const CORRECTING = ["correcting an account"] as const;

export const termName = ({ year, termNumber }: { year: number; termNumber: number }) => `Term ${termNumber}, ${year}`;

export const METHOD = { mpesa: "M-Pesa", bank: "Bank", cash: "Cash", cheque: "Cheque" } as const;

/** " by cash on 4 May 2026", to follow the amount. */
export function howPaid({ method, receivedAt }: { method: string; receivedAt: string }): string {
  const name = METHOD[method as keyof typeof METHOD] ?? method;
  return ` by ${name.replace(/^[BC]/, letter => letter.toLowerCase())} on ${onDay(receivedAt)}`;
}
