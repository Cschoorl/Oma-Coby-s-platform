import type { RosterShift, Volunteer } from "../../types/dashboard";
import { canDo, laneKey, nameKey, type Lane } from "./roster";

/*
 * A proposal for the rooster from the orders (planningscall 1 december, list of Raquel). The rules, as
 * you would explain them to someone new:
 *   1. Only shifts the orders ask for: bezorgen and inpakken on days that have orders. The bar has
 *      no orders, so that stays hand work.
 *   2. A shift gets as many people as the orders of now ask for; who already stands there stays.
 *   3. Only people who signed up for that shift. When that is not enough: people who signed up for that
 *      day and said "put me where you need me" (bezorgen only with a car of their own).
 *   4. Who can come on the fewest days goes first; between equals who is planned least.
 *   5. Nobody twice on one day, and nobody more days than they want.
 *   6. The shift with the least choice is filled first, so a scarce day does not lose its only candidate.
 * The planner sees the reason per name and decides: nothing is saved until they take the proposal over.
 */

export interface Pick {
  lane: Lane;
  name: string;
  /** "kan alleen deze dag" */
  why: string;
}

export interface ShiftPlan {
  lane: Lane;
  asked: number;
  /** Already on the rooster for this shift. */
  planned: number;
  picks: Pick[];
  /** Still missing after the proposal. */
  missing: number;
}

export interface ProposalInput {
  /** Every shift from today on. */
  lanes: Lane[];
  /** People the orders ask for on a shift; 0 when the orders ask nothing. */
  asked: (lane: Lane) => number;
  roster: RosterShift[];
  persons: Volunteer[];
  /** 0 = the fixed order; another number shuffles who goes first among people who can come on as many days. */
  shuffle?: number;
}

const days = (n: number) => (n === 1 ? "kan alleen deze dag" : `kan ${n} dagen`);

/** A steady pseudo-random number per name and round, so one round always gives the same proposal. */
function dice(name: string, round: number): number {
  let h = round * 2654435761;
  for (const c of name) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967296;
}

export function proposeRoster({ lanes, asked, roster, persons, shuffle = 0 }: ProposalInput): ShiftPlan[] {
  const byDate = new Map<string, Lane[]>();
  for (const lane of lanes) byDate.set(lane.date, [...(byDate.get(lane.date) ?? []), lane]);

  // On how many of the coming days someone can come, for any task.
  const freeDays = new Map(persons.map((v) => [nameKey(v.name), new Set(lanes.filter((l) => canDo(v, l)).map((l) => l.date)).size]));
  // Planned days per person, the proposal included as it grows.
  const plannedOn = new Map<string, Set<string>>();
  for (const s of roster) plannedOn.set(nameKey(s.name), (plannedOn.get(nameKey(s.name)) ?? new Set()).add(s.date));
  const daysOf = (v: Volunteer) => plannedOn.get(nameKey(v.name)) ?? new Set<string>();

  const free = (v: Volunteer, lane: Lane) => {
    const max = v.planning?.maxShifts ?? 0;
    return !daysOf(v).has(lane.date) && (!max || daysOf(v).size < max);
  };
  const signedUp = (v: Volunteer, lane: Lane) => canDo(v, lane) && free(v, lane) && (lane.role !== "autokoerier" || v.planning?.driving !== "rijbewijs");
  const flexible = (v: Volunteer, lane: Lane) =>
    Boolean(v.planning?.flexible) && !canDo(v, lane) && free(v, lane) && (byDate.get(lane.date) ?? []).some((l) => canDo(v, l)) && (lane.role !== "autokoerier" || v.planning?.driving === "auto");
  const fewestFirst = (a: Volunteer, b: Volunteer) =>
    (freeDays.get(nameKey(a.name)) ?? 0) - (freeDays.get(nameKey(b.name)) ?? 0) ||
    (shuffle ? dice(a.name, shuffle) - dice(b.name, shuffle) : daysOf(a).size - daysOf(b).size || a.name.localeCompare(b.name, "nl"));

  const plans: ShiftPlan[] = lanes
    .filter((lane) => lane.option && (lane.role === "autokoerier" || lane.role === "inpakken") && asked(lane) > 0)
    .map((lane) => ({ lane, asked: asked(lane), planned: roster.filter((s) => laneKey(s) === lane.key).length, picks: [], missing: 0 }));

  const gap = (plan: ShiftPlan) => Math.max(0, plan.asked - plan.planned - plan.picks.length);
  const room = (plan: ShiftPlan) => persons.filter((v) => signedUp(v, plan.lane)).length - gap(plan);
  const pick = (plan: ShiftPlan, v: Volunteer, why: string) => {
    plan.picks.push({ lane: plan.lane, name: v.name, why });
    plannedOn.set(nameKey(v.name), new Set(daysOf(v)).add(plan.lane.date));
  };

  for (const plan of [...plans].sort((a, b) => room(a) - room(b) || a.lane.date.localeCompare(b.lane.date))) {
    for (const v of persons.filter((x) => signedUp(x, plan.lane)).sort(fewestFirst)) {
      if (gap(plan) === 0) break;
      if (signedUp(v, plan.lane)) pick(plan, v, days(freeDays.get(nameKey(v.name)) ?? 0));
    }
  }
  // Second round: who said "put me where you need me" and is free that day.
  for (const plan of plans) {
    for (const v of persons.filter((x) => flexible(x, plan.lane)).sort(fewestFirst)) {
      if (gap(plan) === 0) break;
      if (flexible(v, plan.lane)) pick(plan, v, `inzetbaar waar nodig, ${days(freeDays.get(nameKey(v.name)) ?? 0)}`);
    }
    plan.missing = gap(plan);
  }
  return plans.sort((a, b) => a.lane.date.localeCompare(b.lane.date) || a.lane.start.localeCompare(b.lane.start, "nl", { numeric: true }));
}
