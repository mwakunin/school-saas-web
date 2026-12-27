"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";

import { Slip } from "@/components/mpesa/slip";
import { TextField } from "@/components/field";
import { PageTitle, Problem, Stale, Waiting } from "@/components/page-states";
import { TextLink } from "@/components/text-link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { RowName, Table, TableHead, Td, Th } from "@/components/ui/table";
import { answer, NoAnswer, said } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { counted } from "@/lib/counted";
import { atTime } from "@/lib/dates";
import { kes, shillings } from "@/lib/money";
import type { News, Transaction } from "@/lib/mpesa";
import { phone } from "@/lib/phone";
import { MONEY, paymentsIn } from "@/lib/queries";

const VIEWS = [
  { show: "waiting", status: "unmatched", label: "Waiting" },
  { show: "aside", status: "rejected", label: "Set aside" },
  { show: "matched", status: "allocated", label: "Matched" },
] as const;
type View = (typeof VIEWS)[number];

const PAGE = 50;
/** The most the API gives at once. */
const MOST = 200;

export default function Mpesa() {
  return (
    <Suspense>
      <Queue />
    </Suspense>
  );
}

function Queue() {
  const wanted = useSearchParams().get("show");
  const view = VIEWS.find(v => v.show === wanted) ?? VIEWS[0];
  // A new view starts from its own first page, with nothing typed.
  return <Transactions key={view.show} view={view} />;
}

function Transactions({ view }: { view: View }) {
  const client = useQueryClient();
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [news, setNews] = useState<News | null>(null);
  const newsLine = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const pause = setTimeout(() => setQ(text.trim()), 250);
    return () => clearTimeout(pause);
  }, [text]);

  // The button that was pressed has gone with its slip, so the keyboard goes to what became of it.
  useEffect(() => newsLine.current?.focus(), [news]);

  const list = useQuery({ ...paymentsIn(view.status, q, limit), placeholderData: keepPreviousData });

  const tryAll = useMutation({
    mutationFn: async () => {
      let matched = 0;
      let after: string | undefined;
      do {
        try {
          const pass = await answer(api.POST("/mpesa/transactions/match", { body: { after } }));
          matched += pass.allocated;
          after = pass.remaining > 0 ? pass.nextCursor ?? undefined : undefined;
        }
        catch (error) {
          // It goes a batch at a time, and each is saved by itself. What the earlier ones matched stands.
          if (matched === 0)
            throw error;
          return { matched, stopped: true };
        }
      } while (after);
      return { matched, stopped: false };
    },
    onSuccess: ({ matched, stopped }) => {
      const were = `${counted(matched, "payment was", "payments were")} matched by admission number`;
      setNews(stopped
        ? { text: `${were}, and then it stopped. Press “Try matching again” for the rest.`, unexpected: true }
        : { text: matched === 0 ? "None of them has a pupil's admission number, so they need you." : `${were}.` });
    },
    onSettled: () => client.invalidateQueries({ queryKey: MONEY }),
  });

  const data = list.data;
  const waiting = data?.unmatchedCount ?? 0;

  return (
    <>
      <div className="space-y-1">
        <PageTitle tab="M-Pesa payments">
          {!data
            ? "M-Pesa payments"
            : waiting === 0
              ? "No M-Pesa payment is waiting"
              : `${counted(waiting, "M-Pesa payment", "M-Pesa payments")} waiting for a pupil, ${kes(data.unmatchedCents)}`}
        </PageTitle>
        <p className="text-muted-foreground">
          A payment with a right admission number goes to its pupil by itself. The rest wait here for you to say whose they are.
        </p>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <nav aria-label="Which payments">
          <ul className="flex">
            {VIEWS.map(v => (
              <li key={v.show} className="-ml-px first:ml-0">
                <Link
                  href={v.show === "waiting" ? "/mpesa" : `/mpesa?show=${v.show}`}
                  aria-current={v === view ? "page" : undefined}
                  className={`flex min-h-11 items-center border border-primary px-4 font-semibold ${v === view ? "bg-primary text-primary-foreground" : "text-primary hover:bg-muted"}`}
                >
                  {v.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-80 max-w-full">
            <TextField
              label="Search these payments"
              type="search"
              autoComplete="off"
              placeholder="Payer, phone, receipt or account"
              value={text}
              onChange={e => setText(e.target.value)}
            />
          </div>
          {view.show === "waiting" && waiting > 0 && (
            <Button variant="plain" onClick={() => tryAll.mutate()} busy={tryAll.isPending && "Trying…"}>Try matching again</Button>
          )}
        </div>
      </div>

      <div ref={newsLine} tabIndex={-1} role="status">
        {news && (
          <Alert variant={news.unexpected ? "problem" : "done"}>
            {news.text}
            {news.pupilId && (
              <>
                {" "}
                <TextLink href={`/pupils/${news.pupilId}`}>Open the account</TextLink>
              </>
            )}
          </Alert>
        )}
      </div>
      <Problem error={tryAll.error} />
      <Stale query={list} />

      {!data || (list.isPlaceholderData && data.transactions.length === 0)
        ? <Waiting query={list} />
        : data.transactions.length === 0
          ? <p>{q ? `None of these matches “${q}”.` : EMPTY[view.show]}</p>
          : view.show === "waiting"
            ? (
                <ul className="space-y-6">
                  {data.transactions.map(t => <Slip key={t.id} transaction={t} onDone={setNews} />)}
                </ul>
              )
            : <Settled view={view} rows={data.transactions} onDone={setNews} />}

      {data && data.total > data.transactions.length && (
        <p className="flex flex-wrap items-center gap-3">
          {`Showing ${data.transactions.length} of ${data.total}.`}
          {limit < MOST
            ? <Button variant="plain" onClick={() => setLimit(Math.min(limit * 2, MOST))} busy={list.isFetching && "Loading…"}>Show more</Button>
            : "Search to find the others."}
        </p>
      )}
    </>
  );
}

const EMPTY: Record<View["show"], string> = {
  waiting: "Nothing is waiting. New payments show up here by themselves.",
  aside: "Nothing has been set aside.",
  matched: "No payment has been matched yet.",
};

/** Payments already dealt with, and the way back for one set aside by mistake. */
function Settled({ view, rows, onDone }: {
  view: View;
  rows: Transaction[];
  onDone: (news: News) => void;
}) {
  const client = useQueryClient();
  const putBack = useMutation({
    mutationFn: (row: Transaction) => answer(api.POST("/mpesa/transactions/{id}/requeue", { params: { path: { id: row.id } } })),
    onSuccess: (_, row) => onDone({ text: `${kes(row.amountCents)} is back with the payments that are waiting.` }),
    // Said above the list, because the row may have left it, and the last one takes the list with it.
    onError: (error, row) => onDone({
      text: error instanceof NoAnswer
        ? `There was no answer, so this ${kes(row.amountCents)} may or may not be put back. If it is not in this list, it is.`
        : said(error),
      unexpected: true,
    }),
    onSettled: () => client.invalidateQueries({ queryKey: MONEY }),
  });

  return (
    <div className="overflow-x-auto">
      <Table caption={view.show === "aside" ? "Payments set aside" : "Payments matched"}>
        <TableHead>
          <Th>Payment</Th>
          <Th from="md">From</Th>
          <Th from="md">Account typed</Th>
          <Th figure>KES</Th>
          <Th>{view.show === "aside" ? "Why" : "Pupil"}</Th>
          {view.show === "aside" && <Th><span className="sr-only">Put back</span></Th>}
        </TableHead>
        <tbody>
          {rows.map(row => (
            <tr key={row.id}>
              <RowName>
                {row.transactionId}
                <span className="block text-base text-muted-foreground">{atTime(row.transactedAt)}</span>
                {/* On a phone the next two columns are said here instead. */}
                <span className="block text-base md:hidden">{row.payerName}</span>
                {row.accountReference && <span className="block text-base md:hidden">{`For ${row.accountReference}`}</span>}
              </RowName>
              <Td from="md">
                {row.payerName}
                <span className="block text-base text-muted-foreground">{phone(row.msisdn)}</span>
              </Td>
              <Td from="md">{row.accountReference}</Td>
              <Td figure>{shillings(row.amountCents)}</Td>
              {view.show === "aside"
                ? (
                    <>
                      <Td>{row.statusReason}</Td>
                      <Td figure>
                        <Button
                          variant="plain"
                          onClick={() => putBack.mutate(row)}
                          disabled={putBack.isPending}
                          busy={putBack.isPending && putBack.variables.id === row.id && "Putting back…"}
                        >
                          Put back
                        </Button>
                      </Td>
                    </>
                  )
                : (
                    <Td>
                      {row.matchedTo && (
                        <>
                          <TextLink href={`/pupils/${row.matchedTo.studentId}`}>{row.matchedTo.name}</TextLink>
                          <span className="block text-base text-muted-foreground">{row.matchedTo.admissionNumber}</span>
                        </>
                      )}
                    </Td>
                  )}
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}
