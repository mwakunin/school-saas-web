"use client";

import { useParams, usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect } from "react";

import { PupilTabs } from "@/components/pupil/pupil-tabs";
import { useIsOffice } from "@/lib/me";

export default function OnePupil({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const record = `/pupils/${id}/record`;
  const path = usePathname();
  const office = useIsOffice();
  // The account is the office's. A teacher who was sent its address means the child.
  const elsewhere = path === `/pupils/${id}` && !office;

  useEffect(() => {
    if (elsewhere)
      router.replace(record);
  }, [elsewhere, record, router]);

  if (elsewhere)
    return null;
  return (
    <>
      <PupilTabs id={id} />
      {children}
    </>
  );
}
