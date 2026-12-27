import { NoAnswer } from "@/lib/api/answer";
import { counted } from "@/lib/counted";
import { kes } from "@/lib/money";
import { phone } from "@/lib/phone";
import { dearCharacters, type Reason, type TextsResult } from "@/lib/reminders";

import { Problem } from "../page-states";
import { Alert } from "../ui/alert";
import { Button } from "../ui/button";

/** What a batch of texts would be, with the button that sends it. */
export function Preview({ result, reasons, onSend, send }: {
  result: TextsResult;
  /** Why some families get none, in this batch's words. */
  reasons: Reason[];
  onSend: () => void;
  send: { isPending: boolean; error: unknown; inDoubt: boolean };
}) {
  const texts = counted(result.recipients, "text", "texts");

  return (
    <section aria-label="What would be sent" className="max-w-xl space-y-4 border-2 border-primary p-5">
      <div role="status">
        <h2>{result.recipients === 0 ? "Nobody would get this" : `${texts}, about ${kes(result.estimatedCostCents)}`}</h2>
      </div>

      {result.sample.map(text => (
        <figure key={text.to + text.body} className="border-l-4 border-border pl-4">
          <figcaption className="text-base text-muted-foreground">{`To ${phone(text.to)}`}</figcaption>
          <p>{text.body}</p>
        </figure>
      ))}

      <SkippedList skipped={result.skipped} reasons={reasons} />

      {send.inDoubt && (
        <Alert variant="problem" role="alert">
          There was no answer, so these may or may not be on their way. Send it again: nobody will get it twice.
        </Alert>
      )}
      {!(send.error instanceof NoAnswer) && <Problem error={send.error} />}

      {result.recipients > 0 && (
        <Button onClick={onSend} busy={send.isPending && "Sending…"}>
          {send.inDoubt ? "Send it again" : `Send ${texts}`}
        </Button>
      )}
    </section>
  );
}

function SkippedList({ skipped, reasons }: { skipped: TextsResult["skipped"]; reasons: Reason[] }) {
  return reasons.map(({ reason, said, fixable }) => {
    const numbers = skipped.filter(s => s.reason === reason).map(s => s.admissionNumber);
    if (numbers.length === 0)
      return null;
    const line = counted(numbers.length, `pupil ${said[0]}`, `pupils ${said[1]}`);
    return fixable
      ? (
          <details key={reason}>
            <summary className="min-h-6 font-semibold text-owed">{line}</summary>
            <p>{numbers.join(", ")}</p>
          </details>
        )
      : <p key={reason} className="text-muted-foreground">{line}</p>;
  });
}

/** Under the words of a text, when something in them would make it cost more. */
export function Dear({ words }: { words: string }) {
  const dear = dearCharacters(words);
  return dear.length > 0 && (
    <Alert>
      {`Each text costs up to three times as much with ${dear.join(" ")} in it. Type plain quotes, dashes and letters instead.`}
    </Alert>
  );
}
