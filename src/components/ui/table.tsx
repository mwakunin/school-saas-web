import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/utils";

const cellVariants = cva("px-1.5 sm:px-3", {
  variants: {
    /** Numbers line up on the right. */
    figure: { true: "text-right", false: "text-left" },
    /** A column that waits for a wider screen. */
    from: { sm: "hidden sm:table-cell", md: "hidden md:table-cell" },
  },
  defaultVariants: { figure: false },
});
type Cell = VariantProps<typeof cellVariants>;

export function Table({ caption, className, children, ...rest }: ComponentProps<"table"> & {
  /** What the table holds, for somebody who cannot see it. */
  caption: string;
}) {
  return (
    <table data-slot="table" className={cn("w-full border-collapse", className)} {...rest}>
      <caption className="sr-only">{caption}</caption>
      {children}
    </table>
  );
}

/** The headings. Each child is a `Th`. */
export function TableHead({ children }: { children: ReactNode }) {
  return <thead><tr>{children}</tr></thead>;
}

export function Th({ figure, from, className, ...rest }: ComponentProps<"th"> & Cell) {
  return <th scope="col" className={cn(cellVariants({ figure, from }), "border-b-2 border-foreground py-2 align-bottom font-semibold", className)} {...rest} />;
}

export function Tr({ className, ...rest }: ComponentProps<"tr">) {
  return <tr className={cn("hover:bg-muted", className)} {...rest} />;
}

export function Td({ figure, from, className, ...rest }: ComponentProps<"td"> & Cell) {
  return <td className={cn(cellVariants({ figure, from }), "border-b border-border py-2.5 align-baseline", figure && "whitespace-nowrap", className)} {...rest} />;
}

/** What a row is about. */
export function RowName({ className, ...rest }: ComponentProps<"th">) {
  return <th scope="row" className={cn(cellVariants(), "border-b border-border py-2.5 align-baseline font-normal", className)} {...rest} />;
}
