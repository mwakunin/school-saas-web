"use client";

import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";

import { PageTitle, Stale, Waiting } from "@/components/page-states";
import { ParentAccount } from "@/components/parent/account";
import { ParentContact } from "@/components/parent/contact";
import { TextLink } from "@/components/text-link";
import { placeOf } from "@/lib/pupil";
import { parentOf } from "@/lib/register";

export default function ParentRecord() {
  const { id } = useParams<{ id: string }>();
  const parent = useQuery(parentOf(id));

  if (!parent.data) {
    return (
      <>
        <PageTitle>Parent</PageTitle>
        <Waiting query={parent} />
      </>
    );
  }

  const { name, students } = parent.data;
  return (
    <>
      <Stale query={parent} />
      <div className="space-y-1">
        <p><TextLink href="/parents">Parents and guardians</TextLink></p>
        <PageTitle>{name}</PageTitle>
      </div>

      <section aria-labelledby="children" className="space-y-3">
        <h2 id="children">Children</h2>
        {students.length === 0
          ? <p>On no child’s record now. To add them to one, open the child’s record and type their number.</p>
          : (
              <ul className="max-w-2xl divide-y divide-border border-y border-border">
                {students.map(child => (
                  <li key={child.id} className="py-3">
                    <TextLink href={`/pupils/${child.id}/record`}>{`${child.givenName} ${child.familyName}`}</TextLink>
                    {`, ${child.admissionNumber}${child.relationship ? `, ${child.relationship.toLowerCase()}` : ""}`}
                    {child.status !== "active" && <span className="block text-muted-foreground">{placeOf(child.status, null)}</span>}
                    {!child.canCollect && <span className="block font-semibold text-owed">May not collect the child</span>}
                  </li>
                ))}
              </ul>
            )}
      </section>

      <ParentContact parent={parent.data} />
      <ParentAccount parent={parent.data} />
    </>
  );
}
