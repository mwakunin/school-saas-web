import { kes } from "@/lib/money";

/** Balances are said in words as well as in colour. */
export function Balance({ cents }: { cents: number }) {
  if (cents > 0)
    return <span className="font-semibold text-owed">{kes(cents)}</span>;
  if (cents < 0)
    return <span className="font-semibold text-settled">{`${kes(-cents)} in credit`}</span>;
  return <span className="text-muted-foreground">Nothing owed</span>;
}
