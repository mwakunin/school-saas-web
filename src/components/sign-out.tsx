"use client";

import { useMutation } from "@tanstack/react-query";

import { NoAnswer, said } from "@/lib/api/answer";
import { signOut } from "@/lib/api/auth";

import { Button } from "./ui/button";

/** A whole new page rather than a change of route, so nothing this person saw stays in memory. */
export function SignOut({ onCover = false, back }: {
  onCover?: boolean;
  /** Where the next person to sign in here goes, when it is not the front page. */
  back?: string;
}) {
  const leave = useMutation({
    mutationFn: signOut,
     
    onSuccess: () => window.location.assign(back ? `/sign-in?next=${encodeURIComponent(back)}` : "/sign-in"),
  });

  return (
    <>
      <Button
        variant={onCover ? "cover" : "plain"}
        onClick={() => leave.mutate()}
        busy={(leave.isPending || leave.isSuccess) && "Signing out…"}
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
