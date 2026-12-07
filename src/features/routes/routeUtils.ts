import type { ChangeEntry, DashboardState, RosterShift, RouteInfo, Volunteer } from "../../types/dashboard";
import { routeChangedAfter } from "../../lib/orderChanges";
import { effectiveCourier } from "../../utils/orderUtils";
import type { Order } from "../../types/order";
import { OPTION_TIMES, PLANNING, ROUTE_START_TIMES } from "../../config";

/** One route per courier, day and dagdeel ("rit"); the dagdeel is left out when it is unknown. */
export function routeKey(date: string, courier: string, part = ""): string {
  return part ? `${date}|${courier}|${part}` : `${date}|${courier}`;
}

export const PARTS = ["ochtend", "middag", "avond"] as const;

/**
 * We deliver by car only. A route saved while the bike was still an option (vervoer "bicycling" in the Sheet)
 * has bike directions and bike times: it counts as stale until it is calculated again.
 */
export function isBikeRoute(route?: RouteInfo): boolean {
  return route?.mode === "bicycling";
}

const MONTHS = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];

/** "2026-12-18" → "18 december", the way dates appear in the volunteer form. */
export function formDay(isoDate: string): string {
  const [, m, d] = isoDate.split("-").map(Number);
  return m && d ? `${d} ${MONTHS[m - 1]}` : isoDate;
}

export function mentionsDay(option: string, day: string): boolean {
  const match = option.toLowerCase().match(/(\d{1,2})\s+([a-z]+)/);
  return match ? `${Number(match[1])} ${match[2]}` === day : false;
}

/** "ochtend", "middag" or "avond" from the order's time slot ("tussen 9:00 en 12:30") or planned time; "" when unknown. */
export function orderPart(order: Order): string {
  const named = (order.deliveryMoment ?? "").toLowerCase().match(/ochtend|middag|avond/)?.[0];
  if (named) return named;
  const time = (order.deliveryMoment ?? "").match(/(\d{1,2})[:.](\d{2})/) ?? order.plannedTime.match(/^(\d{1,2}):(\d{2})/);
  if (!time) return "";
  const hour = Number(time[1]);
  return hour < 12 ? "ochtend" : hour < 17 ? "middag" : "avond";
}

export function optionPart(option: string): string {
  return option.toLowerCase().match(/:\s*(ochtend|middag|avond)/)?.[1] ?? "";
}

/**
 * Signed up as autokoerier on this day (and dagdeel, when known). A signup as fietskoerier (from an earlier
 * season or the old form) no longer counts: transport is car only.
 */
export function signedUpOn(v: Volunteer, isoDate: string, part = ""): boolean {
  const day = formDay(isoDate);
  const fits = (o: string) => mentionsDay(o, day) && (!part || !optionPart(o) || optionPart(o) === part);
  return v.roles.autokoerier.wants && v.roles.autokoerier.days.some(fits);
}

/**
 * Courier volunteers for a delivery: first who signed up for that day and dagdeel (when the order
 * has one), then the other couriers. Someone who only ever signed up as fietskoerier stays in the
 * second group, so beheer can still ask them to drive.
 */
export function courierCandidates(volunteers: Volunteer[], isoDate: string, part = ""): { available: Volunteer[]; others: Volunteer[] } {
  const couriers = volunteers.filter((v) => v.roles.fietskoerier.wants || v.roles.autokoerier.wants);
  const isAvailable = (v: Volunteer) => signedUpOn(v, isoDate, part);
  const byName = (a: Volunteer, b: Volunteer) => a.name.localeCompare(b.name);
  return { available: couriers.filter(isAvailable).sort(byName), others: couriers.filter((v) => !isAvailable(v)).sort(byName) };
}

export function findVolunteer(volunteers: Volunteer[], name: string): Volunteer | undefined {
  const key = name.trim().toLowerCase();
  return volunteers.find((v) => v.name.trim().toLowerCase() === key);
}

/**
 * Goes out with a courier: a delivery, and pop-up stock that is brought to the pop-up (Mark, 7 december).
 * Pop-up stock is usually taken along by whoever runs the pop-up; it only counts as a delivery once it has
 * an address (a Sheet row without "Afhalen/Bezorgen" reads as bezorgen, so the address decides).
 */
export function isDelivery(o: Order): boolean {
  return o.fulfilment === "bezorgen" && (o.category !== "popup" || o.address.trim() !== "");
}

/** Orders that go out for delivery on a day (pickups, and pop-up stock without an address, excluded). */
export function deliveryOrders(state: DashboardState, date: string): Order[] {
  return state.orders.filter((o) => o.deliveryDate === date && isDelivery(o));
}

/** Stops in the optimised order when a route was computed, otherwise by planned time. */
export function orderedStops(orders: Order[], route?: RouteInfo): Order[] {
  const byTime = [...orders].sort((a, b) => a.plannedTime.localeCompare(b.plannedTime));
  if (!route) return byTime;
  const rank = new Map(route.orderIds.map((id, i) => [id, i]));
  return byTime.sort((a, b) => (rank.get(a.id) ?? 999) - (rank.get(b.id) ?? 999));
}

/**
 * A route is stale when its stops no longer match the orders, or (with the change log) when an
 * address, date or delivery choice of one of its stops was edited after it was calculated.
 * A route that was calculated for the bike is stale too.
 */
export function isRouteStale(orders: Order[], route?: RouteInfo, changes?: ChangeEntry[]): boolean {
  if (!route) return false;
  if (isBikeRoute(route)) return true;
  const ids = new Set(orders.map((o) => o.id));
  if (route.orderIds.length !== ids.size || route.orderIds.some((id) => !ids.has(id))) return true;
  return changes ? routeChangedAfter({ changes }, route) : false;
}

export function courierOrders(state: DashboardState, date: string, courier: string): Order[] {
  return deliveryOrders(state, date).filter((o) => effectiveCourier(o, state.meta[o.id]) === courier);
}

export function couriersOn(state: DashboardState, date: string): string[] {
  return Array.from(new Set(deliveryOrders(state, date).map((o) => effectiveCourier(o, state.meta[o.id])).filter(Boolean))).sort();
}

export function whatsappNumber(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) return digits.slice(1);
  if (digits.startsWith("06")) return `31${digits.slice(1)}`;
  // From Sheets without its 0 ("612345678"): still a Dutch mobile.
  if (/^6\d{8}$/.test(digits)) return `31${digits}`;
  if (digits.startsWith("00")) return digits.slice(2);
  return digits;
}

export interface Run {
  /** "ochtend", "middag", "avond" or "" (no dagdeel known). */
  part: string;
  orders: Order[];
}

/**
 * A courier's trips on a day: one per dagdeel. An order belongs to the trip whose computed route
 * has it (the planner may put an order without time slot in the afternoon), otherwise to the
 * dagdeel of its time slot; orders without either ride along with the first trip.
 */
export function courierRuns(state: DashboardState, date: string, courier: string): Run[] {
  const orders = courierOrders(state, date, courier);
  const routes = Object.values(state.routes).filter((r) => r.date === date && r.courier === courier);
  const partOf = (o: Order) => routes.find((r) => r.orderIds.includes(o.id))?.part || orderPart(o);
  const parts = PARTS.filter((p) => orders.some((o) => partOf(o) === p));
  if (parts.length === 0) return orders.length ? [{ part: "", orders }] : [];
  return parts.map((part, i) => ({ part, orders: orders.filter((o) => partOf(o) === part || (i === 0 && !PARTS.includes(partOf(o) as (typeof PARTS)[number]))) }));
}

/** The computed route of a trip: by its key, else the route that has its stops (also routes saved before trips had a dagdeel). */
export function runRoute(state: DashboardState, date: string, courier: string, run: Run, single: boolean): RouteInfo | undefined {
  const direct = state.routes[routeKey(date, courier, run.part)] ?? (single ? state.routes[routeKey(date, courier)] : undefined);
  if (direct) return direct;
  const ids = new Set(run.orders.map((o) => o.id));
  return Object.values(state.routes).find((r) => r.date === date && r.courier === courier && r.orderIds.some((id) => ids.has(id)));
}

/** Home address for routing ("Dorpsstraat 1, Aalsmeer"); "" when the volunteer gave none. */
export function homeAddress(v?: Volunteer): string {
  if (!v) return "";
  return [v.address.trim(), v.city.trim()].filter(Boolean).join(", ");
}

export interface Availability {
  part: string;
  /** Working window in minutes after midnight. */
  start: number;
  end: number;
}

export function toMinutes(hhmm: string): number {
  const m = hhmm.match(/^(\d{1,2})[:.](\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
}

export function toHhmm(minutes: number): string {
  const t = Math.round(minutes);
  return `${String(Math.floor(t / 60) % 24).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

/** Travel time in hours and whole minutes: 45 → "45 min", 60 → "1 uur", 87.4 → "1 uur 27 min". */
export function formatTravelTime(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} uur` : `${hours} uur ${rest} min`;
}

/** Window of a signup option: the Agenda time ("09:00–12:00") when set, else the default for the dagdeel. */
function optionWindow(option: string, part: string): [number, number] {
  const time = OPTION_TIMES[option.trim().toLowerCase()] ?? "";
  const m = time.match(/(\d{1,2}[:.]\d{2})\s*[–-]\s*(\d{1,2}[:.]\d{2})/);
  if (m) return [toMinutes(m[1]), toMinutes(m[2])];
  const [a, b] = PLANNING.partWindows[part] ?? PLANNING.partWindows[""];
  return [toMinutes(time) || toMinutes(a), toMinutes(b)];
}

/** Dagdelen a courier signed up for on a day (as autokoerier), with the working window. */
export function courierAvailability(v: Volunteer, isoDate: string): Availability[] {
  if (!v.roles.autokoerier.wants) return [];
  const day = formDay(isoDate);
  const byPart = new Map<string, Availability>();
  for (const option of v.roles.autokoerier.days) {
    if (!mentionsDay(option, day)) continue;
    const part = optionPart(option);
    const [start, end] = optionWindow(option, part);
    const slot = byPart.get(part) ?? { part, start, end };
    slot.start = Math.min(slot.start, start);
    slot.end = Math.max(slot.end, end);
    byPart.set(part, slot);
  }
  return Array.from(byPart.values()).sort((a, b) => a.start - b.start);
}

const personKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * Who is on the rooster for bezorgen on a day, with the times of their shift per dagdeel. Routes follows the
 * rooster: once someone is planned for bezorgen that day, only they drive. An empty map means nobody is
 * planned yet; then Routes falls back on who signed up.
 */
export function rosterCouriers(roster: RosterShift[] | undefined, isoDate: string): Map<string, { name: string; slots: Availability[] }> {
  const out = new Map<string, { name: string; slots: Availability[] }>();
  for (const s of roster ?? []) {
    if (s.date !== isoDate || s.role !== "autokoerier") continue;
    const entry = out.get(personKey(s.name)) ?? { name: s.name.trim(), slots: [] };
    entry.slots.push({ part: s.part, start: toMinutes(s.start), end: toMinutes(s.end) });
    entry.slots.sort((a, b) => a.start - b.start);
    out.set(personKey(s.name), entry);
  }
  return out;
}

/** When a courier can drive that day: their shifts on the rooster once the rooster has bezorgers, else their signup. */
export function drivesOn(v: Volunteer, isoDate: string, roster?: RosterShift[]): Availability[] {
  const planned = rosterCouriers(roster, isoDate);
  return planned.size > 0 ? planned.get(personKey(v.name))?.slots ?? [] : courierAvailability(v, isoDate);
}

/** On the rooster for bezorgen that day (and dagdeel, when both are known). */
export function onRoster(roster: RosterShift[] | undefined, isoDate: string, name: string, part = ""): boolean {
  const slots = rosterCouriers(roster, isoDate).get(personKey(name))?.slots ?? [];
  return slots.some((s) => !part || !s.part || s.part === part);
}

/**
 * Departure of a trip that has no saved route yet: the start of the courier's shift on the rooster, else of
 * the dagdeel they signed up for, else the default for the dagdeel.
 */
export function defaultStart(volunteers: Volunteer[], isoDate: string, courier: string, part: string, roster?: RosterShift[]): string {
  const v = findVolunteer(volunteers, courier);
  const slot = v ? drivesOn(v, isoDate, roster).find((a) => a.part === part) : undefined;
  return slot ? toHhmm(slot.start) : ROUTE_START_TIMES[part] ?? ROUTE_START_TIMES[""];
}

/** Time window of an order from "tussen 9:00 en 12:30", "vóór 10:00", "na 14:00" or the planned time. */
export function orderWindow(order: Order): [number, number] {
  const text = (order.deliveryMoment ?? "").toLowerCase();
  const times = Array.from(text.matchAll(/(\d{1,2})[:.](\d{2})/g)).map((m) => Number(m[1]) * 60 + Number(m[2]));
  if (/v[oó]{2}r/.test(text) && times.length) return [0, times[0]];
  if (/\bna\b|vanaf/.test(text) && times.length) return [times[0], 24 * 60];
  if (times.length >= 2) return [times[0], times[1]];
  const planned = toMinutes(order.plannedTime);
  if (!Number.isNaN(planned)) return [planned - 30, planned + 30];
  return [0, 24 * 60];
}
