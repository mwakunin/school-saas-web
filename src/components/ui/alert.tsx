import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

const alertVariants = cva("border-l-4 px-4 py-3", {
  variants: {
    variant: {
      plain: "border-primary bg-muted",
      problem: "border-owed bg-owed-wash",
      done: "border-settled bg-settled-wash",
    },
  },
  defaultVariants: { variant: "plain" },
});

/** Give it a `role` when it appears by itself: `alert` for a problem, `status` for anything else. */
export function Alert({ variant, className, ...rest }: ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return <div data-slot="alert" className={cn(alertVariants({ variant }), className)} {...rest} />;
}
