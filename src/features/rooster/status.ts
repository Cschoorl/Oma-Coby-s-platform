import type { RosterShift } from "../../types/dashboard";

/*
 * Does someone on the rooster know about it? (planningscall 1 december: two moments of contact)
 *   ingelicht   they heard that they are planned, without the final times or a route;
 *   definitief  the final briefing is out, the evening before, or the planner closed the shift earlier.
 * Until the tab Rooster has columns of its own for this, the status rides along in the column
 * "opmerking" as "[ingelicht 2-12 whatsapp]" and "[definitief 21-12]": readable in the Sheet, the same
 * for every planner, and no change to the Apps Script. This file is the one place that reads and
 * writes it, so own columns later are one change here.
 */

export type Via = "whatsapp" | "mail" | "";

export interface ShiftStatus {
  /** 0 = knows nothing yet, 1 = ingelicht, 2 = definitief. */
  step: 0 | 1 | 2;
  /** "2 dec"; "" when not yet, or when the day was not written down. */
  informedOn: string;
  via: Via;
  finalOn: string;
}

const INFORMED = /\s*\[ingelicht(?: (\d{1,2})-(\d{1,2}))?(?: (whatsapp|mail))?\]/i;
const FINAL = /\s*\[definitief(?: (\d{1,2})-(\d{1,2}))?\]/i;
const MONTHS = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];

const shortDate = (day?: string, month?: string) => (day && month && MONTHS[Number(month) - 1] ? `${Number(day)} ${MONTHS[Number(month) - 1]}` : "");

export function statusOf(shift: Pick<RosterShift, "note">): ShiftStatus {
  const informed = shift.note.match(INFORMED);
  const final = shift.note.match(FINAL);
  return {
    step: final ? 2 : informed ? 1 : 0,
    informedOn: shortDate(informed?.[1], informed?.[2]),
    via: ((informed?.[3] ?? "").toLowerCase() as Via) || "",
    finalOn: shortDate(final?.[1], final?.[2])
  };
}

/** The remark as the planner typed it, without the status. */
export function plainNote(note: string): string {
  return note.replace(INFORMED, "").replace(FINAL, "").trim();
}

export interface StatusChange {
  /** How they were told; false takes the status back to "knows nothing yet". */
  informed?: Via | false;
  /** True: the shift is final (and so they are told); false: back to ingelicht. */
  final?: boolean;
}

/** The remark with the new status; `today` as YYYY-MM-DD. What is already set keeps its date. */
export function withStatus(note: string, change: StatusChange, today: string): string {
  const [, month, day] = today.split("-").map(Number);
  const stamp = `${day}-${month}`;
  let informed = note.match(INFORMED)?.[0].trim() ?? "";
  let final = note.match(FINAL)?.[0].trim() ?? "";

  if (change.informed === false) {
    informed = "";
    final = "";
  } else if (change.informed !== undefined && !informed) {
    informed = `[ingelicht ${stamp}${change.informed ? ` ${change.informed}` : ""}]`;
  }
  if (change.final === false) final = "";
  if (change.final === true) {
    if (!informed) informed = `[ingelicht ${stamp}${change.informed ? ` ${change.informed}` : ""}]`;
    if (!final) final = `[definitief ${stamp}]`;
  }
  return [plainNote(note), informed, final].filter(Boolean).join(" ");
}

/** "Ingelicht 2 dec via WhatsApp", "Definitief 21 dec", "Weet nog niets". */
export function statusLabel(status: ShiftStatus): string {
  if (status.step === 2) return `Definitief${status.finalOn ? ` ${status.finalOn}` : ""}`;
  if (status.step === 1) return `Ingelicht${status.informedOn ? ` ${status.informedOn}` : ""}${status.via ? ` via ${status.via === "whatsapp" ? "WhatsApp" : "mail"}` : ""}`;
  return "Nog niet ingelicht";
}

/** The status of someone with more shifts: as far as the one that is least far. */
export function leastStatus(shifts: Array<Pick<RosterShift, "note">>): ShiftStatus {
  const all = shifts.map(statusOf);
  return all.reduce((least, s) => (s.step < least.step ? s : least), all[0] ?? { step: 0, informedOn: "", via: "", finalOn: "" });
}
