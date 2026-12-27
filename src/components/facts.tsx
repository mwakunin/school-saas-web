import type { ReactNode } from "react";

/** What is on record about somebody or something, a name and a value at a time. What is empty is left out. */
export function Facts({ of }: { of: Record<string, ReactNode> }) {
  return (
    <dl className="grid max-w-2xl gap-x-6 gap-y-2 sm:grid-cols-[14rem_1fr]">
      {Object.entries(of).filter(([, value]) => value).map(([name, value]) => (
        <div key={name} className="sm:contents">
          <dt className="text-muted-foreground">{name}</dt>
          <dd className="min-w-0 break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
