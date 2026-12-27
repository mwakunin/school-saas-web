"use client";

import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { useMemo } from "react";

import { Facts } from "@/components/facts";
import { PageTitle, Stale } from "@/components/page-states";
import { SchoolStatus } from "@/components/platform/school-status";
import { Invitations, type InvitationsAt } from "@/components/staff/invitations";
import { PlainLink, TextLink } from "@/components/text-link";
import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { onDay } from "@/lib/dates";
import { phone } from "@/lib/phone";
import { addressOf, allSchools, hostOf } from "@/lib/platform";
import { STAFF } from "@/lib/staff";

const invitationsAt = (id: string): InvitationsAt => {
  const one = (invitationId: string) => ({ params: { path: { id, invitationId } } });
  return {
    key: [...STAFF, "invitations", id],
    list: () => answer(api.GET("/superadmin/schools/{id}/invitations", { params: { path: { id } } })),
    invite: body => answer(api.POST("/superadmin/schools/{id}/invitations", { params: { path: { id } }, body })),
    resend: invitationId => answer(api.POST("/superadmin/schools/{id}/invitations/{invitationId}/resend", one(invitationId))),
    withdraw: invitationId => answer(api.POST("/superadmin/schools/{id}/invitations/{invitationId}/revoke", one(invitationId))),
  };
};

export default function OneSchool() {
  const { id } = useParams<{ id: string }>();
  const schools = useQuery(allSchools);
  const at = useMemo(() => invitationsAt(id), [id]);
  const school = schools.data?.find(one => one.id === id);

  if (!school) {
    return (
      <>
        <PageTitle>School</PageTitle>
        <Stale query={schools} />
        <p>
          {"This school is not in the list. "}
          <TextLink href="/platform">See all the schools</TextLink>
        </p>
      </>
    );
  }
  return (
    <>
      <Stale query={schools} />
      <PageTitle>{school.name}</PageTitle>
      <SchoolStatus school={school} />
      <Facts
        of={{
          "Signs in at": <PlainLink href={addressOf(school.subdomain)} className="break-all">{hostOf(school.subdomain)}</PlainLink>,
          "County": school.county,
          "Phone": school.phone && phone(school.phone),
          "Email": school.email,
          "M-Pesa number": school.mpesaShortcode,
          "Added on": onDay(school.createdAt),
        }}
      />
      <p className="max-w-prose">Invite the head here. They invite everybody else from inside the school.</p>
      <Invitations at={at} roles={["admin"]} />
    </>
  );
}
