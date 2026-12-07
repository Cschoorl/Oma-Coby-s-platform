import type { LoginCodes, RosterShift, RouteInfo } from "../../types/dashboard";
import { firstName } from "../../components/Avatar";
import { loginLines, loginRoles } from "../../lib/loginText";
import { BUSINESS_ORIGIN } from "../../config";
import { minutes } from "./roster";
import { plainNote } from "./status";

/*
 * The WhatsApp message for someone who is on the rooster (planningscall 1 december: people do not read
 * their mail the evening before, so the planner sends it by WhatsApp). Same words as the message in the
 * daily roostermail of the script (CONFIG.ROSTER_MAIL.message and rosterShiftText_ in apps-script/Code.gs),
 * with the route or the packing work of that day added, the address of the loods on its own line (Raquel,
 * 7 december: people kept asking for it) and the login lines under it (src/lib/loginText.ts). Sending stays by
 * hand: this only fills the message.
 */

const LOODS = BUSINESS_ORIGIN.address;
const WEEKDAYS = ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"];
const MONTHS = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];

function shiftText(s: { role: string; start: string; end: string; location: string }): string {
  const time = ` van ${s.start} tot ${s.end}`;
  if (s.role === "inpakken") return `inpakken${time}`;
  if (s.role === "autokoerier") return `bezorgen${time}, vanaf de loods`;
  if (s.role === "oliebollenbar") return `helpen bij de Oliebollenbar${time}${s.location ? ` (${s.location})` : ""}`;
  return `helpen${time}`;
}

/** The address of the loods, on its own line so nobody has to ask for it; nothing for shifts elsewhere (the bar). */
export function loodsLine(shifts: Array<{ role: string }>): string[] {
  return shifts.some((s) => s.role === "inpakken" || s.role === "autokoerier") ? [`Adres van de loods: ${LOODS}. Daar begin je.`] : [];
}

export interface BriefingInput {
  name: string;
  date: string;
  /** Today as YYYY-MM-DD. */
  today: string;
  /** This person's shifts on that day. */
  shifts: RosterShift[];
  /** Their calculated routes of that day, when there are any. */
  routes: RouteInfo[];
  /** Link to their page with addresses and numbers (#/bezorger). */
  courierLink: string;
  /** What is packed that day. */
  orders: number;
  pieces: number;
  /** The codes for the login lines; beheer gets them with the state. */
  codes?: LoginCodes;
}

export function briefingText(input: BriefingInput): string {
  const d = new Date(`${input.date}T12:00:00`);
  const day = `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  const ahead = Math.round((d.getTime() - new Date(`${input.today}T12:00:00`).getTime()) / 86400000);
  const when = ["Vandaag", "Morgen", "Overmorgen"][ahead];

  // Morning and afternoon of the same task in a row read as one shift: "bezorgen van 9:00 tot 15:00".
  const joined: Array<{ role: string; start: string; end: string; location: string }> = [];
  for (const s of [...input.shifts].sort((a, b) => minutes(a.start) - minutes(b.start))) {
    const last = joined[joined.length - 1];
    if (last && last.role === s.role && last.location === s.location && last.end === s.start) last.end = s.end;
    else joined.push({ role: s.role, start: s.start, end: s.end, location: s.location });
  }
  const list = joined.map(shiftText).join(" en ");

  const extras: string[] = [];
  if (joined.some((s) => s.role === "inpakken") && input.orders > 0) {
    extras.push(`Er ${input.orders === 1 ? "ligt die dag 1 bestelling" : `liggen die dag ${input.orders} bestellingen`} klaar om in te pakken, samen ${input.pieces.toLocaleString("nl-NL")} oliebollen.`);
  }
  if (joined.some((s) => s.role === "autokoerier")) {
    const stops = input.routes.reduce((sum, r) => sum + r.orderIds.length, 0);
    if (stops > 0) {
      extras.push(`Je route heeft ${stops} ${stops === 1 ? "stop" : "stops"}. Alle adressen en aantallen: ${input.courierLink}`);
      for (const r of input.routes) if (r.mapsUrl) extras.push(`Route in Google Maps${input.routes.length > 1 && r.part ? ` (${r.part})` : ""}: ${r.mapsUrl}`);
    } else {
      extras.push("Je route en de adressen krijg je de avond van tevoren.");
    }
  }
  const notes = input.shifts.map((s) => plainNote(s.note)).filter(Boolean);
  const loods = loodsLine(joined);
  const login = loginLines(loginRoles(joined), input.codes);

  return [
    `Hoi ${firstName(input.name)}! Een berichtje van Oma Coby's Oliebollenbar: ${when ? `${when.toLowerCase()} (${day})` : `op ${day}`} sta je op het rooster. ${list.charAt(0).toUpperCase()}${list.slice(1)}.`,
    ...extras,
    ...notes,
    ...(loods.length > 0 ? ["", ...loods] : []),
    ...(login.length > 0 ? ["", ...login] : []),
    "",
    "Lukt dat nog? Laat het even weten als er iets tussenkomt. Tot dan!"
  ].join("\n");
}

/**
 * The first message, as soon as someone is planned (planningscall 1 december): that they are on the rooster
 * and on which days, without a route. One message for all their new shifts, so nobody gets three in a row.
 */
export function noticeText(name: string, shifts: RosterShift[], codes?: LoginCodes): string {
  const sorted = [...shifts].sort((a, b) => a.date.localeCompare(b.date) || minutes(a.start) - minutes(b.start));
  const dayOf = (iso: string) => {
    const d = new Date(`${iso}T12:00:00`);
    return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  };
  const line = (s: RosterShift) => `${dayOf(s.date)}: ${shiftText(s)}`;
  const delivers = sorted.some((s) => s.role === "autokoerier");
  const loods = loodsLine(sorted);
  const login = loginLines(loginRoles(sorted), codes);
  return [
    `Hoi ${firstName(name)}! Leuk dat je meehelpt bij Oma Coby's Oliebollenbar. Je staat ingepland${sorted.length === 1 ? ` op ${line(sorted[0])}.` : ":"}`,
    ...(sorted.length === 1 ? [] : sorted.map((s) => `- ${line(s)}`)),
    ...(loods.length > 0 ? ["", ...loods] : []),
    ...(login.length > 0 ? ["", ...login] : []),
    "",
    `De avond van tevoren krijg je de definitieve tijden${delivers ? " en je route" : ""}. Kun je toch niet? Laat het ons zo snel mogelijk weten. Tot dan!`
  ].join("\n");
}
