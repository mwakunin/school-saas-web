import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

/** Where something has got to. The word says it, and the colour only helps to find it. */
const badgeVariants = cva("inline-flex w-fit items-center whitespace-nowrap rounded border px-2 text-base font-semibold", {
  variants: {
    variant: {
      /** Nothing to do. */
      plain: "border-border text-muted-foreground",
      /** Waiting for somebody here. */
      waiting: "border-slip-edge bg-slip text-foreground",
      done: "border-settled bg-settled-wash text-settled",
      problem: "border-owed bg-owed-wash text-owed",
    },
  },
  defaultVariants: { variant: "plain" },
});

export function Badge({ variant, className, ...rest }: ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...rest} />;
}
