import type { paths } from "./api/schema";

type Reminders = paths["/sms/fee-reminders"]["post"];
export type ReminderRequest = Reminders["requestBody"]["content"]["application/json"];
export type ResultsNotice = paths["/sms/results-notice"]["post"]["requestBody"]["content"]["application/json"];
export type TextsResult = Reminders["responses"][200]["content"]["application/json"];

export interface Reason {
  reason: TextsResult["skipped"][number]["reason"];
  /** For one pupil, and for more. */
  said: [one: string, more: string];
  /** Whether the office can do something about it. */
  fixable: boolean;
}

/** Why some families get no fee reminder. */
export const SKIPPED: Reason[] = [
  { reason: "no_guardian", said: ["has no parent on file who gets fee reminders", "have no parent on file who gets fee reminders"], fixable: true },
  { reason: "no_balance", said: ["owes nothing, or less than that", "owe nothing, or less than that"], fixable: false },
];

/** And why some get no text about a report card. */
export const SKIPPED_CARDS: Reason[] = [
  { reason: "no_guardian", said: ["has no parent on file", "have no parent on file"], fixable: true },
  { reason: "no_report_card", said: ["has no report card their parents can see", "have no report card their parents can see"], fixable: true },
];

export function problemWith(words: string): string | null {
  return words.trim().length < 10
    ? "Write at least ten letters."
    : words.length > 400 ? "Keep it under 400 letters." : null;
}

type Batch = paths["/sms/batches"]["get"]["responses"][200]["content"]["application/json"]["batches"][number];

/** What a batch of texts was about. */
export const ABOUT: Record<Batch["kind"], string> = {
  fees: "Fee reminders",
  results: "Report cards",
  announcement: "Announcement",
};

/** What became of a batch, in numbers of texts. */
export function cameOf(byStatus: Batch["byStatus"], total: number) {
  const left = (byStatus.queued ?? 0) + (byStatus.sending ?? 0);
  const lost = (byStatus.failed ?? 0) + (byStatus.rejected ?? 0);
  const unknown = byStatus.unknown ?? 0;
  return { left, lost, unknown, went: total - left - lost - unknown };
}

/** What each state of a text means to somebody asking "did they get it?" */
export const TEXT_STATUS: Record<string, string> = {
  queued: "Waiting to go",
  sending: "Going now",
  sent: "Sent, not yet confirmed",
  delivered: "Delivered",
  failed: "Not delivered",
  rejected: "Refused by the network",
  unknown: "No answer from the network, so it may or may not have gone",
};

/** What the box starts with. {name} and the rest are filled in for each family. */
export const USUAL_WORDS = "Dear parent, the fee balance for {name} is KES {amount}. Pay via M-Pesa using account number {ref}. Thank you, {school}.";

/** The same for report cards, with where to see them. */
export const cardWords = (term: string, address: string) =>
  `Dear parent, the report card of {name} for ${term} is ready. See it at ${address}. {school}.`;

/**
 * The characters that make a text dear. One outside the plain alphabet cuts
 * what fits in a unit from 160 letters to 70, and Word puts them in unasked:
 * curly quotes, long dashes.
 */
export function dearCharacters(words: string): string[] {
  return [...new Set(words.match(/[^\n\r\x20-\x7E]/gu))];
}
