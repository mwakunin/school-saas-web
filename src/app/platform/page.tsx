"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { PageTitle, Stale } from "@/components/page-states";
import { AddSchool } from "@/components/platform/add-school";
import { TextLink } from "@/components/text-link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RowName, Table, TableHead, Td, Th, Tr } from "@/components/ui/table";
import { counted } from "@/lib/counted";
import { onDay } from "@/lib/dates";
import { allSchools, hostOf, type School, STATUS, statusOf } from "@/lib/platform";

/** "12 schools: 9 active, 2 on trial, 1 demo" */
function summed(schools: School[]): string {
  const parts = Object.entries(STATUS).flatMap(([status, { name }]) => {
    const count = schools.filter(school => school.status === status).length;
    return count > 0 ? [`${count} ${name.toLowerCase()}`] : [];
  });
  return `${counted(schools.length, "school", "schools")}: ${parts.join(", ")}`;
}

export default function Schools() {
  const router = useRouter();
  const query = useQuery(allSchools);
  const [adding, setAdding] = useState(false);
  const schools = query.data ?? [];
  return (
    <>
      <Stale query={query} />
      <div className="space-y-1">
        <PageTitle>Schools</PageTitle>
        <p className="text-muted-foreground">{schools.length > 0 ? summed(schools) : "There are no schools yet."}</p>
      </div>
      {adding
        ? <AddSchool onAdded={id => router.push(`/platform/schools/${id}`)} onCancel={() => setAdding(false)} />
        : <Button onClick={() => setAdding(true)}>Add a school</Button>}
      {schools.length > 0 && (
        <Table caption="Schools">
          <TableHead>
            <Th>School</Th>
            <Th from="md">County</Th>
            <Th from="md">Added</Th>
            <Th>Status</Th>
          </TableHead>
          <tbody>
            {schools.map((school) => {
              const { name, look } = statusOf(school);
              return (
                <Tr key={school.id}>
                  <RowName>
                    <TextLink href={`/platform/schools/${school.id}`}>{school.name}</TextLink>
                    <span className="block break-all text-base text-muted-foreground">{hostOf(school.subdomain)}</span>
                  </RowName>
                  <Td from="md">{school.county}</Td>
                  <Td from="md">{onDay(school.createdAt)}</Td>
                  <Td><Badge variant={look}>{name}</Badge></Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
      )}
    </>
  );
}
