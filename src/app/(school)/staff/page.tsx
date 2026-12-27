"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { FormCard } from "@/components/form-card";
import { PageTitle, Problem, Stale, Waiting } from "@/components/page-states";
import { Invitations, type InvitationsAt } from "@/components/staff/invitations";
import { LinkButton } from "@/components/text-link";
import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { type Member, members, ROLES, STAFF } from "@/lib/staff";

const HERE: InvitationsAt = {
  key: [...STAFF, "invitations"],
  list: () => answer(api.GET("/invitations")),
  invite: body => answer(api.POST("/invitations", { body })),
  resend: id => answer(api.POST("/invitations/{id}/resend", { params: { path: { id } } })),
  withdraw: id => answer(api.POST("/invitations/{id}/revoke", { params: { path: { id } } })),
};

const named = (member: Member) => member.name ?? member.email ?? "No name";

export default function Staff() {
  const client = useQueryClient();
  const staff = useQuery(members);
  const [closing, setClosing] = useState<string | null>(null);
  const change = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      answer(api.PATCH("/memberships/{id}", { params: { path: { id } }, body: { isActive } })),
    onSuccess: () => setClosing(null),
    onSettled: () => client.invalidateQueries({ queryKey: STAFF }),
  });
  const show = (id: string | null) => {
    change.reset();
    setClosing(id);
  };

  if (!staff.data) {
    return (
      <>
        <PageTitle>Staff</PageTitle>
        <Waiting query={staff} />
      </>
    );
  }

  const here = staff.data.filter(member => member.isActive);
  const gone = staff.data.filter(member => !member.isActive);

  return (
    <>
      <Stale query={staff} />
      <div className="space-y-1">
        <PageTitle>Staff</PageTitle>
        <p className="max-w-prose text-muted-foreground">Everybody who can open the school’s pages. Parents are on their children’s records.</p>
      </div>

      <ul aria-label="Staff" className="max-w-3xl divide-y divide-border border-y border-border">
        {here.map(member => (
          <li key={member.id} className="py-3">
            {closing === member.id
              ? (
                  <FormCard
                    title={`Switch off ${named(member)}?`}
                    action="Switch off"
                    doing="Switching off…"
                    undo
                    pending={change.isPending}
                    error={change.error}
                    onSubmit={() => change.mutate({ id: member.id, isActive: false })}
                    onCancel={() => show(null)}
                  >
                    <p>{`From now on they cannot open the school as ${ROLES[member.role].toLowerCase()}. Everything they recorded stays, under their name.`}</p>
                  </FormCard>
                )
              : (
                  <Person member={member}>
                    <LinkButton disabled={change.isPending} onClick={() => show(member.id)}>
                      Switch off
                      <span className="sr-only">{` ${named(member)}, ${ROLES[member.role].toLowerCase()}`}</span>
                    </LinkButton>
                  </Person>
                )}
          </li>
        ))}
      </ul>

      <Invitations at={HERE} />

      {gone.length > 0 && (
        <section aria-labelledby="gone" className="space-y-3">
          <h2 id="gone">Switched off</h2>
          <ul className="max-w-3xl divide-y divide-border border-y border-border">
            {gone.map(member => (
              <li key={member.id} className="py-3">
                <Person member={member}>
                  <LinkButton
                    disabled={change.isPending}
                    onClick={() => {
                      setClosing(null);
                      change.mutate({ id: member.id, isActive: true });
                    }}
                  >
                    Give back
                    <span className="sr-only">{` ${named(member)}’s access as ${ROLES[member.role].toLowerCase()}`}</span>
                  </LinkButton>
                </Person>
              </li>
            ))}
          </ul>
          <Problem error={closing ? null : change.error} />
        </section>
      )}
    </>
  );
}

function Person({ member, children }: { member: Member; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-x-6">
      <span className="min-w-0 flex-1">
        <span className="font-semibold">{named(member)}</span>
        {`, ${ROLES[member.role].toLowerCase()}`}
        {member.name && member.email && <span className="block break-words text-muted-foreground">{member.email}</span>}
      </span>
      <span className="shrink-0">{children}</span>
    </div>
  );
}
