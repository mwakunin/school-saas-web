import { queryOptions, useQueryClient } from "@tanstack/react-query";

import { answer } from "./api/answer";
import { api } from "./api/client";
import type { paths } from "./api/schema";
import { type Strand, titleOf } from "./curriculum";
import { type Level, LEVELS, levelNamed } from "./levels";
import { PUPILS } from "./register";

/** Assessments and their marks, and the results worked out from them. */
export const MARKS = ["marks"] as const;
export const RESULTS = ["results"] as const;

export type Assessment = paths["/assessments"]["get"]["responses"][200]["content"]["application/json"][number];
export type Marked = paths["/assessments/{id}"]["get"]["responses"][200]["content"]["application/json"];
export type Kind = paths["/assessments"]["post"]["requestBody"]["content"]["application/json"]["kind"];
export type OnRoll = paths["/streams/{id}/roll"]["get"]["responses"][200]["content"]["application/json"][number];
type Score = paths["/assessments/{id}/scores"]["put"]["requestBody"]["content"]["application/json"]["scores"][number];

export const KINDS: Record<Kind, string> = {
  exam: "Exam",
  cat: "CAT",
  project: "Project",
  practical: "Practical",
  observation: "Observation",
  national: "National assessment",
};

/** A term's assessments in one class, with those set for a whole grade. */
export const assessmentsOf = (termId: string, streamId: string) => queryOptions({
  queryKey: [...MARKS, "term", termId],
  queryFn: () => answer(api.GET("/assessments", { params: { query: { termId } } })),
  select: (all: Assessment[]) => all.filter(one => one.streamId === streamId || one.streamId === null),
  enabled: Boolean(termId),
});

export const assessmentOf = (id: string) => queryOptions({
  queryKey: [...MARKS, "one", id],
  queryFn: () => answer(api.GET("/assessments/{id}", { params: { path: { id } } })),
});

/** Who was in a class during a term, whoever has left since included. */
export const rollOf = (streamId: string, termId: string) => queryOptions({
  queryKey: [...PUPILS, "roll", streamId, termId],
  queryFn: () => answer(api.GET("/streams/{id}/roll", { params: { path: { id: streamId }, query: { termId } } })),
  enabled: Boolean(streamId && termId),
});

export function useMarksChanged() {
  const client = useQueryClient();
  return () => Promise.all([MARKS, RESULTS].map(queryKey => client.invalidateQueries({ queryKey })));
}

/** The parts of a subject that get a level: its sub-strands, and a strand that has none. */
export interface Part {
  id: string;
  /** "1.2", or its place when it has no number. */
  code: string;
  title: string;
  strandId: string;
}

export function partsOf(strands: Strand[]): Part[] {
  return strands.flatMap((strand, at) => (strand.children.length > 0 ? strand.children : [strand]).map((part, under) => ({
    id: part.id,
    code: part.code ?? (part === strand ? `${at + 1}` : `${at + 1}.${under + 1}`),
    title: titleOf(part),
    strandId: strand.id,
  })));
}

/** What a box of the grid means. `max` is null where levels are given instead of marks. */
export type Read = { is: "empty" } | { is: "absent" } | { is: "mark"; mark: number } | { is: "level"; level: Level } | { is: "wrong"; why: string };

export function readBox(typed: string, max: number | null): Read {
  const text = typed.trim();
  if (!text)
    return { is: "empty" };
  if (/^(?:a|ab|abs|absent)$/i.test(text))
    return { is: "absent" };

  if (max === null) {
    const wanted = text.toLowerCase();
    const found = LEVELS.find(({ letters, name }, at) =>
      wanted === String(at + 1) || wanted === letters.toLowerCase() || wanted.replace(/s$/, "") === name.toLowerCase() || wanted === name.toLowerCase().replace(/ .*/, ""));
    return found ? { is: "level", level: found.level } : { is: "wrong", why: "Type 1 to 4, or BE, AE, ME or EE" };
  }

  // "23/30" is how some sheets have it.
  const number = text.replace(new RegExp(`\\s*/\\s*${max}$`), "").replace(",", ".");
  if (!/^\d+(?:\.\d{1,2})?$/.test(number))
    return { is: "wrong", why: "Type a number, or ABS for absent" };
  return Number(number) > max ? { is: "wrong", why: `More than ${max}` } : { is: "mark", mark: Number(number) };
}

/** How a box reads once it is left, so that "3" is seen to have been taken as ME. */
export function tidied(typed: string, max: number | null): string {
  const read = readBox(typed, max);
  switch (read.is) {
    case "empty": return "";
    case "absent": return "ABS";
    case "mark": return String(read.mark);
    case "level": return levelNamed(read.level)!.letters;
    case "wrong": return typed.trim();
  }
}

export const boxOf = (enrollmentId: string, partId: string | null) => `${enrollmentId}:${partId ?? ""}`;

/** What is saved, as the boxes show it. */
export function savedBoxes({ scores, maxScore }: Pick<Marked, "scores" | "maxScore">): Record<string, string> {
  return Object.fromEntries(scores.map(score => [
    boxOf(score.enrollmentId, score.competencyId),
    score.isAbsent
      ? "ABS"
      : maxScore === null
        ? levelNamed(score.level)?.letters ?? ""
        : score.rawScore === null ? "" : String(Number(score.rawScore)),
  ]));
}

/** The typed boxes that say something else than what is saved. */
export function unsaved(typed: Record<string, string>, saved: Record<string, string>, max: number | null): [string, string][] {
  return Object.entries(typed).filter(([box, text]) => tidied(text, max) !== (saved[box] ?? ""));
}

/** Boxes as the API takes them. A comment already on one stays, since saving replaces the whole of it. */
export function toScores(boxes: [string, string][], { scores, maxScore }: Pick<Marked, "scores" | "maxScore">): Score[] {
  const comments = new Map(scores.map(score => [boxOf(score.enrollmentId, score.competencyId), score.comment]));
  return boxes.map(([box, text]) => {
    const [enrollmentId = "", partId] = box.split(":");
    const read = readBox(text, maxScore);
    return {
      enrollmentId,
      competencyId: partId || undefined,
      isAbsent: read.is === "absent",
      rawScore: read.is === "mark" ? read.mark : undefined,
      level: read.is === "level" ? read.level : undefined,
      comment: comments.get(box) ?? undefined,
    };
  });
}

/** The most the API takes at once. */
const AT_ONCE = 500;

export async function saveScores(id: string, scores: Score[]): Promise<void> {
  for (let from = 0; from < scores.length; from += AT_ONCE)
    await answer(api.PUT("/assessments/{id}/scores", { params: { path: { id } }, body: { scores: scores.slice(from, from + AT_ONCE) } }));
}

/** Cells copied out of a spreadsheet, or null for a single one, which the box takes by itself. */
export function readCells(text: string): string[][] | null {
  const rows = text.replaceAll("\r", "").replace(/\n+$/, "").split("\n").map(row => row.split("\t").map(cell => cell.trim()));
  return rows.length > 1 || rows.some(row => row.length > 1) ? rows : null;
}

export interface Pasted {
  boxes: Record<string, string>;
  /** How many pupils got something. */
  pupils: number;
  /** Went by the admission numbers in the sheet, whatever order it is in. */
  byNumber: boolean;
  /** Admission numbers in the sheet that are nobody's here. */
  strangers: string[];
  /** Rows of the sheet past the end of the class. */
  over: number;
}

const bare = (admissionNumber: string) => admissionNumber.toLowerCase().replace(/[^a-z\d]/g, "");

/**
 * Puts copied cells in their boxes. Where the first column has admission
 * numbers, each row goes to its own pupil and the marks are the last columns,
 * so a name between them does no harm. Otherwise the cells go down and across
 * from the box they were pasted in.
 */
export function place(cells: string[][], roll: OnRoll[], parts: (string | null)[], at: { row: number; column: number }): Pasted {
  const byNumber = new Map(roll.map(pupil => [bare(pupil.admissionNumber), pupil]));
  const ownerOf = ([first = ""]: string[]) => byNumber.get(bare(first));
  const known = cells.filter(ownerOf);
  const wide = Math.max(...cells.map(row => row.length));

  if (wide > 1 && known.length * 2 >= cells.length) {
    const columns = Math.min(parts.length, wide - 1);
    return {
      boxes: Object.fromEntries(known.flatMap((row) => {
        const { enrollmentId } = ownerOf(row)!;
        return parts.slice(0, columns).map((part, column): [string, string] => [boxOf(enrollmentId, part), row[wide - columns + column] ?? ""]);
      })),
      pupils: known.length,
      byNumber: true,
      // A row with no figure in front is a heading or a total.
      strangers: cells.filter(row => !ownerOf(row)).map(([first = ""]) => first).filter(first => /\d/.test(first)),
      over: 0,
    };
  }

  const here = roll.slice(at.row);
  return {
    boxes: Object.fromEntries(cells.slice(0, here.length).flatMap((row, down) =>
      row.slice(0, parts.length - at.column).map((text, across): [string, string] => [boxOf(here[down]!.enrollmentId, parts[at.column + across]!), text]))),
    pupils: Math.min(cells.length, here.length),
    byNumber: false,
    strangers: [],
    over: Math.max(0, cells.length - here.length),
  };
}
