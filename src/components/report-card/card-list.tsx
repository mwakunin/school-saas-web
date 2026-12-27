import type { ReactNode } from "react";

import { onDay } from "@/lib/dates";
import type { OnRoll } from "@/lib/marks";
import { fullName } from "@/lib/register";
import { cardFile, type ReportCard } from "@/lib/report-cards";
import type { SchoolClass } from "@/lib/school";

import { PlainLink, TextLink } from "../text-link";
import { RowName, Table, TableHead, Td, Th, Tr } from "../ui/table";

/** A pupil and the card made for them. */
export interface Row {
  pupil: OnRoll;
  card: ReportCard;
}

/** Report cards nobody writes on here. */
export function CardList({ title, of, rows, children }: { title: string; of: SchoolClass; rows: Row[]; children?: ReactNode }) {
  const released = rows.some(({ card }) => card.releasedAt);
  return (
    <section aria-label={title} className="space-y-2">
      <h2>{title}</h2>
      {children}
      <Table caption={`${title}, ${of.name}`} className="max-w-2xl">
        <TableHead>
          <Th>Pupil</Th>
          {released && <Th from="sm">Since</Th>}
          <Th>Report card</Th>
        </TableHead>
        <tbody>
          {rows.map(({ pupil, card }) => (
            <Tr key={card.id}>
              <RowName><TextLink href={`/pupils/${pupil.studentId}/results`}>{fullName(pupil)}</TextLink></RowName>
              {released && <Td from="sm">{card.releasedAt && onDay(card.releasedAt)}</Td>}
              <Td>
                <PlainLink href={cardFile(card.id)} target="_blank">
                  Print
                  <span className="sr-only">{` the report card of ${fullName(pupil)}`}</span>
                </PlainLink>
              </Td>
            </Tr>
          ))}
        </tbody>
      </Table>
    </section>
  );
}
