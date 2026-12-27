"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, Suspense, useState } from "react";

import { DoorPage } from "@/components/door-page";
import { TextField } from "@/components/field";
import { Problem } from "@/components/page-states";
import { LinkButton, TextLink } from "@/components/text-link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Refusal } from "@/lib/api/answer";
import { signInWithCode, textCode } from "@/lib/api/auth";
import { nextPage } from "@/lib/next-page";
import { kenyanMobile, phone } from "@/lib/phone";

export default function PhoneSignInPage() {
  return (
    <DoorPage title="Sign in with your phone number">
      <Suspense>
        <PhoneSignIn />
        <ByEmail />
      </Suspense>
    </DoorPage>
  );
}

function ByEmail() {
  const next = nextPage(useSearchParams().get("next"));
  return (
    <p>
      {"Do you work at the school? "}
      <TextLink href={next === "/" ? "/sign-in" : `/sign-in?next=${encodeURIComponent(next)}`}>Sign in with your email</TextLink>
    </p>
  );
}

const SAID: Record<string, string> = {
  INVALID_OTP: "That is not the code we texted. Check it and try again.",
  OTP_NOT_FOUND: "That code no longer works. Ask for a new one.",
  OTP_EXPIRED: "That code is too old. Ask for a new one.",
  TOO_MANY_ATTEMPTS: "That was wrong too many times, so the code no longer works. Ask for a new one.",
};

/** Better Auth's own words are for whoever writes the app. */
const inOurWords = (error: unknown) => {
  if (!(error instanceof Refusal))
    return error;
  if (error.status === 404)
    return new Refusal("This school cannot text you a code yet. Ask the office to help you sign in.", error.status);
  return new Refusal((error.code && SAID[error.code]) ?? error.message, error.status, error.code);
};

function PhoneSignIn() {
  const router = useRouter();
  const client = useQueryClient();
  const next = nextPage(useSearchParams().get("next"));
  const [number, setNumber] = useState("");
  const [checked, setChecked] = useState(false);
  const [sent, setSent] = useState<{ to: string; again: boolean } | null>(null);
  const [code, setCode] = useState("");

  const text = useMutation({
    mutationFn: textCode,
    onMutate: () => enter.reset(),
    // The number it went to. The box may say another by now.
    onSuccess: (_, to) => {
      setSent({ to, again: sent !== null });
      setCode("");
    },
  });
  const enter = useMutation({
    mutationFn: () => signInWithCode(sent!.to, code.replace(/\s/g, "")),
    onSuccess: () => {
      client.clear();
      router.replace(next);
    },
  });

  const problem = !kenyanMobile(number) && "Type a Kenyan mobile number, such as 0712 345 678.";

  if (!sent) {
    const submit = (event: FormEvent) => {
      event.preventDefault();
      setChecked(true);
      if (!problem && !text.isPending)
        text.mutate(number.trim());
    };
    return (
      <form onSubmit={submit} noValidate className="space-y-4">
        <TextField
          label="Your phone number"
          hint="The one the school has for you. We text a code to it."
          type="tel"
          autoComplete="tel"
          value={number}
          onChange={event => setNumber(event.target.value)}
          problem={checked && problem}
        />
        <Problem error={inOurWords(text.error)} />
        <Button type="submit" className="w-full" busy={text.isPending && "Sending…"}>Text me a code</Button>
      </form>
    );
  }

  const busy = text.isPending || enter.isPending || enter.isSuccess;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!busy)
      enter.mutate();
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Alert variant="done" role="status">{`We have texted a ${sent.again ? "new code" : "code"} to ${phone(`+254${sent.to.replace(/\D/g, "").slice(-9)}`)}. It works for 5 minutes.`}</Alert>
      <TextField
        label="The code in the text"
        inputMode="numeric"
        autoComplete="one-time-code"
        required
        autoFocus
        value={code}
        onChange={event => setCode(event.target.value)}
      />
      <Problem error={inOurWords(enter.error ?? text.error)} />
      <Button type="submit" className="w-full" disabled={busy} busy={(enter.isPending || enter.isSuccess) && "Signing in…"}>Sign in</Button>
      <p className="flex flex-wrap gap-x-6 gap-y-3">
        <LinkButton onClick={() => text.mutate(sent.to)} disabled={busy}>{text.isPending ? "Sending…" : "Text me a new code"}</LinkButton>
        <LinkButton
          disabled={busy}
          onClick={() => {
            setSent(null);
            text.reset();
          }}
        >Use another number</LinkButton>
      </p>
    </form>
  );
}
