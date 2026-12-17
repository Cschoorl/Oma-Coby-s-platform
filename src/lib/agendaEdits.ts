import type { AgendaSlot, BarTimesInput, NeededInput } from "../types/dashboard";

const sameMoment = (a: Pick<AgendaSlot, "date" | "role" | "part">, b: Pick<AgendaSlot, "date" | "role" | "part">) =>
  a.date === b.date && a.role === b.role && (a.part || "") === (b.part || "");

/**
 * The agenda after Beheer › Rooster set "nodig", like setNeeded in the script: it fills the column on every row of
 * that moment (or adds one), and leaves the times and the location of that row alone.
 */
export function withNeeded(agenda: AgendaSlot[], entries: NeededInput[]): AgendaSlot[] {
  const next = agenda.map((a) => {
    const e = entries.find((x) => sameMoment(x, a));
    return e ? { ...a, needed: e.needed } : a;
  });
  const added = entries.filter((e) => !agenda.some((a) => sameMoment(e, a))).map((e): AgendaSlot => ({ ...e, time: "", location: "" }));
  return [...next, ...added];
}

/**
 * The agenda after Beheer › Rooster set the times of one bar event, like setBarTimes in the script: on every bar row
 * of that day (or one new row), the helpers' time in "tijd" and the event's own time in "evenement".
 */
export function withBarTimes(agenda: AgendaSlot[], input: BarTimesInput): AgendaSlot[] {
  const moment = { date: input.date, role: "oliebollenbar" as const, part: "" };
  if (agenda.some((a) => sameMoment(a, moment))) {
    return agenda.map((a) => (sameMoment(a, moment) ? { ...a, time: input.time, event: input.event } : a));
  }
  return [...agenda, { ...moment, time: input.time, event: input.event, location: "", needed: null }];
}
