import type { BusinessOrder } from "./business";
import type { WallEntry } from "./wallOfFame";
import type { Order } from "./order";

/**
 * "helper" is anyone who helps in another way (events, techniek): they only hand in costs and see nothing
 * of the orders, routes or volunteers.
 */
export type Role = "beheer" | "inpakker" | "bezorger" | "helper";

export type NoteStatus = "nieuw" | "beoordeeld";
/**
 * "verzonden" only once the mail was really sent; "mislukt" after a failed attempt. "handmatig": beheer confirmed it
 * without a mail from the platform (by phone, or in their own mail); confirmationSentTo then says how.
 */
export type ConfirmationStatus = "geen" | "concept" | "verzonden" | "mislukt" | "handmatig";

/** Bevestigd: the mail went out, or beheer confirmed it themselves. */
export function isConfirmed(meta: Pick<OrderMeta, "confirmationStatus">): boolean {
  return meta.confirmationStatus === "verzonden" || meta.confirmationStatus === "handmatig";
}

/** Dashboard-only data per order, stored in its own tab so the order sheet stays untouched. */
export interface OrderMeta {
  noteStatus: NoteStatus;
  /** Reviewed/edited remark; when empty the original sheet remark is used. */
  noteOverride: string;
  confirmationText: string;
  confirmationStatus: ConfirmationStatus;
  /** When the confirmation mail was sent (yyyy-MM-dd HH:mm:ss); empty when not sent. */
  confirmationSentAt: string;
  /** The address it went to. */
  confirmationSentTo: string;
  /** Error of the last failed attempt; cleared once a mail goes out. */
  confirmationError: string;
  /** Time of the last attempt, sent or failed. */
  confirmationAttemptAt: string;
  /** Contact on the delivery address for this delivery; null = the customer's contact (see src/lib/deliveryContact.ts). */
  deliveryContact: { name: string; phone: string; note: string } | null;
  /** Courier assigned in the dashboard; overrides a courier column in the sheet. */
  courier: string;
  updatedBy: string;
  updatedAt: string;
}

export type PackingPart = "met" | "zonder" | "totaal";

export interface PackingState {
  claimedBy: string;
  claimedAt: string;
  met: boolean;
  zonder: boolean;
  totaal: boolean;
  packedBy: string;
  packedAt: string;
}

export interface BakedCount {
  withRaisins: number;
  withoutRaisins: number;
}

/**
 * One approval of baked counts (Beheer › Bakkerij). A correction is a new approval; the latest one
 * per delivery day counts. "overgenomen": filled in on the old Inpakken screen, without a name.
 */
export interface BakeApproval {
  id: string;
  date: string;
  withRaisins: number;
  withoutRaisins: number;
  total: number;
  /** What was needed at that moment (orders of the day); null for counts taken over from Inpakken. */
  neededWithRaisins: number | null;
  neededWithoutRaisins: number | null;
  kind: "goedkeuring" | "correctie" | "overgenomen";
  /** Why it was corrected. */
  note: string;
  by: string;
  at: string;
}

/** The four roles from the volunteer form, in form order. */
export type VolunteerRole = "inpakken" | "fietskoerier" | "autokoerier" | "oliebollenbar";

export const VOLUNTEER_ROLES: VolunteerRole[] = ["inpakken", "fietskoerier", "autokoerier", "oliebollenbar"];

/**
 * Tasks people can sign up for this season. Fietskoerier no longer takes part; the type keeps it
 * because signups from earlier years (and the sheet columns) still have it.
 */
export const ACTIVE_ROLES: VolunteerRole[] = ["inpakken", "autokoerier", "oliebollenbar"];

export const volunteerRoleLabel: Record<VolunteerRole, string> = {
  inpakken: "Inpakken",
  fietskoerier: "Fietskoerier",
  autokoerier: "Autokoerier",
  oliebollenbar: "Oliebollenbar"
};

export interface RoleAvailability {
  wants: boolean;
  /** Options exactly as in the form, e.g. "Vrijdag 19 december: middag". */
  days: string[];
}

/** One row of the volunteer form (tab "Formulierreacties 1"). */
export interface Volunteer {
  id: string;
  createdAt: string;
  name: string;
  city: string;
  /** Contact details (address, phone, e-mail) are only sent to beheer. */
  address: string;
  phone: string;
  email: string;
  roles: Record<VolunteerRole, RoleAvailability>;
  /** Answer to "Kan je een bakfiets lenen van iemand?". */
  cargoBike: boolean;
  remark: string;
  /** From the step-by-step signup; empty for rows from the old Google Form. */
  planning?: SignupPlanning;
  /** False: beheer switched this signup off (signed up twice, dropped out). Only the demo store keeps it on the row. */
  active?: boolean;
}

/** How someone signed up: with a task in mind, a day in mind, or "put me where you need me". */
export type SignupMode = "taak" | "dag" | "flexibel";
export type ReminderChannel = "whatsapp" | "mail" | "geen";
/** Bezorgen takes a licence and a car of their own; "rijbewijs" (no car) only appears in older signups. */
export type Driving = "auto" | "rijbewijs";

/** The planning answers of the step-by-step signup, written to their own columns in the sheet. */
export interface SignupPlanning {
  mode: SignupMode;
  /** True: we may also put them on another task or moment where it is busier. */
  flexible: boolean;
  /** At most this many days this season (one shift a day); at most the number of days they chose. */
  maxShifts: number;
  /** Bezorgers only: a driving licence and a car, or a licence without a car of their own. */
  driving?: Driving;
  /**
   * Old question "Zal ik je de dag ervoor herinneren?". No longer asked: everyone gets an e-mail 2 days before
   * each shift. Only signups from before that change have it.
   */
  reminder?: ReminderChannel;
}

export const maxShiftsLabel = (n: number) => `${n} ${n === 1 ? "dag" : "dagen"}`;
export const drivingLabel: Record<Driving, string> = { auto: "Rijbewijs en auto", rijbewijs: "Rijbewijs, geen auto" };
export const reminderLabel: Record<ReminderChannel, string> = { whatsapp: "WhatsApp", mail: "Mail", geen: "Geen" };

export type CostStatus = "ingediend" | "goedgekeurd" | "afgekeurd" | "uitbetaald";

export const costStatusLabel: Record<CostStatus, string> = {
  ingediend: "Ingediend",
  goedgekeurd: "Goedgekeurd",
  afgekeurd: "Afgekeurd",
  uitbetaald: "Uitbetaald"
};

export interface CostEntry {
  id: string;
  createdAt: string;
  createdBy: string;
  date: string;
  amount: number;
  supplier: string;
  description: string;
  photoUrl: string;
  /** Account number for the refund; only beheer sees it in full. */
  iban: string;
  status: CostStatus;
  /** Why beheer rejected it. */
  reason: string;
  reviewedBy: string;
  reviewedAt: string;
  paidAt: string;
  /** What a helper helps with ("evenementen", "techniek"); empty for inpakkers, bezorgers and beheer. */
  helpKind: string;
}

/** A stop marked as delivered by the courier (tab "Bezorgstatus"). */
export interface DeliveryState {
  deliveredBy: string;
  deliveredAt: string;
}

/**
 * One moment volunteers can sign up for (tab "Agenda"): a day, a task and optionally a dagdeel,
 * time and location. The signup options are built from these rows.
 */
export interface AgendaSlot {
  /** YYYY-MM-DD */
  date: string;
  role: VolunteerRole;
  /** "ochtend", "middag", "avond" or "" for the whole day. */
  part: string;
  /** E.g. "7:30–12:00". */
  time: string;
  /** E.g. "Pick-up Schaatsbaan" for the Oliebollenbar. */
  location: string;
  /** People needed (0 = nobody); null = the default for the task. */
  needed: number | null;
  /** Only for the bar: when the event itself runs ("14:30–17:00"); "" or missing = BAR_EVENTS in config.ts. */
  event?: string;
}

/** Beheer › Rooster: the times of one bar event; "" = back to the time in config.ts. */
export interface BarTimesInput {
  date: string;
  /** When the helpers are there, "13:00–17:30". */
  time: string;
  /** When the event itself runs, "14:30–17:00". */
  event: string;
}

/**
 * One planned shift (tab "Rooster"): who works when, with the final times. The rooster, as opposed to
 * the availability from the signup form.
 */
export interface RosterShift {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  role: VolunteerRole;
  /** "ochtend", "middag", "avond" or "" for the whole shift of that task. */
  part: string;
  /** "7:00" and "9:30": the final times, which may differ from the standard shift. */
  start: string;
  end: string;
  /** The volunteer by name: the row number of a signup shifts when a row is removed from the Sheet. */
  name: string;
  /** Event of the Oliebollenbar, e.g. "Olieborrel, Het Amstelhuis". */
  location: string;
  note: string;
  by: string;
  at: string;
}

/** What the planner fills in for a shift; the id is made on the platform, so a change can follow at once. */
export type RosterShiftInput = Omit<RosterShift, "by" | "at">;

/** How many people one shift needs on one day; written to the column "nodig" of the tab Agenda. */
export interface NeededInput {
  date: string;
  role: VolunteerRole;
  part: string;
  needed: number;
}

export interface ReceiptFields {
  date: string;
  amount: number | null;
  supplier: string;
  description: string;
}

export interface HistoryRow {
  year: number;
  /** YYYY-MM-DD */
  date: string;
  orders: number;
  oliebollen: number;
  revenue: number | null;
}

export interface RouteInfo {
  key: string;
  date: string;
  courier: string;
  mode: "driving" | "bicycling";
  km: number;
  minutes: number;
  /** Order ids in the optimised driving order. */
  orderIds: string[];
  /** Departure from the bakery (HH:mm) and the expected arrival per stop, same order as orderIds. */
  startTime: string;
  stopTimes: string[];
  mapsUrl: string;
  computedAt: string;
  /** Dagdeel of this trip ("ochtend", "middag", "avond"); "" when the courier has one trip that day. */
  part?: string;
  /** Where the trip ends when not back at the loods (the courier's home after the last trip). */
  endAddress?: string;
}

/**
 * One line of the change log (tab Wijzigingslog), newest first in the state. Written by the script
 * on every edit of an order, a remark, or a reset of the packing; later features read it too.
 */
export interface ChangeEntry {
  /** "2026-12-16 10:12:00". */
  at: string;
  /** What kind of change: "bestelling", "opmerking", "inpakken", … */
  kind: string;
  orderId: string;
  /** Field on the platform: withRaisins, deliveryDate, address, note, packing, courier, amount, … */
  field: string;
  /** As text; empty for others than beheer when it is a contact detail. */
  from: string;
  to: string;
  by: string;
  /** Why, when the script made it on its own ("aantallen gewijzigd", "opnieuw berekend"). */
  note: string;
}

export interface DashboardState {
  /** Increases on every change; clients poll it to stay in sync. */
  version: number;
  orders: Order[];
  meta: Record<string, OrderMeta>;
  packing: Record<string, PackingState>;
  /** Per leverdag (YYYY-MM-DD). */
  baked: Record<string, BakedCount>;
  routes: Record<string, RouteInfo>;
  /** Everyone gets names and availability; phone, e-mail and remarks only for beheer. */
  volunteers: Volunteer[];
  /**
   * Signups beheer switched off (signed up twice, dropped out): in the Sheet, in no planning. Only beheer
   * gets them; missing from an older script.
   */
  volunteersOff?: Volunteer[];
  /** Beheer gets all costs; others only their own (IBAN masked). */
  costs: CostEntry[];
  history: HistoryRow[];
  pricePerPiece: number | null;
  /** Euro per kilometre for the mileage allowance (tab Instellingen, km_vergoeding); null when not set. */
  kmRate: number | null;
  delivery: Record<string, DeliveryState>;
  agenda: AgendaSlot[];
  /** The rooster: who is planned on which shift. Names and times only, no contact details. */
  roster: RosterShift[];
  /** Zakelijke aanvragen van het bestelformulier; alleen voor beheer. */
  business: BusinessOrder[];
  /** Wall of fame met logostatus en toestemming; alleen voor beheer (openbaar: getWallOfFame). */
  wallOfFame: WallEntry[];
  /** Wijzigingslog, newest first. */
  changes: ChangeEntry[];
  /** Sold so far per pop-up (order id of the pop-up stock). */
  popupSales: Record<string, PopupSales>;
  /** Inpakken › Opmerkingen: processed items (see src/lib/packNotes.ts), by item id. */
  packNotes: Record<string, PackNoteDone>;
  /** Approvals of baked counts, newest first; state.baked holds the latest per day. */
  bakeApprovals: BakeApproval[];
  /** Beheer › Bakkerij: every time the bake counts were shared, newest first. */
  bakeShares: BakeShare[];
  /** Where the counts go (Instellingen: bakkerij_whatsapp, bakkerij_email); empty = choose when sharing. */
  bakery: { phone: string; email: string };
  /**
   * The codes inpakkers and bezorgers log in with, for the login lines under the WhatsApp messages
   * (Routes, Rooster). Only beheer gets them; missing while the live script does not send them yet.
   */
  loginCodes?: LoginCodes;
  /**
   * Labels sent to the printstation (the laptop with the DYMO), the latest first. Missing when the
   * Apps Script does not know the printstation yet: then the platform only prints on the device itself.
   */
  printJobs?: PrintJob[];
  /** The laptop that prints the labels: who switched it on, which device, and its last sign of life. Null when none is on. */
  printStation?: PrintStation | null;
}

/** The access codes per role, as beheer gets them (see DashboardState.loginCodes). */
export interface LoginCodes {
  inpakker: string;
  bezorger: string;
}

/** A request to print the box labels of one order on the printstation. */
export interface PrintJob {
  id: string;
  orderId: string;
  /** Boxes per kind. */
  met: number;
  zonder: number;
  by: string;
  /** "2026-12-30 09:12:00". */
  at: string;
  /** "" while it waits for the printstation. */
  printedAt: string;
  printedBy: string;
  /** Why printing failed on the station; "" when it went well. A failed job is not printed again by itself. */
  error: string;
}

/** What a phone asks the printstation to print: the boxes of one order. */
export interface PrintRequest {
  orderId: string;
  met: number;
  zonder: number;
}

/** The printstation's last sign of life (every minute while it is on). */
export interface PrintStation {
  name: string;
  /** "Windows-laptop", "Mac", … */
  device: string;
  /** "2026-12-30 09:12:00". */
  at: string;
}

/** One time the bake counts of a delivery day were passed on. */
export interface BakeShare {
  id: string;
  /** Delivery day, yyyy-mm-dd. */
  date: string;
  withRaisins: number;
  withoutRaisins: number;
  total: number;
  /** "gekopieerd": the message was copied and pasted into a chat by hand. */
  channel: "whatsapp" | "email" | "deelmenu" | "gekopieerd";
  /** The remark for the baker that went along in the message; "" or missing when there was none. */
  note?: string;
  by: string;
  /** "2026-12-29 16:05:00". */
  at: string;
}

/** Who ticked an item off as processed, and when. */
export interface PackNoteDone {
  by: string;
  at: string;
}

/** What was sold of the extra stock at one pop-up (tab Pop-up verkoop). */
export interface PopupSales {
  withRaisins: number;
  withoutRaisins: number;
  /** Money taken, when filled in; otherwise the tussenstand estimates with the price per oliebol. */
  amount: number | null;
  updatedBy: string;
  updatedAt: string;
}

export const emptyMeta: OrderMeta = {
  noteStatus: "nieuw",
  noteOverride: "",
  confirmationText: "",
  confirmationStatus: "geen",
  confirmationSentAt: "",
  confirmationSentTo: "",
  confirmationError: "",
  confirmationAttemptAt: "",
  deliveryContact: null,
  courier: "",
  updatedBy: "",
  updatedAt: ""
};

export const emptyPacking: PackingState = {
  claimedBy: "",
  claimedAt: "",
  met: false,
  zonder: false,
  totaal: false,
  packedBy: "",
  packedAt: ""
};
