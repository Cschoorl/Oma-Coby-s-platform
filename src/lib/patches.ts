import type { BakeShare, DashboardState, NeededInput, PackingState, RosterShiftInput, PrintRequest, Volunteer } from "../types/dashboard";
import { emptyPacking } from "../types/dashboard";
import type { BusinessStatus } from "../types/business";
import { businessToOrder } from "../features/business/business";

/** Local time as the script writes it ("2026-12-30 09:12:00"). */
function stamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function packing(orderId: string, change: (p: PackingState) => Partial<PackingState>) {
  return (s: DashboardState): DashboardState => {
    const current = s.packing[orderId] ?? emptyPacking;
    return { ...s, packing: { ...s.packing, [orderId]: { ...current, ...change(current) } } };
  };
}

/** What the screen shows right after a click, before the Sheet confirms it (same rules as the script). */
export const patches = {
  claim: (orderId: string, name: string) => packing(orderId, () => ({ claimedBy: name, claimedAt: stamp() })),
  release: (orderId: string) => packing(orderId, () => ({ claimedBy: "", claimedAt: "", met: false, zonder: false, totaal: false })),
  checkPart: (orderId: string, part: "met" | "zonder" | "totaal", done: boolean) =>
    packing(orderId, () => ({ [part]: done, ...(part !== "totaal" && !done ? { totaal: false } : {}) })),
  complete: (orderId: string, name: string) => packing(orderId, () => ({ packedBy: name, packedAt: stamp() })),
  reopen: (orderId: string, name: string) => packing(orderId, () => ({ packedBy: "", packedAt: "", claimedBy: name, claimedAt: stamp() })),
  /** Labels on their way to the printstation; the ids "nieuw…" are never printed from (the station waits for the Sheet). */
  printRequest: (items: PrintRequest[], name: string) => (s: DashboardState): DashboardState => ({
    ...s,
    printJobs: [...items.map((item, i) => ({ id: `nieuw-${Date.now()}-${i}`, ...item, by: name, at: stamp(), printedAt: "", printedBy: "", error: "" })), ...(s.printJobs ?? [])]
  }),
  /** The printstation was switched off on purpose: the phones see that right away. */
  stationOff: () => (s: DashboardState): DashboardState => ({ ...s, printStation: null }),
  packNote: (itemId: string, name: string, done: boolean) => (s: DashboardState): DashboardState => {
    const packNotes = { ...(s.packNotes ?? {}) };
    if (done) packNotes[itemId] = { by: name, at: stamp() };
    else delete packNotes[itemId];
    return { ...s, packNotes };
  },
  bakeShare: (share: { date: string; withRaisins: number; withoutRaisins: number; channel: BakeShare["channel"]; note?: string }, name: string) => (s: DashboardState): DashboardState => ({
    ...s,
    bakeShares: [{ id: "nieuw", ...share, total: share.withRaisins + share.withoutRaisins, by: name, at: stamp() }, ...(s.bakeShares ?? [])]
  }),
  rosterSave: (shifts: RosterShiftInput[], name: string) => (s: DashboardState): DashboardState => ({
    ...s,
    roster: [...(s.roster ?? []).filter((r) => !shifts.some((shift) => shift.id === r.id)), ...shifts.map((shift) => ({ ...shift, by: name, at: stamp() }))]
  }),
  rosterRemove: (ids: string[]) => (s: DashboardState): DashboardState => ({ ...s, roster: (s.roster ?? []).filter((r) => !ids.includes(r.id)) }),
  /** A signup moves between the volunteers and the switched-off list. */
  volunteerActive: (id: string, active: boolean) => (s: DashboardState): DashboardState => {
    const off = s.volunteersOff ?? [];
    const v = (active ? off : s.volunteers).find((x) => x.id === id);
    if (!v) return s;
    const without = (list: Volunteer[]) => list.filter((x) => x.id !== id);
    return active
      ? { ...s, volunteers: [...s.volunteers, v], volunteersOff: without(off) }
      : { ...s, volunteers: without(s.volunteers), volunteersOff: [...off, v] };
  },
  needed: (entries: NeededInput[]) => (s: DashboardState): DashboardState => ({
    ...s,
    agenda: [
      ...s.agenda.filter((a) => !entries.some((e) => e.date === a.date && e.role === a.role && e.part === a.part)),
      ...entries.map((e) => ({ ...e, time: "", location: "" }))
    ]
  }),
  /** Beheer › Zakelijk: confirmed means the request counts as an order at once; taking it back removes that order. */
  businessStatus: (id: string, status: BusinessStatus, reason: string, name: string) => (s: DashboardState): DashboardState => {
    const current = (s.business ?? []).find((b) => b.id === id);
    if (!current) return s;
    const next = { ...current, status, reason: status === "afgewezen" ? reason.trim() : "", handledBy: status === "nieuw" ? "" : name, handledAt: status === "nieuw" ? "" : stamp() };
    const business = s.business.map((b) => (b.id === id ? next : b));
    // An order with this number in the order list itself is not ours to add or remove.
    if (current.status !== "bevestigd" && s.orders.some((o) => o.id === id)) return { ...s, business };
    const others = s.orders.filter((o) => o.id !== id);
    const counts = status === "bevestigd" && next.totals.oliebollen > 0;
    return { ...s, business, orders: counts ? [...others, businessToOrder(next)] : others };
  },
  delivered: (orderId: string, name: string, delivered: boolean) => (s: DashboardState): DashboardState => {
    const delivery = { ...s.delivery };
    if (delivered) delivery[orderId] = { deliveredBy: name, deliveredAt: stamp() };
    else delete delivery[orderId];
    return { ...s, delivery };
  }
};
