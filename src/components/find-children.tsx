"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { findMyChildren } from "@/lib/portal";

import { Problem } from "./page-states";
import { Alert } from "./ui/alert";
import { Button } from "./ui/button";

/** For a parent the school has not connected to their children yet. */
export function FindChildren() {
  const client = useQueryClient();
  const look = useMutation({
    mutationFn: findMyChildren,
    // Whoever this is has just become a parent here, which changes what every page may show.
    onSuccess: why => why === null ? client.invalidateQueries() : undefined,
  });
  return (
    <div className="space-y-4">
      <p>Are you a parent? If the school has your phone number or email address, we can find your children with it.</p>
      {look.data && <Alert role="status">{look.data}</Alert>}
      <Problem error={look.error} />
      <Button onClick={() => look.mutate()} busy={look.isPending && "Looking…"}>Find my children</Button>
    </div>
  );
}
