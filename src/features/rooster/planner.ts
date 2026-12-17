import type { DragEvent } from "react";
import type { BarTimesInput, NeededInput, RosterShift, RosterShiftInput, Volunteer } from "../../types/dashboard";
import type { Lane } from "./roster";
import type { DayDemand } from "./demand";
import type { ShiftStatus, StatusChange, Via } from "./status";

/** What the orders of now ask from one shift. */
export interface LaneDemand {
  needed: number;
  /** ["bezorger", "bezorgers"] */
  unit: [string, string];
  /** "7 gewone stops en 3 specials" */
  why: string;
}

/** A message that is ready for someone, with the links that open WhatsApp and the mail program. */
export interface Message {
  message: string;
  whatsapp: string;
  /** "" when we have no e-mail address. */
  mail: string;
  hasPhone: boolean;
}

/** One order of a day, as the Rooster shows it under "Bestellingen" (Raquel, 7 december). */
export interface DayOrderLine {
  id: string;
  /** Customer or pop-up. */
  name: string;
  pieces: number;
  /** Goes out with a courier, or is picked up (pop-up stock that goes along with the pop-up counts as picked up). */
  delivery: boolean;
  popup: boolean;
  /** The time slot or planned time; "" when unknown. */
  time: string;
  /** The courier of a delivery; "" when nobody is assigned yet. */
  courier: string;
  special: boolean;
}

/** What is being dragged: someone from the list of available people, or a planned shift. */
export type Drag = { kind: "person"; name: string } | { kind: "shift"; id: string };

export interface DropProps {
  onDragEnter: (e: DragEvent) => void;
  onDragOver: (e: DragEvent) => void;
  onDragLeave: (e: DragEvent) => void;
  onDrop: (e: DragEvent) => void;
}

/** Everything the week and the day view share: the data, what is being dragged and the changes. */
export interface Planner {
  roster: RosterShift[];
  /** One entry per person, by name. */
  persons: Volunteer[];
  person: (name: string) => Volunteer | undefined;
  /** First name, or the full name when two people share a first name. */
  shortName: (name: string) => string;
  lanesOn: (date: string) => Lane[];
  drag: Drag | null;
  /** Key of the drop target under the pointer. */
  over: string | null;
  startDrag: (e: DragEvent, drag: Drag) => void;
  endDrag: () => void;
  /** Props that make an element a drop target. */
  target: (key: string, onDrop: (drag: Drag) => void) => DropProps;
  /** Put what is dragged on this shift: plans a person, or moves a planned shift. */
  dropOn: (lane: Lane, drag: Drag) => void;
  assign: (name: string, lane: Lane) => void;
  save: (shift: RosterShiftInput) => void;
  remove: (id: string) => void;
  setNeeded: (entries: NeededInput[]) => void;
  /** The times of one bar event: when the helpers are there and when the event itself runs. */
  setBarTimes: (input: BarTimesInput) => void;
  openPerson: (name: string) => void;
  /** What the orders of a day ask for. */
  dayDemand: (date: string) => DayDemand;
  /** The orders of a day, in the order of the clock: the same ones dayDemand counts. */
  dayOrders: (date: string) => DayOrderLine[];
  /** People the orders ask for on this shift (bezorgen, inpakken); null for the bar and for days without orders. */
  demand: (lane: Lane) => LaneDemand | null;
  /**
   * Couriers who have deliveries of this day and dagdeel on Routes but no bezorg-shift here (planned before
   * Routes and the Rooster were linked, or in a browser that still ran the old platform); Raquel, 7 december.
   */
  couriersFromRoutes: (lane: Lane) => string[];
  /** How many people signed up for this shift. */
  signedUp: (lane: Lane) => number;
  /** The final briefing for someone planned on a day: times, the packing work or the route. */
  briefing: (name: string, date: string) => Message;
  /** The first message: that they are planned, for these shifts, without a route. */
  notice: (name: string, shifts: RosterShift[]) => Message;
  /** Does someone know about a shift: nothing yet, ingelicht or definitief. */
  status: (shift: RosterShift) => ShiftStatus;
  /** Sets that status on shifts; `via` is how they were told. */
  mark: (shifts: RosterShift[], change: StatusChange) => void;
  today: string;
  /** Mails who is planned and has not heard yet: everyone, or only these shifts (needs the script of 3 december). */
  mailNew: (shifts?: RosterShift[]) => void;
  mailing: boolean;
}

export type { Via };
