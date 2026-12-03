import type { DashboardState } from "../../types/dashboard";
import { PLANNING } from "../../config";
import { deliveryOrders, orderPart } from "../routes/routeUtils";
import { inRegion, specialsOf } from "../routes/specials";

/*
 * What the orders of a day ask from the rooster (planningscall 1 december): how many couriers the
 * deliveries need, by the same rules as the route planner. A trip takes PLANNING.maxStops.regio stops
 * in Amsterdam en omgeving and PLANNING.maxStops.daarbuiten once it leaves; every special is a
 * courier of its own. Orders only come in, so this number only goes up.
 * Inpakken: two inpakkers on a day with orders, three on the days Raquel expects the peak
 * (PLANNING.packers, from her message of 2 december).
 */

export interface CourierDemand {
  needed: number;
  /** Normal stops in Amsterdam en omgeving, and outside it. */
  regio: number;
  buiten: number;
  specials: number;
}

export interface DayDemand {
  /** Everything that is packed that day: deliveries, pickups and pop-up stock. */
  orders: number;
  pieces: number;
  deliveries: number;
  specials: number;
  /** Inpakkers the oliebollen of that day ask for. */
  packers: number;
  /** Per dagdeel of the bezorgdienst ("ochtend", "middag"). */
  couriers: Record<string, CourierDemand>;
}

const empty = (): CourierDemand => ({ needed: 0, regio: 0, buiten: 0, specials: 0 });

export function demandOn(state: DashboardState, date: string): DayDemand {
  const all = state.orders.filter((o) => o.deliveryDate === date);
  const deliveries = deliveryOrders(state, date);
  const specials = specialsOf(deliveries, state.business ?? []);
  const couriers: Record<string, CourierDemand> = {};
  for (const o of deliveries) {
    // No time slot rides along in the morning, like on Routes; there is no evening shift.
    const part = orderPart(o) === "ochtend" || !orderPart(o) ? "ochtend" : "middag";
    const d = (couriers[part] ??= empty());
    if (specials.has(o.id)) d.specials += 1;
    else if (inRegion(o)) d.regio += 1;
    else d.buiten += 1;
  }
  for (const d of Object.values(couriers)) d.needed = Math.ceil(d.regio / PLANNING.maxStops.regio) + Math.ceil(d.buiten / PLANNING.maxStops.daarbuiten) + d.specials;
  const pieces = all.reduce((sum, o) => sum + o.withRaisins + o.withoutRaisins, 0);
  return {
    orders: all.length,
    pieces,
    packers: pieces > 0 ? (PLANNING.packers.peakDays.includes(date) ? PLANNING.packers.peak : PLANNING.packers.base) : 0,
    deliveries: deliveries.length,
    specials: specials.size,
    couriers
  };
}

/** "7 gewone stops en 3 specials" */
export function describeDemand(d: CourierDemand): string {
  const stops = d.regio + d.buiten;
  const parts = [
    stops ? `${stops} ${stops === 1 ? "gewone stop" : "gewone stops"}${d.buiten ? ` (${d.buiten} buiten Amsterdam en omgeving)` : ""}` : "",
    d.specials ? `${d.specials} ${d.specials === 1 ? "special" : "specials"}` : ""
  ].filter(Boolean);
  return parts.join(" en ");
}
