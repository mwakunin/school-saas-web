import { queryOptions, useQueryClient } from "@tanstack/react-query";

import { answer } from "./api/answer";
import { api } from "./api/client";
import type { paths } from "./api/schema";
import type { Level } from "./levels";
import type { Term } from "./school";

export const CARDS = ["report-cards"] as const;

type Listed = paths["/report-cards"]["get"]["responses"][200]["content"]["application/json"][number];
type Remarks = paths["/report-cards/{id}"]["patch"]["requestBody"]["content"]["application/json"];

/** What a card said on the day it was made, which can be made again until the parents have it. The API leaves the shape of it to its reader. */
export interface CardSnapshot {
  student: { id: string; admissionNumber: string; name: string };
  class: { streamName: string; gradeLevelName: string };
  term: { number: number; startsOn: string; endsOn: string };
  showsPositions: boolean;
  learningAreas: {
    name: string;
    sequence: number;
    meanScore: number | null;
    overallLevel: Level | null;
    streamPosition: number | null;
    gradePosition: number | null;
    outOf: number | null;
    competencies: { title: string; code: string | null; level: Level }[];
  }[];
}
export interface ReportCard extends Omit<Listed, "snapshot"> {
  snapshot: CardSnapshot;
}

export const cardsIn = (termId: string, of: { streamId: string } | { enrollmentId: string }) => queryOptions({
  queryKey: [...CARDS, termId, of],
  queryFn: async () => await answer(api.GET("/report-cards", { params: { query: { termId, ...of } } })) as unknown as ReportCard[],
  // A mark, a name or the school's address can all put a card out of date, so
  // whoever comes to the cards asks again.
  staleTime: 0,
});

/**
 * Whether marking was finished or opened again after a term's results were
 * worked out. Until that is done again, no card is made and none goes to the
 * parents, because it would leave something out.
 */
export const resultsDue = ({ id, academicYearId }: Term) => queryOptions({
  queryKey: [...CARDS, id, "due"],
  queryFn: async () => {
    const terms = await answer(api.GET("/terms", { params: { query: { academicYearId } } }));
    return terms.some(term => term.id === id && term.resultsDueSince !== null);
  },
  staleTime: 0,
});

export function useCardsChanged() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: CARDS });
}

/** To open in a tab of its own, and print. */
export const cardFile = (id: string) => `/api/report-cards/${id}/pdf`;
export const classFile = (termId: string, streamId: string) => `/api/report-cards/pdf?termId=${termId}&streamId=${streamId}`;

/** What is written on a card after it is made. */
export type Remark = "days" | "teacher" | "head";
export const remarkOf = (card: Pick<ReportCard, "id">, remark: Remark) => `${card.id}:${remark}`;
/** How many days the school was open, once for the class. */
export const OPEN = "open";

/** Days as the API has them, which gives "058" back as 58. */
const days = (text: string) => /^\s*\d+\s*$/.test(text) ? String(Number(text)) : text.trim();
/** How something typed reads once it is saved. */
export const tidyRemark = (remark: Remark, text: string) => remark === "days" ? days(text) : text.trim();

export function savedRemark(card: ReportCard, remark: Remark): string {
  switch (remark) {
    case "days": return card.attendancePresent?.toString() ?? "";
    case "teacher": return card.classTeacherComment ?? "";
    case "head": return card.headComment ?? "";
  }
}

/** All that is written on some cards, by the boxes it is typed in. */
export const savedRemarks = (cards: ReportCard[]): Record<string, string> => ({
  [OPEN]: daysOpen(cards),
  ...Object.fromEntries(cards.flatMap(card => (["days", "teacher", "head"] as const).map(remark => [remarkOf(card, remark), savedRemark(card, remark)]))),
});
/** The same as `tidyRemark`, for any of those boxes. */
export const tidyBox = (box: string, text: string) => tidyRemark(box === OPEN || box.endsWith(":days") ? "days" : "teacher", text);

/** The days the school was open, as most of a class's cards have it. */
export function daysOpen(cards: Pick<ReportCard, "attendanceTotal">[]): string {
  const times = new Map<number, number>();
  for (const { attendanceTotal } of cards) {
    if (attendanceTotal !== null)
      times.set(attendanceTotal, (times.get(attendanceTotal) ?? 0) + 1);
  }
  return [...times].toSorted((a, b) => b[1] - a[1])[0]?.[0].toString() ?? "";
}

const MOST_DAYS = 400;
const wholeDays = (text: string) => /^\d{1,3}$/.test(text) && Number(text) <= MOST_DAYS;

/**
 * How many days the school was open, for one card. That of somebody who came
 * late may have its own number, which only typing a new one replaces.
 */
export const openFor = (card: ReportCard, typed: Record<string, string>, common: string) =>
  days(typed[OPEN] ?? card.attendanceTotal?.toString() ?? common);

/** What is wrong with the days a pupil was present, if anything. `open` is for the same card. */
export function daysProblem(typed: string, open: string): string | null {
  const text = typed.trim();
  if (!text)
    return null;
  if (!wholeDays(text))
    return "Type whole days, such as 58";
  return wholeDays(open.trim()) && Number(text) > Number(open) ? `More than ${open.trim()}` : null;
}

/** What is wrong with the days the school was open, once somebody's days are typed. */
export function openProblem(open: string, wanted: boolean): string | null {
  const text = open.trim();
  if (!text)
    return wanted ? "Type how many days the school was open." : null;
  return wholeDays(text) && Number(text) > 0 ? null : "Type whole days, such as 62.";
}

/** What of the typed is not on the card yet, as the API takes it. Null when that is nothing. */
export function changesTo(card: ReportCard, typed: Record<string, string>, common: string): Remarks | null {
  const changes: Remarks = {};
  const read = (remark: Remark) => tidyRemark(remark, typed[remarkOf(card, remark)] ?? savedRemark(card, remark));
  if (read("teacher") !== savedRemark(card, "teacher"))
    changes.classTeacherComment = read("teacher") || null;
  if (read("head") !== savedRemark(card, "head"))
    changes.headComment = read("head") || null;

  const present = read("days");
  const total = present ? openFor(card, typed, common) : "";
  if (present !== savedRemark(card, "days") || total !== (card.attendanceTotal?.toString() ?? "")) {
    changes.attendancePresent = present ? Number(present) : null;
    changes.attendanceTotal = total ? Number(total) : null;
  }
  return Object.keys(changes).length > 0 ? changes : null;
}

/** What the card on this page says there now, so that the API can say when somebody else has changed it since. */
export const wasOn = (card: ReportCard, changes: Remarks): Remarks["was"] =>
  Object.fromEntries((Object.keys(changes) as (keyof NonNullable<Remarks["was"]>)[]).map(key => [key, card[key]]));

/** What is typed and not on the cards yet, once they have been asked for again. */
export function stillTyped(typed: Record<string, string>, now: ReportCard[]): Record<string, string> {
  const cards = now.filter(card => !card.releasedAt);
  const common = daysOpen(cards);
  // One number for them all, so it stays until every card that it belongs on has it.
  const openLeft = days(typed[OPEN] ?? "") !== common || cards.some(card => changesTo(card, typed, common)?.attendanceTotal !== undefined);
  const saved = new Set(now.flatMap(card => (["days", "teacher", "head"] as const).flatMap((remark) => {
    const box = remarkOf(card, remark);
    return typed[box] !== undefined && tidyRemark(remark, typed[box]) === savedRemark(card, remark) ? [box] : [];
  })));
  return Object.fromEntries(Object.entries(typed).filter(([box]) => box === OPEN ? openLeft : !saved.has(box)));
}
