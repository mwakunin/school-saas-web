import { LinkButton } from "./text-link";

/** The id of what is said beside a box that was saved as something else meanwhile. */
export const crossedId = (field: string) => `${field}-crossed`;

/**
 * Somebody typed in a box, and what is saved in it has changed since they
 * began. They see both, and say which one stays.
 */
export function Crossed({ field, of, part, theirs, onTake, onKeep }: {
  /** The id of the box. */
  field: string;
  /** Whose box it is, for those who cannot see where this is. */
  of: string;
  /** Which of several boxes in a row. */
  part?: string;
  /** What is saved now. */
  theirs: string;
  onTake: () => void;
  onKeep: () => void;
}) {
  const choose = (which: () => void) => () => {
    which();
    // These buttons go, and the keyboard goes back to where the typing was.
    document.getElementById(field)?.focus();
  };
  return (
    <div className="space-y-1 text-left font-normal">
      <p id={crossedId(field)} className="font-semibold text-owed">
        {part && `${part}: `}
        {theirs ? `Changed to “${theirs}” since you began.` : "Emptied since you began."}
      </p>
      <p className="flex flex-wrap gap-x-5">
        <LinkButton onClick={choose(onTake)}>
          {theirs ? "Use that" : "Leave it empty"}
          <span className="sr-only">{` for ${of}`}</span>
        </LinkButton>
        <LinkButton onClick={choose(onKeep)}>
          Keep mine
          <span className="sr-only">{` for ${of}`}</span>
        </LinkButton>
      </p>
    </div>
  );
}
