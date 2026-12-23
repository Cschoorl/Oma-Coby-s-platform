import type {
  AgendaSlot,
  BakeApproval,
  BakedCount,
  ChangeEntry,
  CostEntry,
  BakeShare,
  PackNoteDone,
  PrintJob,
  PrintRequest,
  PrintStation,
  PopupSales,
  CostStatus,
  DeliveryState,
  DashboardState,
  NeededInput,
  RosterShift,
  RosterShiftInput,
  OrderMeta,
  PackingPart,
  PackingState,
  ReceiptFields,
  Role,
  RoleAvailability,
  RouteInfo,
  SignupPlanning,
  Volunteer,
  VolunteerRole
} from "../types/dashboard";
import { emptyMeta, emptyPacking } from "../types/dashboard";
import type { Order } from "../types/order";
import type { BusinessInfo, BusinessOrder, BusinessOrderInput, BusinessStatus, Partypot } from "../types/business";
import type { PublicWall, WallEntry, WallEntryPatch } from "../types/wallOfFame";
import { BAR_EVENTS, BUSINESS_DEFAULTS, PARTYPOT_GOAL, isoDayLabel } from "../config";
import { areaFor, businessToOrder, businessTotals, chosenPackage, cleanBusinessInput, donationOnly, emptyBusinessInput, momentLabel, validateBusiness, validateBusinessBeheer } from "../features/business/business";
import { mapSheetRowsToOrders } from "./googleSheetAdapter";
import type { BakerPending, BakerShare, BakerView } from "../lib/bakerView";
import { repairCounts, repairVolunteer } from "../lib/volunteerDays";
import { loadOrders } from "./ordersSource";
import { applyOrderEdits, orderFieldValue, type OrderField, type OrderFieldChange } from "../lib/orderChanges";
import { categoryOf } from "../lib/categories";
import { codeKey } from "../lib/loginText";
import { countsFor, newWallEntry, publicWall, seasonOf, syncWall, wallKey } from "../features/wallOfFame/wall";

/** Same check as the script: something@domain.tld. */
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;


/** Contact on the delivery address: what to save, and what the person saw (to catch a change in between). */
export interface DeliveryContactInput {
  contactName: string;
  phone: string;
  note: string;
  /** Back to the customer's own contact. */
  reset?: boolean;
  from: { name: string; phone: string; note: string };
}

/** Beheer › Bakkerij: what is approved as baked, and what was needed then. */
export interface BakeApprovalInput {
  date: string;
  withRaisins: number;
  withoutRaisins: number;
  neededWithRaisins: number | null;
  neededWithoutRaisins: number | null;
  /** Why, for a correction of an earlier approval. */
  note: string;
  /** Id of the latest approval the person saw ("" for none): a second approval at the same time is refused. */
  after: string;
}

const LEGACY_BAKED_BY = "Inpakken (vóór goedkeuring, zonder naam)";

function legacyApproval(date: string, counts: BakedCount): BakeApproval {
  return { id: `oud-${date}`, date, withRaisins: counts.withRaisins, withoutRaisins: counts.withoutRaisins, total: counts.withRaisins + counts.withoutRaisins, neededWithRaisins: null, neededWithoutRaisins: null, kind: "overgenomen", note: "Ingevuld op het inpakscherm", by: LEGACY_BAKED_BY, at: "" };
}

/** Demo, like the script: counts from the old Inpakken screen become approvals "van Inpakken" once. */
function migrateDemoBaked(store: DemoStore) {
  store.bakeApprovals ??= [];
  if (store.bakedMigrated) return;
  const have = new Set(store.bakeApprovals.map((a) => a.date));
  for (const [date, counts] of Object.entries(store.baked)) if (!have.has(date)) store.bakeApprovals.push(legacyApproval(date, counts));
  store.bakedMigrated = true;
}

/** Demo state: approvals newest first (old counts included) and the latest per day as "baked". */
function bakedView(store: DemoStore): { baked: Record<string, BakedCount>; bakeApprovals: BakeApproval[] } {
  const approvals = [...(store.bakeApprovals ?? [])];
  const have = new Set(approvals.map((a) => a.date));
  if (!store.bakedMigrated) for (const [date, counts] of Object.entries(store.baked)) if (!have.has(date)) approvals.push(legacyApproval(date, counts));
  // Newest first in the order they were added; old counts not yet moved come last.
  const baked: Record<string, BakedCount> = {};
  for (const a of approvals) baked[a.date] ??= { withRaisins: a.withRaisins, withoutRaisins: a.withoutRaisins };
  return { baked, bakeApprovals: approvals };
}
export interface Session {
  code: string;
  role: Role;
  name: string;
}

export interface RouteRequest {
  date: string;
  courier: string;
  mode: "driving" | "bicycling";
  /** Departure from the bakery, HH:mm. */
  startTime: string;
  /** `first`: a fixed early delivery; the script puts those stops first, in this order, before the shortest order of the rest. */
  stops: Array<{ orderId: string; address: string; first?: boolean }>;
  /** Dagdeel of the trip; part of the route key when set. */
  part?: string;
  /** End of the trip when not back at the loods (the courier's home). */
  endAddress?: string;
  /** Minutes per stop for the arrival times. */
  minutesPerStop?: number;
}

/** What the script answers after a change: the data version that includes it. */
export interface SavedVersion {
  version: number;
}

/** A new order or pop-up stock, as beheer fills it in. */
export interface NewOrderInput {
  /** Column Type: "Zakelijk", "Barter", "Particulier" or "Pop-up". */
  type: string;
  /** Name of the customer, or of the pop-up (place). */
  locationName: string;
  deliveryDate: string;
  withRaisins: number;
  withoutRaisins: number;
  fulfilment: "bezorgen" | "afhalen";
  contactPerson?: string;
  phone?: string;
  email?: string;
  address?: string;
  postalCode?: string;
  city?: string;
  pickupLocation?: string;
  deliveryMoment?: string;
  note?: string;
}

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface GeocodeResult {
  /** The loods, where every trip starts. */
  start: { address: string; point: GeoPoint | null };
  points: Record<string, GeoPoint | null>;
}

export interface VolunteerSignup {
  name: string;
  address: string;
  city: string;
  phone: string;
  email: string;
  roles: Record<VolunteerRole, RoleAvailability>;
  cargoBike: boolean;
  remark: string;
  consent: boolean;
  planning?: SignupPlanning;
  /** Per task the time of each chosen option ("7:00–9:30"), in the order of roles[task].days; for the confirmation mail. */
  times?: Partial<Record<VolunteerRole, string[]>>;
}

/** A saved signup as "Mijn aanmelding wijzigen" gets it back. */
export interface SavedSignup {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  city: string;
  address: string;
  remark: string;
  roles: Record<VolunteerRole, RoleAvailability>;
  planning: SignupPlanning | null;
}

export interface ReceiptResult {
  fields: ReceiptFields;
  photoUrl: string;
  warning: string;
}

/** Signups per role per form option (lowercased), without names. */
export type SignupCounts = Record<VolunteerRole, Record<string, number>>;

/** What the public signup page needs: counts per option (no names) and the agenda. */
export interface SignupInfo {
  counts: SignupCounts;
  agenda: AgendaSlot[];
}

export interface CostInput {
  date: string;
  amount: number;
  supplier: string;
  description: string;
  photoUrl: string;
  iban: string;
  /** Only from a helper: what they help with. */
  helpKind?: string;
}

export interface AnonymizeResult {
  volunteers: number;
  orders: number;
  costs: number;
  receipts: number;
}

export interface Backend {
  kind: "apps-script" | "demo";
  /** Why demo data is shown, when relevant. */
  notice?: string;
  login(code: string): Promise<Role>;
  getVersion(session: Session): Promise<number>;
  /** With `since`: null when nothing changed after that version (one small request instead of two). */
  getState(session: Session, since?: number): Promise<DashboardState | null>;
  claim(session: Session, orderId: string): Promise<SavedVersion | void>;
  release(session: Session, orderId: string): Promise<SavedVersion | void>;
  checkPart(session: Session, orderId: string, part: PackingPart, done: boolean): Promise<SavedVersion | void>;
  complete(session: Session, orderId: string): Promise<SavedVersion | void>;
  reopen(session: Session, orderId: string): Promise<SavedVersion | void>;
  getSignupInfo(): Promise<SignupInfo>;
  /** Beheer › Bakkerij: approve (or correct) what was baked for a day. */
  approveBaked(session: Session, input: BakeApprovalInput): Promise<SavedVersion | void>;
  updateNote(session: Session, orderId: string, note: string, reviewed: boolean): Promise<void>;
  saveConfirmation(session: Session, orderId: string, text: string): Promise<void>;
  sendConfirmation(session: Session, orderId: string, subject: string, text: string): Promise<void>;
  /** Bevestigd without a mail from the platform (`how`: "telefonisch", …), or back to Nog bevestigen. A sent mail stays sent. */
  markConfirmed(session: Session, orderId: string, how: string, confirmed: boolean): Promise<void>;
  assignCourier(session: Session, orderId: string, courier: string): Promise<void>;
  /** Contact on the delivery address for one delivery; reset goes back to the customer's contact. */
  setDeliveryContact(session: Session, orderId: string, input: DeliveryContactInput): Promise<SavedVersion | void>;
  /** Beheer edits an order: written in the Sheet and in the change log. */
  updateOrder(session: Session, orderId: string, changes: OrderFieldChange[]): Promise<SavedVersion | void>;
  /** Beheer adds an order or extra pop-up stock (new row in the Sheet). */
  createOrder(session: Session, input: NewOrderInput): Promise<{ id: string }>;
  /** Sold so far at a pop-up (totals). */
  setPopupSales(session: Session, orderId: string, sales: { withRaisins: number; withoutRaisins: number; amount: number | null }): Promise<SavedVersion | void>;
  /** Inpakken › Opmerkingen: tick an item off as processed (or open it again). */
  setPackNoteDone(session: Session, itemId: string, orderId: string, done: boolean): Promise<SavedVersion | void>;
  /** Send the box labels of one or more orders to the printstation (one job per order). */
  requestLabels(session: Session, items: PrintRequest[]): Promise<SavedVersion | void>;
  /** The printstation takes these jobs; only the ones nobody took yet come back, so two stations never print twice. */
  claimPrintJobs(session: Session, ids: string[]): Promise<{ claimed: string[]; version?: number }>;
  /** The station could not print these jobs (the error text), or printed them after all (""). */
  setPrintError(session: Session, ids: string[], error: string): Promise<SavedVersion | void>;
  /** The station says it is on, every minute; `device` is e.g. "Windows-laptop". */
  stationHeartbeat(session: Session, device: string): Promise<SavedVersion | void>;
  /** The station was switched off on purpose. */
  stationOff(session: Session): Promise<SavedVersion | void>;
  /** Beheer › Bakkerij: save that the counts of a day were shared, and how. */
  logBakeShare(session: Session, share: { date: string; withRaisins: number; withoutRaisins: number; channel: BakeShare["channel"]; note?: string }): Promise<SavedVersion | void>;
  /** Beheer: the key in the baker's link (#/bakker?k=…); `renew` makes a new one and the old link stops working. */
  bakerLink(session: Session, renew?: boolean): Promise<string>;
  /** Public with the key from the link: the counts per delivery day, without names or addresses. null: nothing changed since `since`. */
  getBakerView(key: string, since?: number): Promise<BakerView | null>;
  /** Several assignments in one go (automatic planning). */
  assignCouriers(session: Session, assignments: Array<{ orderId: string; courier: string }>): Promise<void>;
  /** Coordinates of addresses (cached in the Sheet), for the automatic planning. */
  geocode(session: Session, addresses: string[]): Promise<GeocodeResult>;
  computeRoute(session: Session, request: RouteRequest): Promise<RouteInfo>;
  /** Saves the signup and mails a confirmation; `mailed` says whether that mail went out. */
  registerVolunteer(signup: VolunteerSignup): Promise<{ mailed: boolean }>;
  /** Public, with the code from the link in the confirmation: the signup as it was saved, to fill in the form again. */
  getVolunteerSignup(token: string): Promise<SavedSignup>;
  /** Public, with that code: changes the signup in its own row (no second row) and mails both sides. */
  updateVolunteer(token: string, signup: VolunteerSignup): Promise<{ mailed: boolean }>;
  extractReceipt(session: Session, imageBase64: string, mediaType: string): Promise<ReceiptResult>;
  saveCost(session: Session, cost: CostInput): Promise<void>;
  setDelivered(session: Session, orderId: string, delivered: boolean): Promise<SavedVersion | void>;
  reviewCost(session: Session, id: string, status: Exclude<CostStatus, "uitbetaald">, reason: string): Promise<void>;
  payCost(session: Session, id: string, paid: boolean, date: string): Promise<void>;
  /** After the action: removes names, contact details and IBANs. */
  anonymize(session: Session, confirm: string): Promise<AnonymizeResult>;
  /** Beheer switches a signup off (signed up twice, dropped out) or on again; the row stays in the Sheet. */
  setVolunteerActive(session: Session, id: string, volunteer: string, active: boolean): Promise<SavedVersion | void>;
  /** The wijzigcode of a signup, so beheer can change it in the signup form (#/aanmelden?wijzig=…). */
  volunteerEditToken(session: Session, id: string, volunteer: string): Promise<string>;
  /** Prices and days for the public order form (#/bestellen). */
  getBusinessInfo(): Promise<BusinessInfo>;
  /** Public: saves the request, mails a copy and returns the order number ("Z26-0001"). */
  submitBusinessOrder(input: BusinessOrderInput & { website?: string }): Promise<{ id: string; warning?: string }>;
  /** Public: the Partypot so far, form and Shopify contributions together, and its goal (euros). */
  getPartypot(): Promise<Partypot>;
  setBusinessStatus(session: Session, id: string, status: BusinessStatus, reason: string): Promise<SavedVersion | void>;
  /**
   * Beheer enters a business order themselves (phone, mail): the same fields and prices as the form, saved in
   * Zakelijke aanvragen as bevestigd, so it is in Bestellingen right away. No mails; no lead time or closing date.
   */
  createBusinessOrder(session: Session, input: BusinessOrderInput): Promise<{ id: string }>;
  /** Public: the wall of fame of this season, without amounts or contact details. */
  getWallOfFame(): Promise<PublicWall>;
  /** Beheer: name on the wall, visible or not, approve or replace the logo. */
  saveWallEntry(session: Session, key: string, patch: WallEntryPatch): Promise<void>;
  /** Beheer: consent by mail for an order (also one from the regular order list). */
  addWallEntry(session: Session, input: WallMailConsent): Promise<void>;
  /** Beheer: put the logo search (the daily task, or n8n when it is set up) to work for this company again. */
  searchWallLogo(session: Session, key: string): Promise<{ message: string }>;
  /** Beheer: bring the wall up to date with the confirmed requests now, without waiting for a confirmation. */
  refreshWall(session: Session): Promise<{ added: string[] }>;
  /** Beheer › Rooster: plan someone on a shift, or change a planned shift (day, task, times). */
  saveShift(session: Session, shift: RosterShiftInput): Promise<SavedVersion | void>;
  removeShift(session: Session, id: string): Promise<SavedVersion | void>;
  /** Several shifts in one request: all or nothing, and the Sheet is locked once. */
  saveShifts(session: Session, shifts: RosterShiftInput[]): Promise<SavedVersion | void>;
  removeShifts(session: Session, ids: string[]): Promise<SavedVersion | void>;
  /** Beheer › Rooster: how many people a shift needs, for one or more days at once. */
  setNeeded(session: Session, entries: NeededInput[]): Promise<SavedVersion | void>;
  /** Beheer › Rooster: mails everyone who is planned and has not heard yet, and sets them on ingelicht. */
  /** With `ids`: only for those shifts (one person); without: everyone who has not heard yet. */
  notifyPlanned(session: Session, ids?: string[]): Promise<NotifyResult>;
}

export interface NotifyResult {
  sent: string[];
  /** Planned, but no e-mail address known. */
  noAddress: string[];
  failed: string[];
}

/** Akkoord per mail: which company, and what counts for the wall. */
export interface WallMailConsent {
  company: string;
  /** YYYY-MM-DD of the delivery, for the season. */
  date: string;
  oliebollen: number;
  orderIds: string[];
  firstOrderAt: string;
  domain: string;
}

const ROSTER_TIME = /^\d{1,2}:\d{2}$/;

/** The same checks as the script (saveShift): a real day, a task, times and a name. */
function checkShift(shift: RosterShiftInput, others: RosterShift[]) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(shift.date)) throw new Error("Kies een dag.");
  if (!shift.name.trim()) throw new Error("Kies een vrijwilliger.");
  if (!ROSTER_TIME.test(shift.start) || !ROSTER_TIME.test(shift.end)) throw new Error("Vul de tijden in als 7:00 en 9:30.");
  const same = others.find((r) => r.id !== shift.id && r.date === shift.date && r.role === shift.role && r.part === shift.part && r.name.trim().toLowerCase() === shift.name.trim().toLowerCase());
  if (same) throw new Error(`${shift.name} staat al op deze dienst.`);
}

// ---------------------------------------------------------------------------
// Apps Script backend

interface RawState extends Omit<DashboardState, "orders"> {
  rows: Record<string, unknown>[];
}

/** Longest URL we send as one GET. */
const MAX_GET_URL = 1800;
/** At most this many GET parts for one request; anything bigger (receipt photos) goes as one POST. */
const MAX_PARTS = 40;

/**
 * `text` cut into pieces that, as a JSON string in a URL, stay within `budget` characters each (quotes and
 * backslashes count as escaped). Never splits a character.
 */
export function splitForUrl(text: string, budget: number): string[] {
  const pieces: string[] = [];
  let piece = "";
  let size = 0;
  for (const char of text) {
    const length = encodeURIComponent(JSON.stringify(char).slice(1, -1)).length;
    if (size + length > budget && piece) {
      pieces.push(piece);
      piece = "";
      size = 0;
    }
    piece += char;
    size += length;
  }
  if (piece) pieces.push(piece);
  return pieces;
}

/** Another change held the lock of the script too long: our text, and Google's own (Dutch or English) from an older script. */
const LOCK_BUSY = /^Het is even druk: er wordt nog|time-?out van vergrendeling|lock timeout/i;
/** These mail before they take the lock: trying again would mail twice. */
const MAILS_FIRST = new Set(["sendConfirmation", "notifyPlanned"]);
/** Doing these twice gives the same as once, so they may go again when the answer got lost on the way. */
const REPEATABLE = new Set(["geocode", "assignCourier", "assignCouriers", "computeRoute", "saveShift", "saveShifts", "removeShift", "removeShifts", "setNeeded", "setDelivered"]);
/** Pauses before the second and the third try. */
const RETRY_AFTER_MS = [1500, 4000];

/** The live script does not know this action yet: the platform goes live by itself, Code.gs is pasted by hand. */
const isUnknownAction = (err: unknown) => err instanceof Error && err.message.startsWith("Onbekende actie");

/** No (readable) answer from Google: offline, or Google had too many requests at once. */
class NoAnswerError extends Error {}

/** May this request go once more after this error? Only when that can never do something twice. */
export function mayRetry(action: string, payload: Record<string, unknown>, error: unknown): boolean {
  // A shift typed into the Sheet goes by its row number ("rij-7"). Once saved or removed, that number is another row.
  if (error instanceof NoAnswerError) return REPEATABLE.has(action) && !/"rij-\d+"/.test(JSON.stringify(payload));
  // Waiting for the lock failed, so nothing was saved yet.
  return error instanceof Error && LOCK_BUSY.test(error.message) && !MAILS_FIRST.has(action);
}

function createAppsScriptBackend(url: string): Backend {
  const urlFor = (json: string) => `${url}${url.includes("?") ? "&" : "?"}p=${encodeURIComponent(json)}`;

  /** One GET with the JSON in ?p=; checks that the script answered with ok. */
  async function getPart(json: string): Promise<void> {
    const response = await fetch(urlFor(json));
    let body: { ok: boolean; error?: string };
    try {
      body = await response.json();
    } catch {
      throw new Error("De Google Sheet gaf geen geldig antwoord. Staat het script goed in Apps Script en is het opnieuw geïmplementeerd?");
    }
    // An older Code.gs does not know "part" yet.
    if (!body.ok && body.error?.startsWith("Onbekende actie")) {
      throw new Error("Het script in Apps Script is te oud. Plak de nieuwste Code.gs in Apps Script en kies Implementeren → Implementaties beheren → Nieuwe versie.");
    }
    if (!body.ok) throw new Error(body.error ?? "Onbekende fout.");
  }

  /** One request; tries again by itself when the Sheet was busy or the answer got lost (see mayRetry). */
  async function call<T>(action: string, payload: Record<string, unknown>): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await callOnce<T>(action, payload);
      } catch (err) {
        if (attempt >= RETRY_AFTER_MS.length || !mayRetry(action, payload, err)) throw err;
        // A bit of chance, so two people who were in each other's way do not meet again.
        await new Promise((done) => setTimeout(done, RETRY_AFTER_MS[attempt] * (0.75 + Math.random() / 2)));
      }
    }
  }

  async function callOnce<T>(action: string, payload: Record<string, unknown>): Promise<T> {
    const json = JSON.stringify({ action, ...payload });
    // Requests go as GET (?p=...): a POST may arrive at the script as an empty GET after Google's redirects,
    // a GET never does. A request too long for one URL goes in parts that the script puts back together;
    // only something really big (a receipt photo) still goes as one POST.
    const getUrl = urlFor(json);
    const id = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
    const overhead = urlFor(JSON.stringify({ action: "part", id, n: 99, text: "" })).length;
    const pieces = getUrl.length <= MAX_GET_URL ? [] : splitForUrl(json, MAX_GET_URL - overhead - 20);
    let response: Response;
    try {
      if (getUrl.length <= MAX_GET_URL) response = await fetch(getUrl);
      else if (pieces.length <= MAX_PARTS) {
        // Five at a time: Apps Script handles only so many requests at once.
        for (let from = 0; from < pieces.length; from += 5) {
          await Promise.all(pieces.slice(from, from + 5).map((text, i) => getPart(JSON.stringify({ action: "part", id, n: from + i, text }))));
        }
        response = await fetch(urlFor(JSON.stringify({ action: "parts", id, total: pieces.length })));
      } else {
        // text/plain keeps this a "simple" request, so Apps Script needs no CORS preflight.
        response = await fetch(url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: json });
      }
    } catch (err) {
      if (err instanceof Error && !(err instanceof TypeError)) throw err;
      // Logging in is where a wrong setup shows; later on it is the connection, or Google being busy.
      throw new NoAnswerError(
        action === "login"
          ? "Geen verbinding met de Google Sheet. Controleer je internet en of de web-app op toegang \"Iedereen\" staat."
          : "De Google Sheet antwoordt niet. Controleer je internet en probeer het over een minuut opnieuw."
      );
    }
    if (!response.ok) throw new NoAnswerError(`De Google Sheet gaf een fout (${response.status}).`);
    let body: { ok: boolean; data?: T; error?: string; message?: string };
    try {
      body = await response.json();
    } catch {
      throw new Error("De Google Sheet gaf geen geldig antwoord. Staat het script goed in Apps Script en is het opnieuw geïmplementeerd?");
    }
    if (!body.ok) throw new Error(body.error ?? "Onbekende fout.");
    if (body.data === undefined) {
      // Only the bare GET answer has no data: the request arrived without its content.
      throw new Error("Het script kreeg het verzoek niet goed binnen. Plak de nieuwste Code.gs in Apps Script en kies Implementeren → Implementaties beheren → Nieuwe versie.");
    }
    return body.data;
  }

  const withSession = (session: Session, extra: Record<string, unknown> = {}) => ({
    code: session.code,
    name: session.name,
    ...extra
  });

  return {
    kind: "apps-script",
    async login(code) {
      const data = await call<{ role: Role }>("login", { code });
      return data.role;
    },
    async getVersion(session) {
      const data = await call<{ version: number }>("version", withSession(session));
      return data.version;
    },
    async getState(session, since) {
      const raw = await call<RawState | { unchanged: true; version: number }>("state", withSession(session, since ? { since } : {}));
      if ("unchanged" in raw) return null;
      const { rows, ...rest } = raw;
      // Older scripts lack the newer fields; fill them so the pages never see undefined.
      return {
        ...rest,
        delivery: rest.delivery ?? {},
        agenda: rest.agenda ?? [],
        roster: rest.roster ?? [],
        kmRate: rest.kmRate ?? null,
        costs: (rest.costs ?? []).map(withCostDefaults),
        routes: Object.fromEntries(Object.entries(rest.routes ?? {}).map(([k, r]) => [k, { ...r, startTime: r.startTime ?? "", stopTimes: r.stopTimes ?? [] }])),
        business: rest.business ?? [],
        wallOfFame: rest.wallOfFame ?? [],
        changes: rest.changes ?? [],
        popupSales: rest.popupSales ?? {},
        packNotes: rest.packNotes ?? {},
        bakeShares: rest.bakeShares ?? [],
        bakeApprovals: rest.bakeApprovals ?? [],
        bakery: rest.bakery ?? { phone: "", email: "" },
        // Only beheer gets them, and only from a script that knows them (see DashboardState.loginCodes).
        loginCodes: rest.loginCodes,
        // Undefined while the live script has no printstation yet (see DashboardState.printJobs).
        printJobs: rest.printJobs,
        printStation: rest.printStation ?? null,
        meta: Object.fromEntries(Object.entries(rest.meta ?? {}).map(([k, m]) => [k, { ...emptyMeta, ...m }])),
        // A single day comes back from the Sheet as a date and an event name with a comma in two halves: make them whole.
        volunteers: (rest.volunteers ?? []).map(repairVolunteer),
        volunteersOff: (rest.volunteersOff ?? []).map(repairVolunteer),
        orders: mapSheetRowsToOrders(rows).filter((order) => order.deliveryDate)
      };
    },
    async claim(session, orderId) {
      return call<SavedVersion>("claim", withSession(session, { orderId }));
    },
    async release(session, orderId) {
      return call<SavedVersion>("release", withSession(session, { orderId }));
    },
    async checkPart(session, orderId, part, done) {
      return call<SavedVersion>("checkPart", withSession(session, { orderId, part, done }));
    },
    async complete(session, orderId) {
      return call<SavedVersion>("complete", withSession(session, { orderId }));
    },
    async reopen(session, orderId) {
      return call<SavedVersion>("reopen", withSession(session, { orderId }));
    },
    async getSignupInfo() {
      const data = await call<{ counts: SignupCounts; agenda?: AgendaSlot[] }>("signupStats", {});
      return { counts: repairCounts(data.counts), agenda: data.agenda ?? [] };
    },
    async approveBaked(session, input) {
      return call<SavedVersion>("approveBaked", withSession(session, { ...input }));
    },
    async setDeliveryContact(session, orderId, input) {
      return call<SavedVersion>("setDeliveryContact", withSession(session, { orderId, ...input }));
    },
    async updateNote(session, orderId, note, reviewed) {
      await call("updateNote", withSession(session, { orderId, note, reviewed }));
    },
    async saveConfirmation(session, orderId, text) {
      await call("saveConfirmation", withSession(session, { orderId, text }));
    },
    async sendConfirmation(session, orderId, subject, text) {
      await call("sendConfirmation", withSession(session, { orderId, subject, text }));
    },
    async markConfirmed(session, orderId, how, confirmed) {
      await call("markConfirmed", withSession(session, { orderId, how, confirmed }));
    },
    async assignCourier(session, orderId, courier) {
      await call("assignCourier", withSession(session, { orderId, courier }));
    },
    async assignCouriers(session, assignments) {
      await call("assignCouriers", withSession(session, { assignments }));
    },
    async updateOrder(session, orderId, changes) {
      return call<SavedVersion>("updateOrder", withSession(session, { orderId, changes }));
    },
    async createOrder(session, input) {
      return call<{ id: string }>("createOrder", withSession(session, { ...input }));
    },
    async setPopupSales(session, orderId, sales) {
      return call<SavedVersion>("setPopupSales", withSession(session, { orderId, ...sales, amount: sales.amount ?? "" }));
    },
    async setPackNoteDone(session, itemId, orderId, done) {
      return call<SavedVersion>("setPackNoteDone", withSession(session, { itemId, orderId, done }));
    },
    async requestLabels(session, items) {
      return call<SavedVersion>("requestLabels", withSession(session, { items }));
    },
    async claimPrintJobs(session, ids) {
      const result = await call<{ claimed?: string[]; version?: number }>("claimPrintJobs", withSession(session, { ids }));
      return { claimed: result.claimed ?? [], version: result.version };
    },
    async setPrintError(session, ids, error) {
      return call<SavedVersion>("setPrintError", withSession(session, { ids, error }));
    },
    async stationHeartbeat(session, device) {
      return call<SavedVersion>("stationHeartbeat", withSession(session, { device }));
    },
    async stationOff(session) {
      return call<SavedVersion>("stationOff", withSession(session));
    },
    async logBakeShare(session, share) {
      return call<SavedVersion>("logBakeShare", withSession(session, share));
    },
    async bakerLink(session, renew) {
      const data = await call<{ key: string }>("bakerLink", withSession(session, renew ? { renew: true } : {}));
      return data.key;
    },
    async getBakerView(key, since) {
      type Raw = { version: number; rows: Record<string, unknown>[]; pending?: BakerPending[]; shares?: BakerShare[] };
      const raw = await call<Raw | { unchanged: true; version: number }>("bakerView", since ? { key, since } : { key });
      if ("unchanged" in raw) return null;
      return { version: raw.version, orders: mapSheetRowsToOrders(raw.rows).filter((o) => o.deliveryDate), pending: raw.pending ?? [], shares: raw.shares ?? [] };
    },
    async geocode(session, addresses) {
      return call<GeocodeResult>("geocode", withSession(session, { addresses }));
    },
    async computeRoute(session, request) {
      return call<RouteInfo>("computeRoute", withSession(session, { ...request }));
    },
    async registerVolunteer(signup) {
      const result = await call<{ mailed?: boolean } | null>("registerVolunteer", { ...signup });
      return { mailed: Boolean(result?.mailed) };
    },
    async getVolunteerSignup(token) {
      return call<SavedSignup>("volunteerSignup", { token });
    },
    async updateVolunteer(token, signup) {
      const result = await call<{ mailed?: boolean } | null>("updateVolunteer", { ...signup, token });
      return { mailed: Boolean(result?.mailed) };
    },
    async extractReceipt(session, imageBase64, mediaType) {
      return call<ReceiptResult>("extractReceipt", withSession(session, { imageBase64, mediaType }));
    },
    async saveCost(session, cost) {
      await call("saveCost", withSession(session, { ...cost }));
    },
    async setDelivered(session, orderId, delivered) {
      return call<SavedVersion>("setDelivered", withSession(session, { orderId, delivered }));
    },
    async reviewCost(session, id, status, reason) {
      await call("reviewCost", withSession(session, { id, status, reason }));
    },
    async payCost(session, id, paid, date) {
      await call("payCost", withSession(session, { id, paid, date }));
    },
    async anonymize(session, confirm) {
      return call<AnonymizeResult>("anonymize", withSession(session, { confirm }));
    },
    async setVolunteerActive(session, id, volunteer, active) {
      return call<SavedVersion>("setVolunteerActive", withSession(session, { id, volunteer, active }));
    },
    async volunteerEditToken(session, id, volunteer) {
      const data = await call<{ token: string }>("volunteerEditToken", withSession(session, { id, volunteer }));
      return data.token;
    },
    async getBusinessInfo() {
      // An older script without businessInfo: the form still works with the defaults from config.ts.
      try {
        // The price follows the bouwplan, also when an older script still sends the one from Instellingen.
        const remote = await call<Partial<BusinessInfo>>("businessInfo", {});
        // A script from before the delivery zones sends other fees and no zones: then the defaults fill the gaps.
        return {
          ...BUSINESS_DEFAULTS,
          ...remote,
          price: BUSINESS_DEFAULTS.price,
          fees: { ...BUSINESS_DEFAULTS.fees, ...remote.fees },
          zones: { ...BUSINESS_DEFAULTS.zones, ...remote.zones },
          perKm: remote.perKm ?? BUSINESS_DEFAULTS.perKm
        };
      } catch {
        return BUSINESS_DEFAULTS;
      }
    },
    async submitBusinessOrder(input) {
      return call<{ id: string; warning?: string }>("submitBusinessOrder", { ...input });
    },
    async getPartypot() {
      return call<Partypot>("partypot", {});
    },
    async setBusinessStatus(session, id, status, reason) {
      // The script answers with the new version, so the screen knows when the Sheet has caught up.
      return call<SavedVersion>("setBusinessStatus", withSession(session, { id, status, reason }));
    },
    async createBusinessOrder(session, input) {
      return call<{ id: string }>("createBusinessOrder", withSession(session, { ...input }));
    },
    async getWallOfFame() {
      // An older script without the wall: the empty wall with the invitation, never an error on the website.
      try {
        return await call<PublicWall>("wallOfFame", {});
      } catch {
        return { season: seasonOf(nowStamp()), entries: [] };
      }
    },
    async saveWallEntry(session, key, patch) {
      await call("saveWallEntry", withSession(session, { key, patch }));
    },
    async addWallEntry(session, input) {
      await call("addWallEntry", withSession(session, { ...input }));
    },
    async searchWallLogo(session, key) {
      return call<{ message: string }>("searchWallLogo", withSession(session, { key }));
    },
    async refreshWall(session) {
      return call<{ added: string[] }>("refreshWall", withSession(session, {}));
    },
    async saveShift(session, shift) {
      // "name" in a request is who is logged in; the volunteer on the shift goes as "volunteer".
      const { name, ...rest } = shift;
      return call<SavedVersion>("saveShift", withSession(session, { ...rest, volunteer: name }));
    },
    async saveShifts(session, shifts) {
      if (shifts.length === 1) return this.saveShift(session, shifts[0]);
      try {
        return await call<SavedVersion>("saveShifts", withSession(session, { shifts: shifts.map(({ name, ...rest }) => ({ ...rest, volunteer: name })) }));
      } catch (err) {
        if (!isUnknownAction(err)) throw err;
      }
      // The live script is from before 22 december: one by one.
      let saved: SavedVersion | void = undefined;
      for (const shift of shifts) saved = await this.saveShift(session, shift);
      return saved;
    },
    async notifyPlanned(session, ids) {
      return call<NotifyResult>("notifyPlanned", withSession(session, ids?.length ? { ids } : {}));
    },
    async removeShift(session, id) {
      return call<SavedVersion>("removeShift", withSession(session, { id }));
    },
    async removeShifts(session, ids) {
      if (ids.length === 1) return this.removeShift(session, ids[0]);
      try {
        return await call<SavedVersion>("removeShifts", withSession(session, { ids }));
      } catch (err) {
        if (!isUnknownAction(err)) throw err;
      }
      let saved: SavedVersion | void = undefined;
      // From the bottom of the tab up: a shift without an id goes by its row number.
      for (const id of [...ids].reverse()) saved = await this.removeShift(session, id);
      return saved;
    },
    async setNeeded(session, entries) {
      return call<SavedVersion>("setNeeded", withSession(session, { entries }));
    }
  };
}

/**
 * What a helper gets: their own declarations and nothing else. Like viewFor_ in the script, which already
 * sends a helper an emptied state; this keeps the demo the same.
 */
function helperView(state: DashboardState): DashboardState {
  return {
    ...state,
    orders: [],
    meta: {},
    packing: {},
    baked: {},
    routes: {},
    volunteers: [],
    history: [],
    pricePerPiece: null,
    kmRate: null,
    delivery: {},
    agenda: [],
    roster: [],
    business: [],
    wallOfFame: [],
    changes: [],
    popupSales: {},
    packNotes: {},
    bakeApprovals: [],
    bakeShares: [],
    bakery: { phone: "", email: "" },
    printJobs: [],
    volunteersOff: [],
    loginCodes: undefined,
    printStation: null
  };
}

function withCostDefaults(c: Partial<CostEntry>): CostEntry {
  return {
    id: c.id ?? "",
    createdAt: c.createdAt ?? "",
    createdBy: c.createdBy ?? "",
    date: c.date ?? "",
    amount: c.amount ?? 0,
    supplier: c.supplier ?? "",
    description: c.description ?? "",
    photoUrl: c.photoUrl ?? "",
    iban: c.iban ?? "",
    status: c.status ?? "ingediend",
    reason: c.reason ?? "",
    reviewedBy: c.reviewedBy ?? "",
    reviewedAt: c.reviewedAt ?? "",
    paidAt: c.paidAt ?? "",
    helpKind: c.helpKind ?? ""
  };
}

/** Same check as the Apps Script: two letters, two digits, then 8-30 letters or digits. */
export function normaliseIban(value: string): string {
  return value.replace(/\s+/g, "").toUpperCase();
}

export function isValidIban(value: string): boolean {
  return /^[A-Z]{2}\d{2}[A-Z0-9]{8,30}$/.test(normaliseIban(value));
}

// ---------------------------------------------------------------------------
// Demo backend: same rules as the Apps Script, stored in this browser only.

export const DEMO_CODES: Record<Role, string> = { beheer: "beheer", inpakker: "inpak", bezorger: "bezorg", helper: "help" };

const DEMO_KEY = "omacoby-demo-v7";

interface DemoStore {
  version: number;
  meta: Record<string, OrderMeta>;
  packing: Record<string, PackingState>;
  baked: Record<string, BakedCount>;
  routes: Record<string, RouteInfo>;
  volunteers: Volunteer[];
  costs: CostEntry[];
  delivery: Record<string, DeliveryState>;
  business: BusinessOrder[];
  wallOfFame: WallEntry[];
  /** Edits of the example orders, per order and field. */
  orderEdits: Record<string, Partial<Record<OrderField, string>>>;
  changes: ChangeEntry[];
  popupSales: Record<string, PopupSales>;
  packNotes: Record<string, PackNoteDone>;
  bakeShares: BakeShare[];
  bakeApprovals: BakeApproval[];
  printJobs?: PrintJob[];
  printStation?: PrintStation | null;
  /** When the old demo baked counts were moved into the approvals. */
  bakedMigrated?: boolean;
  /** Orders and pop-up stock added on the platform (demo). */
  createdOrders: Order[];
  /** Beheer › Rooster: the planned shifts, and how many people a shift needs where that differs from the default. */
  roster: RosterShift[];
  /** Demo: the code in the "wijzigen" link per signup (volunteer id). */
  signupTokens?: Record<string, string>;
  /** The key in the baker's link (bakerLink). */
  bakerKey?: string;
  agenda: AgendaSlot[];
}

const none: RoleAvailability = { wants: false, days: [] };

/** Fictitious volunteers so the agenda and routes have something to show in demo mode. */
function demoVolunteers(): Volunteer[] {
  const base = { city: "Aalsmeer", address: "", cargoBike: false, remark: "", createdAt: "2026-10-01 10:00:00" };
  return [
    {
      ...base,
      id: "demo-1",
      name: "Bezorger Anna",
      address: "Dorpsstraat 5",
      city: "Aalsmeer",
      phone: "0600000001",
      email: "anna@example.nl",
      roles: { inpakken: none, fietskoerier: none, autokoerier: { wants: true, days: ["Woensdag 30 december: ochtend", "Donderdag 31 december: ochtend"] }, oliebollenbar: none }
    },
    {
      ...base,
      id: "demo-2",
      name: "Bezorger Bram",
      address: "Kostverlorenhof 3",
      city: "Amstelveen",
      phone: "0600000002",
      email: "",
      roles: { inpakken: { wants: true, days: ["Dinsdag 29 december"] }, fietskoerier: none, autokoerier: { wants: true, days: ["Woensdag 30 december: middag"] }, oliebollenbar: none }
    },
    {
      ...base,
      id: "demo-3",
      name: "Bezorger Chris",
      address: "Zijdstraat 20",
      city: "Aalsmeer",
      phone: "0600000003",
      email: "chris@example.nl",
      remark: "Liefst samen met Bram",
      roles: { inpakken: none, fietskoerier: none, autokoerier: { wants: true, days: ["Donderdag 31 december: middag"] }, oliebollenbar: { wants: true, days: ["Woensdag 30 december"] } }
    },
    ...DEMO_HELPERS.map(([name, inpakken, auto, bar, planning, afternoons], i): Volunteer => ({
      ...base,
      id: `demo-${i + 4}`,
      name,
      phone: `06000000${String(i + 10).padStart(2, "0")}`,
      email: `${name.split(" ")[0].toLowerCase()}@example.nl`,
      remark: i === 2 ? "Op de 24e pas vanaf 9 uur." : "",
      roles: {
        inpakken: inpakken.length ? { wants: true, days: inpakken.map((d) => demoDay(d)) } : none,
        fietskoerier: none,
        autokoerier: auto.length ? { wants: true, days: auto.flatMap((d) => [`${demoDay(d)}: ochtend`, ...(afternoons ? [`${demoDay(d)}: middag`] : [])]) } : none,
        oliebollenbar: bar.length ? { wants: true, days: bar.map(demoEvent).filter(Boolean) } : none
      },
      planning
    }))
  ];
}

/** "Dinsdag 15 december" for a December day of the demo season. */
function demoDay(day: number): string {
  return isoDayLabel(`2026-12-${String(day).padStart(2, "0")}`);
}

/** The option of the bar event on a December day, as the signup writes it; "" when there is none. */
function demoEvent(day: number): string {
  const event = BAR_EVENTS.find((e) => e.date === `2026-12-${String(day).padStart(2, "0")}`);
  return event ? `${isoDayLabel(event.date)} (${event.name})` : "";
}

/**
 * Name, inpak days, bezorg days, bar days (event days) and planning answers, so the overviews have something to
 * show. All on season days (7–11, 14–18, 21–24 and 28–31 December). The last one: also the afternoon when bezorgen.
 */
const DEMO_HELPERS: Array<[string, number[], number[], number[], Volunteer["planning"], boolean?]> = [
  ["Ria de Vries", [7, 8, 9, 15, 16, 17, 22, 23], [], [], { mode: "taak", flexible: true, maxShifts: 4 }],
  ["Henk de Boer", [], [7, 8, 10, 18, 21, 22, 23, 24], [], { mode: "taak", flexible: false, maxShifts: 3, driving: "auto" }, true],
  ["Fatima El Amrani", [9, 10, 23, 24, 30, 31], [], [9, 18], { mode: "dag", flexible: true, maxShifts: 4 }],
  ["Truus Dekker", [7, 8, 9, 10, 11, 14, 15, 16, 17, 18, 21, 22, 23, 24], [], [], { mode: "flexibel", flexible: true, maxShifts: 6 }],
  ["Ahmed Yilmaz", [], [8, 9, 11, 22, 23, 24, 29, 30, 31], [], { mode: "taak", flexible: true, maxShifts: 4, driving: "auto" }, true],
  ["Sanne Mulder", [10, 11, 18], [], [18, 19, 20], { mode: "dag", flexible: true, maxShifts: 3 }],
  ["Kees Smit", [29, 30, 31], [29, 30, 31], [], { mode: "dag", flexible: true, maxShifts: 2, driving: "rijbewijs" }],
  ["Lotte Bos", [], [], [9, 19, 20, 30, 31], { mode: "taak", flexible: false, maxShifts: 3 }],
  ["Noor Kaya", [7, 11, 22, 23, 24], [], [], { mode: "taak", flexible: true, maxShifts: 3 }],
  ["Wim Peters", [], [7, 9, 10, 15, 16, 17, 18], [], { mode: "taak", flexible: false, maxShifts: 4, driving: "auto" }],
  ["Ineke Vos", [30, 31], [], [30, 31], { mode: "dag", flexible: true, maxShifts: 2 }],
  ["Jan Bakker", [8, 15, 22, 29], [8, 15, 22, 29], [], { mode: "flexibel", flexible: true, maxShifts: 3, driving: "auto" }, true]
];

/** Two planned shifts on the first day, so the rooster shows what a planned shift looks like. */
function demoRoster(): RosterShift[] {
  const base = { date: "2026-12-07", part: "", location: "", note: "", by: "Raquel", at: "2026-11-27 10:00:00" };
  return [
    { ...base, id: "R-demo-1", role: "inpakken", start: "7:00", end: "9:30", name: "Ria de Vries" },
    { ...base, id: "R-demo-2", role: "autokoerier", part: "ochtend", start: "9:00", end: "12:30", name: "Henk de Boer" }
  ];
}

function emptyStore(): DemoStore {
  return { version: 1, meta: {}, packing: {}, baked: {}, routes: {}, volunteers: demoVolunteers(), costs: [], delivery: {}, ...demoBusinessAndWall(), orderEdits: {}, changes: [], popupSales: {}, packNotes: {}, bakeShares: [], bakeApprovals: [], createdOrders: [], roster: demoRoster(), agenda: [] };
}

function readStore(): DemoStore {
  try {
    const raw = localStorage.getItem(DEMO_KEY);
    return raw ? { ...emptyStore(), ...(JSON.parse(raw) as DemoStore) } : emptyStore();
  } catch {
    return emptyStore();
  }
}

function writeStore(store: DemoStore) {
  try {
    localStorage.setItem(DEMO_KEY, JSON.stringify(store));
  } catch {
    // Private mode: changes only live until reload.
  }
}

/** The wall in the demo follows the demo requests, like the script does: confirmed and with the box ticked. */
function demoBusinessAndWall(): Pick<DemoStore, "business" | "wallOfFame"> {
  const business = demoBusiness();
  return { business, wallOfFame: syncWall([], business, BUSINESS_DEFAULTS, "2026-10-25 17:02:00").entries };
}

/** Fictitious requests from the order form, so the Zakelijk page has something to show. */
function demoBusiness(): BusinessOrder[] {
  const base: BusinessOrderInput = { ...emptyBusinessInput(), pakket: "zelf", area: "zone1" };
  const rows: Array<[string, string, BusinessOrder["status"], Partial<BusinessOrderInput>]> = [
    ["Z26-0001", "2026-10-19 09:12:00", "bevestigd", { company: "Bloemenveiling Noord", contact: "Petra Jansen", withRaisins: 150, withoutRaisins: 100, donation: 50, flyers: true, date: "2026-12-18", street: "Legmeerdijk 313", postalCode: "1431 GB", city: "Aalsmeer", moment: "voor10", reference: "PO-88412" }],
    ["Z26-0002", "2026-10-22 14:40:00", "nieuw", { company: "Studio Grachtengordel", contact: "Daan Visser", pakket: "zilver", withRaisins: 110, withoutRaisins: 40, date: "2026-12-22", street: "Keizersgracht 210", postalCode: "1016 DZ", city: "Amsterdam", remark: "Graag bij de achteringang aanbellen, de voordeur is dicht in de ochtend." }],
    ["Z26-0003", "2026-10-24 11:05:00", "nieuw", { company: "Tuincentrum De Linde", contact: "Mieke de Graaf", pakket: "goud", withRaisins: 1000, withoutRaisins: 800, donation: 100, date: "2026-12-30", street: "Herenweg 80", postalCode: "2101 MS", city: "Heemstede", area: "zone3", invoiceAddress: "Postbus 12, 2100 AA Heemstede" }],
    ["Z26-0004", "2026-10-25 16:30:00", "afgewezen", { company: "Sportschool Fit", contact: "Rick Bos", withRaisins: 0, withoutRaisins: 60, date: "2026-12-24", street: "Stationsweg 4", postalCode: "3811 MP", city: "Amersfoort", area: "zone3", distanceKm: 62 }],
    // Dinsdag 22 december: een drukke bezorgdag met drie specials (groot, ver weg, binnenstad), een vroege levering en gewone stops.
    ["Z26-0005", "2026-11-20 10:15:00", "bevestigd", { company: "Brouwerij De Gouden Bol", contact: "Joost Hendriks", pakket: "goud", withRaisins: 900, withoutRaisins: 600, date: "2026-12-22", street: "Cruquiusweg 40", postalCode: "1019 AT", city: "Amsterdam", remark: "Laden en lossen aan de achterkant, melden bij de portier." }],
    ["Z26-0006", "2026-11-21 13:00:00", "bevestigd", { company: "Landgoed Veluwezicht", contact: "Annelies Brink", withRaisins: 60, withoutRaisins: 40, date: "2026-12-22", street: "Amersfoortseweg 12", postalCode: "7313 AA", city: "Apeldoorn", area: "zone3", distanceKm: 96 }],
    ["Z26-0007", "2026-11-22 09:30:00", "bevestigd", { company: "Atelier Op De Wallen", contact: "Sophie Kok", withRaisins: 50, withoutRaisins: 30, date: "2026-12-22", street: "Warmoesstraat 58", postalCode: "1012 JG", city: "Amsterdam" }],
    ["Z26-0008", "2026-11-23 15:45:00", "bevestigd", { company: "Notariskantoor Zuidas", contact: "Bas Verhoeven", withRaisins: 80, withoutRaisins: 40, date: "2026-12-22", street: "Gustav Mahlerlaan 300", postalCode: "1082 ME", city: "Amsterdam", moment: "voor10" }],
    ["Z26-0009", "2026-11-24 11:20:00", "bevestigd", { company: "Fietsenmaker Oost", contact: "Yusuf Demir", withRaisins: 40, withoutRaisins: 20, date: "2026-12-22", street: "Linnaeusstraat 90", postalCode: "1092 CP", city: "Amsterdam" }],
    ["Z26-0010", "2026-11-24 16:05:00", "bevestigd", { company: "Huisartsenpraktijk Westwijk", contact: "Marleen Post", withRaisins: 30, withoutRaisins: 30, date: "2026-12-22", street: "Westwijkplein 8", postalCode: "1187 LV", city: "Amstelveen" }],
    ["Z26-0011", "2026-11-25 08:50:00", "bevestigd", { company: "Makelaardij De Poel", contact: "Erik van Dam", withRaisins: 50, withoutRaisins: 0, date: "2026-12-22", street: "Zijdstraat 44", postalCode: "1431 EE", city: "Aalsmeer" }],
    ["Z26-0012", "2026-11-26 14:10:00", "bevestigd", { company: "Advocaten aan de Amstel", contact: "Lisa Meijer", withRaisins: 70, withoutRaisins: 50, date: "2026-12-22", street: "Amsteldijk 166", postalCode: "1079 LH", city: "Amsterdam" }],
    ["Z26-0013", "2026-11-27 10:40:00", "bevestigd", { company: "Drukkerij Haarlemmermeer", contact: "Tom Schouten", withRaisins: 60, withoutRaisins: 60, date: "2026-12-22", street: "Kruisweg 801", postalCode: "2132 NG", city: "Hoofddorp", area: "zone3", distanceKm: 12 }],
    ["Z26-0014", "2026-11-28 09:05:00", "bevestigd", { company: "Kinderopvang De Bolderkar", contact: "Naima Bouzid", withRaisins: 40, withoutRaisins: 40, date: "2026-12-22", street: "Bos en Lommerweg 200", postalCode: "1055 EK", city: "Amsterdam" }]
  ];
  return rows.map(([id, createdAt, status, extra]) => {
    const input = { ...base, ...extra };
    input.email ||= `${input.contact.split(" ")[0].toLowerCase()}@example.nl`;
    input.invoiceEmail ||= input.email;
    input.phone ||= "0612345678";
    return {
      ...input, id, createdAt, status, totals: businessTotals(input, BUSINESS_DEFAULTS),
      reason: status === "afgewezen" ? "24 december bezorgen we niet; dag voorgesteld per mail." : "",
      handledBy: status === "nieuw" ? "" : "Mark", handledAt: status === "nieuw" ? "" : "2026-10-25 17:02:00"
    };
  });
}

function nowStamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function demoHistory() {
  // Two fictitious earlier seasons (orders from 1 October to 31 December) so the tussenstand has something to compare.
  const rows: DashboardState["history"] = [];
  [2024, 2025].forEach((year, yi) => {
    for (let day = new Date(year, 9, 1, 12); day <= new Date(year, 11, 31, 12); day.setDate(day.getDate() + 1)) {
      const progress = (day.getTime() - new Date(year, 9, 1, 12).getTime()) / (92 * 86400000);
      // Few orders early on, a steep rise in the last weeks of December.
      const orders = Math.round((0.05 + progress ** 3 * 0.9) * (yi === 0 ? 0.9 : 1.1) + (day.getDate() % 3 === 0 ? 0.4 : 0));
      if (orders === 0) continue;
      const iso = `${year}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
      rows.push({ year, date: iso, orders, oliebollen: orders * 45, revenue: Math.round(orders * 45 * 0.95 * 100) / 100 });
    }
  });
  return rows;
}

const DEMO_LOODS = "Aalsmeerderweg 85, Aalsmeer";

/** Demo has no Maps: a fixed spot per town plus a small offset per address, so the planner has something to work with. */
const DEMO_TOWNS: Record<string, GeoPoint> = {
  aalsmeer: { lat: 52.263, lng: 4.762 },
  amstelveen: { lat: 52.303, lng: 4.862 },
  amsterdam: { lat: 52.372, lng: 4.894 },
  uithoorn: { lat: 52.237, lng: 4.826 },
  hoofddorp: { lat: 52.302, lng: 4.69 },
  haarlem: { lat: 52.381, lng: 4.636 },
  "den haag": { lat: 52.078, lng: 4.288 },
  kudelstaart: { lat: 52.235, lng: 4.749 },
  leiden: { lat: 52.16, lng: 4.497 },
  utrecht: { lat: 52.091, lng: 5.122 },
  apeldoorn: { lat: 52.211, lng: 5.97 }
};

function demoPoint(address: string): GeoPoint | null {
  if (!address.trim()) return null;
  const lower = address.toLowerCase();
  const town = Object.keys(DEMO_TOWNS).find((t) => lower.includes(t)) ?? "amsterdam";
  let hash = 0;
  for (const ch of lower) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  const spread = address === DEMO_LOODS ? 0 : 0.02;
  return { lat: DEMO_TOWNS[town].lat + (((hash & 0xff) / 255) - 0.5) * spread, lng: DEMO_TOWNS[town].lng + ((((hash >> 8) & 0xff) / 255) - 0.5) * spread * 1.6 };
}

function todayIsoDemo(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function createDemoBackend(notice?: string): Backend {
  let ordersPromise: Promise<Order[]> | null = null;
  const getOrders = () => {
    ordersPromise ??= loadOrders().then((result) => result.agendaOrders);
    return ordersPromise;
  };

  /** Example orders + confirmed business requests + orders added on the platform, with edits applied. */
  async function allOrders(store: DemoStore): Promise<Order[]> {
    const sheetOrders = [...(await getOrders()), ...store.createdOrders];
    const known = new Set(sheetOrders.map((o) => o.id));
    // A donation without oliebollen has nothing to pack or deliver.
    return [...sheetOrders, ...store.business.filter((b) => b.status === "bevestigd" && !known.has(b.id) && b.totals.oliebollen > 0).map((b) => businessToOrder(b, BUSINESS_DEFAULTS))].map((o) => applyOrderEdits(o, store.orderEdits[o.id]));
  }

  function mutate(fn: (store: DemoStore) => void) {
    const store = readStore();
    fn(store);
    store.version += 1;
    writeStore(store);
  }

  function packingFor(store: DemoStore, orderId: string): PackingState {
    store.packing[orderId] ??= { ...emptyPacking };
    return store.packing[orderId];
  }

  function metaFor(store: DemoStore, orderId: string): OrderMeta {
    // Older saved demo data may miss newer fields.
    store.meta[orderId] = { ...emptyMeta, ...store.meta[orderId] };
    return store.meta[orderId];
  }

  return {
    kind: "demo",
    notice,
    async login(code) {
      await delay(150);
      const role = (Object.keys(DEMO_CODES) as Role[]).find((r) => codeKey(DEMO_CODES[r]) === codeKey(code));
      if (!role) throw new Error("Onbekende toegangscode.");
      return role;
    },
    async getVersion() {
      return readStore().version;
    },
    async getState(session, since) {
      const store = readStore();
      if (since && since === store.version) return null;
      // Confirmed business requests join the orders, unless the order list already has that number.
      const orders = await allOrders(store);
      const admin = session.role === "beheer";
      const state: DashboardState = {
        version: store.version,
        orders,
        meta: store.meta,
        packing: store.packing,
        ...bakedView(store),
        routes: store.routes,
        // A signup beheer switched off is in no planning; beheer sees it in its own list to switch it back on.
        volunteers: store.volunteers.filter((v) => v.active !== false).map((v) => (admin ? v : { ...v, phone: "", email: "", remark: "", address: "" })),
        volunteersOff: admin ? store.volunteers.filter((v) => v.active === false) : [],
        costs: admin
          ? store.costs
          : store.costs
              .filter((c) => c.createdBy.toLowerCase() === session.name.toLowerCase())
              .map((c) => ({ ...c, iban: c.iban ? `•••• ${c.iban.slice(-4)}` : "" })),
        history: admin ? demoHistory() : [],
        pricePerPiece: 0.95,
        kmRate: 0.23,
        delivery: store.delivery,
        // Demo uses the days and times from config.ts; the agenda only holds what Beheer › Rooster set as needed.
        agenda: store.agenda ?? [],
        roster: store.roster ?? [],
        business: admin ? store.business : [],
        wallOfFame: admin ? store.wallOfFame ?? [] : [],
        // Like the script: everyone sees what changed, contact details only beheer.
        changes: admin ? store.changes : store.changes.map((c) => (["address", "postalCode", "city", "contactPerson", "phone", "email", "locationName", "confirmation", "deliveryContactName", "deliveryContactPhone"].includes(c.field) ? { ...c, from: "", to: "" } : c)),
        popupSales: store.popupSales,
        // Older saved demo data has no packNotes yet.
        packNotes: store.packNotes ?? {},
        bakeShares: store.bakeShares ?? [],
        bakery: { phone: "", email: "" },
        // Like the script: the codes of the other roles only for beheer.
        loginCodes: admin ? { inpakker: DEMO_CODES.inpakker, bezorger: DEMO_CODES.bezorger } : undefined,
        // Older saved demo data has no error field yet.
        printJobs: (store.printJobs ?? []).map((j) => ({ ...j, error: j.error ?? "" })),
        printStation: store.printStation ?? null
      };
      return session.role === "helper" ? helperView(state) : state;
    },
    async claim(session, orderId) {
      await delay(200);
      mutate((store) => {
        const p = packingFor(store, orderId);
        if (p.packedBy) throw new Error(`Deze order is al ingepakt door ${p.packedBy}.`);
        if (p.claimedBy && p.claimedBy !== session.name) throw new Error(`Deze order is al geclaimd door ${p.claimedBy}.`);
        p.claimedBy = session.name;
        p.claimedAt = nowStamp();
      });
    },
    async release(session, orderId) {
      await delay(150);
      mutate((store) => {
        const p = packingFor(store, orderId);
        if (p.claimedBy && p.claimedBy !== session.name && session.role !== "beheer") {
          throw new Error(`Alleen ${p.claimedBy} of beheer kan deze claim vrijgeven.`);
        }
        store.packing[orderId] = { ...emptyPacking };
      });
    },
    async checkPart(session, orderId, part, done) {
      await delay(120);
      mutate((store) => {
        const p = packingFor(store, orderId);
        if (p.claimedBy !== session.name) throw new Error("Claim de order eerst voordat je afvinkt.");
        if (p.packedBy) throw new Error("Deze order is al afgerond.");
        if (part === "totaal" && done && !(p.met && p.zonder)) throw new Error("Vink eerst MET en ZONDER af.");
        p[part] = done;
        if (part !== "totaal" && !done) p.totaal = false;
      });
    },
    async complete(session, orderId) {
      await delay(150);
      mutate((store) => {
        const p = packingFor(store, orderId);
        if (p.claimedBy !== session.name) throw new Error("Alleen degene die de order claimde kan afronden.");
        if (!p.met || !p.zonder || !p.totaal) throw new Error("Vink eerst MET, ZONDER en TOTAAL af.");
        p.packedBy = session.name;
        p.packedAt = nowStamp();
      });
    },
    async reopen(session, orderId) {
      await delay(150);
      mutate((store) => {
        const p = packingFor(store, orderId);
        if (!p.packedBy) throw new Error("Deze order is nog niet afgerond.");
        p.packedBy = "";
        p.packedAt = "";
        p.claimedBy = session.name;
        p.claimedAt = nowStamp();
      });
    },
    async getSignupInfo() {
      const counts: SignupCounts = { inpakken: {}, fietskoerier: {}, autokoerier: {}, oliebollenbar: {} };
      for (const v of readStore().volunteers) {
        for (const role of Object.keys(counts) as VolunteerRole[]) {
          if (!v.roles[role].wants) continue;
          for (const option of v.roles[role].days) {
            const key = option.trim().toLowerCase();
            counts[role][key] = (counts[role][key] ?? 0) + 1;
          }
        }
      }
      return { counts, agenda: readStore().agenda ?? [] };
    },
    async setDeliveryContact(session, orderId, input) {
      await delay(200);
      const order = (await allOrders(readStore())).find((o) => o.id === orderId);
      if (!order) throw new Error("Bestelling niet gevonden.");
      const next = input.reset ? { name: order.contactPerson.trim(), phone: order.phone.trim(), note: "" } : { name: input.contactName.trim(), phone: input.phone.trim(), note: input.note.trim() };
      if (next.phone && next.phone.replace(/\D/g, "").length < 8) throw new Error("Dit telefoonnummer klopt niet.");
      mutate((store) => {
        const m = metaFor(store, orderId);
        const before = m.deliveryContact ?? { name: order.contactPerson.trim(), phone: order.phone.trim(), note: "" };
        const seen = input.from;
        if (seen.name !== before.name || seen.phone !== before.phone || seen.note !== before.note) throw new Error("Het contact is net door iemand anders aangepast. Ververs en probeer het opnieuw.");
        const at = nowStamp();
        const fields = { name: "deliveryContactName", phone: "deliveryContactPhone", note: "deliveryContactNote" } as const;
        const log: ChangeEntry[] = (Object.keys(fields) as Array<keyof typeof fields>)
          .filter((k) => before[k] !== next[k])
          .map((k) => ({ at, kind: "bezorging", orderId, field: fields[k], from: before[k], to: next[k], by: session.name, note: input.reset ? "terug naar contact van de klant" : "" }));
        if (!log.length && Boolean(m.deliveryContact) === !input.reset) throw new Error("Er is niets gewijzigd.");
        m.deliveryContact = input.reset ? null : next;
        m.updatedBy = session.name;
        m.updatedAt = at;
        store.changes = [...log.reverse(), ...store.changes];
      });
    },
    async approveBaked(session, input) {
      await delay(200);
      if (session.role !== "beheer") throw new Error("Alleen beheer kan gebakken aantallen goedkeuren.");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new Error("Kies een leverdag.");
      if (![input.withRaisins, input.withoutRaisins].every((n) => Number.isInteger(n) && n >= 0)) throw new Error("Aantal moet een heel getal van 0 of meer zijn.");
      mutate((store) => {
        migrateDemoBaked(store);
        const latest = store.bakeApprovals.find((a) => a.date === input.date);
        if ((latest?.id ?? "") !== input.after) throw new Error(latest ? `Deze dag is net goedgekeurd door ${latest.by}. Ververs en kijk of een correctie nodig is.` : "Ververs de pagina en probeer het opnieuw.");
        const note = input.note.trim();
        const correction = Boolean(latest) && latest?.kind !== "overgenomen";
        if (correction && !note) throw new Error("Deze dag is al goedgekeurd. Schrijf kort waarom je corrigeert.");
        store.bakeApprovals = [
          {
            id: `G${Date.now().toString(36)}`,
            date: input.date,
            withRaisins: input.withRaisins,
            withoutRaisins: input.withoutRaisins,
            total: input.withRaisins + input.withoutRaisins,
            neededWithRaisins: input.neededWithRaisins,
            neededWithoutRaisins: input.neededWithoutRaisins,
            kind: correction ? "correctie" : "goedkeuring",
            note,
            by: session.name,
            at: nowStamp()
          },
          ...store.bakeApprovals
        ];
        store.baked[input.date] = { withRaisins: input.withRaisins, withoutRaisins: input.withoutRaisins };
      });
    },
    async updateNote(session, orderId, note, reviewed) {
      await delay(150);
      const original = ((await getOrders()).find((o) => o.id === orderId)?.extras ?? "").trim();
      mutate((store) => {
        const m = metaFor(store, orderId);
        const before = m.noteOverride.trim() || original;
        const after = note.trim() || original;
        if (before !== after) store.changes = [{ at: nowStamp(), kind: "opmerking", orderId, field: "note", from: before, to: after, by: session.name, note: "" }, ...store.changes];
        m.noteOverride = note;
        m.noteStatus = reviewed ? "beoordeeld" : "nieuw";
        m.updatedBy = session.name;
        m.updatedAt = nowStamp();
      });
    },
    async saveConfirmation(session, orderId, text) {
      await delay(150);
      mutate((store) => {
        const m = metaFor(store, orderId);
        if (m.confirmationStatus === "verzonden") throw new Error("Deze bevestiging is al verzonden.");
        m.confirmationText = text;
        m.confirmationStatus = "concept";
        m.updatedBy = session.name;
        m.updatedAt = nowStamp();
      });
    },
    async sendConfirmation(session, orderId, _subject, text) {
      await delay(400);
      // All orders, edits included: also confirmed business requests and a corrected e-mail address.
      const order = (await allOrders(readStore())).find((o) => o.id === orderId);
      if (!order?.email) throw new Error("Deze order heeft geen e-mailadres.");
      // Like Gmail: an address it cannot send to fails, and the failure is saved. In the demo, a
      // domain ending in ".invalid" (e.g. typed by hand in the Sheet) also fails, to try it out.
      const address = order.email.trim();
      const failure = EMAIL_RE.test(address) && !/\.invalid$/i.test(address) ? "" : `Invalid email: ${address}`;
      mutate((store) => {
        const m = metaFor(store, orderId);
        const at = nowStamp();
        m.confirmationText = text;
        m.confirmationAttemptAt = at;
        m.updatedBy = session.name;
        m.updatedAt = at;
        if (failure) {
          if (m.confirmationStatus !== "verzonden") m.confirmationStatus = "mislukt";
          m.confirmationError = failure;
        } else {
          m.confirmationStatus = "verzonden";
          m.confirmationSentAt = at;
          m.confirmationSentTo = order.email ?? "";
          m.confirmationError = "";
        }
        store.changes = [{ at, kind: "bevestiging", orderId, field: "confirmation", from: "", to: failure ? `Mislukt: ${failure}` : "Verzonden", by: session.name, note: "" }, ...store.changes];
      });
      if (failure) throw new Error(`Versturen is mislukt: ${failure}`);
    },
    async markConfirmed(session, orderId, how, confirmed) {
      await delay(200);
      mutate((store) => {
        const m = metaFor(store, orderId);
        if (m.confirmationStatus === "verzonden") throw new Error("De bevestiging is al per mail verstuurd.");
        const at = nowStamp();
        if (confirmed) Object.assign(m, { confirmationStatus: "handmatig", confirmationSentAt: at, confirmationSentTo: how.trim().slice(0, 100), confirmationError: "" });
        else Object.assign(m, { confirmationStatus: m.confirmationText ? "concept" : "geen", confirmationSentAt: "", confirmationSentTo: "" });
        m.updatedBy = session.name;
        m.updatedAt = at;
        store.changes = [{ at, kind: "bevestiging", orderId, field: "confirmation", from: "", to: confirmed ? `Bevestigd zonder mail${how.trim() ? ` (${how.trim()})` : ""}` : "Terug naar nog bevestigen", by: session.name, note: "" }, ...store.changes];
      });
    },
    async createOrder(session, input) {
      await delay(300);
      const type = input.type;
      if (!["Zakelijk", "Barter", "Particulier", "Pop-up"].includes(type)) throw new Error("Kies een soort.");
      if (!input.locationName.trim()) throw new Error(type === "Pop-up" ? "Geef de pop-up een naam of plek." : "Vul de naam van de klant in.");
      if (input.withRaisins + input.withoutRaisins <= 0) throw new Error("Vul in hoeveel oliebollen.");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(input.deliveryDate)) throw new Error("Kies een leverdatum.");
      if (input.email?.trim() && !EMAIL_RE.test(input.email.trim())) throw new Error("Dit e-mailadres klopt niet.");
      const store = readStore();
      const prefix = type === "Pop-up" ? "POP-" : "OB-";
      const max = Math.max(0, ...(await allOrders(store)).filter((o) => o.id.startsWith(prefix)).map((o) => Number(o.id.slice(prefix.length)) || 0));
      const id = `${prefix}${String(max + 1).padStart(3, "0")}`;
      const customerType = type === "Pop-up" ? "popup" : type === "Barter" ? "barter" : type === "Zakelijk" ? "zakelijk" : "particulier";
      const popup = customerType === "popup";
      const order: Order = {
        id,
        deliveryDate: input.deliveryDate,
        supplierName: "",
        locationName: input.locationName.trim(),
        contactPerson: input.contactPerson?.trim() ?? "",
        phone: input.phone?.trim() ?? "",
        address: input.fulfilment === "afhalen" ? "" : input.address?.trim() ?? "",
        postalCode: input.fulfilment === "afhalen" ? "" : input.postalCode?.trim() ?? "",
        city: input.city?.trim() ?? "",
        plannedTime: "",
        status: "open",
        withRaisins: input.withRaisins,
        withoutRaisins: input.withoutRaisins,
        extras: input.note?.trim() || undefined,
        email: input.email?.trim() || undefined,
        customerType,
        category: categoryOf(customerType),
        orderDate: todayIsoDemo(),
        // Pop-up stock is usually taken along by whoever runs the pop-up; it can also be delivered there (Mark, 7 december).
        fulfilment: input.fulfilment,
        pickupLocation: input.fulfilment === "afhalen" ? (popup ? input.pickupLocation?.trim() || input.locationName.trim() : input.pickupLocation?.trim()) : undefined,
        deliveryMoment: input.fulfilment === "bezorgen" ? input.deliveryMoment?.trim() || undefined : undefined
      };
      mutate((st) => {
        st.createdOrders.push(order);
        st.changes = [{ at: nowStamp(), kind: "bestelling", orderId: id, field: "created", from: "", to: `${type}: ${order.locationName} (${input.withRaisins + input.withoutRaisins})`, by: session.name, note: "" }, ...st.changes];
      });
      return { id };
    },
    async setPopupSales(session, orderId, sales) {
      await delay(250);
      const order = (await allOrders(readStore())).find((o) => o.id === orderId);
      if (!order) throw new Error("Pop-up niet gevonden.");
      if (order.category !== "popup") throw new Error("Alleen bij pop-upvoorraad leg je verkochte aantallen vast.");
      if (![sales.withRaisins, sales.withoutRaisins].every((n) => Number.isInteger(n) && n >= 0)) throw new Error("Aantal moet een heel getal van 0 of meer zijn.");
      if (sales.withRaisins > order.withRaisins || sales.withoutRaisins > order.withoutRaisins) throw new Error("Er is meer verkocht dan er mee ging. Pas eerst de voorraad aan.");
      mutate((store) => {
        const before = store.popupSales[orderId];
        const at = nowStamp();
        const log: ChangeEntry[] = [];
        const note = (field: string, from: number | null | undefined, to: number | null) => {
          if (String(from ?? "") !== String(to ?? "")) log.push({ at, kind: "pop-up", orderId, field, from: String(from ?? ""), to: String(to ?? ""), by: session.name, note: "" });
        };
        note("soldWithRaisins", before?.withRaisins, sales.withRaisins);
        note("soldWithoutRaisins", before?.withoutRaisins, sales.withoutRaisins);
        note("soldAmount", before?.amount, sales.amount);
        store.popupSales[orderId] = { withRaisins: sales.withRaisins, withoutRaisins: sales.withoutRaisins, amount: sales.amount, updatedBy: session.name, updatedAt: at };
        store.changes = [...log.reverse(), ...store.changes];
      });
    },
    async logBakeShare(session, share) {
      await delay(150);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(share.date)) throw new Error("Kies een leverdag.");
      if (!["whatsapp", "email", "deelmenu", "gekopieerd"].includes(share.channel)) throw new Error("Onbekend kanaal.");
      mutate((store) => {
        const entry: BakeShare = { id: `B${Date.now().toString(36)}`, ...share, total: share.withRaisins + share.withoutRaisins, by: session.name, at: nowStamp() };
        store.bakeShares = [entry, ...(store.bakeShares ?? [])];
      });
    },
    async bakerLink(session, renew) {
      await delay(150);
      if (session.role !== "beheer") throw new Error("Alleen beheer kan de link voor de bakker maken.");
      const store = readStore();
      if (store.bakerKey && !renew) return store.bakerKey;
      const key = Array.from({ length: 24 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
      mutate((s) => {
        s.bakerKey = key;
      });
      return key;
    },
    async getBakerView(key, since) {
      await delay(200);
      const store = readStore();
      if (!store.bakerKey || key.trim().toLowerCase() !== store.bakerKey) throw new Error("Deze link werkt niet (meer). Vraag om de nieuwe link.");
      if (since && since === store.version) return null;
      const latest = new Map<string, BakerShare>();
      for (const s of store.bakeShares ?? []) if (!latest.has(s.date)) latest.set(s.date, { date: s.date, withRaisins: s.withRaisins, withoutRaisins: s.withoutRaisins, total: s.total, at: s.at });
      return {
        version: store.version,
        orders: (await allOrders(store)).map((o) => ({ deliveryDate: o.deliveryDate, withRaisins: o.withRaisins, withoutRaisins: o.withoutRaisins, plannedTime: o.plannedTime, deliveryMoment: o.deliveryMoment, fulfilment: o.fulfilment, category: o.category, address: o.address ? "ja" : "" })),
        pending: store.business
          .filter((b) => b.status === "nieuw" && b.date && b.fulfilment !== "donatie" && b.totals.oliebollen > 0)
          .map((b) => ({ date: b.date, withRaisins: b.withRaisins, withoutRaisins: b.withoutRaisins, moment: momentLabel[b.moment] ?? "" })),
        shares: [...latest.values()]
      };
    },
    async requestLabels(session, items) {
      await delay(150);
      if (items.length === 0) throw new Error("Geen labels om te printen.");
      if (items.some((item) => item.met + item.zonder < 1)) throw new Error("Kies minstens één doos.");
      mutate((store) => {
        const base = Date.now().toString(36);
        const at = nowStamp();
        const jobs: PrintJob[] = items.map((item, i) => ({ id: `P${base}${items.length > 1 ? `-${i}` : ""}`, ...item, by: session.name, at, printedAt: "", printedBy: "", error: "" }));
        store.printJobs = [...jobs, ...(store.printJobs ?? [])].slice(0, 60);
      });
    },
    async setPrintError(_session, ids, error) {
      await delay(150);
      mutate((store) => {
        for (const job of store.printJobs ?? []) if (ids.includes(job.id)) job.error = error;
      });
    },
    async stationHeartbeat(session, device) {
      await delay(100);
      mutate((store) => {
        store.printStation = { name: session.name, device, at: nowStamp() };
      });
    },
    async stationOff() {
      await delay(100);
      mutate((store) => {
        store.printStation = null;
      });
    },
    async claimPrintJobs(session, ids) {
      await delay(150);
      const claimed: string[] = [];
      mutate((store) => {
        for (const job of store.printJobs ?? []) {
          if (ids.includes(job.id) && !job.printedAt) {
            job.printedAt = nowStamp();
            job.printedBy = session.name;
            claimed.push(job.id);
          }
        }
      });
      return { claimed };
    },
    async setPackNoteDone(session, itemId, orderId, done) {
      await delay(150);
      if (!/^(wijziging|opmerking)\|/.test(itemId)) throw new Error("Onbekend item.");
      mutate((store) => {
        store.packNotes ??= {};
        if (done) store.packNotes[itemId] = { by: session.name, at: nowStamp() };
        else delete store.packNotes[itemId];
      });
      void orderId;
    },
    async updateOrder(session, orderId, changes) {
      await delay(300);
      const order = (await allOrders(readStore())).find((o) => o.id === orderId);
      if (!order) throw new Error("Bestelling niet gevonden.");
      const real = changes.filter((c) => c.to.trim() !== orderFieldValue(order, c.field));
      if (real.length === 0) throw new Error("Er is niets gewijzigd.");
      for (const c of real) {
        if (c.from !== orderFieldValue(order, c.field)) throw new Error("Deze bestelling is net door iemand anders aangepast. Ververs en probeer het opnieuw.");
        if ((c.field === "withRaisins" || c.field === "withoutRaisins") && !/^\d+$/.test(c.to.trim())) throw new Error("Aantal moet een heel getal van 0 of meer zijn.");
        if (c.field === "deliveryDate" && !/^\d{4}-\d{2}-\d{2}$/.test(c.to)) throw new Error("Kies een leverdatum.");
        if (c.field === "email" && c.to.trim() && !EMAIL_RE.test(c.to.trim())) throw new Error("Dit e-mailadres klopt niet.");
      }
      mutate((store) => {
        const at = nowStamp();
        const log: ChangeEntry[] = real.map((c) => ({ at, kind: "bestelling", orderId, field: c.field, from: c.from, to: c.to.trim(), by: session.name, note: "" }));
        const b = store.business.find((x) => x.id === orderId);
        if (b) {
          // A business order lives in its own list; its amount follows from counts, delivery and moment.
          for (const c of real) {
            const v = c.to.trim();
            if (c.field === "withRaisins") b.withRaisins = Number(v);
            else if (c.field === "withoutRaisins") b.withoutRaisins = Number(v);
            else if (c.field === "deliveryDate") b.date = v;
            else if (c.field === "fulfilment") b.fulfilment = v === "afhalen" ? "afhalen" : "bezorgen";
            else if (c.field === "deliveryMoment") b.moment = (Object.keys(momentLabel) as Array<keyof typeof momentLabel>).find((k) => momentLabel[k] === v) ?? b.moment;
            else if (c.field === "address") b.street = v;
            else if (c.field === "postalCode") b.postalCode = v;
            else if (c.field === "city") b.city = v;
            else if (c.field === "email") b.email = v;
            else if (c.field === "deliveryFee") b.noDeliveryFee = v === "uit";
          }
          // The amount follows from counts, delivery, moment and address; another day or name leaves it as agreed.
          // Same rule as updateOrder in apps-script/Code.gs (Mark, 16 december).
          const changedField = (f: OrderField) => real.some((c) => c.field === f);
          if ((["withRaisins", "withoutRaisins", "fulfilment", "deliveryMoment", "address", "postalCode", "city", "deliveryFee"] as OrderField[]).some(changedField)) {
            // Another town can mean another zone; in the same town the zone of the request stays.
            b.area = b.fulfilment !== "bezorgen" ? "" : changedField("city") || !b.area ? areaFor(b.city, BUSINESS_DEFAULTS.zones) : b.area;
            const totals = businessTotals(b, BUSINESS_DEFAULTS);
            if (totals.total !== b.totals.total) log.push({ at, kind: "bestelling", orderId, field: "amount", from: String(b.totals.total), to: String(totals.total), by: session.name, note: "opnieuw berekend" });
            b.totals = totals;
          }
        } else {
          store.orderEdits[orderId] = { ...store.orderEdits[orderId], ...Object.fromEntries(real.map((c) => [c.field, c.to.trim()])) };
        }
        // Same rules as the script: new counts → pack again; another day → courier no longer applies.
        const p = store.packing[orderId];
        if (real.some((c) => c.field === "withRaisins" || c.field === "withoutRaisins") && p && (p.packedBy || p.met || p.zonder || p.totaal)) {
          log.push({ at, kind: "inpakken", orderId, field: "packing", from: p.packedBy ? `ingepakt door ${p.packedBy}` : "deels afgevinkt", to: "opnieuw inpakken", by: session.name, note: "aantallen gewijzigd" });
          store.packing[orderId] = { ...p, met: false, zonder: false, totaal: false, packedBy: "", packedAt: "" };
        }
        const m = store.meta[orderId];
        const was = m?.courier || order.supplierName;
        if (real.some((c) => c.field === "deliveryDate") && was) {
          log.push({ at, kind: "bestelling", orderId, field: "courier", from: was, to: "", by: session.name, note: "andere leverdatum" });
          if (m) m.courier = "";
          if (!b) store.orderEdits[orderId] = { ...store.orderEdits[orderId], supplierName: "" } as Partial<Record<OrderField, string>>;
        }
        store.changes = [...log.reverse(), ...store.changes];
      });
    },
    async assignCourier(session, orderId, courier) {
      await delay(150);
      mutate((store) => {
        const m = metaFor(store, orderId);
        m.courier = courier.trim();
        m.updatedBy = session.name;
        m.updatedAt = nowStamp();
      });
    },
    async assignCouriers(session, assignments) {
      await delay(250);
      mutate((store) => {
        for (const a of assignments) {
          const m = metaFor(store, a.orderId);
          m.courier = a.courier.trim();
          m.updatedBy = session.name;
          m.updatedAt = nowStamp();
        }
      });
    },
    async geocode(_session, addresses) {
      await delay(300);
      const points: Record<string, GeoPoint | null> = {};
      for (const a of addresses) points[a] = demoPoint(a);
      return { start: { address: DEMO_LOODS, point: demoPoint(DEMO_LOODS) }, points };
    },
    async computeRoute(_session, request) {
      await delay(500);
      // No Maps in demo mode: rough estimate of 3.5 km per stop by car, 2.5 km by bike.
      const perStop = request.mode === "bicycling" ? 2.5 : 3.5;
      const km = Math.round(request.stops.length * perStop * 10 + 25) / 10;
      // Rough arrival times: first stop after 15 minutes, then the travel time per stop plus 5 minutes there.
      const [h, m] = (/^\d{1,2}:\d{2}$/.test(request.startTime) ? request.startTime : "09:00").split(":").map(Number);
      const legMinutes = Math.round(perStop * (request.mode === "bicycling" ? 4 : 2.2));
      const perStopMinutes = request.minutesPerStop ?? 15;
      const stopTimes = request.stops.map((_, i) => {
        const t = h * 60 + m + 15 + i * (legMinutes + perStopMinutes);
        return `${String(Math.floor(t / 60) % 24).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
      });
      const info: RouteInfo = {
        key: request.part ? `${request.date}|${request.courier}|${request.part}` : `${request.date}|${request.courier}`,
        part: request.part ?? "",
        endAddress: request.endAddress ?? "",
        date: request.date,
        courier: request.courier,
        mode: request.mode,
        km,
        minutes: Math.round(km * (request.mode === "bicycling" ? 4 : 2.2) + request.stops.length * perStopMinutes),
        orderIds: [...request.stops].sort((a, b) => Number(Boolean(b.first)) - Number(Boolean(a.first))).map((s) => s.orderId),
        mapsUrl: "",
        computedAt: nowStamp(),
        startTime: request.startTime,
        stopTimes
      };
      mutate((store) => {
        store.routes[info.key] = info;
      });
      return info;
    },
    async setVolunteerActive(session, id, volunteer, active) {
      await delay(150);
      if (session.role !== "beheer") throw new Error("Alleen beheer kan een aanmelding uit- of aanzetten.");
      mutate((store) => {
        const v = store.volunteers.find((x) => x.id === id);
        if (!v || v.name !== volunteer) throw new Error("De lijst is intussen veranderd. Ververs de pagina en probeer het opnieuw.");
        v.active = active;
      });
    },
    async volunteerEditToken(session, id, volunteer) {
      await delay(150);
      if (session.role !== "beheer") throw new Error("Alleen beheer kan een aanmelding aanpassen.");
      const store = readStore();
      const v = store.volunteers.find((x) => x.id === id);
      if (!v || v.name !== volunteer) throw new Error("De lijst is intussen veranderd. Ververs de pagina en probeer het opnieuw.");
      const known = Object.entries(store.signupTokens ?? {}).find(([, vid]) => vid === id)?.[0];
      if (known) return known;
      const token = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
      mutate((s) => {
        s.signupTokens = { ...s.signupTokens, [token]: id };
      });
      return token;
    },
    async registerVolunteer(signup) {
      await delay(300);
      if (!signup.name.trim()) throw new Error("Vul je naam in.");
      if (!signup.phone.trim()) throw new Error("Vul je telefoonnummer in.");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(signup.email.trim())) throw new Error("Vul een geldig e-mailadres in.");
      if (!signup.consent) throw new Error("Geef toestemming voor het bewaren van je gegevens.");
      if (!Object.values(signup.roles).some((r) => r.wants)) throw new Error("Kies minstens één taak waarmee je wilt helpen.");
      const id = `demo-${Date.now()}`;
      mutate((store) => {
        store.volunteers.push({
          id,
          createdAt: nowStamp(),
          name: signup.name.trim(),
          address: signup.address.trim(),
          city: signup.city.trim(),
          phone: signup.phone.trim(),
          email: signup.email.trim(),
          roles: signup.roles,
          cargoBike: signup.roles.fietskoerier.wants && signup.cargoBike,
          remark: signup.remark.trim(),
          planning: signup.planning
        });
      });
      // Demo: no mail is sent. The code for "wijzigen" goes in the console, so the link can be tried.
      const token = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
      mutate((store) => {
        store.signupTokens = { ...store.signupTokens, [token]: id };
      });
      console.info(`Demo: wijzig deze aanmelding via #/aanmelden?wijzig=${token}`);
      return { mailed: false };
    },
    async getVolunteerSignup(token) {
      await delay(200);
      const store = readStore();
      const v = store.volunteers.find((x) => x.id === store.signupTokens?.[token]);
      if (!v) throw new Error("Deze link werkt niet (meer). Meld je opnieuw aan.");
      const [firstName, ...rest] = v.name.split(" ");
      return { firstName, lastName: rest.join(" "), phone: v.phone, email: v.email, city: v.city, address: v.address ?? "", remark: v.remark, roles: v.roles, planning: v.planning ?? null };
    },
    async updateVolunteer(token, signup) {
      await delay(300);
      if (!signup.consent) throw new Error("Geef toestemming voor het bewaren van je gegevens.");
      if (!Object.values(signup.roles).some((r) => r.wants)) throw new Error("Kies minstens één taak waarmee je wilt helpen.");
      mutate((store) => {
        const v = store.volunteers.find((x) => x.id === store.signupTokens?.[token]);
        if (!v) throw new Error("Deze link werkt niet (meer). Meld je opnieuw aan.");
        Object.assign(v, {
          name: signup.name.trim(), address: signup.address.trim(), city: signup.city.trim(), phone: signup.phone.trim(), email: signup.email.trim(),
          roles: signup.roles, remark: signup.remark.trim(), planning: signup.planning
        });
      });
      return { mailed: false };
    },
    async extractReceipt() {
      await delay(900);
      return {
        fields: { date: nowStamp().slice(0, 10), amount: 23.45, supplier: "Voorbeeld Groothandel", description: "Bloem, gist en suiker (demo)" },
        photoUrl: "",
        warning: "Demo-modus: dit zijn voorbeeldwaarden, de foto is niet echt uitgelezen."
      };
    },
    async saveCost(session, cost) {
      await delay(200);
      if (!cost.date) throw new Error("Vul de datum in.");
      if (!(cost.amount > 0)) throw new Error("Vul een geldig bedrag in.");
      if (!cost.supplier.trim()) throw new Error("Vul de leverancier in.");
      if (!isValidIban(cost.iban)) throw new Error("Vul een geldig IBAN in, bijvoorbeeld NL91ABNA0417164300.");
      const helpKind = session.role === "helper" ? (cost.helpKind ?? "").trim().slice(0, 60) : "";
      if (session.role === "helper" && !helpKind) throw new Error("Vul in waarmee je helpt, bijvoorbeeld evenementen of techniek.");
      mutate((store) => {
        store.costs.push(
          withCostDefaults({ id: `demo-${Date.now()}`, createdAt: nowStamp(), createdBy: session.name, ...cost, helpKind, iban: normaliseIban(cost.iban), status: "ingediend" })
        );
      });
    },
    async setDelivered(session, orderId, delivered) {
      await delay(150);
      mutate((store) => {
        if (delivered) store.delivery[orderId] = { deliveredBy: session.name, deliveredAt: nowStamp() };
        else delete store.delivery[orderId];
      });
    },
    async reviewCost(session, id, status, reason) {
      await delay(150);
      if (status === "afgekeurd" && !reason.trim()) throw new Error("Geef een reden waarom je de declaratie afkeurt.");
      mutate((store) => {
        const c = store.costs.find((x) => x.id === id);
        if (!c) throw new Error("Niet gevonden.");
        if (c.status === "uitbetaald") throw new Error("Deze declaratie is al uitbetaald.");
        Object.assign(c, { status, reason: status === "afgekeurd" ? reason.trim() : "", reviewedBy: session.name, reviewedAt: status === "ingediend" ? "" : nowStamp() });
      });
    },
    async payCost(_session, id, paid, date) {
      await delay(150);
      mutate((store) => {
        const c = store.costs.find((x) => x.id === id);
        if (!c) throw new Error("Niet gevonden.");
        if (paid && c.status !== "goedgekeurd") throw new Error("Keur de declaratie eerst goed.");
        if (!paid && c.status !== "uitbetaald") throw new Error("Deze declaratie is nog niet uitbetaald.");
        Object.assign(c, paid ? { status: "uitbetaald", paidAt: date || nowStamp().slice(0, 10) } : { status: "goedgekeurd", paidAt: "" });
      });
    },
    async anonymize(_session, confirm) {
      await delay(300);
      if (confirm !== "VERWIJDER") throw new Error("Typ VERWIJDER om te bevestigen.");
      const store = readStore();
      const result = { volunteers: store.volunteers.length, orders: 0, costs: store.costs.length, receipts: 0 };
      mutate((s) => {
        s.volunteers = [];
        s.roster = [];
        s.costs = s.costs.map((c) => ({ ...c, createdBy: "", iban: "", reviewedBy: "" }));
        s.routes = {};
        for (const m of Object.values(s.meta)) Object.assign(m, { noteOverride: "", confirmationText: "", courier: "", updatedBy: "" });
        for (const p of Object.values(s.packing)) Object.assign(p, { claimedBy: "", packedBy: "" });
        for (const d of Object.values(s.delivery)) d.deliveredBy = "";
        for (const b of s.business) Object.assign(b, { contact: "", phone: "", email: "", invoiceEmail: "", remark: "", handledBy: "" });
        for (const w of s.wallOfFame ?? []) w.updatedBy = "";
      });
      return result;
    },
    async getBusinessInfo() {
      await delay(150);
      return BUSINESS_DEFAULTS;
    },
    async getPartypot() {
      await delay(150);
      // Demo: a made-up Shopify total plus what was given through the form in this browser.
      const form = readStore().business.filter((b) => b.status !== "afgewezen").reduce((sum, b) => sum + (b.totals.donation || 0), 0);
      return { raised: 1250 + form, goal: PARTYPOT_GOAL };
    },
    async submitBusinessOrder(input) {
      await delay(500);
      if (input.website) throw new Error("Je bestelling kon niet worden verstuurd.");
      if (input.fulfilment === "afhalen") throw new Error("Afhalen kan niet via dit formulier, we bezorgen alleen. Ververs de pagina en vul je bezorgadres in.");
      const errors = Object.values(validateBusiness(input, BUSINESS_DEFAULTS));
      if (errors.length) throw new Error(errors[0]);
      let id = "";
      mutate((store) => {
        id = `Z${String(new Date().getFullYear()).slice(2)}-${String(store.business.length + 1).padStart(4, "0")}`;
        const { website: _, ...rest } = input;
        // Same as the Apps Script: the package only while the counts still add up to it.
        // The delivery area follows from the address, whatever the browser sent.
        const only = donationOnly(rest);
        const area = only ? "" : areaFor(rest.city, BUSINESS_DEFAULTS.zones);
        const clean: BusinessOrderInput = {
          ...rest,
          ...(only ? { street: "", postalCode: "", city: "", date: "", fulfilment: "donatie" as const } : { fulfilment: "bezorgen" as const }),
          area,
          flyers: false,
          certificateName: rest.certificateName.trim() || rest.company,
          pakket: only ? "" : chosenPackage(rest, BUSINESS_DEFAULTS)?.key ?? "zelf",
          guests: !only && rest.pakket === "feest" ? rest.guests : 0
        };
        store.business.push({ ...clean, id, createdAt: nowStamp(), status: "nieuw", reason: "", handledBy: "", handledAt: "", totals: businessTotals(clean, BUSINESS_DEFAULTS) });
      });
      return { id };
    },
    async createBusinessOrder(session, input) {
      await delay(400);
      const problem = validateBusinessBeheer(input);
      if (problem) throw new Error(problem);
      let id = "";
      mutate((store) => {
        id = `Z${String(new Date().getFullYear()).slice(2)}-${String(store.business.length + 1).padStart(4, "0")}`;
        const clean = cleanBusinessInput(input, BUSINESS_DEFAULTS);
        const at = nowStamp();
        store.business.push({ ...clean, id, createdAt: at, status: "bevestigd", reason: "", handledBy: session.name, handledAt: at, totals: businessTotals(clean, BUSINESS_DEFAULTS) });
        store.changes = [{ at, kind: "bestelling", orderId: id, field: "created", from: "", to: `Zakelijk: ${clean.company} (${clean.withRaisins + clean.withoutRaisins})`, by: session.name, note: "" }, ...store.changes];
        demoSyncWall(store);
      });
      return { id };
    },
    async setBusinessStatus(session, id, status, reason) {
      await delay(200);
      if (status === "afgewezen" && !reason.trim()) throw new Error("Schrijf kort waarom je de aanvraag afwijst.");
      mutate((store) => {
        const b = store.business.find((x) => x.id === id);
        if (!b) throw new Error("Aanvraag niet gevonden.");
        Object.assign(b, { status, reason: status === "afgewezen" ? reason.trim() : "", handledBy: status === "nieuw" ? "" : session.name, handledAt: status === "nieuw" ? "" : nowStamp() });
        // Same as the script: a confirmation with the box ticked puts the company on the wall; the logo search follows.
        demoSyncWall(store);
      });
    },
    async getWallOfFame() {
      await delay(250);
      return publicWall(readStore().wallOfFame ?? [], seasonOf(nowStamp()));
    },
    async saveWallEntry(session, key, patch) {
      await delay(150);
      mutate((store) => {
        const w = (store.wallOfFame ?? []).find((x) => x.key === key);
        if (!w) throw new Error("Deze plek staat niet (meer) op de muur.");
        if (patch.name !== undefined && !patch.name.trim()) throw new Error("Vul de naam op de muur in.");
        if (patch.logoUrl !== undefined && patch.logoUrl && !/^(https:\/\/|data:image\/)/.test(patch.logoUrl.trim())) throw new Error("Een logo-link begint met https://.");
        Object.assign(w, patch, { updatedBy: session.name, updatedAt: nowStamp() });
        if (patch.name !== undefined) w.name = patch.name.trim();
        if (patch.logoUrl !== undefined) Object.assign(w, { logoUrl: patch.logoUrl.trim(), logoSource: "handmatig", logoDomain: "", logoNote: "", confidence: null });
        if (patch.logoStatus === "geen") w.logoSource ||= "handmatig";
      });
    },
    async addWallEntry(session, input) {
      await delay(200);
      mutate((store) => {
        const season = seasonOf(input.date);
        const key = wallKey(input.company, season);
        store.wallOfFame ??= [];
        if (store.wallOfFame.some((w) => w.key === key)) throw new Error(`${input.company} staat al op de muur van ${season}.`);
        const entry: WallEntry = {
          ...newWallEntry({ company: input.company, season, consent: "mail", domain: input.domain, now: nowStamp() }),
          ...countsFor(input.oliebollen, input.firstOrderAt, season, BUSINESS_DEFAULTS),
          orderIds: input.orderIds,
          updatedBy: session.name
        };
        if (entry.tier !== "brons") entry.logoStatus = "zoeken";
        store.wallOfFame.push(entry);
      });
    },
    async searchWallLogo(_session, key) {
      await delay(300);
      mutate((store) => {
        const w = (store.wallOfFame ?? []).find((x) => x.key === key);
        if (!w) throw new Error("Deze plek staat niet (meer) op de muur.");
        Object.assign(w, { logoStatus: "zoeken", logoSource: "" });
      });
      // Same answer as the script without a logo search connected.
      return { message: "Staat klaar. De logozoeker pakt het bij de volgende ronde op; tot dan hangt het naambordje." };
    },
    async refreshWall() {
      await delay(300);
      let added: string[] = [];
      mutate((store) => {
        added = demoSyncWall(store);
      });
      return { added };
    },
    async saveShift(session, shift) {
      await delay(150);
      mutate((store) => {
        store.roster ??= [];
        checkShift(shift, store.roster);
        const saved: RosterShift = { ...shift, name: shift.name.trim(), note: shift.note.trim(), by: session.name, at: nowStamp() };
        const at = store.roster.findIndex((r) => r.id === shift.id);
        if (at === -1) store.roster.push(saved);
        else store.roster[at] = saved;
      });
    },
    async saveShifts(session, shifts) {
      for (const shift of shifts) await this.saveShift(session, shift);
    },
    async removeShifts(session, ids) {
      for (const id of ids) await this.removeShift(session, id);
    },
    async notifyPlanned(_session, ids) {
      await delay(400);
      const result: NotifyResult = { sent: [], noAddress: [], failed: [] };
      const now = new Date();
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
      mutate((store) => {
        const email = new Map(store.volunteers.map((v) => [v.name.trim().toLowerCase(), v.email]));
        for (const shift of store.roster ?? []) {
          if (shift.date < today || /\[ingelicht/i.test(shift.note) || (ids?.length && !ids.includes(shift.id))) continue;
          const list = email.get(shift.name.trim().toLowerCase()) ? result.sent : result.noAddress;
          if (!list.includes(shift.name)) list.push(shift.name);
          // Demo: no mail goes out, the status is set as the script would.
          if (list === result.sent) shift.note = `${shift.note} [ingelicht ${now.getDate()}-${now.getMonth() + 1} mail]`.trim();
        }
      });
      return result;
    },
    async removeShift(_session, id) {
      await delay(150);
      mutate((store) => {
        store.roster = (store.roster ?? []).filter((r) => r.id !== id);
      });
    },
    async setNeeded(_session, entries) {
      await delay(150);
      if (!entries.every((e) => Number.isInteger(e.needed) && e.needed >= 0 && e.needed <= 99)) throw new Error("Vul een heel aantal van 0 tot 99 in.");
      mutate((store) => {
        store.agenda = [
          ...(store.agenda ?? []).filter((a) => !entries.some((e) => e.date === a.date && e.role === a.role && e.part === a.part)),
          ...entries.map((e) => ({ ...e, time: "", location: "" }))
        ];
      });
    }
  };
}

/** Same as syncWall_ in the script: the wall follows the confirmed requests. A logo stays "zoeken" until someone sets one. */
function demoSyncWall(store: DemoStore): string[] {
  const synced = syncWall(store.wallOfFame ?? [], store.business, BUSINESS_DEFAULTS, nowStamp());
  store.wallOfFame = synced.entries;
  return synced.added;
}

export const DEMO_STORAGE_KEY = DEMO_KEY;

const appsScriptUrl = (import.meta.env.VITE_APPS_SCRIPT_URL as string | undefined)?.trim();

export const backend: Backend = appsScriptUrl
  ? createAppsScriptBackend(appsScriptUrl)
  : createDemoBackend("Er is nog geen Google Sheet-koppeling ingesteld (VITE_APPS_SCRIPT_URL). Wijzigingen worden alleen in deze browser bewaard.");
