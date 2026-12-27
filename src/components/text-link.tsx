import Link from "next/link";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

const LINK = "font-semibold text-primary underline underline-offset-2 hover:text-primary-deep";

/** A page of this app. */
export function TextLink({ className, ...rest }: ComponentProps<typeof Link>) {
  return <Link {...rest} className={cn(LINK, className)} />;
}

/** Anything else with an address: a file, a phone number. */
export function PlainLink({ className, ...rest }: ComponentProps<"a">) {
  return <a {...rest} className={cn(LINK, className)} />;
}

/** Reads as a link, and does something here. */
export function LinkButton({ className, ...rest }: ComponentProps<"button">) {
  return <button type="button" {...rest} className={cn(LINK, "min-h-6 text-left disabled:opacity-60", className)} />;
}
