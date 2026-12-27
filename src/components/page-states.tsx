import type { ReactNode } from "react";

import { NoAnswer, said } from "@/lib/api/answer";

import { Alert } from "./ui/alert";
import { Button } from "./ui/button";

interface Asked {
  data?: unknown;
  error: unknown;
  refetch: () => unknown;
  isFetching: boolean;
}

/** The page's name, for the tab and at the top of the page. */
export function PageTitle({ tab, children }: { tab?: string; children: ReactNode }) {
  return (
    <>
      <title>{tab ?? (typeof children === "string" ? children : "School office")}</title>
      <h1>{children}</h1>
    </>
  );
}

/** What went wrong, read out when it appears. Renders nothing while nothing has. */
export function Problem({ error }: { error: unknown }) {
  return error ? <Alert variant="problem" role="alert">{said(error)}</Alert> : null;
}

/**
 * Why something was not saved. A lost connection is not a no, so it says what
 * pressing again would do: nothing twice, unless `unsure` says otherwise.
 */
export function SaveProblem({ error, unsure = "You can press again: it will not be done twice." }: { error: unknown; unsure?: string }) {
  return error instanceof NoAnswer
    ? <Alert variant="problem" role="alert">{`There was no answer, so this may or may not be done. ${unsure}`}</Alert>
    : <Problem error={error} />;
}

/** While a page's first answer is on its way, and when it does not come. */
export function Waiting({ query }: { query: Asked }) {
  if (query.error) {
    return (
      <div className="space-y-3">
        <Problem error={query.error} />
        <Button variant="plain" onClick={() => query.refetch()} busy={query.isFetching && "Trying again…"}>Try again</Button>
      </div>
    );
  }
  return <p role="status" className="py-8 text-muted-foreground">Loading…</p>;
}

/** Over figures that are on the page but could not be brought up to date. Give it all that the page is made from. */
export function Stale({ query }: { query: Asked | Asked[] }) {
  const failed = [query].flat().filter(one => one.data !== undefined && one.error);
  if (failed.length === 0)
    return null;
  return (
    <Alert variant="problem" role="alert" className="flex flex-wrap items-center justify-between gap-3">
      <span>What is shown here could not be refreshed, and may be out of date.</span>
      <Button variant="plain" onClick={() => failed.forEach(one => one.refetch())} busy={failed.some(one => one.isFetching) && "Trying again…"}>Try again</Button>
    </Alert>
  );
}
