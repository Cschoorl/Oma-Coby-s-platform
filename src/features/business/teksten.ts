import { useSyncExternalStore } from "react";
import type { BusinessArea, BusinessInfo, BusinessMoment, BusinessPackage, BusinessOccasion, BusinessPackageKey, BusinessSource } from "../../types/business";
import { BUSINESS_DELIVERY_WINDOW } from "../../config";
import { nextTier, packageCopy, validationNl, type BusinessField, type ValidationText } from "./business";

/*
 * Het zakelijke bestelformulier in het Nederlands en het Engels. Elke tekst van de pagina staat hier, in
 * beide talen naast elkaar; het Engels heeft precies dezelfde vorm (typeof nl), dus een vergeten vertaling
 * is een typefout. Beheer en de mails blijven Nederlands.
 *
 * Vaste woorden in het Engels: oliebollen blijft oliebollen, ouderen zijn seniors, Oma blijft Oma, btw is VAT.
 * De pakketnamen (Danspartner, Polonaisepartner, Feestpartner) blijven in beide talen Nederlands: het zijn namen.
 */

export type Lang = "nl" | "en";

const KEY = "omacoby-taal";

/**
 * Eerste keuze: ?taal=en in de link, dan wat je eerder koos, dan de browser. Engels alleen als de browser
 * geen Nederlands kent en je niet in de Nederlandse tijdzone zit: veel Nederlanders hebben een Engelse browser.
 */
function detect(): Lang {
  const query = new URLSearchParams(window.location.hash.split("?")[1] ?? window.location.search);
  const asked = query.get("taal") ?? query.get("lang");
  if (asked === "nl" || asked === "en") return asked;
  try {
    const saved = window.localStorage.getItem(KEY);
    if (saved === "nl" || saved === "en") return saved;
  } catch {
    // Private mode or blocked storage: fall through to the browser.
  }
  const langs = navigator.languages?.length ? navigator.languages : [navigator.language];
  if (langs.some((l) => l?.toLowerCase().startsWith("nl"))) return "nl";
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return zone === "Europe/Amsterdam" || zone === "Europe/Brussels" ? "nl" : "en";
}

let current: Lang | null = null;
const listeners = new Set<() => void>();

function get(): Lang {
  if (!current) current = detect();
  return current;
}

export function setLang(lang: Lang) {
  current = lang;
  try {
    window.localStorage.setItem(KEY, lang);
  } catch {
    // Not remembered, still switched.
  }
  listeners.forEach((fn) => fn());
}

export function useLang(): Lang {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    get,
    () => "nl" as Lang
  );
}

/** De teksten in de gekozen taal. */
export function useT(): Teksten {
  return useLang() === "en" ? en : nl;
}

const [from, to] = BUSINESS_DELIVERY_WINDOW.split("–");
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

const nl = {
  lang: "nl" as Lang,
  locale: "nl-NL",
  euro: (n: number) => n.toLocaleString("nl-NL", { style: "currency", currency: "EUR" }),
  /** "€ 20,-" */
  euroRound: (n: number) => n.toLocaleString("nl-NL", { style: "currency", currency: "EUR" }).replace(",00", ",-"),
  num: (n: number) => n.toLocaleString("nl-NL"),
  /** "Maandag 14 december" */
  longDay: (date: string) => {
    const text = new Date(`${date}T12:00:00`).toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long" });
    return text.charAt(0).toUpperCase() + text.slice(1);
  },
  lead: (info: BusinessInfo) => (info.leadWorkdays === 1 ? "1 werkdag van tevoren" : `${info.leadWorkdays} werkdagen van tevoren`),
  /** "maandag 28 december 12:00" */
  closeText: (info: BusinessInfo) => {
    const d = new Date(info.closeAt);
    return `${d.toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long" })} ${d.toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" })}`;
  },

  switchLabel: "Taal",
  step: (n: number) => `Stap ${n}: `,
  steps: "Stappen",
  stepOf: (n: number, total: number) => `Stap ${n} van ${total}`,
  next: "Volgende",
  nextTo: (title: string) => `Volgende: ${title.toLowerCase()}`,
  back: "Vorige",
  skipped: "niet nodig bij alleen de Partypot",
  stepMissing: (n: number) => `Nog ${n === 1 ? "één ding" : `${n} dingen`} invullen in deze stap: `,
  optional: "(optioneel)",
  less10: "10 minder",
  more10: "10 meer",
  tier: { brons: "Schuifelpartner", zilver: "Danspartner", goud: "Polonaisepartner", feest: "Feestpartner", middag60: "Bandpartner", middag100: "Bandpartner" } as Record<BusinessPackageKey, string>,
  perks: {
    brons: packageCopy.brons.perks,
    zilver: packageCopy.zilver.perks,
    goud: packageCopy.goud.perks,
    feest: packageCopy.feest.perks,
    middag60: packageCopy.middag60.perks,
    middag100: packageCopy.middag100.perks
  } as Record<BusinessPackageKey, string[]>,
  custom: "Zelf samengesteld",
  range: (p: BusinessPackage, info: BusinessInfo) => {
    const next = nextTier(p.oliebollen, info);
    return next ? `${p.oliebollen} tot ${next.oliebollen - 1} oliebollen` : `${p.oliebollen} oliebollen of meer`;
  },
  area: { zone1: "Zone 1", zone2: "Zone 2", zone3: "Zone 3" } as Record<BusinessArea, string>,
  moment: { regulier: `Tussen ${from} en ${to}`, voor10: "Vóór 10:00 (op aanvraag)", voor9: "Vóór 9:00" } as Record<BusinessMoment, string>,

  // Kop
  title: "Laat ouderen rock & rollen. Jullie team krijgt de oliebollen.",
  intro:
    "Jullie oliebollen maken van de kantine van een zorgcentrum weer even de dancing van vroeger: livemuziek, dansen en herinneringen. De opbrengst gaat naar speciaal georganiseerde muziekmiddagen voor ouderen, zoals Gouwe Ouwe. Gebakken naar het recept van de 100-jarige Oma Coby, met gratis poedersuiker.",
  perOliebol: (vat: number, incl: string) => `per oliebol, excl. ${vat}% btw (${incl} incl.)`,
  minimum: "oliebollen minimaal",
  heroAlt: "Oma Coby aan tafel in een bruin café, met Mark naast haar en een schaal oliebollen",
  tenIsOne: "10 oliebollen is 1 oudje",
  seniorOnFloor: "oudje op de dansvloer",
  howItWorks: "Hoe werkt dat?",
  howItWorksText: "De opbrengst van jullie oliebollen gaat, samen met bijdragen van andere gevers, naar muziekmiddagen in zorgcentra en buurthuizen die het zelf niet kunnen betalen.",

  // Stap 1
  step1: "Jullie bestelling",
  step1Sub: (perColleague: number) => `Kies een pakket of reken met je collega's (${perColleague} oliebollen per collega). Gratis poedersuiker erbij.`,
  packages: "Pakket",
  tip: "Tip van Oma",
  cardAria: (name: string, range: string, ouderen: number, price: string) => `${name}: ${range}, vanaf ${ouderen} oudjes op de dansvloer, vanaf ${price} excl. btw`,
  cardSeniors: ["oudjes", "op de dansvloer"],
  /** Op de kaart: kort, zodat je de pakketten in één oogopslag vergelijkt. Voluit staan ze in perks. */
  perksShort: {
    brons: ["Impactcertificaat", "Naam op de wall of fame", "Kaartje met ons verhaal"],
    zilver: ["LinkedIn-badge met post", "Logo op de wall of fame", "Oma's Oliebal voor de kerstboom"],
    goud: ["Kom mee naar een muziekmiddag", "Foto of filmpje ervan", "Ereplek op de wall of fame", "Bezorging in heel Nederland"],
    feest: ["Live band op jullie locatie", "Wij regelen het feest, jullie de gasten"],
    middag60: ["Jullie naam op de middag", "Jullie kiezen de plek", "Collega's mogen komen", "Foto of filmpje ervan"],
    middag100: ["Jullie naam op de middag", "Jullie kiezen de plek", "Collega's mogen komen", "Foto of filmpje ervan"]
  } as Record<BusinessPackageKey, string[]>,
  allOf: (name: string) => `Alles van ${name}`,
  rangeShort: (p: BusinessPackage, info: BusinessInfo) => {
    const next = nextTier(p.oliebollen, info);
    return next ? `${p.oliebollen}–${next.oliebollen - 1} oliebollen` : `${p.oliebollen}+ oliebollen`;
  },
  fits: (n: string, more: boolean) => (more ? `Voor ${n}+ collega's` : `Voor ± ${n} collega's`),
  from: "vanaf",
  exclVatShort: "excl. btw",
  exclVat: (price: string) => `${price} excl. btw`,
  chosen: "✓ Gekozen",
  choose: (name: string) => `Kies ${name}`,
  otherAmount: "Ander aantal?",
  colleaguesTitle: "Reken met het aantal collega's",
  colleagues: "Aantal collega's",
  colleaguesHint: (per: number, n: string) => `${per} oliebollen per collega: dat zijn er ${n}.`,
  colleaguesEmpty: (per: number) => `We rekenen ${per} oliebollen per collega en ronden af op tientallen.`,
  occasionLabel: "Waar zijn de oliebollen voor?",
  occasion: { borrel: "Trakteren", event: "Evenement", relatiegeschenk: "Relatiegeschenk" } as Record<Exclude<BusinessOccasion, "">, string>,
  occasionSub: {
    borrel: "Voor het team, de afdeling of de borrel",
    event: "Voor gasten: klanten, open dag of feest",
    relatiegeschenk: "Om weg te geven aan klanten of relaties. We bezorgen op één adres."
  } as Record<Exclude<BusinessOccasion, "">, string>,
  composeButton: "Stel zelf samen",
  splitTitle: "Met of zonder krenten?",
  composeTitle: "Stel zelf samen",
  splitSub: "Alvast verdeeld zoals de meeste bedrijven kiezen. Pas aan in tientallen.",
  composeSub: (min: number, max: string) => `Samen ${min} tot ${max}, in tientallen.`,
  withRaisins: "met krenten",
  withoutRaisins: "zonder krenten",
  splitAria: (pct: number) => `${pct}% met krenten, ${100 - pct}% zonder`,
  pctWith: (pct: number) => `${pct}% met`,
  pctWithout: (pct: number) => `${pct}% zonder`,
  tierIs: (n: string) => `${n} oliebollen is `,
  upTo: (n: string) => ` (tot ${n})`,
  fell: (n: string, from: string, to: string) => `Onder de ${n} val je uit ${from}: dan krijg je de extra's van ${to}.`,
  nudge: (n: string, tier: string, perk: string, extra: string) => `Nog ${n} bollen tot ${tier}: ${perk.charAt(0).toLowerCase() + perk.slice(1)} en ${extra} oudjes extra.`,
  makeIt: (n: string) => `Maak er ${n} van`,
  donate: "De Partypot",
  donateSub: "Geeft het laatste zetje aan muziekmiddagen voor ouderen die er anders niet komen. Ook zonder oliebollen te bestellen.",
  donateAmount: (euro: string) => `${euro} in de Partypot`,
  donateNone: "Nog niets in de Partypot",
  donateOwn: "Eigen bedrag",
  donateOwnAria: "Eigen bedrag in hele euro's",
  donateClear: "Geen bijdrage",
  potStand: (raised: string, goal: string) => `${raised} van ${goal}`,
  potStandLabel: "Stand van de Partypot",
  adoptTitle: "Of realiseer jullie eigen muziekmiddag",
  adoptSub: "Bandpartner: een hele middag met livemuziek, op naam van jullie bedrijf. Jullie maken het mogelijk, wij regelen het.",
  adoptSeniors: (n: number) => `Een eigen middag voor ${n} gasten`,
  adoptIncl: (n: string) => `inclusief ${n} oliebollen`,
  adoptChoose: "Kies deze middag",
  adoptBack: (n: string) => `Een eigen middag is inclusief precies ${n} oliebollen. Zet het aantal terug om hem te kiezen.`,
  adoptAria: (ouderen: number, n: string, price: string) => `Bandpartner: een eigen middag voor ${ouderen} gasten, inclusief ${n} oliebollen, ${price} excl. btw`,
  adoptGuests: (n: number) => `${n} gasten`,
  // Feestpartner
  trophy: "De Oliebollenbokaal",
  partyTitle: "Wij brengen het feest naar jullie",
  partySub: "Van verse oliebollen tot live muziek. Jullie regelen de gasten, wij brengen het feest.",
  partyPrice: (fee: string, credit: string) => `${fee} feest, ${credit} eraf per oliebol`,
  partyRequest: "Een aanvraag: we laten binnen 2 werkdagen weten of de band kan.",
  partyAria: (min: number, price: string) => `Feestpartner: feest op locatie met live band, vanaf ${min} oliebollen, vanaf ${price} excl. btw`,
  partyCountTitle: "Hoeveel oliebollen?",
  partyCountSub: (min: string, credit: string) => `Vanaf ${min}. Elke oliebol haalt ${credit} van de feestprijs af, dus meer bestellen maakt het feest goedkoper.`,
  partyCount: "Aantal oliebollen",
  guests: "Hoeveel gasten verwacht je?",
  /** Onder het aantal gasten: waarom de feestprijs vanaf largeFrom gasten hoger is, zodat niemand van de sprong schrikt. */
  guestsHint: (from: string, fee: string, feeLarge: string) =>
    `Een schatting is genoeg. Vanaf ${from} gasten komt er een extra muzikant bij: de feestprijs is dan ${feeLarge} in plaats van ${fee}.`,
  partyLarge: (guests: string, extra: string) => `Voor ${guests} gasten komt er een extra muzikant mee; daarom is de feestprijs ${extra} hoger.`,
  partyLine: "Feest op locatie",
  partyGuests: (n: string) => `Feest op locatie, ${n} gasten`,
  partyGuestsLarge: (n: string) => `Feest op locatie, ${n} gasten (met extra muzikant)`,
  partyCreditLine: (n: string, credit: string) => `Korting: ${n} oliebollen × ${credit}`,
  voorgangersTitle: "Zij gingen jullie voor",
  whyMusic: "Waarom muziek?",
  scherderQuote:
    "Het deel van het brein waar muziekherinneringen worden opgeslagen, blijft het langst intact. Dus wanneer ze bij Gouwe Ouwe muziek uit uw jeugd spelen, dan krijgt u meteen die herinneringen weer én dat geweldige gevoel, de nostalgie uit die tijd. Juist omdat dit gebied nog heel lang uitstekend functioneert. Mooi he?",
  scherderRole: "Hoogleraar neuropsychologie",
  scherderCredit: "Foto: DWDD, CC BY 3.0",
  totalExclVat: "Totaal excl. btw",

  // Stap 2
  step2: "Waar en wanneer",
  step2Sub: "Alle doordeweekse dagen vanaf maandag 7 december tot en met de eerste week van januari.",
  step2Donation: "Alleen een donatie: er valt niets te bezorgen. Ga door naar je gegevens.",
  street: "Straat en huisnummer",
  streetHint: "Begin te typen en kies het adres uit de lijst; postcode en plaats vullen we dan in.",
  addressList: "Gevonden adressen",
  postalCode: "Postcode",
  city: "Plaats",
  deliveryCost: "Bezorgkosten",
  areaHint: "Excl. btw. De plaats bepaalt het tarief.",
  areaFixed: "vast tarief",
  areaFixedFrom: (from: string) => `vast tarief vanaf ${from} oliebollen`,
  areaPerKm: (fee: string, perKm: string) => `${fee} plus ${perKm} per km vanaf Aalsmeer`,
  /** "€ 25,00 + ± € 19,95", of "€ 25,00 + kilometers" zolang de afstand niet bekend is. */
  feePlus: (fee: string, extra: string) => `${fee} + ${extra}`,
  kilometers: "kilometers",
  deliveryLater: "Op aanvraag",
  /** "± € 15,75" */
  about: (euro: string) => `± ${euro}`,
  deliveryEstimate: (km: string, perKm: string, euro: string) => `Kilometers geschat: ± ${km} km vanaf onze bakkerij in Aalsmeer × ${perKm} = ${euro} excl. btw.`,
  /** Zonder schatting (de afstand is nog niet bekend): hoe zone 3 is opgebouwd. */
  deliveryLaterIntro: (fee: string, perKm: string) => `Buiten zone 1 en 2 rekenen we ${fee} plus ${perKm} per km vanaf onze bakkerij in Aalsmeer.`,
  deliveryLaterHint: (fee: string, from: string) =>
    `De ${fee} zit in het totaal, de kilometers nog niet: die stellen we vast in de bevestiging. Vanaf ${from} oliebollen rekenen we geen kilometers.`,
  areaEmpty: "Vul je adres in, dan rekenen we de bezorgkosten uit.",
  /** De drie zones onder de bezorgkosten: het tarief en de plaatsen. */
  zonesTitle: "Wat kost bezorgen?",
  zoneLine: (zone: string, fee: string) => `${zone}, ${fee}`,
  zoneRest: (fee: string, perKm: string) => `${fee} + ${perKm} per km`,
  zoneRestPlaces: "alle andere plaatsen in Nederland",
  // Blokje boven het formulier (besluit 23 november).
  untilOrderQ: "Tot wanneer kan ik bestellen?",
  untilOrderA: (close: string, lead: string) => `Tot ${close}, en minimaal ${lead}.`,
  untilDeliverQ: "Tot wanneer leveren jullie?",
  /** day: "Vrijdag 8 januari" (longDay). */
  untilDeliverA: (day: string) => `Tot en met ${day.charAt(0).toLowerCase()}${day.slice(1)}, op doordeweekse dagen.`,
  whichDay: "Welke dag komen we langs?",
  deliveryDay: "Bezorgdag",
  tooSoon: " (te snel)",
  tooSoonTitle: (lead: string) => `Te snel: bestel uiterlijk ${lead}`,
  crossedOut: (lead: string) => `Doorgestreept: te snel. Bestel minimaal ${lead}.`,
  deadline: (lead: string, close: string) => `Bestel minimaal ${lead}, uiterlijk ${close}.`,
  closedTitle: "Zakelijk bestellen is gesloten voor dit seizoen",
  closedText: "Dank je wel voor je interesse! Volgend jaar bakken we weer. Een vraag, of wil je toch nog iets regelen?",
  otherMoment: "Liever een ander moment?",
  mailUs: "Mail ons",
  mailSubject: "Zakelijke bestelling",
  whatTime: "Hoe laat?",
  standardTimeSub: "We bezorgen tussen deze tijden, zonder toeslag.",
  otherTime: "Andere tijd nodig?",
  earlyRequest: "We laten binnen 2 werkdagen weten of het lukt.",
  earlyBack: "Toch tussen de standaardtijden",
  deliveryMoment: "Bezorgmoment",
  surcharge: (price: string) => `+ ${price} excl. btw`,
  noSurcharge: "Geen toeslag",
  moreAddresses: "Meerdere adressen?",
  moreAddressesText: "Bestel per adres. Na het versturen voeg je met één klik het volgende toe, met het aantal oliebollen voor dat adres.",
  partyWhere: "Waar is het feest?",
  partyWhereSub: "Op dit adres staat de band en bezorgen we de oliebollen.",
  partyWhen: "Welke dag is het feest?",

  // Stap 3
  step3: "Gegevens en factuur",
  step3Sub: "Voor de bezorger en de factuur.",
  company: "Naam onderneming",
  contact: "Contactpersoon",
  phone: "Telefoonnummer",
  phoneHint: "Voor als de bezorger je even nodig heeft.",
  email: "E-mailadres",
  emailHint: "Hier sturen we de bevestiging heen.",
  /** E-mailcontrole (src/lib/emailCheck.ts): het domein bestaat niet, of er zit een tikfout in een bekend domein. */
  emailNoDomain: (domain: string) => `We kunnen geen mail sturen naar ${domain}. Kijk het adres na.`,
  emailDidYouMean: "Bedoel je",
  emailConfirm: "De bevestiging gaat naar",
  emailConfirmEnd: "Klopt dat?",
  sameInvoice: "Factuur naar hetzelfde e-mailadres",
  invoiceEmail: "E-mailadres voor de factuur",
  invoiceEmailPlaceholder: "facturen@bedrijf.nl",
  invoiceAddress: "Factuuradres",
  invoiceAddressHint: "Als het anders is dan het bezorgadres.",
  reference: "Referentie of grootboeknummer",
  referenceHint: "Zetten we op de factuur.",
  remark: "Wil je nog iets kwijt?",
  remarkHint: "Opmerkingen, vragen, ideeën of een aanbelinstructie.",
  partyRemark: "Wensen voor het feest",
  partyRemarkHint: "Starttijd, thema, muziek of iets anders dat we moeten weten.",
  privacy: "We gebruiken je gegevens alleen voor je bestelling bij Oma Coby's Oliebollenbar en delen ze niet met anderen.",
  extras: "Wat mogen we met jullie naam doen?",
  wallOfFame: (logo: boolean) => `Ja, zet ons op de wall of fame: onze naam${logo ? ", ons logo" : ""} en het aantal oudjes. Nooit bedragen.`,
  certificate: "Ja, graag een impactcertificaat",
  certificateName: "Naam op het certificaat",
  linkedin: "Ja, graag een LinkedIn-badge met een kant-en-klare post",
  logoHint: "Je logo vragen we later per mail.",
  sourceLabel: "Hoe kwamen jullie bij ons terecht?",
  sourcePick: "Kies…",
  sources: {
    ambassadeur: "Via een ambassadeur van Oma Coby's Oliebollenbar",
    collega: "Via een collega of kennis",
    klant: "Vorig jaar al klant",
    linkedin: "LinkedIn",
    instagram: "Instagram",
    pers: "Pers of nieuws",
    google: "Google",
    anders: "Anders"
  } as Record<Exclude<BusinessSource, "">, string>,
  ambassador: "Naam van de ambassadeur",
  cardNote: "We doen er altijd een kaartje met ons verhaal bij.",

  // Overzicht
  yourOrder: "Je bestelling",
  package: "Pakket",
  bollenLine: (n: string, price: string) => `${n} oliebollen × ${price}`,
  sugar: "Poedersuiker",
  free: "gratis",
  delivery: "Bezorgen",
  deliveryTo: (area: string) => `Bezorgen, ${area.toLowerCase()}`,
  kmLine: "Kilometers zone 3",
  kmLineAbout: (euro: string) => `Kilometers zone 3 (geschat ${euro})`,
  rowDelivery: "Kilometers",
  rowDeliveryLater: "Komen er nog bij, op aanvraag. Je leest het bedrag in onze bevestiging.",
  rowDeliveryAbout: (km: string, euro: string) => `Komen er nog bij: geschat ${euro} excl. btw (± ${km} km). Het definitieve bedrag lees je in onze bevestiging.`,
  subtotal: "Subtotaal excl. btw",
  vat: (pct: number) => `Btw ${pct}%`,
  vatOn: (pct: number, what: string) => `Btw ${pct}% over ${what}`,
  vatBollen: "oliebollen en bezorgen",
  vatParty: "het feest",
  total: "Totaal incl. btw",
  donationLine: "In de Partypot",
  donationNoVat: "Bijdrage aan de Partypot (geen btw)",
  inPot: (euro: string) => `+ ${euro} in de Partypot`,
  onInvoice: "Op je factuur",
  short: (n: string, min: number) => `~ Nog ${n} tot het minimum van ${min} oliebollen. Geen 50 man? Deel ze uit aan buren, vrienden en familie. Hoe meer mensen van ons weten, hoe meer oudjes we laten rocken.`,
  goodFor: "Goed voor",
  seniors: (n: number) => plural(n, "oudje", "oudjes"),
  onFloor: "op de dansvloer",
  emptyOverview: "Kies een pakket of doe iets in de Partypot. Met 10 oliebollen laat je één oudje rock'n'rollen.",
  missing: (n: number) => `Nog ${n === 1 ? "één ding" : `${n} dingen`} invullen: `,
  sending: "Versturen…",
  orderN: (n: string, ouderen: number) => `Bestel ${n} bollen · laat ${ouderen} ${plural(ouderen, "oudje", "oudjes")} dansen`,
  donateN: (euro: string) => `Doneer ${euro} in de Partypot`,
  orderBand: (n: string) => `Bestel jullie eigen middag voor ${n} gasten`,
  requestParty: "Vraag het feest aan",
  placeOrder: "Bestelling plaatsen",
  payLater: "Betalen achteraf, op factuur. Kopie direct in je mail.",
  foundation: "Oma Coby's Oliebollenbar is een initiatief van Stichting Uit Mijn Bol, Waalstraat 69-2, 1079 DP Amsterdam. KvK 95662391, btw NL867229093B01.",
  nextYearLabel: "Volgend jaar weer?",
  consentLabel: "Cookies",
  consentText: "Mogen we met cookies van Google Analytics meten hoe dit formulier gebruikt wordt? Zo maken we het beter. Geen advertenties, en je bestelling werkt ook zonder.",
  consentYes: "Akkoord",
  consentNo: "Liever niet",
  remindNextYear: "Herinner ons volgend jaar",
  multiYear: "Of word vaste partner voor meerdere jaren: we nemen contact met je op",
  forYourself: "Bestel je voor jezelf? Dat gaat via",
  barSeniors: (n: string) => `${n} oudjes`,
  toOverview: "Naar overzicht",
  fields: {
    pakket: "pakket",
    guests: "aantal gasten",
    withRaisins: "aantal oliebollen",
    withoutRaisins: "aantal zonder krenten",
    occasion: "waarvoor het is",
    donation: "donatie",
    flyers: "flyers",
    remindNextYear: "herinnering volgend jaar",
    multiYear: "vaste partner",
    wallOfFame: "wall of fame",
    certificate: "certificaat",
    certificateName: "naam op het certificaat",
    linkedin: "LinkedIn-badge",
    source: "hoe jullie ons vonden",
    ambassador: "ambassadeur",
    via: "link",
    fulfilment: "bezorgen",
    area: "bezorgkosten",
    distanceKm: "afstand",
    noDeliveryFee: "bezorgkosten uit",
    moment: "bezorgmoment",
    date: "dag",
    pickupAgreed: "afhalen",
    street: "straat",
    postalCode: "postcode",
    city: "plaats",
    company: "onderneming",
    contact: "contactpersoon",
    phone: "telefoon",
    email: "e-mailadres",
    invoiceEmail: "e-mail voor de factuur",
    invoiceAddress: "factuuradres",
    reference: "referentie",
    remark: "opmerking"
  } as Record<BusinessField, string>,
  validation: validationNl as ValidationText,

  // Bevestiging
  thanks: "Bedankt!",
  doneTitle: (n: string, count: number) => `Jullie laten ${n} ${plural(count, "oudje", "oudjes")} rock 'n rollen`,
  doneTitleEmpty: "Je bestelling is binnen",
  doneText: (company: string) => `Je bestelling voor ${company} is binnen. We kijken alles na en bevestigen hem per mail. Een kopie staat al klaar in `,
  hallSign: "Dankzij jullie",
  hallUnit: (n: number) => plural(n, "oudje", "oudjes"),
  hallAria: (n: string) => `Discozaal met ${n} dansende oudjes`,
  hallCaption: (n: number, company: string, band: boolean) =>
    band
      ? `Zo ziet jullie eigen middag eruit: ${n.toLocaleString("nl-NL")} gasten op de dansvloer, namens ${company}.`
      : `Zo ziet de dansvloer eruit: ${n.toLocaleString("nl-NL")} ${plural(n, "oudje", "oudjes")} op een speciaal georganiseerde muziekmiddag, namens ${company}. Met 10 oliebollen laat je één oudje rock'n'rollen.`,
  orderNumber: "Bestelnummer",
  rowOliebollen: "Oliebollen",
  splitShort: (total: string, met: string, zonder: string) => `${total} (${met} met · ${zonder} zonder)`,
  rowDonated: "Partypot",
  rowDonatedValue: (euro: string) => `${euro} bijdrage aan de Partypot`,
  doneDonation: (company: string) => `Je bijdrage aan de Partypot namens ${company} is binnen. De factuur volgt per mail; een kopie staat al klaar in `,
  doneDonationTitle: "Je bijdrage aan de Partypot is binnen",
  doneGuests: (n: string) => `Jullie eigen middag voor ${n} gasten`,
  doneEarly: "Vóór 10:00 is een aanvraag: we laten binnen 2 werkdagen weten of het lukt.",
  doneParty: "Feestpartner is een aanvraag: we laten binnen 2 werkdagen weten of de band kan, en stemmen het feest dan met je af.",
  donePartyTitle: "Jullie aanvraag voor het feest is binnen",
  rowParty: "Feest",
  rowPartyValue: (guests: string) => `Op locatie, met live band, voor ± ${guests} gasten`,
  rowVisit: "Oma komt langs",
  youGetWith: (name: string) => `Je krijgt erbij met ${name}`,
  keepNumber: "Bewaar je bestelnummer; we nemen contact met je op.",
  demo: "Demo: er is geen mail verstuurd. De bestelling staat bij beheer onder Zakelijk.",
  another: "Nog een adres toevoegen",
  anotherCount: "Hoeveel oliebollen op het volgende adres?",
  anotherGo: "Vul het volgende adres in",
  newOrder: "Nieuwe bestelling",
  questions: "Vragen? Mail",
  orCall: "of bel",
  mentionNumber: "en noem je bestelnummer."
};

export type Teksten = typeof nl;

const en: Teksten = {
  lang: "en",
  locale: "en-GB",
  euro: (n) => n.toLocaleString("en-GB", { style: "currency", currency: "EUR" }),
  euroRound: (n) => n.toLocaleString("en-GB", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }),
  num: (n) => n.toLocaleString("en-GB"),
  longDay: (date) => new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }),
  lead: (info) => (info.leadWorkdays === 1 ? "1 working day ahead" : `${info.leadWorkdays} working days ahead`),
  closeText: (info) => {
    const d = new Date(info.closeAt);
    return `${d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })} at ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
  },

  switchLabel: "Language",
  step: (n) => `Step ${n}: `,
  steps: "Steps",
  stepOf: (n, total) => `Step ${n} of ${total}`,
  next: "Next",
  nextTo: (title) => `Next: ${title.toLowerCase()}`,
  back: "Back",
  skipped: "not needed for the Partypot only",
  stepMissing: (n) => (n === 1 ? "One thing left to fill in on this step: " : `${n} things left to fill in on this step: `),
  optional: "(optional)",
  less10: "10 fewer",
  more10: "10 more",
  tier: { brons: "Schuifelpartner", zilver: "Danspartner", goud: "Polonaisepartner", feest: "Feestpartner", middag60: "Bandpartner", middag100: "Bandpartner" },
  perks: {
    brons: ["Impact certificate with your number of seniors", "Your name on the wall of fame", "A card with the story behind the oliebollen"],
    zilver: ["LinkedIn badge with a ready-made post", "Your logo on the wall of fame", "Oma Coby's Oliebal (limited edition) for your Christmas tree"],
    goud: ["An invitation to a music afternoon", "A photo or short video of the afternoon you helped make happen", "A place of honour on the wall of fame", "Delivery anywhere in the Netherlands"],
    feest: ["A live band at your own venue", "We organise the party, you bring the guests"],
    middag60: ["Your name on the afternoon", "You choose the venue: a care home or community centre", "Colleagues are welcome (numbers by arrangement)", "A photo or video of the afternoon"],
    middag100: ["Your name on the afternoon", "You choose the venue: a care home or community centre", "Colleagues are welcome (numbers by arrangement)", "A photo or video of the afternoon"]
  },
  custom: "Custom",
  range: (p, info) => {
    const next = nextTier(p.oliebollen, info);
    return next ? `${p.oliebollen} to ${next.oliebollen - 1} oliebollen` : `${p.oliebollen} oliebollen or more`;
  },
  area: { zone1: "Zone 1", zone2: "Zone 2", zone3: "Zone 3" },
  moment: { regulier: `Between ${from} and ${to}`, voor10: "Before 10:00 (on request)", voor9: "Before 9:00" },

  title: "Get seniors rock & rolling. Your team gets the oliebollen.",
  intro:
    "Your oliebollen turn the canteen of a care home back into the dance hall of the old days for an afternoon: live music, dancing and memories. The proceeds go to specially organised music afternoons for seniors, such as Gouwe Ouwe. Made to the recipe of 100-year-old Oma Coby, with free powdered sugar.",
  perOliebol: (vat, incl) => `per oliebol, excl. ${vat}% VAT (${incl} incl.)`,
  minimum: "oliebollen minimum",
  heroAlt: "Oma Coby at a table in a traditional Dutch café, with Mark beside her holding a plate of oliebollen",
  tenIsOne: "10 oliebollen is 1 senior",
  seniorOnFloor: "senior on the dance floor",
  howItWorks: "How does that work?",
  howItWorksText: "The proceeds of your oliebollen, together with contributions from other givers, go to music afternoons in care homes and community centres that can't afford them on their own.",

  step1: "Your order",
  step1Sub: (perColleague) => `Pick a package or count by colleagues (${perColleague} oliebollen each). Free powdered sugar included.`,
  packages: "Package",
  tip: "Oma's tip",
  cardAria: (name, range, ouderen, price) => `${name}: ${range}, from ${ouderen} seniors on the dance floor, from ${price} excl. VAT`,
  cardSeniors: ["seniors", "on the dance floor"],
  perksShort: {
    brons: ["Impact certificate", "Name on the wall of fame", "Card with our story"],
    zilver: ["LinkedIn badge and post", "Logo on the wall of fame", "Oma's Oliebal for the tree"],
    goud: ["Join a music afternoon", "Photo or video of it", "Place of honour on the wall of fame", "Delivery across the Netherlands"],
    feest: ["Live band at your venue", "We organise the party, you bring the guests"],
    middag60: ["Your name on the afternoon", "You choose the venue", "Colleagues welcome", "Photo or video of it"],
    middag100: ["Your name on the afternoon", "You choose the venue", "Colleagues welcome", "Photo or video of it"]
  },
  allOf: (name) => `Everything in ${name}`,
  rangeShort: (p, info) => {
    const next = nextTier(p.oliebollen, info);
    return next ? `${p.oliebollen}–${next.oliebollen - 1} oliebollen` : `${p.oliebollen}+ oliebollen`;
  },
  fits: (n, more) => (more ? `For ${n}+ colleagues` : `For ± ${n} colleagues`),
  from: "from",
  exclVatShort: "excl. VAT",
  exclVat: (price) => `${price} excl. VAT`,
  chosen: "✓ Chosen",
  choose: (name) => `Choose ${name}`,
  otherAmount: "A different number?",
  colleaguesTitle: "Count by colleagues",
  colleagues: "Number of colleagues",
  colleaguesHint: (per, n) => `${per} oliebollen per colleague: that makes ${n}.`,
  colleaguesEmpty: (per) => `We count ${per} oliebollen per colleague, rounded up to tens.`,
  occasionLabel: "What are the oliebollen for?",
  occasion: { borrel: "A treat", event: "An event", relatiegeschenk: "Business gift" },
  occasionSub: { borrel: "For the team, the department or drinks", event: "For guests: clients, open day or party", relatiegeschenk: "To give to clients or partners. We deliver to one address." },
  composeButton: "Build your own",
  splitTitle: "With or without raisins?",
  composeTitle: "Build your own",
  splitSub: "Split the way most companies choose. Adjust in tens.",
  composeSub: (min, max) => `${min} to ${max} in total, in tens.`,
  withRaisins: "with raisins",
  withoutRaisins: "without raisins",
  splitAria: (pct) => `${pct}% with raisins, ${100 - pct}% without`,
  pctWith: (pct) => `${pct}% with`,
  pctWithout: (pct) => `${pct}% without`,
  tierIs: (n) => `${n} oliebollen is `,
  upTo: (n) => ` (up to ${n})`,
  fell: (n, from, to) => `Below ${n} you drop out of ${from} and get the extras of ${to}.`,
  nudge: (n, tier, perk, extra) => `${n} more oliebollen to ${tier}: ${perk.charAt(0).toLowerCase() + perk.slice(1)} and ${extra} more seniors.`,
  makeIt: (n) => `Make it ${n}`,
  donate: "The Partypot",
  donateSub: "Gives the final push to music afternoons for seniors who otherwise wouldn't get there. Also without ordering oliebollen.",
  donateAmount: (euro) => `${euro} in the Partypot`,
  donateNone: "Nothing in the Partypot yet",
  donateOwn: "Other amount",
  donateOwnAria: "Other amount in whole euros",
  donateClear: "No contribution",
  potStand: (raised, goal) => `${raised} of ${goal}`,
  potStandLabel: "Partypot so far",
  adoptTitle: "Or make your own music afternoon happen",
  adoptSub: "Bandpartner: a whole afternoon with live music, in your company's name. You make it possible, we arrange it.",
  adoptSeniors: (n) => `Your own afternoon for ${n} guests`,
  adoptIncl: (n) => `including ${n} oliebollen`,
  adoptChoose: "Choose this afternoon",
  adoptBack: (n) => `Your own afternoon includes exactly ${n} oliebollen. Set the number back to choose it.`,
  adoptAria: (ouderen, n, price) => `Bandpartner: your own afternoon for ${ouderen} guests, including ${n} oliebollen, ${price} excl. VAT`,
  adoptGuests: (n) => `${n} guests`,
  trophy: "The Oliebollen Trophy",
  partyTitle: "We bring the party to you",
  partySub: "From fresh oliebollen to live music. You bring the guests, we bring the party.",
  partyPrice: (fee, credit) => `${fee} party, ${credit} off per oliebol`,
  partyRequest: "A request: we'll let you know within 2 working days whether the band is available.",
  partyAria: (min, price) => `Feestpartner: a party at your venue with a live band, from ${min} oliebollen, from ${price} excl. VAT`,
  partyCountTitle: "How many oliebollen?",
  partyCountSub: (min, credit) => `From ${min}. Every oliebol takes ${credit} off the party price, so ordering more makes the party cheaper.`,
  partyCount: "Number of oliebollen",
  guests: "How many guests do you expect?",
  guestsHint: (from, fee, feeLarge) => `An estimate is fine. From ${from} guests an extra musician joins the band: the party price is then ${feeLarge} instead of ${fee}.`,
  partyLarge: (guests, extra) => `For ${guests} guests an extra musician comes along; that's why the party price is ${extra} higher.`,
  partyLine: "Party at your venue",
  partyGuests: (n) => `Party at your venue, ${n} guests`,
  partyGuestsLarge: (n) => `Party at your venue, ${n} guests (with an extra musician)`,
  partyCreditLine: (n, credit) => `Discount: ${n} oliebollen × ${credit}`,
  voorgangersTitle: "They went before you",
  whyMusic: "Why music?",
  scherderQuote:
    "The part of the brain where musical memories are stored stays intact the longest. So when Gouwe Ouwe plays the music of your youth, the memories come straight back, along with that wonderful feeling, the nostalgia of that time. Precisely because this area keeps working perfectly for a very long time. Lovely, isn't it?",
  scherderRole: "Professor of neuropsychology",
  scherderCredit: "Photo: DWDD, CC BY 3.0",
  totalExclVat: "Total excl. VAT",

  step2: "Where and when",
  step2Sub: "Every weekday from Monday 7 December up to and including the first week of January.",
  step2Donation: "Just a donation: nothing to deliver. Go on to your details.",
  street: "Street and number",
  streetHint: "Start typing and pick the address from the list; we fill in the postcode and town.",
  addressList: "Addresses found",
  postalCode: "Postcode",
  city: "Town",
  deliveryCost: "Delivery cost",
  areaHint: "Excl. VAT. The town sets the rate.",
  areaFixed: "fixed rate",
  areaFixedFrom: (from) => `fixed rate from ${from} oliebollen`,
  areaPerKm: (fee, perKm) => `${fee} plus ${perKm} per km from Aalsmeer`,
  feePlus: (fee, extra) => `${fee} + ${extra}`,
  kilometers: "kilometres",
  deliveryLater: "On request",
  about: (euro) => `± ${euro}`,
  deliveryEstimate: (km, perKm, euro) => `Kilometres, estimated: about ${km} km from our bakery in Aalsmeer × ${perKm} = ${euro} excl. VAT.`,
  deliveryLaterIntro: (fee, perKm) => `Outside zones 1 and 2 we charge ${fee} plus ${perKm} per km from our bakery in Aalsmeer.`,
  deliveryLaterHint: (fee, from) =>
    `The ${fee} is in the total, the kilometres are not yet: we set them in our confirmation. From ${from} oliebollen we charge no kilometres.`,
  areaEmpty: "Fill in your address and we'll work out the delivery cost.",
  zonesTitle: "What does delivery cost?",
  zoneLine: (zone, fee) => `${zone}, ${fee}`,
  zoneRest: (fee, perKm) => `${fee} + ${perKm} per km`,
  zoneRestPlaces: "everywhere else in the Netherlands",
  untilOrderQ: "Until when can I order?",
  untilOrderA: (close, lead) => `Until ${close}, and at least ${lead}.`,
  untilDeliverQ: "Until when do you deliver?",
  untilDeliverA: (day) => `Up to and including ${day}, on weekdays.`,
  whichDay: "Which day should we come?",
  deliveryDay: "Delivery day",
  tooSoon: " (too soon)",
  tooSoonTitle: (lead) => `Too soon: order ${lead} at the latest`,
  crossedOut: (lead) => `Crossed out: too soon. Order at least ${lead}.`,
  deadline: (lead, close) => `Order at least ${lead}, and by ${close} at the latest.`,
  closedTitle: "Business orders are closed for this season",
  closedText: "Thank you for your interest! We'll be frying again next year. A question, or still want to arrange something?",
  otherMoment: "Prefer another time?",
  mailUs: "Email us",
  mailSubject: "Business order",
  whatTime: "What time?",
  standardTimeSub: "We deliver between these times, at no extra cost.",
  otherTime: "Need a different time?",
  earlyRequest: "We'll let you know within 2 working days whether it's possible.",
  earlyBack: "Standard times after all",
  deliveryMoment: "Delivery time",
  surcharge: (price) => `+ ${price} excl. VAT`,
  noSurcharge: "No surcharge",
  moreAddresses: "Several addresses?",
  moreAddressesText: "Order per address. Once sent, add the next one in one click, with the number of oliebollen for that address.",
  partyWhere: "Where is the party?",
  partyWhereSub: "The band plays and we deliver the oliebollen at this address.",
  partyWhen: "Which day is the party?",

  step3: "Details and invoice",
  step3Sub: "For the courier and the invoice.",
  company: "Company name",
  contact: "Contact person",
  phone: "Phone number",
  phoneHint: "In case the courier needs you.",
  email: "Email address",
  emailHint: "We'll send the confirmation here.",
  emailNoDomain: (domain: string) => `We can't send email to ${domain}. Please check the address.`,
  emailDidYouMean: "Did you mean",
  emailConfirm: "The confirmation goes to",
  emailConfirmEnd: "Is that right?",
  sameInvoice: "Send the invoice to the same address",
  invoiceEmail: "Email address for the invoice",
  invoiceEmailPlaceholder: "invoices@company.com",
  invoiceAddress: "Invoice address",
  invoiceAddressHint: "If it differs from the delivery address.",
  reference: "Reference or PO number",
  referenceHint: "We'll put it on the invoice.",
  remark: "Anything else?",
  remarkHint: "Notes, questions, ideas or doorbell instructions.",
  partyRemark: "Wishes for the party",
  partyRemarkHint: "Start time, theme, music or anything else we should know.",
  privacy: "We only use your details for your order with Oma Coby's Oliebollenbar and never share them.",
  extras: "What may we do with your name?",
  wallOfFame: (logo) => `Yes, put us on the wall of fame: our name${logo ? ", our logo" : ""} and the number of seniors. Never amounts.`,
  certificate: "Yes, we'd like an impact certificate",
  certificateName: "Name on the certificate",
  linkedin: "Yes, we'd like a LinkedIn badge with a ready-made post",
  logoHint: "We'll ask for your logo later by email.",
  sourceLabel: "How did you find us?",
  sourcePick: "Choose…",
  sources: {
    ambassadeur: "Through an Oma Coby's Oliebollenbar ambassador",
    collega: "Through a colleague or friend",
    klant: "We ordered last year",
    linkedin: "LinkedIn",
    instagram: "Instagram",
    pers: "Press or news",
    google: "Google",
    anders: "Other"
  },
  ambassador: "Name of the ambassador",
  cardNote: "We always add a card with our story.",

  yourOrder: "Your order",
  package: "Package",
  bollenLine: (n, price) => `${n} oliebollen × ${price}`,
  sugar: "Powdered sugar",
  free: "free",
  delivery: "Delivery",
  deliveryTo: (area) => `Delivery, ${area.toLowerCase()}`,
  kmLine: "Kilometres, zone 3",
  kmLineAbout: (euro) => `Kilometres, zone 3 (estimated ${euro})`,
  rowDelivery: "Kilometres",
  rowDeliveryLater: "Still to be added, on request. You'll find the amount in our confirmation.",
  rowDeliveryAbout: (km, euro) => `Still to be added: estimated ${euro} excl. VAT (about ${km} km). You'll find the final amount in our confirmation.`,
  subtotal: "Subtotal excl. VAT",
  vat: (pct) => `VAT ${pct}%`,
  vatOn: (pct, what) => `VAT ${pct}% on ${what}`,
  vatBollen: "oliebollen and delivery",
  vatParty: "the party",
  total: "Total incl. VAT",
  donationLine: "In the Partypot",
  donationNoVat: "Contribution to the Partypot (no VAT)",
  inPot: (euro) => `+ ${euro} in the Partypot`,
  onInvoice: "On your invoice",
  short: (n, min) => `~ ${n} more to reach the minimum of ${min} oliebollen. Not 50 people? Share them with neighbours, friends and family. The more people know about us, the more oldies we get rocking.`,
  goodFor: "Good for",
  seniors: (n) => plural(n, "senior", "seniors"),
  onFloor: "on the dance floor",
  emptyOverview: "Pick a package or add to the Partypot. With 10 oliebollen you get one senior rock 'n' rolling.",
  missing: (n) => (n === 1 ? "One thing left to fill in: " : `${n} things left to fill in: `),
  sending: "Sending…",
  orderN: (n, ouderen) => `Order ${n} oliebollen · get ${ouderen} ${plural(ouderen, "senior", "seniors")} dancing`,
  donateN: (euro) => `Donate ${euro} to the Partypot`,
  orderBand: (n) => `Book your own afternoon for ${n} guests`,
  requestParty: "Request the party",
  placeOrder: "Place order",
  payLater: "Pay afterwards by invoice. A copy lands in your inbox right away.",
  foundation: "Oma Coby's Oliebollenbar is an initiative of Stichting Uit Mijn Bol, Waalstraat 69-2, 1079 DP Amsterdam. Chamber of Commerce (KvK) 95662391, VAT NL867229093B01.",
  nextYearLabel: "Again next year?",
  consentLabel: "Cookies",
  consentText: "May we use Google Analytics cookies to see how this form is used? It helps us improve it. No ads, and your order works either way.",
  consentYes: "Accept",
  consentNo: "No thanks",
  remindNextYear: "Remind us next year",
  multiYear: "Or become a partner for several years: we'll get in touch",
  forYourself: "Ordering just for yourself? Go to",
  barSeniors: (n) => `${n} seniors`,
  toOverview: "View order",
  fields: {
    pakket: "package",
    guests: "number of guests",
    withRaisins: "number of oliebollen",
    withoutRaisins: "number without raisins",
    occasion: "what it is for",
    donation: "donation",
    flyers: "flyers",
    remindNextYear: "reminder next year",
    multiYear: "multi-year partner",
    wallOfFame: "wall of fame",
    certificate: "certificate",
    certificateName: "name on the certificate",
    linkedin: "LinkedIn badge",
    source: "how you found us",
    ambassador: "ambassador",
    via: "link",
    fulfilment: "delivery",
    area: "delivery cost",
    distanceKm: "distance",
    noDeliveryFee: "no delivery cost",
    moment: "delivery time",
    date: "day",
    pickupAgreed: "pickup",
    street: "street",
    postalCode: "postcode",
    city: "town",
    company: "company",
    contact: "contact person",
    phone: "phone",
    email: "email address",
    invoiceEmail: "invoice email",
    invoiceAddress: "invoice address",
    reference: "reference",
    remark: "note"
  },
  validation: {
    pakket: "Pick a package, build your own, or donate.",
    tens: "Choose a number in tens.",
    donation: "Fill in an amount in whole euros.",
    occasion: "Choose what the oliebollen are for.",
    min: (n) => `At least ${n} oliebollen in total. Not 50 people? Share them with neighbours, friends and family. The more people know about us, the more oldies we get rocking.`,
    max: (n) => `At most ${n.toLocaleString("en-GB")} oliebollen in total. More? Email us and we'll plan it together.`,
    partyMin: (n) => `Feestpartner starts at ${n} oliebollen.`,
    guests: "Fill in how many guests you expect.",
    street: "Fill in street and number.",
    postalCode: "Fill in a postcode, like 1431 AB.",
    city: "Fill in the town.",
    date: "Choose a day.",
    dateClosed: "We don't deliver on this day. Choose another one.",
    dateSoon: (info) => `This day is too soon: order at least ${info.leadWorkdays === 1 ? "1 working day" : `${info.leadWorkdays} working days`} ahead.`,
    company: "Fill in your company name.",
    contact: "Fill in the contact person's name.",
    phone: "Fill in a phone number, like 06 12345678.",
    email: "Fill in a valid email address.",
    invoiceEmail: "Fill in a valid email address for the invoice."
  },

  thanks: "Thank you!",
  doneTitle: (n, count) => `You're getting ${n} ${plural(count, "senior", "seniors")} rock 'n rolling`,
  doneTitleEmpty: "We've got your order",
  doneText: (company) => `Your order for ${company} is in. We'll check everything and confirm by email. A copy is already waiting at `,
  hallSign: "Thanks to you",
  hallUnit: (n) => plural(n, "senior", "seniors"),
  hallAria: (n) => `Disco hall with ${n} dancing seniors`,
  hallCaption: (n, company, band) =>
    band
      ? `This is your own afternoon: ${n.toLocaleString("en-GB")} guests on the dance floor, on behalf of ${company}.`
      : `This is the dance floor: ${n.toLocaleString("en-GB")} ${plural(n, "senior", "seniors")} at a specially organised music afternoon, on behalf of ${company}. With 10 oliebollen you get one senior rock 'n' rolling.`,
  orderNumber: "Order number",
  rowOliebollen: "Oliebollen",
  splitShort: (total, met, zonder) => `${total} (${met} with · ${zonder} without)`,
  rowDonated: "Partypot",
  rowDonatedValue: (euro) => `${euro} contribution to the Partypot`,
  doneDonation: (company) => `Your contribution to the Partypot on behalf of ${company} is in. The invoice follows by email; a copy is already waiting at `,
  doneDonationTitle: "Your contribution to the Partypot is in",
  doneGuests: (n) => `Your own afternoon for ${n} guests`,
  doneEarly: "Before 10:00 is a request: we'll let you know within 2 working days whether it's possible.",
  doneParty: "Feestpartner is a request: we'll let you know within 2 working days whether the band is available, and then plan the party with you.",
  donePartyTitle: "Your party request is in",
  rowParty: "Party",
  rowPartyValue: (guests) => `At your venue, with a live band, for about ${guests} guests`,
  rowVisit: "Oma drops by",
  youGetWith: (name) => `You also get with ${name}`,
  keepNumber: "Keep your order number; we'll be in touch.",
  demo: "Demo: no email was sent. The order is listed in admin under Zakelijk.",
  another: "Add another address",
  anotherCount: "How many oliebollen for the next address?",
  anotherGo: "Fill in the next address",
  newOrder: "New order",
  questions: "Questions? Email",
  orCall: "or call",
  mentionNumber: "and mention your order number."
};
