import { counted } from "@/lib/counted";

import { Button } from "./ui/button";

/** Under a list that is too long for one page: which part this is, and the ones either side. */
export function Pages({ of, each, offset, loading, onGo }: {
  of: number;
  each: number;
  offset: number;
  /** The part asked for has not come, so the list cannot be said to be it. */
  loading: boolean;
  onGo: (offset: number) => void;
}) {
  if (of <= each && offset === 0)
    return null;
  /** Where the last page starts. A kept address can be past it, once the list is shorter. */
  const last = Math.max(0, Math.ceil(of / each) - 1) * each;
  const go = (next: number) => {
    onGo(next);
    window.scrollTo({ top: 0 });
  };
  return (
    <nav aria-label="Pages of the list" className="flex flex-wrap items-center gap-3">
      <Button variant="plain" disabled={offset === 0} onClick={() => go(Math.min(last, Math.max(0, offset - each)))}>Previous</Button>
      <Button variant="plain" disabled={offset + each >= of} onClick={() => go(offset + each)}>Next</Button>
      <p role="status">
        {!loading && (offset > last
          ? `The list ends before this page: it has ${counted(of, "", "").trim()} now.`
          : `${offset + 1} to ${Math.min(offset + each, of)} of ${counted(of, "", "").trim()}`)}
      </p>
    </nav>
  );
}
