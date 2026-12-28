"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { Choice } from "@/components/field";
import { PageTitle, Stale, Waiting } from "@/components/page-states";
import { Pages } from "@/components/pages";
import { TextLink } from "@/components/text-link";
import { RowName, Table, TableHead, Td, Th, Tr } from "@/components/ui/table";
import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { atTime } from "@/lib/dates";
import { DEEDS } from "@/lib/history";
import { useKept } from "@/lib/use-kept";

const EACH = 50;

export default function History() {
  const [action, setAction] = useKept("of");
  const [from, setFrom] = useKept("from");
  const offset = Number(from) || 0;
  const log = useQuery({
    queryKey: ["history", action, offset],
    queryFn: () => answer(api.GET("/audit-log", { params: { query: { action: action || undefined, limit: EACH, offset } } })),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <Stale query={log} />
      <div className="space-y-1">
        <PageTitle>History</PageTitle>
        <p className="max-w-prose text-muted-foreground">
          Who did what, newest first. Nobody can change or remove a line of it, the head included.
        </p>
      </div>
      <Choice
        label="Show"
        className="max-w-sm"
        value={action ?? ""}
        onChange={(event) => {
          setAction(event.target.value);
          setFrom("");
        }}
      >
        <option value="">Everything</option>
        {Object.entries(DEEDS).map(([deed, name]) => <option key={deed} value={deed}>{name}</option>)}
      </Choice>
      {!log.data || (log.isPlaceholderData && log.data.total === 0)
        ? <Waiting query={log} />
        : log.data.total === 0
          ? <p>Nothing of this kind has happened yet.</p>
          : (
              <>
                {log.isPlaceholderData
                  ? <Waiting query={log} />
                  : (
                    <Table caption="What was done, newest first">
                      <TableHead>
                        <Th>What was done</Th>
                        <Th from="sm">By</Th>
                        <Th from="sm">When</Th>
                      </TableHead>
                      <tbody>
                        {log.data.entries.map(({ id, summary, pupil, actorName, at }) => (
                          <Tr key={id}>
                            <RowName className="break-words">
                              {summary}
                              {pupil && <TextLink href={`/pupils/${pupil.id}`} className="block w-fit">{`${pupil.name}, ${pupil.admissionNumber}`}</TextLink>}
                              <span className="block text-base text-muted-foreground sm:hidden">{`${actorName ?? "The system"}, ${atTime(at)}`}</span>
                            </RowName>
                            <Td from="sm">{actorName ?? "The system"}</Td>
                            <Td from="sm" className="whitespace-nowrap">{atTime(at)}</Td>
                          </Tr>
                        ))}
                      </tbody>
                    </Table>
                    )}
                <Pages of={log.data.total} each={EACH} offset={offset} loading={log.isPlaceholderData} onGo={next => setFrom(next ? String(next) : "")} />
              </>
            )}
    </>
  );
}
