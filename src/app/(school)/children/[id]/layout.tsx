"use client";

import { useQuery } from "@tanstack/react-query";
import { useParams, usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { PageTabs } from "@/components/page-tabs";
import { PageTitle, Stale, Waiting } from "@/components/page-states";
import { TextLink } from "@/components/text-link";
import { myChildren } from "@/lib/portal";

/** One child, for their parent: who it is, and the pages about them. */
export default function OneChild({ children: page }: { children: ReactNode }) {
  const { id } = useParams<{ id: string }>();
  const path = usePathname();
  const children = useQuery(myChildren);
  const child = children.data?.find(one => one.studentId === id);

  if (children.data === undefined || !child) {
    return (
      <>
        <PageTitle>My children</PageTitle>
        {children.data === undefined
          ? <Waiting query={children} />
          : (
              <p>
                {"This is not one of your children. "}
                <TextLink href="/children">See your children</TextLink>
              </p>
            )}
      </>
    );
  }
  const fees = `/children/${id}`;
  return (
    <>
      <Stale query={children} />
      <div className="space-y-1">
        {children.data!.length > 1 && <p><TextLink href="/children">All my children</TextLink></p>}
        <PageTitle tab={`${path === fees ? "Fees" : "Results"} of ${child.name}`}>{child.name}</PageTitle>
        <p>{`${child.className ?? "Not in a class now"}, admission number ${child.admissionNumber}`}</p>
      </div>
      <PageTabs label={child.name} tabs={[{ href: fees, label: "Fees" }, { href: `${fees}/results`, label: "Results" }]} />
      {page}
    </>
  );
}
