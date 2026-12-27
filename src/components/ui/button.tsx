import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

/**
 * Every one is at least 44 px tall: these screens are used on phones too.
 *
 * - `main`: what the page is for. One to a form.
 * - `plain`: another choice.
 * - `undo`: takes something back.
 * - `cover`: on the blue of the header.
 */
const buttonVariants = cva(
  "inline-flex min-h-11 items-center justify-center gap-2 rounded px-4 py-2 text-center font-semibold disabled:cursor-not-allowed disabled:opacity-60",
  {
    variants: {
      variant: {
        main: "bg-primary text-primary-foreground hover:bg-primary-deep",
        plain: "border border-primary bg-background text-primary hover:bg-muted",
        undo: "border border-owed bg-background text-owed hover:bg-owed-wash",
        cover: "border border-primary-foreground bg-primary text-primary-foreground hover:bg-primary-deep focus-visible:outline-primary-foreground",
      },
    },
    defaultVariants: { variant: "main" },
  },
);

/** `asChild` gives the look to the link inside, for something that goes to a page. */
export function Button({ variant, asChild, busy, disabled, className, children, ...rest }: ComponentProps<"button"> & VariantProps<typeof buttonVariants> & {
  asChild?: boolean;
  /** What it is doing now, in place of its label. */
  busy?: string | false;
}) {
  const look = { "data-slot": "button", "className": cn(buttonVariants({ variant }), className) };
  return asChild
    ? <Slot.Root {...look} {...rest}>{children}</Slot.Root>
    : <button type="button" {...look} {...rest} disabled={disabled || Boolean(busy)}>{busy || children}</button>;
}
