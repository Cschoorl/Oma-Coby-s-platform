import { MAX_PER_DOOS } from "../config";
import type { Order } from "../types/order";

export type BoxKind = "met" | "zonder";

export interface Box {
  kind: BoxKind;
  /** Oliebollen in this box; 0 for an extra box the packer added. */
  count: number;
  /** 1-based number within the whole order: MET boxes first, then ZONDER. */
  number: number;
  /** Boxes in the whole order. */
  total: number;
}

/** Fewest boxes that keep every box at or under the maximum. */
export function minBoxes(pieces: number, max = MAX_PER_DOOS): number {
  return pieces > 0 ? Math.ceil(pieces / max) : 0;
}

/**
 * Splits `pieces` over boxes the way packers fill them (Inpakken, 14 december): full boxes first, the rest in one
 * last box (120 → 50, 50, 20; 355 → seven of 50 and one of 5). Never spread evenly. When the packer asks for more
 * boxes than that, each extra box is a 0: a label that only says "extra", because nobody knows what went in.
 * Fewer than the minimum is raised to it.
 */
export function splitPieces(pieces: number, boxes = minBoxes(pieces), max = MAX_PER_DOOS): number[] {
  if (pieces <= 0) return [];
  const rest = pieces % max;
  const filled = [...Array.from({ length: Math.floor(pieces / max) }, () => max), ...(rest ? [rest] : [])];
  return [...filled, ...Array.from({ length: Math.max(0, boxes - filled.length) }, () => 0)];
}

/** "12 × 50 + 41" or "2 × 50 + 20 + 1 extra": a split in a few words, equal boxes together. */
export function splitText(split: number[]): string {
  const runs: Array<[number, number]> = [];
  for (const count of split) {
    const last = runs[runs.length - 1];
    if (last && last[0] === count) last[1] += 1;
    else runs.push([count, 1]);
  }
  return runs.map(([count, n]) => (count === 0 ? `${n} extra` : n > 1 ? `${n} × ${count}` : `${count}`)).join(" + ");
}

/** The boxes of one order with their numbering; `counts` overrides the number of boxes per kind. */
export function orderBoxes(order: Pick<Order, "withRaisins" | "withoutRaisins">, counts?: Partial<Record<BoxKind, number>>): Box[] {
  const met = splitPieces(order.withRaisins, counts?.met);
  const zonder = splitPieces(order.withoutRaisins, counts?.zonder);
  const total = met.length + zonder.length;
  return [
    ...met.map((count, i) => ({ kind: "met" as const, count, number: i + 1, total })),
    ...zonder.map((count, i) => ({ kind: "zonder" as const, count, number: met.length + i + 1, total }))
  ];
}

/**
 * How many boxes an order leaves the loods in: what the packer printed labels for (`printed`, boxes per kind),
 * otherwise the fewest that fit. `text` reads "3 dozen: 2 MET, 1 ZONDER" or "1 doos MET".
 */
export function boxCount(order: Pick<Order, "withRaisins" | "withoutRaisins">, printed?: Partial<Record<BoxKind, number>>): { total: number; met: number; zonder: number; text: string } {
  const boxes = orderBoxes(order, printed);
  const met = boxes.filter((b) => b.kind === "met").length;
  const zonder = boxes.length - met;
  const doos = (n: number) => `${n} ${n === 1 ? "doos" : "dozen"}`;
  const text = met && zonder ? `${doos(boxes.length)}: ${met} MET, ${zonder} ZONDER` : boxes.length ? `${doos(boxes.length)} ${met ? "MET" : "ZONDER"}` : "";
  return { total: boxes.length, met, zonder, text };
}
