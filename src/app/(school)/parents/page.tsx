"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";

import { TextField } from "@/components/field";
import { PageTitle, Stale, Waiting } from "@/components/page-states";
import { PlainLink, TextLink } from "@/components/text-link";
import { Button } from "@/components/ui/button";
import { RowName, Table, TableHead, Td, Th, Tr } from "@/components/ui/table";
import { phone } from "@/lib/phone";
import { parentsMatching } from "@/lib/register";
import { useKept } from "@/lib/use-kept";

/** The API lists this many and no more. */
const MOST = 100;

export default function ParentsList() {
  const [q, setQ] = useKept("who");
  const [typed, setTyped] = useState(q ?? "");
  // The box says what the list is for, also when a link lets go of the search.
  const [before, setBefore] = useState(q);
  if (q !== before) {
    setBefore(q);
    setTyped(q ?? "");
  }
  const found = useQuery({ ...parentsMatching(q ?? ""), placeholderData: keepPreviousData });

  const search = (event: FormEvent) => {
    event.preventDefault();
    setQ(typed.trim());
  };

  return (
    <>
      <Stale query={found} />
      <div className="space-y-1">
        <PageTitle>Parents and guardians</PageTitle>
        <p className="max-w-prose text-muted-foreground">To add somebody, open their child’s record.</p>
      </div>
      <form role="search" aria-label="Parents" onSubmit={search} className="flex max-w-xl flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1">
          <TextField label="Find" hint="A name, a mobile number, or its last digits" type="search" autoComplete="off" value={typed} onChange={e => setTyped(e.target.value)} />
        </div>
        <Button type="submit" variant="plain">Search</Button>
      </form>

      {!found.data || (found.isPlaceholderData && found.data.length === 0)
        ? <Waiting query={found} />
        : found.data.length === 0
          ? <p role="status">{q ? `Nobody matches “${q}”. Try one name on its own, or only the last digits of the number.` : "Nobody yet."}</p>
          : (
              <>
                {found.data.length === MOST && <p role="status">{`The first ${MOST} by name. Search for somebody who is not among them.`}</p>}
                <Table caption="Parents and guardians">
                  <TableHead>
                    <Th>Name</Th>
                    <Th>Mobile number</Th>
                    <Th from="sm">Parents’ pages</Th>
                  </TableHead>
                  <tbody>
                    {found.data.map(parent => (
                      <Tr key={parent.id}>
                        <RowName><TextLink href={`/parents/${parent.id}`}>{parent.name}</TextLink></RowName>
                        <Td><PlainLink href={`tel:${parent.phone}`}>{phone(parent.phone)}</PlainLink></Td>
                        <Td from="sm">{parent.userId ? "Has an account" : "Not yet"}</Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              </>
            )}
    </>
  );
}
