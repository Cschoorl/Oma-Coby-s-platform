import type { DashboardState, RosterShift, RosterShiftInput } from "../../types/dashboard";
import type { Via } from "../rooster/status";
import { withStatus } from "../rooster/status";
import { laneKey, lanesOn, nameKey, newShift, parseTime, type Lane } from "../rooster/roster";
import { PLANNING } from "../../config";
import { onRoster } from "./routeUtils";

/*
 * Routes and the Rooster say the same (Raquel, 7 december). Whoever gets deliveries on Routes stands on the
 * Rooster for bezorgen that dagdeel: choosing them here adds the shift when it is missing. Sending the route
 * from Routes marks that shift definitief, like the briefing from the Rooster does. Taking someone off their
 * stops leaves the shift: whether they still come is the planner's call.
 */

/** This person's bezorg-shifts on a day; with a dagdeel only those that cover it (a shift without one covers the day). */
export function courierShifts(roster: RosterShift[] | undefined, date: string, name: string, part = ""): RosterShift[] {
  return (roster ?? []).filter((s) => s.date === date && s.role === "autokoerier" && nameKey(s.name) === nameKey(name) && (!part || !s.part || s.part === part));
}

/** The bezorg-dienst of a dagdeel: the standard shift of that day, else the default window of the dagdeel. */
export function courierLane(state: DashboardState, date: string, part: string): Lane {
  const lanes = lanesOn(date, state.agenda, state.roster ?? []).filter((l) => l.role === "autokoerier");
  const lane = lanes.find((l) => l.part === part && l.option) ?? lanes.find((l) => l.part === part) ?? lanes.find((l) => !l.part && l.option);
  if (lane) return lane;
  const [start, end] = PLANNING.partWindows[part] ?? PLANNING.partWindows[""];
  return { key: laneKey({ date, role: "autokoerier", part }), date, role: "autokoerier", part, option: "", start: parseTime(start) || start, end: parseTime(end) || end, location: "", needed: 0 };
}

/**
 * The shift to add so that this courier stands on the Rooster for these deliveries; null when they already do.
 * An order without a time slot rides along in the morning, as on the Rooster (demand.ts).
 */
export function missingShift(state: DashboardState, date: string, courier: string, part: string, note = ""): RosterShiftInput | null {
  const name = courier.trim();
  if (!name || onRoster(state.roster, date, name, part)) return null;
  return { ...newShift(courierLane(state, date, part || "ochtend"), name), note };
}

/**
 * The shifts to save once the route went out to this courier: their shifts of that dagdeel on definitief
 * (and ingelicht, `via` says how), or one new shift with that status when they were not on the Rooster yet.
 */
export function routeSentShifts(state: DashboardState, date: string, courier: string, part: string, via: Via, today: string): RosterShiftInput[] {
  const shifts = courierShifts(state.roster, date, courier, part);
  if (shifts.length === 0) {
    const shift = missingShift(state, date, courier, part, withStatus("", { informed: via, final: true }, today));
    return shift ? [shift] : [];
  }
  const out: RosterShiftInput[] = [];
  for (const { by: _by, at: _at, ...shift } of shifts) {
    const note = withStatus(shift.note, { informed: via, final: true }, today);
    if (note !== shift.note) out.push({ ...shift, note });
  }
  return out;
}
