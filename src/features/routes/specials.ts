import type { BusinessOrder } from "../../types/business";
import type { Order } from "../../types/order";
import { BUSINESS_DEFAULTS, PLANNING, SPECIALS } from "../../config";
import { orderWindow } from "./routeUtils";

/*
 * Specials: deliveries that do not fit a normal trip and get a courier of their own (planningscall
 * 1 december and the list of Raquel: big orders, other delivery times, hard to reach, far away).
 * Until the Sheet has a column for a hand-set label, the platform recognises them by four things it
 * can see in the order: size, distance, the inner city of Amsterdam and a fixed early time.
 * An early delivery ("vóór 10:00") is one because Google Maps picks the shortest order of a trip and
 * does not know the time: only as a trip of its own it is sure to be there in time.
 */

export type SpecialKind = "vroeg" | "groot" | "ver" | "binnenstad";

export interface SpecialReason {
  kind: SpecialKind;
  /** Short label for a badge: "Groot". */
  label: string;
  /** What makes it one: "1.500 oliebollen". */
  detail: string;
}

const pieces = (o: Order) => o.withRaisins + o.withoutRaisins;
const clock = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
const sameTown = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** "zone1", "zone2" or "zone3" from the column bezorgomgeving, else from the town; "" when neither says anything. */
export function orderZone(order: Order): "zone1" | "zone2" | "zone3" | "" {
  const area = (order.deliveryArea ?? "").toLowerCase();
  if (/zone\s*1|amsterdam\/aalsmeer/.test(area)) return "zone1";
  if (/zone\s*2/.test(area)) return "zone2";
  if (/zone\s*3|buiten/.test(area)) return "zone3";
  if (!order.city.trim()) return "";
  if (BUSINESS_DEFAULTS.zones.zone1.some((t) => sameTown(t, order.city))) return "zone1";
  if (BUSINESS_DEFAULTS.zones.zone2.some((t) => sameTown(t, order.city))) return "zone2";
  return "";
}

/** Amsterdam en omgeving: there a trip takes up to PLANNING.maxStops.regio stops. */
export function inRegion(order: Order): boolean {
  return orderZone(order) === "zone1";
}

/** Asked for a fixed early time ("vóór 10:00"): a special, and the first stop of its trip. */
export function isEarly(order: Order): boolean {
  return orderWindow(order)[1] <= PLANNING.earlyUntil;
}

/** "hooguit 3 stops per rit", or with a different number outside Amsterdam en omgeving. */
export function stopsRule(): string {
  const { regio, daarbuiten } = PLANNING.maxStops;
  return regio === daarbuiten ? `hooguit ${regio} stops per rit` : `hooguit ${regio} stops per rit in Amsterdam en omgeving, ${daarbuiten} met een adres daarbuiten`;
}

/** Most stops a trip with these orders may have. */
export function maxStopsFor(orders: Order[]): number {
  return orders.every(inRegion) ? PLANNING.maxStops.regio : PLANNING.maxStops.daarbuiten;
}

/** Why an order is a special; empty for a normal delivery. `business` is the request it came from, when it is one. */
export function specialReasons(order: Order, business?: BusinessOrder): SpecialReason[] {
  const reasons: SpecialReason[] = [];
  if (isEarly(order)) reasons.push({ kind: "vroeg", label: "Vroeg", detail: `vóór ${clock(orderWindow(order)[1])}` });
  const n = pieces(order);
  if (n > PLANNING.capacity) reasons.push({ kind: "groot", label: "Groot", detail: `${n.toLocaleString("nl-NL")} oliebollen` });

  const km = business?.totals.deliveryKm;
  if (km && km >= SPECIALS.farKm) reasons.push({ kind: "ver", label: "Ver weg", detail: `± ${Math.round(km).toLocaleString("nl-NL")} km enkele reis` });
  else if (!km && /zone\s*3|buiten/.test((order.deliveryArea ?? "").toLowerCase())) reasons.push({ kind: "ver", label: "Ver weg", detail: "zone 3, afstand onbekend" });

  const postcode = order.postalCode.replace(/\s/g, "").slice(0, 4);
  if (SPECIALS.centrePostcodes.includes(postcode)) reasons.push({ kind: "binnenstad", label: "Binnenstad", detail: `Amsterdam-centrum (${postcode})` });
  return reasons;
}

/** Special reasons per order id, for the orders that have any. */
export function specialsOf(orders: Order[], business: BusinessOrder[]): Map<string, SpecialReason[]> {
  const byId = new Map(business.map((b) => [b.id, b]));
  const out = new Map<string, SpecialReason[]>();
  for (const o of orders) {
    const reasons = specialReasons(o, byId.get(o.id));
    if (reasons.length > 0) out.set(o.id, reasons);
  }
  return out;
}

/** The time a customer asked for at the latest ("10:00"); "" when the order has no end time. */
export function deadline(order: Order): string {
  const until = orderWindow(order)[1];
  return until >= 24 * 60 ? "" : clock(until);
}

/** Minutes a stop arrives after the time the customer asked for; 0 when it is in time or has no time. */
export function minutesLate(order: Order, eta: string): number {
  const m = eta.match(/^(\d{1,2}):(\d{2})/);
  const until = orderWindow(order)[1];
  if (!m || until >= 24 * 60) return 0;
  return Math.max(0, Number(m[1]) * 60 + Number(m[2]) - until);
}

/** A stop that is planned after the time the customer asked for (five minutes do not count): that time, else "". */
export function lateBy(order: Order, eta: string): string {
  return minutesLate(order, eta) > 5 ? deadline(order) : "";
}

/**
 * The departure that gets every stop of a calculated trip there in time: as much earlier as the latest
 * stop is late, with five minutes to spare, on a round five minutes. "" when nothing is late.
 */
export function earlierStart(orders: Order[], route: { startTime: string; orderIds: string[]; stopTimes: string[] }): string {
  const late = Math.max(0, ...orders.map((o) => (minutesLate(o, route.stopTimes[route.orderIds.indexOf(o.id)] ?? "") > 5 ? minutesLate(o, route.stopTimes[route.orderIds.indexOf(o.id)] ?? "") : 0)));
  const m = route.startTime.match(/^(\d{1,2}):(\d{2})/);
  if (!late || !m) return "";
  const start = Math.floor((Number(m[1]) * 60 + Number(m[2]) - late - 5) / 5) * 5;
  return start < 0 ? "" : `${String(Math.floor(start / 60)).padStart(2, "0")}:${String(start % 60).padStart(2, "0")}`;
}
