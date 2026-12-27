"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { Balance } from "@/components/balance";
import { FindChildren } from "@/components/find-children";
import { PageTitle, Stale, Waiting } from "@/components/page-states";
import { TextLink } from "@/components/text-link";
import { RowName, Table, TableHead, Td, Th, Tr } from "@/components/ui/table";
import { myChildren } from "@/lib/portal";

export default function MyChildren() {
  const router = useRouter();
  const children = useQuery(myChildren);
  // Most parents have one child here, and a list of one is only a page in the way.
  const only = children.data?.length === 1 ? children.data[0]!.studentId : null;

  useEffect(() => {
    if (only)
      router.replace(`/children/${only}`);
  }, [only, router]);

  if (only)
    return null;
  return (
    <>
      <PageTitle>My children</PageTitle>
      <Stale query={children} />
      {children.data === undefined && <Waiting query={children} />}
      {children.data === null && <FindChildren />}
      {children.data && (
        <Table caption="My children at this school" className="max-w-2xl">
          <TableHead>
            <Th>Name</Th>
            <Th figure>Balance</Th>
          </TableHead>
          <tbody>
            {children.data.map(child => (
              <Tr key={child.studentId}>
                <RowName>
                  <TextLink href={`/children/${child.studentId}`}>{child.name}</TextLink>
                  <span className="block text-base text-muted-foreground">{child.className ?? "Not in a class now"}</span>
                </RowName>
                <Td figure><Balance cents={child.balanceCents} /></Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
