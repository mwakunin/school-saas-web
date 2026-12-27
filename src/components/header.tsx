"use client";

import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import Form from "next/form";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import { useMe } from "@/lib/me";
import { phone } from "@/lib/phone";
import { placeAt, type Role, sectionsFor } from "@/lib/places";
import { queueSize } from "@/lib/queries";
import { cn } from "@/lib/utils";

import { SignOut } from "./sign-out";

const NOBODY: Role[] = [];

/** The cover of the receipt book: the school's name, its sections as tabs, and the pages of the open one under them. */
export function Header() {
  const me = useMe();
  const here = placeAt(usePathname());
  const roles = me.data?.roles ?? NOBODY;
  const sections = sectionsFor(roles);
  const open = sections.find(section => section.places.some(place => place.href === here?.href));
  const strip = useRef<HTMLElement>(null);

  // On a phone the strip is wider than the screen, and the open page may be off the end of it.
  useEffect(() => {
    const link = strip.current?.querySelector<HTMLElement>("[aria-current]");
    if (link)
      strip.current!.scrollLeft = link.offsetLeft - 12;
  }, [here, open]);

  return (
    <>
      <header className="bg-primary text-primary-foreground">
        <a href="#page" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:bg-background focus:px-4 focus:py-2 focus:text-foreground">
          Skip to the page
        </a>
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-5 pt-4">
          <p className="min-w-0 flex-1 basis-32 text-lg font-bold">{me.data?.school.name}</p>
          {roles.some(role => role !== "guardian") && <FindPupil />}
          <p className="flex items-center gap-3">
            <span className="hidden md:inline">{me.data && phone(me.data.name)}</span>
            <SignOut onCover />
          </p>
        </div>
        {sections.length > 1
          ? (
              <nav aria-label="Main" className="mx-auto mt-3 max-w-6xl overflow-x-auto px-3">
                <ul className="flex sm:gap-1">
                  {sections.map(section => (
                    <li key={section.name}>
                      <Link
                        href={section.places[0]!.href}
                        aria-current={section === open ? "true" : undefined}
                        className={cn(
                          "flex min-h-11 items-center gap-2 whitespace-nowrap rounded-t px-3 font-semibold focus-visible:-outline-offset-4 sm:px-4",
                          section === open ? "bg-background text-foreground" : "hover:bg-primary-deep focus-visible:outline-primary-foreground",
                        )}
                      >
                        {section.name}
                        {section !== open && section.places.some(place => place.href === "/mpesa") && <Unmatched />}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            )
          : <div className="h-4" />}
      </header>
      {open && open.places.length > 1 && (
        <nav ref={strip} aria-label={open.name} className="relative overflow-x-auto border-b border-border">
          <ul className="mx-auto flex max-w-6xl px-3">
            {open.places.map(place => (
              <li key={place.href}>
                <Link
                  href={place.href}
                  aria-current={place === here ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 items-center gap-2 whitespace-nowrap border-b-3 px-2 focus-visible:-outline-offset-4 sm:px-3",
                    place === here ? "border-primary font-semibold" : "border-transparent text-primary hover:border-border",
                  )}
                >
                  {place.label}
                  {place.href === "/mpesa" && <Unmatched />}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </>
  );
}

function FindPupil() {
  return (
    <Form action="/pupils" role="search" className="order-last flex w-full sm:order-none sm:w-auto">
      <label htmlFor="find" className="sr-only">Find a pupil by name or admission number</label>
      <input
        id="find"
        name="q"
        type="search"
        required
        minLength={2}
        autoComplete="off"
        placeholder="Find a pupil"
        className="min-h-11 w-full rounded-l bg-background px-3 text-foreground placeholder:text-muted-foreground focus-visible:outline-primary-foreground sm:w-56"
      />
      <button type="submit" className="flex min-h-11 min-w-11 items-center justify-center rounded-r bg-primary-deep focus-visible:outline-primary-foreground">
        <Search aria-hidden className="size-5" />
        <span className="sr-only">Search</span>
      </button>
    </Form>
  );
}

/** How many M-Pesa payments are waiting for a pupil. */
function Unmatched() {
  const count = useQuery(queueSize).data?.unmatchedCount;
  return count
    ? (
        <span className="rounded bg-slip px-1.5 text-base text-foreground">
          {count}
          <span className="sr-only"> waiting</span>
        </span>
      )
    : null;
}
