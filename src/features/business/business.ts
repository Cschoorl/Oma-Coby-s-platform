import type { BusinessArea, BusinessInfo, BusinessMoment, BusinessOrder, BusinessOrderInput, BusinessPackage, BusinessPackageChoice, BusinessPackageKey, BusinessSource, BusinessTotals } from "../../types/business";
import type { Order } from "../../types/order";
import { straightKm } from "../routes/planner";
import { BUSINESS_DEFAULTS, BUSINESS_DELIVERY_WINDOW, BUSINESS_ORIGIN, BUSINESS_PER_COLLEAGUE, OLD_PACKAGE_NAMES, PLANNING } from "../../config";

/*
 * Rekenen en controleren voor de zakelijke bestelling. Het Apps Script rekent bij het versturen
 * precies hetzelfde na (businessTotals_ in Code.gs); houd die twee gelijk.
 */

/** Voor beheer en de bestellijst; zo staat het ook in de Sheet (BUSINESS_AREAS in Code.gs). */
export const areaLabel: Record<BusinessArea, string> = { zone1: "Zone 1", zone2: "Zone 2", zone3: "Zone 3" };

/** De zone als tekst, ook voor aanvragen van vóór de zones ("regio" en "buiten", uit een ouder script of oude demodata). */
export function areaName(area: string): string {
  const old: Record<string, BusinessArea> = { regio: "zone1", buiten: "zone3" };
  return areaLabel[(old[area] ?? area) as BusinessArea] ?? "";
}

export const momentLabel: Record<BusinessMoment, string> = {
  regulier: `Tussen ${BUSINESS_DELIVERY_WINDOW.replace("–", " en ")}`,
  voor10: "Vóór 10:00 (op aanvraag)",
  voor9: "Vóór 9:00"
};

const cents = (n: number) => Math.round(n * 100) / 100;

/**
 * Per pakket: wat je erbij krijgt. De extra's komen uit de ladder in het
 * bouwplan; elk pakket krijgt alles van het pakket eronder, plus zijn eigen extra's. De aantallen staan in BusinessInfo.packages.
 */
export const packageCopy: Record<BusinessPackageKey, { perks: string[] }> = {
  brons: {
    perks: ["Impactcertificaat met jullie aantal ouderen", "Jullie naam op de wall of fame", "Kaartje met het verhaal bij de oliebollen"]
  },
  zilver: {
    perks: ["LinkedIn-badge met een kant-en-klare post", "Jullie logo op de wall of fame", "Oma Coby's Oliebal (limited edition) voor in de kerstboom"]
  },
  goud: {
    perks: ["Uitnodiging voor een muziekmiddag", "Foto of kort filmpje van de middag die jullie mede mogelijk hebben gemaakt", "Ereplek op de wall of fame", "Bezorging door heel Nederland"]
  },
  // Feestpartner: alles van Polonaisepartner, plus het feest op locatie. Wat de feestprijs precies dekt, wordt nog uitgewerkt.
  feest: {
    perks: ["Een live band op jullie eigen locatie", "Wij regelen het feest, jullie de gasten"]
  },
  // Bandpartner (oude aanvragen): alles van de ladder, plus wat alleen een eigen middag heeft.
  middag60: {
    perks: ["Jullie naam op de middag", "Jullie kiezen zelf de plek: een zorgcentrum of buurthuis", "Collega's mogen komen (aantal in overleg)", "Een foto of filmpje van de middag"]
  },
  middag100: {
    perks: ["Jullie naam op de middag", "Jullie kiezen zelf de plek: een zorgcentrum of buurthuis", "Collega's mogen komen (aantal in overleg)", "Een foto of filmpje van de middag"]
  }
};

/** Een muziekmiddag is geen trede van de ladder: hij geldt bij precies zijn aantal. */
export function isAdoption(p: BusinessPackage | undefined): boolean {
  return Boolean(p && p.ouderen);
}

/** Rang voor wat een pakket toelaat: Schuifelpartner 1, Danspartner 2, Polonaisepartner 3, Feestpartner (en een oude muziekmiddag) 4, geen pakket 0. */
export function packageRank(p: BusinessPackage | undefined): number {
  if (!p) return 0;
  if (isAdoption(p) || p.key === "feest") return 4;
  return { brons: 1, zilver: 2, goud: 3 }[p.key as "brons" | "zilver" | "goud"] ?? 0;
}

/** Feestpartner gekozen (en er worden oliebollen besteld)? */
export function isParty(input: Pick<BusinessOrderInput, "pakket" | "withRaisins" | "withoutRaisins">): boolean {
  return input.pakket === "feest" && input.withRaisins + input.withoutRaisins > 0;
}

/** Feestprijs excl. btw vóór de korting: vanaf largeFrom gasten het hogere bedrag (er komt een muzikant bij). */
export function partyBaseFee(guests: number, info: BusinessInfo): number {
  return guests >= info.party.largeFrom ? info.party.feeLarge : info.party.fee;
}

/** Korting op het feest: het goede-doelendeel van elke oliebol (€ 1), tot de feestprijs op € 0 staat. */
export function partyCredit(guests: number, oliebollen: number, info: BusinessInfo): number {
  return Math.min(partyBaseFee(guests, info), Math.max(0, oliebollen) * info.party.credit);
}

/** Feestprijs excl. btw na de korting: hoe meer oliebollen, hoe lager. */
export function partyFee(guests: number, oliebollen: number, info: BusinessInfo): number {
  return partyBaseFee(guests, info) - partyCredit(guests, oliebollen, info);
}

/** De muziekmiddag bij precies dit aantal, of niets. */
export function adoptionFor(oliebollen: number, info: BusinessInfo): BusinessPackage | undefined {
  return info.adoptions.find((a) => a.oliebollen === oliebollen);
}

/** Richtlijn: zo veel collega's trakteer je met dit aantal oliebollen. */
export function colleaguesFor(oliebollen: number): number {
  return Math.floor(oliebollen / BUSINESS_PER_COLLEAGUE);
}

/** Verdeling voor een pakket: 70% MET en 30% ZONDER (zoals in 2025), in tientallen. */
export function packageSplit(oliebollen: number): Pick<BusinessOrderInput, "withRaisins" | "withoutRaisins"> {
  const withRaisins = Math.round((oliebollen * 0.7) / 10) * 10;
  return { withRaisins, withoutRaisins: oliebollen - withRaisins };
}

/** Het pakket bij dit aantal: het grootste waarvan je het aantal haalt. Onder Brons geen pakket. */
export function tierFor(oliebollen: number, info: BusinessInfo): BusinessPackage | undefined {
  return [...info.packages].reverse().find((p) => oliebollen >= p.oliebollen);
}

/**
 * Het pakket van deze bestelling: Feestpartner als de klant die koos, verder het grootste pakket dat je met het aantal haalt
 * (meer blijft dat pakket, minder valt een pakket terug). Feestpartner gaat nooit vanzelf in: hij kost een feestprijs.
 */
export function chosenPackage(input: Pick<BusinessOrderInput, "pakket" | "withRaisins" | "withoutRaisins">, info: BusinessInfo): BusinessPackage | undefined {
  const total = input.withRaisins + input.withoutRaisins;
  if (input.pakket === "feest" && total > 0) return info.party;
  return adoptionFor(total, info) ?? tierFor(total, info);
}

/**
 * Ouderen: 1 per 10 bestelde oliebollen, naar beneden afgerond. Bandpartner telt zijn eigen aantal gasten (60 of 100),
 * niet 250 of 310. Een bijdrage aan de Partypot telt hier niet mee; die staat er los onder.
 */
export function ouderenFor(oliebollen: number, info: BusinessInfo): number {
  return adoptionFor(oliebollen, info)?.ouderen ?? Math.floor(oliebollen / 10);
}

/** Hoogste bijdrage aan de Partypot via het formulier; meer stemmen we per mail af. */
export const PARTYPOT_MAX = 100000;

/** Een bijdrage aan de Partypot: hele euro's, van 0 tot PARTYPOT_MAX. */
export function validDonation(n: number): boolean {
  return Number.isInteger(n) && n >= 0 && n <= PARTYPOT_MAX;
}

/** Het volgende pakket boven dit aantal, of niets bij Goud. */
export function nextTier(oliebollen: number, info: BusinessInfo): BusinessPackage | undefined {
  return info.packages.find((p) => p.oliebollen > oliebollen);
}

/** Voor beheer: de pakketnaam zoals de Sheet hem bewaart; leeg bij oudere bestellingen zonder pakket. */
export function pakketName(choice: BusinessPackageChoice): string {
  if (choice === "zelf") return "Zelf samengesteld";
  return [...BUSINESS_DEFAULTS.packages, BUSINESS_DEFAULTS.party].find((p) => p.key === choice)?.name ?? OLD_PACKAGE_NAMES[choice] ?? "";
}

/** "Hoe kwamen jullie bij ons terecht?", in de volgorde van het formulier. Zo staat het ook in de Sheet. */
export const sourceLabel: Record<Exclude<BusinessSource, "">, string> = {
  ambassadeur: "Via een ambassadeur",
  collega: "Via een collega of kennis",
  klant: "Vorig jaar al klant",
  linkedin: "LinkedIn",
  instagram: "Instagram",
  pers: "Pers of nieuws",
  google: "Google",
  anders: "Anders"
};

export function emptyBusinessInput(): BusinessOrderInput {
  return {
    pakket: "",
    withRaisins: 0,
    withoutRaisins: 0,
    guests: 0,
    occasion: "",
    donation: 0,
    flyers: false,
    fulfilment: "bezorgen",
    area: "",
    moment: "regulier",
    date: "",
    pickupAgreed: false,
    street: "",
    postalCode: "",
    city: "",
    company: "",
    contact: "",
    phone: "",
    email: "",
    invoiceEmail: "",
    invoiceAddress: "",
    reference: "",
    remark: "",
    wallOfFame: false,
    remindNextYear: false,
    multiYear: false,
    certificate: true,
    certificateName: "",
    linkedin: true,
    source: "",
    ambassador: "",
    via: ""
  };
}

/** Alleen een donatie: geen oliebollen, dus ook niets te bezorgen. */
export function donationOnly(input: Pick<BusinessOrderInput, "withRaisins" | "withoutRaisins" | "donation">): boolean {
  return input.withRaisins + input.withoutRaisins === 0 && input.donation > 0;
}

export function businessTotals(input: BusinessOrderInput, info: BusinessInfo): BusinessTotals {
  const oliebollen = Math.max(0, input.withRaisins) + Math.max(0, input.withoutRaisins);
  const bollen = cents(oliebollen * info.price);
  // Niets te bezorgen zonder oliebollen.
  const bezorgen = input.fulfilment === "bezorgen" && oliebollen > 0;
  // Bezorgkosten uit (beheer): geen tarief en geen kilometers. De toeslag voor vóór 10:00 staat daar los van (noSurcharge).
  const free = !!input.noDeliveryFee;
  // Elke zone heeft een vast tarief. In zone 3 komt daar onder fixedDeliveryFrom de kilometerprijs bovenop: die is op
  // aanvraag en zit nog niet in het bedrag; de schatting staat er los bij.
  const deliveryLater = bezorgen && !free && input.area === "zone3" && oliebollen < info.fixedDeliveryFrom;
  const delivery = bezorgen && !free && input.area ? info.fees[input.area] : 0;
  const km = deliveryLater && input.distanceKm && input.distanceKm > 0 ? Math.round(input.distanceKm) : 0;
  const surcharge = bezorgen && !input.noSurcharge ? info.surcharges[input.moment] ?? 0 : 0;
  // Feestpartner: de feestprijs (min € 1 per oliebol) komt bovenop de oliebollen, met een eigen btw-tarief.
  const party = isParty(input) ? partyFee(input.guests, oliebollen, info) : 0;
  const subtotal = cents(bollen + delivery + surcharge + party);
  const vat = cents((bollen + delivery + surcharge) * info.vatRate + party * info.party.vatRate);
  const total = cents(subtotal + vat);
  const donation = cents(Math.max(0, input.donation));
  return {
    oliebollen, bollen, delivery, deliveryLater, surcharge, party, subtotal, vat, total, donation, invoice: cents(total + donation), ouderen: ouderenFor(oliebollen, info),
    ...(km ? { deliveryKm: km, deliveryEstimate: cents(km * info.perKm) } : {})
  };
}

/** "2026-12-07" ± dagen, zonder tijdzonegedoe. */
function shiftDay(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Maandag tot en met vrijdag, behalve de feestdagen in info.holidays. */
export function isWorkday(iso: string, info: Pick<BusinessInfo, "holidays">): boolean {
  const day = new Date(`${iso}T12:00:00Z`).getUTCDay();
  return day >= 1 && day <= 5 && !info.holidays.includes(iso);
}

/** De laatste dag waarop je voor deze leverdag kunt bestellen: leadWorkdays werkdagen ervoor (donderdag → maandag). */
export function lastOrderDay(date: string, info: Pick<BusinessInfo, "holidays" | "leadWorkdays">): string {
  let day = date;
  for (let n = 0; n < info.leadWorkdays; ) {
    day = shiftDay(day, -1);
    if (isWorkday(day, info)) n++;
  }
  return day;
}

/** Na closeAt is zakelijk bestellen dicht voor dit seizoen. */
export function seasonClosed(info: Pick<BusinessInfo, "closeAt">, now = new Date()): boolean {
  return Boolean(info.closeAt) && now.getTime() >= new Date(info.closeAt).getTime();
}

/** Een leverdag kan nog tot en met de laatste besteldag (tot middernacht), en zolang het seizoen open is. */
export function dayOpen(date: string, info: BusinessInfo, now = new Date()): boolean {
  if (seasonClosed(info, now)) return false;
  const until = new Date(`${shiftDay(lastOrderDay(date, info), 1)}T00:00:00`);
  return now.getTime() < until.getTime();
}

/** "3 werkdagen van tevoren" */
export function leadText(info: BusinessInfo): string {
  return info.leadWorkdays === 1 ? "1 werkdag van tevoren" : `${info.leadWorkdays} werkdagen van tevoren`;
}

/**
 * Proef: #/bestellen?nu=2026-12-28T13:00 doet alsof het dan is, om de sluiting en de doorgestreepte dagen te laten zien.
 * Alleen op de pagina; het Apps Script kijkt altijd naar de echte tijd.
 */
export function previewNow(): Date | null {
  const raw = new URLSearchParams(window.location.hash.split("?")[1] ?? window.location.search).get("nu");
  const d = raw ? new Date(raw) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
}

/** ?via=naam in de link: de ambassadeur die deze bestelling binnenhaalt. */
export function viaFromLink(): string {
  const params = new URLSearchParams(window.location.hash.split("?")[1] ?? "");
  const outer = new URLSearchParams(window.location.search);
  return (params.get("via") ?? outer.get("via") ?? "").trim().slice(0, 100);
}

/** Andere schrijfwijzen van dezelfde plaats, al genormaliseerd (zie normalizePlace). Zelfde lijst als in Code.gs. */
const PLACE_ALIASES: Record<string, string> = {
  "s gravenhage": "den haag",
  "alphen a d rijn": "alphen aan den rijn",
  "alphen ad rijn": "alphen aan den rijn",
  "ouderkerk a d amstel": "ouderkerk aan de amstel"
};

/** "'s-Gravenhage" → "den haag", "Amsterdam-Duivendrecht" → "amsterdam duivendrecht": zo vergelijken we plaatsnamen. */
export function normalizePlace(city: string): string {
  const c = city
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’`.]/g, "")
    .replace(/[-/]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return PLACE_ALIASES[c] ?? c;
}

/**
 * Bezorgzone uit de plaats: staat hij in de lijst van zone 1 of zone 2 (info.zones), dan die zone; elke andere plaats is
 * zone 3. Een wijk of dorp dat met de plaatsnaam begint ("Amsterdam Zuidoost") telt mee; "Haarlemmermeer" is geen Haarlem.
 * Leeg als de plaats nog niet is ingevuld. Zelfde regels als areaFor_ in Code.gs.
 */
export function areaFor(city: string, zones: BusinessInfo["zones"]): BusinessArea | "" {
  const c = normalizePlace(city);
  if (!c) return "";
  const inZone = (places: string[]) => places.map(normalizePlace).some((p) => p && (c === p || c.startsWith(`${p} `)));
  return inZone(zones.zone1) ? "zone1" : inZone(zones.zone2) ? "zone2" : "zone3";
}

/**
 * Geschatte kilometers over de weg van de bakkerij naar dit punt, enkele reis: hemelsbreed maal PLANNING.roadFactor,
 * net als de routeplanner. Alleen voor de schatting op het formulier; het Apps Script rekent de rijafstand uit.
 */
export function roadKmFromBakery(point: { lat: number; lng: number }): number {
  return Math.round(straightKm(BUSINESS_ORIGIN, point) * PLANNING.roadFactor);
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/** Een hele postcode: "1431 AB". */
export const POSTCODE = /^\d{4}\s?[a-z]{2}$/i;

export type BusinessField = keyof BusinessOrderInput;

/** De foutmeldingen van het formulier; de Engelse staan in teksten.ts. */
export const validationNl = {
  pakket: "Kies een pakket, stel zelf je aantal samen, of doneer.",
  tens: "Kies een aantal in tientallen.",
  donation: "Vul een bedrag in hele euro's in.",
  occasion: "Kies waarvoor de oliebollen zijn.",
  min: (n: number) => `Samen minimaal ${n} oliebollen. Geen 50 man? Deel ze uit aan buren, vrienden en familie. Hoe meer mensen van ons weten, hoe meer oudjes we laten rocken.`,
  max: (n: number) => `Samen hooguit ${n.toLocaleString("nl-NL")} oliebollen. Meer? Mail ons, dan plannen we het samen.`,
  partyMin: (n: number) => `Feestpartner is vanaf ${n} oliebollen.`,
  guests: "Vul in hoeveel gasten je verwacht.",
  street: "Vul straat en huisnummer in.",
  postalCode: "Vul een postcode in, zoals 1431 AB.",
  city: "Vul de plaats in.",
  date: "Kies een dag.",
  dateClosed: "Op deze dag komen we niet langs. Kies een andere dag.",
  dateSoon: (info: BusinessInfo) => `Deze dag is te snel: bestel minimaal ${leadText(info)}.`,
  company: "Vul de naam van je onderneming in.",
  contact: "Vul de naam van de contactpersoon in.",
  phone: "Vul een telefoonnummer in, zoals 06 12345678.",
  email: "Vul een geldig e-mailadres in.",
  invoiceEmail: "Vul een geldig e-mailadres voor de factuur in."
};
export type ValidationText = typeof validationNl;

/** Per veld wat er nog mist, in de volgorde van het formulier. Leeg = klaar om te versturen. */
export function validateBusiness(input: BusinessOrderInput, info: BusinessInfo, now = new Date(), text: ValidationText = validationNl): Partial<Record<BusinessField, string>> {
  const e: Partial<Record<BusinessField, string>> = {};
  const total = input.withRaisins + input.withoutRaisins;
  if (total === 0 && input.donation === 0) e.pakket = text.pakket;
  for (const key of ["withRaisins", "withoutRaisins"] as const) {
    if (input[key] % 10 !== 0) e[key] = text.tens;
  }
  if (!validDonation(input.donation)) e.donation = text.donation;
  // Alleen een donatie: geen minimum, geen adres en geen dag.
  if (total > 0) {
    if (!e.withRaisins && !e.withoutRaisins && total < info.minimum) e.withRaisins = text.min(info.minimum);
    if (!e.withRaisins && !e.withoutRaisins && total > info.maximum) e.withRaisins = text.max(info.maximum);
    if (input.pakket === "feest") {
      if (!e.withRaisins && !e.withoutRaisins && total < info.party.oliebollen) e.withRaisins = text.partyMin(info.party.oliebollen);
      if (!(input.guests > 0)) e.guests = text.guests;
    }
    if (!input.occasion) e.occasion = text.occasion;
    // Afhalen kan niet: we bezorgen altijd.
    if (!input.street.trim()) e.street = text.street;
    if (!POSTCODE.test(input.postalCode.trim())) e.postalCode = text.postalCode;
    if (!input.city.trim()) e.city = text.city;
    if (!input.date) e.date = text.date;
    else if (!info.deliveryDays.includes(input.date)) e.date = text.dateClosed;
    else if (!dayOpen(input.date, info, now)) e.date = text.dateSoon(info);
  }
  if (!input.company.trim()) e.company = text.company;
  if (!input.contact.trim()) e.contact = text.contact;
  if (input.phone.replace(/\D/g, "").length < 10) e.phone = text.phone;
  if (!EMAIL.test(input.email.trim())) e.email = text.email;
  if (!EMAIL.test(input.invoiceEmail.trim())) e.invoiceEmail = text.invoiceEmail;
  return e;
}

/**
 * Beheer voert zelf een zakelijke bestelling in (afgesproken per telefoon of mail). Dan gelden de regels van het
 * formulier niet die de klant beschermen of de planning: geen tientallen, minimum, maximum, besteltermijn of sluiting.
 * Wel: iets om te bezorgen of te doneren, een compleet adres, een dag en de naam. Contactgegevens mogen leeg, maar
 * een ingevuld e-mailadres moet kloppen. Zelfde regels als validateBusinessBeheer_ in Code.gs; geeft de eerste fout.
 */
export function validateBusinessBeheer(input: BusinessOrderInput): string {
  const total = input.withRaisins + input.withoutRaisins;
  if (!input.company.trim()) return "Vul de naam van de onderneming in.";
  if (total === 0 && input.donation === 0) return "Vul in hoeveel oliebollen, of een bijdrage aan de Partypot.";
  if (!validDonation(input.donation)) return validationNl.donation;
  if (total > 0) {
    if (input.pakket === "feest" && !(input.guests > 0)) return validationNl.guests;
    if (!input.street.trim() || !input.city.trim() || !POSTCODE.test(input.postalCode.trim())) return "Vul het bezorgadres helemaal in, met een postcode zoals 1431 AB.";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return validationNl.date;
  }
  if (input.email.trim() && !EMAIL.test(input.email.trim())) return validationNl.email;
  if (input.invoiceEmail.trim() && !EMAIL.test(input.invoiceEmail.trim())) return validationNl.invoiceEmail;
  return "";
}

/**
 * Wat er van een ingevoerde bestelling bewaard wordt, zoals businessInput_ in Code.gs: altijd bezorgen (of alleen een
 * donatie), de zone uit de plaats, het pakket uit het aantal, en alleen de extra's die bij dat pakket horen.
 */
export function cleanBusinessInput(input: BusinessOrderInput, info: BusinessInfo): BusinessOrderInput {
  const only = donationOnly(input);
  const party = !only && input.pakket === "feest";
  const base: BusinessOrderInput = {
    ...input,
    company: input.company.trim(),
    ...(only ? { street: "", postalCode: "", city: "", date: "", fulfilment: "donatie" as const, moment: "regulier" as const } : { postalCode: formatPostcode(input.postalCode), fulfilment: "bezorgen" as const }),
    pakket: party ? "feest" : "",
    guests: party ? input.guests : 0,
    occasion: only ? "" : party ? "event" : input.occasion,
    flyers: false,
    pickupAgreed: false,
    noDeliveryFee: !only && !!input.noDeliveryFee,
    noSurcharge: !only && !!input.noSurcharge,
    ambassador: input.source === "ambassadeur" ? input.ambassador.trim() : ""
  };
  base.area = only ? "" : areaFor(base.city, info.zones);
  const pkg = only ? undefined : chosenPackage(base, info);
  const rank = packageRank(pkg);
  base.pakket = pkg?.key ?? (only ? "" : "zelf");
  base.wallOfFame = rank >= 1 && input.wallOfFame;
  base.certificate = rank >= 1 && input.certificate;
  base.certificateName = base.certificate ? input.certificateName.trim() || base.company : "";
  base.linkedin = rank >= 2 && input.linkedin;
  base.remindNextYear = !only && input.remindNextYear;
  base.multiYear = !only && input.multiYear;
  return base;
}

/** "Maandag 14 december" */
export function longDay(date: string): string {
  const d = new Date(`${date}T12:00:00`);
  const text = d.toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long" });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "1431 ab" → "1431 AB" */
export function formatPostcode(value: string): string {
  const m = value.trim().match(/^(\d{4})\s?([a-z]{2})$/i);
  return m ? `${m[1]} ${m[2].toUpperCase()}` : value.trim();
}

/** Een bevestigde aanvraag als order, zodat hij in Bestellingen, Inpakken en Routes staat. */
/** `info` (the packages of now) tells which package the order has, and so whether an Oliebal goes in the box. */
export function businessToOrder(b: BusinessOrder, info?: BusinessInfo): Order {
  const bezorgen = b.fulfilment === "bezorgen";
  const pkg = info ? chosenPackage(b, info) : undefined;
  return {
    id: b.id,
    deliveryDate: b.date,
    supplierName: "",
    locationName: b.company,
    contactPerson: b.contact,
    phone: b.phone,
    address: bezorgen ? b.street : "",
    postalCode: bezorgen ? formatPostcode(b.postalCode) : "",
    city: bezorgen ? b.city : "",
    plannedTime: "",
    status: "open",
    withRaisins: b.withRaisins,
    withoutRaisins: b.withoutRaisins,
    extras: b.remark || undefined,
    email: b.email,
    customerType: "zakelijk",
    category: "regulier",
    amount: b.totals.total,
    orderDate: b.createdAt.slice(0, 10),
    fulfilment: b.fulfilment === "afhalen" ? "afhalen" : "bezorgen",
    flyers: b.flyers ? "Ja" : "",
    packageName: pkg?.name,
    // Same rule as businessOrderRows_ in the script: Danspartner (rank 2) and up.
    oliebal: packageRank(pkg) >= 2 || undefined,
    deliveryArea: bezorgen && b.area ? areaName(b.area) : undefined,
    deliveryMoment: bezorgen ? momentLabel[b.moment] : undefined,
    noDeliveryFee: (bezorgen && b.noDeliveryFee) || undefined,
    noSurcharge: (bezorgen && b.noSurcharge) || undefined
  };
}
