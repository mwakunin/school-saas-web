"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { PageTitle, Stale, Waiting } from "@/components/page-states";
import { Pages } from "@/components/pages";
import { TextLink } from "@/components/text-link";
import { RowName, Table, TableHead, Td, Th, Tr } from "@/components/ui/table";
import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { counted } from "@/lib/counted";
import { atTime } from "@/lib/dates";
import { kes } from "@/lib/money";
import { ABOUT, cameOf } from "@/lib/reminders";
import { useKept } from "@/lib/use-kept";

const EACH = 50;

/** Every time the school texted its parents, so that somebody can go back to what became of it. */
export default function PastTexts() {
  const [from, setFrom] = useKept("from");
  const offset = Number(from) || 0;
  const past = useQuery({
    queryKey: ["texts", "past", offset],
    queryFn: () => answer(api.GET("/sms/batches", { params: { query: { limit: EACH, offset } } })),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <Stale query={past} />
      <div className="space-y-1">
        <p><TextLink href="/reminders">Fee reminders</TextLink></p>
        <PageTitle>Past texts</PageTitle>
        <p className="max-w-prose text-muted-foreground">Fee reminders and texts about report cards, newest first.</p>
      </div>
      {!past.data
        ? <Waiting query={past} />
        : past.data.total === 0
          ? <p>The school has not sent any texts yet.</p>
          : (
              <>
                {past.isPlaceholderData
                  ? <Waiting query={past} />
                  : (
                    <Table caption="Texts sent, newest first">
                      <TableHead>
                        <Th>Sent</Th>
                        <Th from="md">One of them</Th>
                        <Th>What became of them</Th>
                        <Th figure from="sm">Cost</Th>
                      </TableHead>
                      <tbody>
                        {past.data.batches.map(({ batchId, kind, queuedAt, requestedByName, messages, byStatus, costCents, sample }) => {
                          const { left, lost, unknown, went } = cameOf(byStatus, messages);
                          return (
                            <Tr key={batchId}>
                              <RowName>
                                <TextLink href={`/reminders/${batchId}`}>{atTime(queuedAt)}</TextLink>
                                <span className="block">{ABOUT[kind]}</span>
                                {requestedByName && <span className="block text-base text-muted-foreground">{`by ${requestedByName}`}</span>}
                              </RowName>
                              <Td from="md" className="max-w-xs break-words">{sample}</Td>
                              <Td>
                                {went > 0 && `${went} of ${counted(messages, "text", "texts")} sent`}
                                {left > 0 && <span className="block">{`${left} still to go`}</span>}
                                {lost > 0 && <span className="block font-semibold text-owed">{lost === messages ? "None was sent" : `${lost} not delivered`}</span>}
                                {unknown > 0 && <span className="block font-semibold text-owed">{`${unknown} may have gone`}</span>}
                                <span className="block text-base text-muted-foreground sm:hidden">{kes(costCents)}</span>
                              </Td>
                              <Td figure from="sm">{kes(costCents)}</Td>
                            </Tr>
                          );
                        })}
                      </tbody>
                    </Table>
                    )}
                <Pages of={past.data.total} each={EACH} offset={offset} loading={past.isPlaceholderData} onGo={next => setFrom(next ? String(next) : "")} />
              </>
            )}
    </>
  );
}
