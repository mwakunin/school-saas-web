import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type ClipboardEvent, type KeyboardEvent, useRef, useState } from "react";

import { counted } from "@/lib/counted";
import { onDay } from "@/lib/dates";
import { LEVELS } from "@/lib/levels";
import {
  assessmentOf,
  boxOf,
  type Marked,
  type OnRoll,
  type Part,
  place,
  readBox,
  readCells,
  savedBoxes,
  saveScores,
  tidied,
  toScores,
  unsaved,
  useMarksChanged,
} from "@/lib/marks";
import { useMe } from "@/lib/me";
import { fullName } from "@/lib/register";
import { useDraft } from "@/lib/use-draft";
import { cn } from "@/lib/utils";

import { FIELD } from "../field";
import { SaveProblem } from "../page-states";
import { LinkButton } from "../text-link";
import { Alert } from "../ui/alert";
import { Button } from "../ui/button";
import { RowName, Table, TableHead, Td, Th, Tr } from "../ui/table";
import { Finish } from "./finish";

/** What a paste did, with what was there before in case it was the wrong column. */
interface Note {
  text: string;
  warnings: string[];
  before: Record<string, string>;
}

const BOX = "data-at";
const at = (row: number, column: number) => `${row},${column}`;

/**
 * A class down the side, and a box for each mark: one column out of a total,
 * or one for each sub-strand. It moves with the arrows and Enter as a
 * spreadsheet does, and takes a column pasted from one.
 */
export function MarkSheet({ marked, roll, parts, className }: {
  marked: Marked;
  roll: OnRoll[];
  /** The sub-strands, where levels are given. Null for one mark. */
  parts: Part[] | null;
  className: string;
}) {
  const max = marked.maxScore;
  const open = !marked.publishedAt;
  const userId = useMe().data?.userId ?? "";
  const client = useQueryClient();
  const changed = useMarksChanged();
  const [typed, change] = useDraft(`marks:${userId}:${marked.id}`);
  const [here, setHere] = useState<string | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const [finishing, setFinishing] = useState(false);
  const sheet = useRef<HTMLDivElement>(null);

  const columns: (Part | null)[] = parts ?? [null];
  const saved = savedBoxes(marked);
  const shown = (box: string) => typed[box] ?? saved[box] ?? "";
  const waiting = unsaved(typed, saved, max);
  const wrong = waiting.filter(([, text]) => readBox(text, max).is === "wrong");

  const save = useMutation({
    mutationFn: (boxes: [string, string][]) => saveScores(marked.id, toScores(boxes, marked)),
    onSuccess: async () => {
      await changed();
      const now = client.getQueryData(assessmentOf(marked.id).queryKey);
      // What reached the school is let go of. Anything typed since then stays.
      if (now)
        change(old => Object.fromEntries(unsaved(old, savedBoxes(now), max)));
    },
    onError: () => void changed(),
  });

  const put = (boxes: Record<string, string>) => {
    save.reset();
    change(old => ({ ...old, ...boxes }));
  };

  const goTo = (row: number, column: number) => {
    const box = sheet.current?.querySelector<HTMLInputElement>(`[${BOX}="${at(row, column)}"]`);
    box?.focus();
    return Boolean(box);
  };

  const move = (event: KeyboardEvent<HTMLInputElement>, row: number, column: number) => {
    const { selectionStart, selectionEnd, value } = event.currentTarget;
    const { key } = event;
    const moved = key === "Enter" || key === "ArrowDown"
      ? goTo(row + 1, column)
      : key === "ArrowUp"
        ? goTo(row - 1, column)
        // Sideways only from the end of what is typed, so a figure can still be corrected.
        : key === "ArrowLeft" && selectionStart === 0
          ? goTo(row, column - 1)
          : key === "ArrowRight" && selectionEnd === value.length && goTo(row, column + 1);
    if (moved)
      event.preventDefault();
  };

  const paste = (event: ClipboardEvent<HTMLInputElement>, row: number, column: number) => {
    const cells = readCells(event.clipboardData.getData("text/plain"));
    if (!cells)
      return;
    event.preventDefault();
    const pasted = place(cells, roll, columns.map(part => part?.id ?? null), { row, column });
    setNote({
      text: pasted.byNumber
        ? `Marks for ${counted(pasted.pupils, "pupil", "pupils")} put in by admission number.`
        : `Marks for ${counted(pasted.pupils, "pupil", "pupils")} put in, from ${fullName(roll[row]!)} down. Check that your sheet has the class in this order.`,
      warnings: [
        pasted.strangers.length > 0 && `Not in ${className}: ${pasted.strangers.join(", ")}.`,
        pasted.over > 0 && `The sheet had ${counted(pasted.over, "more row", "more rows")} than there are pupils here. Those were left out.`,
      ].filter(line => line !== false),
      before: typed,
    });
    put(pasted.boxes);
  };

  const read = (pupil: OnRoll) => readBox(shown(boxOf(pupil.enrollmentId, null)), max);
  const without = max === null ? [] : roll.filter(pupil => read(pupil).is === "empty");

  return (
    <div className="space-y-4">
      {open && waiting.length > 0 && !save.isPending && here === null && !note && (
        <p className="text-muted-foreground">Yellow boxes are not saved yet. They are kept on this computer until they are.</p>
      )}
      {!open && waiting.length > 0 && (
        <Alert variant="problem">
          {`${counted(waiting.length, "box", "boxes")} you filled in on this computer had not been saved when marking was finished. To save them, open it again.`}
        </Alert>
      )}
      {open && note && (
        <Alert role="status">
          <p>{note.text}</p>
          {note.warnings.map(line => <p key={line} className="font-semibold text-owed">{line}</p>)}
          <LinkButton
            onClick={() => {
              change(() => note.before);
              setNote(null);
            }}
          >
            Take them out again
          </LinkButton>
        </Alert>
      )}

      {parts && <Key parts={parts} />}
      {open && (
        <p className="hidden max-w-prose text-muted-foreground sm:block">
          Enter goes to the next pupil. A column copied from Excel can be pasted into the first box, and one with admission numbers beside it can be in any order.
        </p>
      )}
      <Totals marked={marked} roll={roll} columns={columns} shown={shown} />

      {/* A wide sheet moves sideways by itself, and the names stay. */}
      <div ref={sheet} className="overflow-x-auto" {...(!open && parts ? { "tabIndex": 0, "role": "group", "aria-label": "The marks" } : {})}>
        <Table caption={`${marked.title}, ${className}`} className={parts ? "w-auto" : "max-w-2xl"}>
          <TableHead>
            <Th className="sticky left-0 z-1 bg-background">Pupil</Th>
            {columns.map(part => part
              ? <Th key={part.id} className="px-1 text-center sm:px-1"><abbr title={part.title} className="no-underline">{part.code}</abbr></Th>
              : <Th key="mark" figure>{`Out of ${max}`}</Th>)}
            {!parts && open && <Th className="text-center">Absent</Th>}
          </TableHead>
          <tbody>
            {roll.map((pupil, row) => {
              const name = fullName(pupil);
              const boxes = columns.map((part) => {
                const box = boxOf(pupil.enrollmentId, part?.id ?? null);
                const text = shown(box);
                const says = readBox(text, max);
                return { part, box, text, why: says.is === "wrong" && here !== box ? says.why : null };
              });
              const problems = boxes.filter(({ why }) => why);
              return (
                <Tr key={pupil.enrollmentId} className="hover:bg-background">
                  <RowName className="sticky left-0 z-1 min-w-36 bg-background align-middle">
                    {name}
                    <span className="block text-base text-muted-foreground">
                      {pupil.admissionNumber}
                      {pupil.endedOn && `, left ${onDay(pupil.endedOn)}`}
                    </span>
                    {open && problems.length > 0 && (
                      <span id={`why-${pupil.enrollmentId}`} className="block font-semibold text-owed">
                        {problems.map(({ part, why }) => part ? `${part.code}: ${why}.` : `${why}.`).join(" ")}
                      </span>
                    )}
                  </RowName>
                  {boxes.map(({ part, box, text, why }, column) => (
                    <Td key={box} figure={!parts} className={cn("align-middle", parts && "px-1 text-center sm:px-1")}>
                      {open
                        ? (
                            <input
                              {...{ [BOX]: at(row, column) }}
                              aria-label={part ? `${name}, ${part.code} ${part.title}` : `${name}, mark out of ${max}`}
                              aria-invalid={why ? true : undefined}
                              aria-describedby={why ? `why-${pupil.enrollmentId}` : undefined}
                              inputMode={parts ? "numeric" : "decimal"}
                              enterKeyHint="next"
                              autoComplete="off"
                              className={cn(
                                FIELD,
                                parts ? "w-14 px-1 text-center" : "ml-auto w-20 text-right",
                                tidied(text, max) !== (saved[box] ?? "") && "bg-slip",
                              )}
                              value={text}
                              onChange={event => put({ [box]: event.target.value })}
                              onFocus={(event) => {
                                setHere(box);
                                event.target.select();
                              }}
                              onBlur={() => {
                                setHere(null);
                                if (typed[box] !== undefined && typed[box] !== tidied(text, max))
                                  change(old => ({ ...old, [box]: tidied(text, max) }));
                              }}
                              onKeyDown={event => move(event, row, column)}
                              onPaste={event => paste(event, row, column)}
                            />
                          )
                        : saved[box] === "ABS" ? "Absent" : saved[box] || <span className="text-muted-foreground">None</span>}
                    </Td>
                  ))}
                  {!parts && open && (
                    <Td className="text-center align-middle">
                      {/* A phone's number keys have no letters for "ABS". */}
                      <label className="inline-flex size-11 items-center justify-center">
                        <input
                          type="checkbox"
                          className="size-5 accent-primary"
                          aria-label={`${name} was absent`}
                          checked={read(pupil).is === "absent"}
                          onChange={event => put({ [boxOf(pupil.enrollmentId, null)]: event.target.checked ? "ABS" : "" })}
                        />
                      </label>
                    </Td>
                  )}
                </Tr>
              );
            })}
          </tbody>
        </Table>
      </div>

      {open && (finishing && waiting.length === 0
        ? <Finish marked={marked} without={without} onDone={() => setFinishing(false)} />
        : (
            <div className="sticky bottom-0 z-2 -mx-1 space-y-3 border-t-2 border-border bg-background px-1 py-3">
              <SaveProblem error={save.error} unsure="They are kept on this computer, and saving them again does no harm." />
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                {waiting.length > 0
                  ? (
                      <Button
                        busy={save.isPending && "Saving…"}
                        onClick={() => {
                          if (wrong.length > 0) {
                            sheet.current?.querySelector<HTMLElement>("[aria-invalid]")?.focus();
                            return;
                          }
                          setNote(null);
                          save.mutate(waiting);
                        }}
                      >
                        {`Save ${counted(waiting.length, "change", "changes")}`}
                      </Button>
                    )
                  : <Button variant="plain" onClick={() => setFinishing(true)}>Finish marking</Button>}
                <p role="status">
                  {wrong.length > 0
                    ? `${counted(wrong.length, "box needs", "boxes need")} putting right first.`
                    : waiting.length === 0 && save.isSuccess ? "Saved." : ""}
                </p>
              </div>
            </div>
          ))}
    </div>
  );
}

/** What the numbers over the columns stand for, and what to type under them. */
function Key({ parts }: { parts: Part[] }) {
  return (
    <div className="space-y-2">
      <ul className="gap-x-8 md:columns-2">
        {parts.map(part => (
          <li key={part.id}>
            <span className="font-semibold">{part.code}</span>
            {` ${part.title}`}
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground">
        {`For each, type ${LEVELS.map(({ letters, name }, index) => `${index + 1} or ${letters} for ${name.toLowerCase()}`).join(", ")}.`}
      </p>
    </div>
  );
}

const average = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 1 });

function Totals({ marked, roll, columns, shown }: { marked: Marked; roll: OnRoll[]; columns: (Part | null)[]; shown: (box: string) => string }) {
  const all = roll.flatMap(pupil => columns.map(part => readBox(shown(boxOf(pupil.enrollmentId, part?.id ?? null)), marked.maxScore)));
  if (marked.maxScore === null)
    return <p>{`${all.filter(one => one.is === "level").length} of ${counted(all.length, "level", "levels")} given.`}</p>;
  const marks = all.flatMap(one => one.is === "mark" ? [one.mark] : []);
  const absent = all.filter(one => one.is === "absent").length;
  return (
    <p>
      {`${marks.length} of ${counted(roll.length, "pupil", "pupils")} marked${absent > 0 ? `, ${absent} absent` : ""}.`}
      {marks.length > 0 && ` The average is ${average.format(marks.reduce((sum, mark) => sum + mark, 0) / marks.length)} out of ${marked.maxScore}.`}
    </p>
  );
}
