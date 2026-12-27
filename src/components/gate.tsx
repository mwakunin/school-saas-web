"use client";

import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect } from "react";

import { Refusal } from "@/lib/api/answer";
import { useMe } from "@/lib/me";
import { homeOf, mayOpen, placeAt } from "@/lib/places";

import { DoorPage } from "./door-page";
import { FindChildren } from "./find-children";
import { PageTitle, Waiting } from "./page-states";
import { SignOut } from "./sign-out";
import { TextLink } from "./text-link";

/**
 * Lets in whoever is signed in and has a role here. It decides only what to
 * draw: the API refuses whatever a role does not include, whether or not this
 * ran.
 */
export function Gate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const me = useMe();

  const status = me.error instanceof Refusal ? me.error.status : null;
  const signedOut = status === 401;

  useEffect(() => {
    if (signedOut)
      router.replace(`/sign-in?next=${encodeURIComponent(path + window.location.search)}`);
  }, [signedOut, path, router]);

  useEffect(() => {
    // The Back button can bring a page back from the browser's memory as it
    // was, after its owner signed out of a shared computer.
    const comeBack = (event: PageTransitionEvent) => {
      if (event.persisted)
        window.location.reload();
    };
    window.addEventListener("pageshow", comeBack);
    return () => window.removeEventListener("pageshow", comeBack);
  }, []);

  if (signedOut)
    return null;

  if (status === 404) {
    return (
      <DoorPage title="You have no access here yet">
        <FindChildren />
        <p>
          If you work at this school, ask the head to add you. If there is no school at this address, check it against
          the one your school gave you.
        </p>
        <SignOut />
      </DoorPage>
    );
  }

  if (status !== null || !me.data) {
    return (
      <DoorPage title="School office">
        <Waiting query={me} />
      </DoorPage>
    );
  }

  return children;
}

/** Inside the gate: draws a page for the roles it belongs to, and takes everybody else to where they start. */
export function Role({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const roles = useMe().data?.roles ?? [];
  const place = placeAt(path);
  const home = homeOf(roles);
  const allowed = !place || mayOpen(place, roles);
  // The front page is the office's. Somebody else opening the address means to start.
  const elsewhere = !allowed && path === "/" ? home : undefined;

  useEffect(() => {
    if (elsewhere)
      router.replace(elsewhere);
  }, [elsewhere, router]);

  if (allowed)
    return children;
  if (elsewhere)
    return null;
  return (
    <>
      <PageTitle>Not one of your pages</PageTitle>
      <p>Your role at this school does not include this. If it should, ask the head to give you the role.</p>
      {home && <p><TextLink href={home}>Go to your first page</TextLink></p>}
    </>
  );
}
