import { useQuery } from "@tanstack/react-query";

import { schoolShape, type Term, termNow } from "@/lib/school";
import { useKept } from "@/lib/use-kept";

import { Choice } from "./field";

/** The term a page is about: the one in its address, or the school's current one. */
export function useTerm() {
  const shape = useQuery(schoolShape);
  const [chosen, choose] = useKept("term");
  const terms = shape.data?.terms ?? [];
  return { shape, terms, term: terms.find(term => term.id === chosen) ?? termNow(terms), choose };
}

export function TermChoice({ terms, term, choose, disabled }: { terms: Term[]; term: Term; choose: (id: string) => void; disabled?: boolean }) {
  return (
    <Choice label="Term" className="max-w-60" value={term.id} disabled={disabled} onChange={event => choose(event.target.value)}>
      {terms.map(one => <option key={one.id} value={one.id}>{one.isCurrent ? `${one.name} (now)` : one.name}</option>)}
    </Choice>
  );
}

/** For a page that is about a term, at a school that has none yet. */
export function NoTerms() {
  return <p>The school has no terms yet. The head adds them under School, on the page Terms and classes.</p>;
}
