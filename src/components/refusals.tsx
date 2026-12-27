import { counted } from "@/lib/counted";
import type { Refused } from "@/lib/one-by-one";

import { TextLink } from "./text-link";
import { Alert } from "./ui/alert";

/** Who a job of many was refused for. Nothing where it was done for everybody. */
export function Refusals<T>({ of, undone, nameOf, hrefOf }: {
  of: Refused<T>[];
  /** What did not happen, as in "3 pupils were not moved": one, and many. */
  undone: [string, string];
  nameOf: (one: T) => string;
  hrefOf: (one: T) => string;
}) {
  return of.length > 0 && (
    <Alert variant="problem" role="alert">
      <p>{`${counted(of.length, ...undone)}:`}</p>
      <ul>
        {of.map(({ one, why }) => (
          <li key={hrefOf(one)}>
            <TextLink href={hrefOf(one)}>{nameOf(one)}</TextLink>
            {`: ${why}`}
          </li>
        ))}
      </ul>
    </Alert>
  );
}
