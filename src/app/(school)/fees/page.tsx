"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { Choice } from "@/components/field";
import { PageTitle, SaveProblem, Stale, Waiting } from "@/components/page-states";
import { NoTerms, TermChoice, useTerm } from "@/components/term-choice";
import { TextLink } from "@/components/text-link";
import { Button } from "@/components/ui/button";
import { RowName, Table, TableHead, Td, Th, Tr } from "@/components/ui/table";
import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { copyFees, extrasOf, FEES, feeSheet, type FeeSheet, feesFor } from "@/lib/fees";
import { shillings } from "@/lib/money";
import { classesIn, type Grade, STAY, type Stay, type Term } from "@/lib/school";

const STAYS = Object.keys(STAY) as Stay[];

export default function Fees() {
  const { shape, terms, term, choose } = useTerm();
  const fees = useQuery({ ...feesFor(term?.id ?? ""), enabled: Boolean(term) });

  if (!shape.data || (term && !fees.data)) {
    return (
      <>
        <PageTitle>Fees</PageTitle>
        <Waiting query={shape.data ? fees : shape} />
      </>
    );
  }

  return (
    <>
      <Stale query={fees} />
      <div className="space-y-1">
        <PageTitle>Fees</PageTitle>
        <p className="max-w-prose text-muted-foreground">
          What each grade is charged for a term. Bills already raised keep the figures they were raised with, so a change
          here is for the bills still to come.
        </p>
      </div>
      {!term || !fees.data
        ? <NoTerms />
        : (
            <>
              <TermChoice terms={terms} term={term} choose={choose} />
              <CopyFees key={term.id} to={term} terms={terms} sheets={fees.data} taught={classesIn(shape.data, term.academicYearId).map(one => one.gradeLevelId)} />
              <Sheets sheets={fees.data} grades={shape.data.grades} term={term} />
              <p><TextLink href={`/bills?term=${term.id}`}>{`Raise the bills for ${term.name}`}</TextLink></p>
            </>
          )}
    </>
  );
}

function Sheets({ sheets, grades, term }: { sheets: FeeSheet[]; grades: Grade[]; term: Term }) {
  return (
    <Table caption={`Fees for ${term.name}, in shillings`} className="max-w-3xl">
      <TableHead>
        <Th>Grade</Th>
        {STAYS.map(stay => <Th key={stay} figure>{`${STAY[stay]} (KES)`}</Th>)}
      </TableHead>
      <tbody>
        {grades.map(grade => (
          <Tr key={grade.id}>
            <RowName className="whitespace-nowrap">{grade.name}</RowName>
            {STAYS.map((stay) => {
              const sheet = feeSheet(sheets, grade.id, stay);
              const extras = extrasOf(sheet).length;
              return (
                <Td key={stay} figure className="whitespace-normal">
                  <TextLink href={`/fees/grade?term=${term.id}&grade=${grade.id}&stay=${stay}`} className="inline-flex min-h-6 items-center">
                    {sheet ? shillings(sheet.mandatoryTotalCents) : "Set fees"}
                    <span className="sr-only">{` for ${grade.name}, ${STAY[stay].toLowerCase()}`}</span>
                  </TextLink>
                  {extras > 0 && <span className="block text-base text-muted-foreground">{`and ${extras} optional`}</span>}
                </Td>
              );
            })}
          </Tr>
        ))}
      </tbody>
    </Table>
  );
}

/**
 * A new term usually charges what the last one did. It stays until every grade
 * with a class has fees, so copying that stopped half way can go on from there.
 */
function CopyFees({ to, terms, sheets, taught }: { to: Term; terms: Term[]; sheets: FeeSheet[]; taught: string[] }) {
  const client = useQueryClient();
  const others = terms.filter(term => term.id !== to.id);
  const [from, setFrom] = useState(others[terms.indexOf(to)]?.id ?? others[0]?.id ?? "");

  const copy = useMutation({
    mutationFn: async () => {
      const [source, target] = await Promise.all([from, to.id].map(termId =>
        answer(api.GET("/fee-structures", { params: { query: { termId } } }))));
      return copyFees(source!, target!, to.id);
    },
    onSettled: () => client.invalidateQueries({ queryKey: FEES }),
  });

  const unset = sheets.length === 0 || taught.some(grade => !sheets.some(sheet => sheet.gradeLevelId === grade));
  if (others.length === 0 || !(unset || copy.error || copy.isPending))
    return null;

  return (
    <section className="max-w-xl space-y-3 border-2 border-primary p-5">
      <h2>{sheets.length === 0 ? `${to.name} has no fees yet` : `Some fees for ${to.name} are not set yet`}</h2>
      {sheets.length > 0 && <p>Fees that are set below stay as they are. Copying fills in the rest.</p>}
      <Choice
        label="Copy them from"
        value={from}
        disabled={copy.isPending}
        onChange={(event) => {
          setFrom(event.target.value);
          copy.reset();
        }}
      >
        {others.map(term => <option key={term.id} value={term.id}>{term.name}</option>)}
      </Choice>
      {copy.data !== undefined && (
        <p role="status">
          {copy.data === 0
            ? "That term has none to give. Choose another, or set them below."
            : "Copied. The grades still without fees have none in that term. Choose another, or set them below."}
        </p>
      )}
      <SaveProblem error={copy.error} />
      <Button onClick={() => copy.mutate()} busy={copy.isPending && "Copying…"}>Copy the fees</Button>
    </section>
  );
}
