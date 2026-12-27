"use client";

import { useMutation } from "@tanstack/react-query";

import { NoAnswer, said } from "@/lib/api/answer";
import { signOut } from "@/lib/api/auth";

import { Button } from "./ui/button";

/** A whole new page rather than a change of route, so nothing this person saw stays in memory. */
export function SignOut({ onCover = false }: { onCover?: boolean }) {
  const leave = useMutation({
    mutationFn: async () => {
      await signOut();
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- the point is to load it afresh
      window.location.assign("/sign-in");
      // Still here after this, they were asked about something unsaved and chose to stay. So the button comes back.
      await new Promise(resolve => setTimeout(resolve, 5_000));
    },
  });

  return (
    <>
      <Button
        variant={onCover ? "cover" : "plain"}
        onClick={() => leave.mutate()}
        busy={leave.isPending && "Signing out…"}
      >
        Sign out
      </Button>
      {leave.error && (
        <p role="alert" className="font-semibold">
          {leave.error instanceof NoAnswer
            ? "There was no answer, so you may still be signed in. Press again before you leave this computer."
            : `You are still signed in. ${said(leave.error)}`}
        </p>
      )}
    </>
  );
}
