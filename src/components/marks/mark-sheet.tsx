import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type ClipboardEvent, type KeyboardEvent, useRef, useState } from "react";

import { counted } from "@/lib/counted";
import { onDay } from "@/lib/dates";
import { toFirstProblem } from "@/lib/first-problem";
import { LEVELS } from "@/lib/levels";
import {
  assessmentOf,
  boxOf,
  inBox,
  type Marked,
  type OnRoll,
  type Part,
  readBox,
  savedBoxes,
  saveScores,
  tidied,
  toScores,
  unsaved,
  useMarksChanged,
} from "@/lib/marks";
import { useMe } from "@/lib/me";
import { type Pasted, place, readCells } from "@/lib/paste-marks";
import { fullName } from "@/lib/register";
import { useWatchedDraft } from "@/lib/use-draft";
import { cn } from "@/lib/utils";

import { Crossed, crossedId } from "../crossed";
import { FIELD } from "../field";
import { SaveProblem } from "../page-states";
import { LinkButton } from "../text-link";
import { Alert } from "../ui/alert";
import { Button } from "../ui/button";
import { RowName, Table, TableHead, Td, Th, Tr } from "../ui/table";
import { Finish } from "./finish";

/** What a paste did, with what had been typed in those boxes, in case it was the wrong column. */
interface Note {
  text: string;
  warnings: string[];
  before: [string, string | undefined][];
}

const BOX = "data-at";
const at = (row: number, column: number) => `${row},${column}`;

/**
 * A class down the side, and a box for each mark: one column out of a total,
 * or one for each sub-strand. It moves with the arrows and Enter as a
 * spreadsheet does, and takes a column pasted from one.
 */
export function MarkSheet({ marked, roll, parts, strandId, reveal, className }: {
  marked: Marked;
  roll: OnRoll[];
  /** All the sub-strands, where levels are given. Null for one mark. */
  parts: Part[] | null;
  /** The strand on the page, if it is not all of them. */
  strandId?: string;
  /** Puts another strand on the page. */
  reveal?: (strandId: string) => void;
  className: string;
}) {
  const max = marked.maxScore;
  const open = !marked.publishedAt && !marked.voidedAt;
  const userId = useMe().data?.userId ?? "";
  const client = useQueryClient();
  const changed = useMarksChanged();
  const saved = savedBoxes(marked);
  const draft = useWatchedDraft(`marks:${userId}:${marked.id}`, saved, (_box, text) => tidied(text, max));
  const { change, kept } = draft;
  const [here, setHere] = useState<string | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  /** Why a paste was not taken. */
  const [refused, setRefused] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [sent, setSent] = useState(0);
  const sheet = useRef<HTMLDivElement>(null);

  const columns: (Part | null)[] = parts?.filter(part => !strandId || part.strandId === strandId) ?? [null];
  const onRoll = new Set(roll.map(({ enrollmentId }) => enrollmentId));
  const partIds = new Set(parts ? parts.map(({ id }) => id) : [null]);
  /** What was typed before it was set up another way, or for a pupil who is in another class now, has no box any more. */
  const withBox = (boxes: Record<string, string>) => Object.fromEntries(Object.entries(boxes).filter(([box]) => {
    const { enrollmentId, partId } = inBox(box);
    return partIds.has(partId) && (marked.streamId === null || onRoll.has(enrollmentId));
  }));
  const typed = withBox(draft.typed);
  const shown = (box: string) => typed[box] ?? saved[box] ?? "";
  const waiting = unsaved(typed, saved, max);
  /** What has to be put right, or chosen, before anything is saved. */
  const wrong = waiting.filter(([box, text]) => draft.crossed.has(box) || readBox(text, max).is === "wrong").map(([box]) => inBox(box));
  const wrongHere = wrong.filter(({ enrollmentId }) => onRoll.has(enrollmentId));

  const save = useMutation({
    mutationFn: (boxes: [string, string][]) => {
      setSent(0);
      return saveScores(marked.id, toScores(boxes, marked), setSent);
    },
    onSuccess: (_done, sent) => settle(sent),
    onError: (_error, sent) => void settle(sent),
  });

  /** What reached the school is let go of. Anything typed since then stays. */
  const settle = async (sent: [string, string][]) => {
    await changed();
    const now = client.getQueryData(assessmentOf(marked.id).queryKey);
    if (now) {
      const boxes = savedBoxes(now);
      draft.arrived(Object.fromEntries(sent), boxes);
      change(old => Object.fromEntries(unsaved(withBox(old), boxes, max)));
    }
  };

  const choose = (which: (box: string) => void, box: string) => {
    save.reset();
    which(box);
  };

  const put = (boxes: Record<string, string>) => {
    // One save at a time: a second could arrive before the first, which would then undo it.
    if (!save.isPending)
      save.reset();
    setRefused(null);
    change(old => ({ ...old, ...boxes }));
  };

  const press = () => {
    if (wrong.length === 0) {
      setNote(null);
      save.mutate(waiting);
      return;
    }
    const isShown = (partId: string | null) => columns.some(part => (part?.id ?? null) === partId);
    const hidden = parts?.find(({ id }) => wrongHere.some(({ partId }) => partId === id));
    if (hidden && !wrongHere.some(({ partId }) => isShown(partId)))
      reveal?.(hidden.strandId);
    toFirstProblem(sheet.current);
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
    const pasted = place(cells, roll, columns.map(part => part?.id ?? null), { row, column }, max);
    if ("why" in pasted) {
      setRefused(pasted.why);
      return;
    }
    const emptied = Object.entries(pasted.boxes).filter(([box, text]) => !text && shown(box)).length;
    setNote({
      text: whatWentIn(pasted, columns, fullName(roll[row]!)),
      warnings: [
        pasted.strangers.length > 0 && `Not in ${className}: ${pasted.strangers.join(", ")}.`,
        pasted.twice.length > 0 && `More than once in the sheet, so nothing was put in for them: ${pasted.twice.join(", ")}.`,
        pasted.several && "The sheet had more than one column of figures. The last one was taken.",
        emptied > 0 && `${counted(emptied, "box", "boxes")} that had something ${emptied === 1 ? "is" : "are"} empty now, as in the sheet.`,
        pasted.over > 0 && `The sheet had ${counted(pasted.over, "more row", "more rows")} than there are pupils here. Those were left out.`,
      ].filter(line => line !== false),
      before: Object.keys(pasted.boxes).map(box => [box, typed[box]]),
    });
    put(pasted.boxes);
  };

  const takeOut = ({ before }: Note) => {
    const pasted = new Set(before.map(([box]) => box));
    change(old => Object.fromEntries([
      ...Object.entries(old).filter(([box]) => !pasted.has(box)),
      ...before.flatMap(([box, text]) => text === undefined ? [] : [[box, text]]),
    ]));
    setNote(null);
  };

  const read = (pupil: OnRoll) => readBox(shown(boxOf(pupil.enrollmentId, null)), max);
  const withOne = new Set(Object.entries(saved).filter(([, text]) => text).map(([box]) => inBox(box).enrollmentId));

  return (
    <div className="space-y-4">
      {open && waiting.length > 0 && kept && !save.isPending && here === null && !note && (
        <p className="text-muted-foreground">Yellow boxes are not saved yet. They are kept on this computer until they are.</p>
      )}
      {!open && waiting.length > 0 && (
        <Alert variant="problem">
          {`${counted(waiting.length, "box", "boxes")} you filled in on this computer had not been saved when ${marked.voidedAt ? "this was removed. To save them, put it back" : "marking was finished. To save them, open it again"}.`}
        </Alert>
      )}
      {open && note && (
        <Alert role="status">
          <p>{note.text}</p>
          {note.warnings.map(line => <p key={line} className="font-semibold text-owed">{line}</p>)}
          <LinkButton onClick={() => takeOut(note)}>Take them out again</LinkButton>
        </Alert>
      )}

      {parts && <Key parts={columns.filter(part => part !== null)} />}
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
                return {
                  part,
                  box,
                  text,
                  why: says.is === "wrong" && here !== box ? says.why : null,
                  crossed: open && typed[box] !== undefined && draft.crossed.has(box),
                };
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
                    {boxes.filter(({ crossed }) => crossed).map(({ part, box }) => (
                      <Crossed
                        key={box}
                        field={box}
                        of={part ? `${name}, ${part.code}` : name}
                        part={part?.code}
                        theirs={saved[box] ?? ""}
                        onTake={() => choose(draft.takeTheirs, box)}
                        onKeep={() => choose(draft.keepMine, box)}
                      />
                    ))}
                  </RowName>
                  {boxes.map(({ part, box, text, why, crossed }, column) => (
                    <Td key={box} figure={!parts} className={cn("align-middle", parts && "px-1 text-center sm:px-1")}>
                      {open
                        ? (
                            <input
                              {...{ [BOX]: at(row, column) }}
                              id={box}
                              aria-label={part ? `${name}, ${part.code} ${part.title}` : `${name}, mark out of ${max}`}
                              aria-invalid={why || crossed ? true : undefined}
                              aria-describedby={[why && `why-${pupil.enrollmentId}`, crossed && crossedId(box)].filter(Boolean).join(" ") || undefined}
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

      {open && (finishing && waiting.length === 0 && !save.isPending
        ? <Finish marked={marked} without={roll.filter(({ enrollmentId }) => !withOne.has(enrollmentId))} className={className} onDone={() => setFinishing(false)} />
        : (
            <div className="sticky bottom-0 z-2 -mx-1 space-y-3 border-t-2 border-border bg-background px-1 py-3">
              {waiting.length > 0 && !kept && <Alert variant="problem" role="alert">This browser cannot keep what you type. Save it before you close this page.</Alert>}
              {refused && <Alert variant="problem" role="alert">{`Nothing was put in. ${refused}`}</Alert>}
              <SaveProblem error={save.error} unsure={kept ? "They are kept on this computer, and saving them again does no harm." : "Saving them again does no harm. Do not close this page before they are saved."} />
              {save.isError && sent > 0 && <p>{`${counted(sent, "change", "changes")} had been saved before that. The yellow boxes are the rest.`}</p>}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                {waiting.length > 0 || save.isPending
                  ? <Button busy={save.isPending && "Saving…"} onClick={press}>{`Save ${counted(waiting.length, "change", "changes")}`}</Button>
                  : <Button variant="plain" onClick={() => setFinishing(true)}>Finish marking</Button>}
                <p role="status">
                  {wrong.length > 0
                    ? `${counted(wrong.length, "box needs", "boxes need")} putting right first${wrongHere.length === 0 ? ", in another class" : ""}.`
                    : waiting.length === 0 && save.isSuccess ? "Saved." : ""}
                </p>
              </div>
            </div>
          ))}
    </div>
  );
}

function whatWentIn({ pupils, columns: [from, to], byNumber }: Pasted, columns: (Part | null)[], first: string): string {
  const under = columns.slice(from, to).flatMap(part => part ? [part.code] : []);
  const where = under.length > 1 ? ` under ${under[0]} to ${under.at(-1)}` : under.length === 1 ? ` under ${under[0]}` : "";
  const what = `${under.length > 0 ? "Levels" : "Marks"} for ${counted(pupils, "pupil", "pupils")} put in${where}`;
  return byNumber ? `${what} by admission number.` : `${what}, from ${first} down. Check that your sheet has the class in this order.`;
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
