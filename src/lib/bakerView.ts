import type { Order } from "../types/order";
import { boxCount } from "../utils/boxes";
import { isDelivery, orderWindow, toHhmm } from "../features/routes/routeUtils";
import { isEarly } from "../features/routes/specials";

/*
 * Het bakkersoverzicht (#/bakker, Mark 21 december): de bakker kijkt zelf hoeveel er per leverdag gebakken moet
 * worden, zonder inloggen en zonder te bellen. Alleen aantallen: geen namen, adressen of bedragen.
 */

/** What the overview needs of an order; the script sends nothing more (bakerView in Code.gs). */
export type BakerOrder = Pick<Order, "deliveryDate" | "withRaisins" | "withoutRaisins" | "plannedTime" | "deliveryMoment" | "fulfilment" | "category" | "address">;

/** A business request that is not confirmed yet: it may still come on top. */
export interface BakerPending {
  date: string;
  withRaisins: number;
  withoutRaisins: number;
  /** "Vóór 9:00", "Tussen 9:00 en 15:00". */
  moment: string;
}

/** What was last passed on to the baker for a delivery day: the fixed number. */
export interface BakerShare {
  date: string;
  withRaisins: number;
  withoutRaisins: number;
  total: number;
  /** "2026-12-21 14:02:00". */
  at: string;
}

export interface BakerView {
  version: number;
  orders: BakerOrder[];
  pending: BakerPending[];
  shares: BakerShare[];
}

export interface BakerEarly {
  /** "09:00": has to be there before this time. */
  until: string;
  orders: number;
  oliebollen: number;
}

export interface BakerDay {
  date: string;
  withRaisins: number;
  withoutRaisins: number;
  total: number;
  orders: number;
  boxes: number;
  /** Deliveries with a fixed early time (before 10:00), earliest first: these leave first thing. */
  early: BakerEarly[];
  pending: { withRaisins: number; withoutRaisins: number; total: number; requests: number };
  share: BakerShare | null;
  /** Now minus the fixed number, per product; null when nothing was passed on yet. */
  diff: { withRaisins: number; withoutRaisins: number; total: number } | null;
}

/** The delivery days from `today` on that have orders, open requests or a fixed number, earliest first. */
export function bakerDays(view: BakerView, today: string): BakerDay[] {
  const dates = new Set<string>();
  for (const o of view.orders) if (o.deliveryDate >= today) dates.add(o.deliveryDate);
  for (const p of view.pending) if (p.date >= today) dates.add(p.date);
  for (const s of view.shares) if (s.date >= today) dates.add(s.date);

  return [...dates].sort().map((date) => {
    // Same count as the Bakkerij page (bakeCounts): every order of the day, pop-up stock included.
    const orders = view.orders.filter((o) => o.deliveryDate === date);
    const withRaisins = orders.reduce((sum, o) => sum + o.withRaisins, 0);
    const withoutRaisins = orders.reduce((sum, o) => sum + o.withoutRaisins, 0);
    const boxes = orders.reduce((sum, o) => sum + boxCount(o).total, 0);

    const early = new Map<number, BakerEarly>();
    for (const o of orders) {
      const order = o as Order;
      if (!isDelivery(order) || !isEarly(order)) continue;
      const until = orderWindow(order)[1];
      const row = early.get(until) ?? { until: toHhmm(until), orders: 0, oliebollen: 0 };
      row.orders += 1;
      row.oliebollen += o.withRaisins + o.withoutRaisins;
      early.set(until, row);
    }

    const open = view.pending.filter((p) => p.date === date);
    const pendingWith = open.reduce((sum, p) => sum + p.withRaisins, 0);
    const pendingWithout = open.reduce((sum, p) => sum + p.withoutRaisins, 0);

    const share = view.shares.find((s) => s.date === date) ?? null;
    return {
      date,
      withRaisins,
      withoutRaisins,
      total: withRaisins + withoutRaisins,
      orders: orders.length,
      boxes,
      early: [...early.entries()].sort((a, b) => a[0] - b[0]).map(([, row]) => row),
      pending: { withRaisins: pendingWith, withoutRaisins: pendingWithout, total: pendingWith + pendingWithout, requests: open.length },
      share,
      diff: share
        ? {
            withRaisins: withRaisins - share.withRaisins,
            withoutRaisins: withoutRaisins - share.withoutRaisins,
            total: withRaisins + withoutRaisins - share.total
          }
        : null
    };
  });
}

/** The link the baker opens: no login, the key is the access. */
export function bakerPath(key: string): string {
  return `/bakker?k=${encodeURIComponent(key)}`;
}
