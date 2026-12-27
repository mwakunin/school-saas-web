import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type KeyboardEvent, useRef, useState } from "react";

import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { counted } from "@/lib/counted";
import { levelNamed } from "@/lib/levels";
import { useMe } from "@/lib/me";
import { oneByOne, type Refused } from "@/lib/one-by-one";
import { fullName } from "@/lib/register";
import {
  cardFile,
  cardsIn,
  changesTo,
  daysOpen,
  daysProblem,
  OPEN,
  openFor,
  openProblem,
  type Remark,
  remarkOf,
  type ReportCard,
  savedRemark,
  stillTyped,
  tidyRemark,
  useCardsChanged,
} from "@/lib/report-cards";
import type { SchoolClass, Term } from "@/lib/school";
import { useDraft } from "@/lib/use-draft";
import { cn } from "@/lib/utils";

import { FIELD, TextField } from "../field";
import { SaveProblem } from "../page-states";
import { Refusals } from "../refusals";
import { PlainLink, TextLink } from "../text-link";
import { Alert } from "../ui/alert";
import { Button } from "../ui/button";
import type { Row } from "./card-list";
import { Release } from "./release";

const LABELS: Record<Remark, string> = { days: "Days present", teacher: "Class teacher’s comment", head: "Head’s comment" };
const COLUMNS = "md:grid md:grid-cols-[minmax(0,14rem)_6rem_minmax(0,1fr)_minmax(0,1fr)] md:gap-x-4";

/** What people write on a class's cards before the parents have them. It is kept in this browser until it is saved. */
export function Remarks({ term, of, rows, head, held }: {
  term: Term;
  of: SchoolClass;
  rows: Row[];
  head: boolean;
  /** None of them can go to the parents for now. */
  held: boolean;
}) {
  const userId = useMe().data?.userId ?? "";
  const client = useQueryClient();
  const refresh = useCardsChanged();
  const [typed, change, kept] = useDraft(`cards:${userId}:${term.id}:${of.id}`);
  const [count, setCount] = useState(0);
  /** The cards that were ready when the head opened the form to give them out, by their ids. */
  const [offered, setOffered] = useState<ReadonlySet<string> | null>(null);
  const [refused, setRefused] = useState<Refused<Row>[]>([]);
  const sheet = useRef<HTMLElement>(null);
  const outdated = rows.filter(({ card }) => card.isOutdated);
  const ready = held ? [] : rows.filter(({ card }) => !card.isOutdated);

  const common = daysOpen(rows.map(({ card }) => card));
  const open = typed[OPEN] ?? common;
  const shown = (card: ReportCard, remark: Remark) => typed[remarkOf(card, remark)] ?? savedRemark(card, remark);
  const waiting = rows.flatMap(row => changesTo(row.card, typed, common) ?? []).length;
  const openWrong = openProblem(open, rows.some(({ card }) => shown(card, "days").trim()));
  const daysWrong = (card: ReportCard) => daysProblem(shown(card, "days"), openFor(card, typed, common));
  const wrong = rows.filter(({ card }) => daysWrong(card)).length + Number(Boolean(openWrong));

  const save = useMutation({
    mutationFn: (changed: Row[]) => oneByOne(
      changed,
      ({ card }) => answer(api.PATCH("/report-cards/{id}", { params: { path: { id: card.id } }, body: changesTo(card, typed, common)! })),
      (count, refused) => {
        setCount(count);
        setRefused(refused);
      },
    ),
    onSuccess: async () => {
      await refresh();
      const now = client.getQueryData(cardsIn(term.id, { streamId: of.id }).queryKey);
      // What reached the school is let go of. Anything typed since then stays.
      if (now)
        change(old => stillTyped(old, now));
    },
    onError: () => void refresh(),
  });

  const put = (box: string, text: string) => {
    // One save at a time: a second could arrive before the first, which would then undo it.
    if (!save.isPending)
      save.reset();
    change(old => ({ ...old, [box]: text }));
  };

  /** Down a column of days, as they are copied from a register. */
  const move = (event: KeyboardEvent<HTMLInputElement>, row: number) => {
    const step = event.key === "Enter" || event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    const box = step !== 0 && sheet.current?.querySelector<HTMLInputElement>(`[data-row="${row + step}"]`);
    if (box) {
      event.preventDefault();
      box.focus();
      box.select();
    }
  };

  const refusals = (
    <Refusals
      of={refused}
      undone={["report card is not done", "report cards are not done"]}
      nameOf={({ pupil }) => fullName(pupil)}
      hrefOf={({ pupil }) => `/pupils/${pupil.studentId}/results`}
    />
  );

  // Only those, however many are made ready meanwhile: nobody has said yes to the others.
  const offer = rows.filter(({ card }) => offered?.has(card.id));
  if (offer.length > 0) {
    return (
      <>
        {refusals}
        <Release
          rows={offer}
          outdated={outdated}
          changed={held || waiting > 0 || offer.some(({ card }) => card.isOutdated)}
          onRefused={setRefused}
          onClose={() => setOffered(null)}
        />
      </>
    );
  }

  return (
    <section ref={sheet} aria-label="To write on" className="space-y-4">
      <div className="space-y-1">
        <h2>Comments and attendance</h2>
        <p className="max-w-prose text-muted-foreground">
          {head ? "The class teacher can write here too." : "The head writes their own comment, and gives the cards to the parents."}
          {kept && " What you type is kept on this computer until you save it."}
        </p>
      </div>
      <TextField
        label="Days the school was open this term"
        className="max-w-24"
        inputMode="numeric"
        autoComplete="off"
        value={open}
        onChange={event => put(OPEN, event.target.value)}
        problem={openWrong}
      />

      <div>
        <div aria-hidden className={cn("hidden border-b-2 border-foreground py-2 font-semibold", COLUMNS)}>
          <span>Pupil</span>
          {Object.values(LABELS).map(label => <span key={label}>{label}</span>)}
        </div>
        <ul>
          {rows.map((row, at) => {
            const { card } = row;
            const name = fullName(row.pupil);
            const box = (remark: Remark) => ({
              "aria-label": `${LABELS[remark]}, ${name}`,
              "value": shown(card, remark),
              "className": cn(FIELD, tidyRemark(remark, shown(card, remark)) !== savedRemark(card, remark) && "bg-slip"),
            });
            const why = daysWrong(card);
            return (
              <li key={card.id} className={cn("space-y-3 border-b border-border py-3 md:space-y-0", COLUMNS)}>
                <div>
                  <TextLink href={`/pupils/${row.pupil.studentId}/results`}>{name}</TextLink>
                  <p className="text-base text-muted-foreground">{inShort(card)}</p>
                  {card.isOutdated && <p className="text-base font-semibold text-owed">Changed since it was made.</p>}
                  <PlainLink href={cardFile(card.id)} target="_blank" className="text-base">
                    See the card
                    <span className="sr-only">{` of ${name}`}</span>
                  </PlainLink>
                </div>
                <div>
                  <Above>{LABELS.days}</Above>
                  <input
                    {...box("days")}
                    data-row={at}
                    inputMode="numeric"
                    enterKeyHint="next"
                    autoComplete="off"
                    aria-invalid={why ? true : undefined}
                    aria-describedby={why ? `days-${card.id}` : undefined}
                    className={cn(box("days").className, "max-w-24 text-right")}
                    onChange={event => put(remarkOf(card, "days"), event.target.value)}
                    onKeyDown={event => move(event, at)}
                  />
                  {why && <p id={`days-${card.id}`} className="font-semibold text-owed">{`${why}.`}</p>}
                </div>
                <div>
                  <Above>{LABELS.teacher}</Above>
                  <textarea {...box("teacher")} rows={3} maxLength={2000} onChange={event => put(remarkOf(card, "teacher"), event.target.value)} />
                </div>
                <div>
                  {(head || card.headComment) && <Above>{LABELS.head}</Above>}
                  {head
                    ? <textarea {...box("head")} rows={3} maxLength={2000} onChange={event => put(remarkOf(card, "head"), event.target.value)} />
                    : <p>{card.headComment ?? <span className="text-muted-foreground max-md:hidden">None yet</span>}</p>}
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {refusals}
      {(waiting > 0 || (head && ready.length > 0) || !save.isIdle) && (
        <div className="sticky bottom-0 z-2 -mx-1 space-y-3 border-t-2 border-border bg-background px-1 py-3">
          {waiting > 0 && !kept && <Alert variant="problem" role="alert">This browser cannot keep what you type. Save it before you close this page.</Alert>}
          <SaveProblem error={save.error} unsure={kept ? "What you typed is kept on this computer, and saving it again does no harm." : "Saving it again does no harm. Do not close this page before it is saved."} />
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            {waiting > 0 || save.isPending
              ? (
                  <Button
                    busy={save.isPending && `Saving ${Math.min(count + 1, save.variables.length)} of ${save.variables.length}…`}
                    onClick={() => {
                      if (wrong > 0) {
                        sheet.current?.querySelector<HTMLElement>("[aria-invalid]")?.focus();
                        return;
                      }
                      setCount(0);
                      setRefused([]);
                      save.mutate(rows.filter(({ card }) => changesTo(card, typed, common)));
                    }}
                  >
                    {`Save ${counted(waiting, "report card", "report cards")}`}
                  </Button>
                )
              : head && ready.length > 0 && (
                <Button
                  variant="plain"
                  onClick={() => {
                    setRefused([]);
                    setOffered(new Set(ready.map(({ card }) => card.id)));
                  }}
                >
                  Let the parents see them
                </Button>
              )}
            <p role="status">
              {waiting > 0 && wrong > 0 ? "Something needs putting right first." : waiting === 0 && save.isSuccess ? "Saved." : ""}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}

/** What a column is, on a phone, where there are none. */
const Above = ({ children }: { children: string }) => <p aria-hidden className="font-semibold md:hidden">{children}</p>;

/** What a child did this term, to write a comment by. */
function inShort({ snapshot }: ReportCard): string {
  return snapshot.learningAreas
    .map(({ name, meanScore, overallLevel }) => `${name} ${[meanScore, levelNamed(overallLevel)?.letters].filter(part => part !== null && part !== undefined).join(" ")}`)
    .join(", ");
}
