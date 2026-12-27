import { counted } from "./counted";
import { boxOf, type OnRoll, readBox } from "./marks";

/** Cells copied out of a spreadsheet, or null for a single one, which the box takes by itself. */
export function readCells(text: string): string[][] | null {
  // The last row ends in a line break. Any before that one are rows with nothing in them.
  const rows = text.replaceAll("\r", "").replace(/\n$/, "").split("\n").map(row => row.split("\t").map(cell => cell.trim()));
  return rows.length > 1 || rows.some(row => row.length > 1) ? rows : null;
}

export interface Pasted {
  boxes: Record<string, string>;
  /** How many pupils got something. */
  pupils: number;
  /** The columns it went in: from this one, and up to but without that one. */
  columns: [from: number, to: number];
  /** Went by the admission numbers in the sheet, whatever order it is in. */
  byNumber: boolean;
  /** Admission numbers in the sheet that are nobody's here. */
  strangers: string[];
  /** Those it has more than once. Which row is right cannot be known, so they get nothing. */
  twice: string[];
  /** It had several columns of figures for one mark, and the last was taken. */
  several: boolean;
  /** Rows with something in them past the end of the class. */
  over: number;
}

const bare = (admissionNumber: string) => admissionNumber.toLowerCase().replace(/[^a-z\d]/g, "");

/** A number too high for this assessment is still a figure, and the box says what is wrong with it. */
const isFigure = (cell: string, max: number | null) =>
  readBox(cell, max).is !== "wrong" || (max !== null && !Number.isNaN(Number(cell)));

/**
 * Which columns of a numbered sheet have the marks: the last with figures, and
 * those beside it as far as a column of words, such as the names.
 */
function marksIn(rows: string[][], wide: number, count: number, max: number | null): { from: number; to: number; several: boolean } {
  const says = Array.from({ length: wide }, (_, column) => {
    const filled = rows.map(row => row[column]).filter(cell => cell !== undefined && cell !== "");
    return filled.length === 0 ? "nothing" : filled.some(cell => isFigure(cell!, max)) ? "figures" : "words";
  });
  const last = says.lastIndexOf("figures");
  // Not one figure: show what is there, so that the boxes can say what is wrong.
  if (last < 1)
    return { from: Math.max(1, wide - count), to: wide, several: false };

  let from = last;
  while (from > 1 && says[from - 1] !== "words")
    from--;
  if (max !== null)
    return { from: last, to: last + 1, several: says.slice(from, last).includes("figures") };
  let to = last + 1;
  while (says[to] === "nothing")
    to++;
  return { from, to, several: false };
}

/**
 * Puts copied cells in their boxes. Where the first column has admission
 * numbers, each row goes to its own pupil, and a name between the two does no
 * harm. Otherwise the cells go down and across from the box they were pasted
 * in, which is only safe for a sheet that fits there. One that does not may be
 * another class's, so then nothing goes in, and `why` says so.
 */
export function place(cells: string[][], roll: OnRoll[], parts: (string | null)[], at: { row: number; column: number }, max: number | null): Pasted | { why: string } {
  const pupilOf = new Map(roll.map(pupil => [bare(pupil.admissionNumber), pupil]));
  const owned = new Map<OnRoll, string[][]>();
  for (const row of cells) {
    const pupil = pupilOf.get(bare(row[0]!));
    if (pupil)
      owned.set(pupil, [...owned.get(pupil) ?? [], row]);
  }
  const filled = cells.filter(row => row.some(Boolean));
  const wide = Math.max(...cells.map(row => row.length));
  const byNumber = wide > 1 && owned.size > 0 && owned.size * 2 >= filled.length;

  const rows = byNumber ? [...owned.values()].flat() : cells;
  const { from, several, ...found } = byNumber ? marksIn(rows, wide, parts.length, max) : { from: 0, to: wide, several: false };
  // A numbered sheet with a column for each of them starts at the first, wherever it was pasted.
  const start = byNumber && found.to - from >= parts.length ? 0 : at.column;
  const room = parts.length - start;
  let { to } = found;
  while (to - from > room && rows.every(row => !row[to - 1]))
    to--;

  if (to - from > room) {
    const size = `The sheet has ${to - from} columns${byNumber ? ` of ${max === null ? "levels" : "marks"}` : ""}, and from this box on there ${room === 1 ? "is one" : `are ${room}`}.`;
    return {
      why: byNumber
        ? `${size} Copy only the columns that belong here, with the admission numbers in front.`
        : owned.size > 0
          ? `Only ${owned.size} of the ${counted(filled.length, "row", "rows")} in the sheet ${owned.size === 1 ? "starts" : "start"} with an admission number from this class. If it is this class’s, copy only the marks.`
          : `${size} Copy only the marks, or the marks with the admission numbers in front.`,
    };
  }

  const here = roll.slice(at.row);
  const pairs: [OnRoll, string[]][] = byNumber
    ? [...owned].flatMap(([pupil, [row, ...more]]) => more.length === 0 ? [[pupil, row!]] : [])
    : cells.slice(0, here.length).map((row, down) => [here[down]!, row]);
  return {
    boxes: Object.fromEntries(pairs.flatMap(([{ enrollmentId }, row]) =>
      parts.slice(start, start + to - from).map((part, across) => [boxOf(enrollmentId, part), row[from + across] ?? ""]))),
    pupils: pairs.filter(([, row]) => row.slice(from, to).some(Boolean)).length,
    columns: [start, start + to - from],
    byNumber,
    // A row with no figure in front is a heading or a total.
    strangers: byNumber ? filled.map(([first]) => first!).filter(first => /\d/.test(first) && !pupilOf.has(bare(first))) : [],
    twice: byNumber ? [...owned].filter(([, its]) => its.length > 1).map(([{ admissionNumber }]) => admissionNumber) : [],
    several,
    over: byNumber ? 0 : cells.slice(here.length).filter(row => row.some(Boolean)).length,
  };
}
