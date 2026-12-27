"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { onDay } from "@/lib/dates";
import { type Invitation, ROLE_HINTS, ROLES, type StaffRole } from "@/lib/staff";

import { TextField } from "../field";
import { FormCard } from "../form-card";
import { Problem, Stale, Waiting } from "../page-states";
import { LinkButton } from "../text-link";
import { Alert } from "../ui/alert";
import { Button } from "../ui/button";

interface Typed {
  name: string;
  email: string;
  role: StaffRole;
}

/** Where a school's invitations are read and sent: by the school itself, or by the operator for a school that has nobody yet. */
export interface InvitationsAt {
  key: readonly string[];
  list: () => Promise<Invitation[]>;
  invite: (typed: Typed) => Promise<unknown>;
  resend: (id: string) => Promise<unknown>;
  withdraw: (id: string) => Promise<unknown>;
}

const ALL = Object.keys(ROLE_HINTS) as StaffRole[];

export function Invitations({ at, roles = ALL }: { at: InvitationsAt; roles?: StaffRole[] }) {
  const client = useQueryClient();
  const [inviting, setInviting] = useState(false);
  const list = useQuery({
    queryKey: at.key,
    queryFn: at.list,
    // An email leaves after the answer, so what became of it is asked for until it is known.
    refetchInterval: ({ state }) => state.data?.some(one => one.emailStatus === "queued") && 5_000,
  });
  const onSettled = () => client.invalidateQueries({ queryKey: at.key });
  const invite = useMutation({ mutationFn: at.invite, onSuccess: () => setInviting(false), onSettled });
  const resend = useMutation({ mutationFn: ({ id }: Invitation) => at.resend(id), onSettled });
  const withdraw = useMutation({ mutationFn: ({ id }: Invitation) => at.withdraw(id), onSettled });
  const busy = resend.isPending || withdraw.isPending;
  const failed = list.data?.some(one => one.id === resend.variables?.id && one.emailStatus === "failed");

  return (
    <section aria-labelledby="invitations" className="space-y-3">
      <h2 id="invitations">Invitations</h2>
      <Stale query={list} />
      {!list.data
        ? <Waiting query={list} />
        : list.data.length === 0
          ? <p>No invitations are waiting for an answer.</p>
          : (
              <ul className="max-w-3xl divide-y divide-border border-y border-border">
                {list.data.map(one => (
                  <li key={one.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3">
                    <span className="min-w-0">
                      <span className="font-semibold">{one.name}</span>
                      {`, ${ROLES[one.role].toLowerCase()}`}
                      <span className="block break-words text-muted-foreground">{one.email}</span>
                      <Where invitation={one} />
                    </span>
                    <span className="flex gap-5">
                      <LinkButton
                        disabled={busy}
                        onClick={() => {
                          withdraw.reset();
                          resend.mutate(one);
                        }}
                      >
                        Send again
                        <span className="sr-only">{` to ${one.name}`}</span>
                      </LinkButton>
                      <LinkButton
                        disabled={busy}
                        className="text-owed hover:text-owed"
                        onClick={() => {
                          resend.reset();
                          withdraw.mutate(one);
                        }}
                      >
                        Withdraw
                        <span className="sr-only">{` the invitation to ${one.name}`}</span>
                      </LinkButton>
                    </span>
                  </li>
                ))}
              </ul>
            )}
      <Problem error={resend.error ?? withdraw.error} />
      {resend.isSuccess && !busy && !failed && <Alert variant="done" role="status">{`The invitation to ${resend.variables.name} is on its way again.`}</Alert>}
      {inviting
        ? (
            <InviteForm
              roles={roles}
              pending={invite.isPending}
              error={invite.error}
              onSubmit={typed => invite.mutate(typed)}
              onCancel={() => setInviting(false)}
            />
          )
        : (
            <Button
              onClick={() => {
                invite.reset();
                setInviting(true);
              }}
            >
              Invite somebody
            </Button>
          )}
    </section>
  );
}

function Where({ invitation: { status, emailStatus, expiresAt } }: { invitation: Invitation }) {
  if (status === "expired")
    return <span className="block text-owed">{`Ran out on ${onDay(expiresAt)}. Send it again to renew it.`}</span>;
  if (emailStatus === "failed")
    return <span className="block text-owed">The email could not be delivered. Check the address.</span>;
  return <span className="block">{`${emailStatus === "sent" ? "Sent" : "On its way"}. The link works until ${onDay(expiresAt)}.`}</span>;
}

function InviteForm({ roles, pending, error, onSubmit, onCancel }: {
  roles: StaffRole[];
  pending: boolean;
  error: unknown;
  onSubmit: (typed: Typed) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<StaffRole>(roles.includes("teacher") ? "teacher" : roles[0]!);
  const nameProblem = name.trim().length < 2 ? "Type their name." : null;
  const emailProblem = /^\S+@\S+\.\S+$/.test(email.trim()) ? null : "Type their email address, such as mary@example.com.";

  return (
    <FormCard
      title="Invite somebody"
      action="Send the invitation"
      doing="Sending…"
      pending={pending}
      ready={!nameProblem && !emailProblem}
      error={error}
      unsure="Look at the list above first. If they are in it, it says there whether the email went."
      onSubmit={() => onSubmit({ name: name.trim(), email: email.trim(), role })}
      onCancel={onCancel}
    >
      {tried => (
        <>
          <p>They get an email with a link that works for a week, and choose their own password.</p>
          <TextField label="Name" autoComplete="off" maxLength={100} value={name} onChange={e => setName(e.target.value)} problem={tried && nameProblem} />
          <TextField label="Email" type="email" inputMode="email" autoComplete="off" maxLength={254} value={email} onChange={e => setEmail(e.target.value)} problem={tried && emailProblem} />
          {roles.length > 1 && (
            <fieldset>
              <legend className="mb-1 font-semibold">What they do here</legend>
              {roles.map(one => (
                <label key={one} className="flex min-h-11 items-start gap-3 py-1.5">
                  <input type="radio" name="role" checked={role === one} onChange={() => setRole(one)} className="mt-1 size-5 shrink-0 accent-primary" />
                  <span>
                    {ROLES[one]}
                    <span className="block text-base text-muted-foreground">{ROLE_HINTS[one]}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          )}
        </>
      )}
    </FormCard>
  );
}
