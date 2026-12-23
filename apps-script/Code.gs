/**
 * Oma Coby's Oliebollenbar — dashboard backend (Google Apps Script).
 *
 * Plak dit bestand in de Google Sheet via Extensies → Apps Script, vul CONFIG en
 * de Script-eigenschappen in en publiceer als web-app (zie apps-script/README.md).
 *
 * Het dashboard schrijft nooit in het tabblad met bestellingen: alle dashboardgegevens
 * (claims, opmerkingen, bevestigingen, aanmeldingen, kosten) staan in eigen tabbladen.
 */

const CONFIG = {
  /** Tabblad met de bestellingen (zakelijk, particulier en barter samen). */
  ORDERS_SHEET: 'Totaal_lijst bestellingen',
  /**
   * Seizoen voor datums zonder jaartal ("18 december"); januari telt als het jaar erna.
   * Normaal leidt het script het seizoen af uit de tijdstempels (Unique ID) in het blad;
   * dit jaar wordt alleen gebruikt als die er niet zijn.
   */
  SEASON_YEAR: 2026,
  /**
   * Kolomkoppen in het bestellingen-tabblad per veld. Meerdere namen mogen; de eerste
   * die bestaat wordt gebruikt. Niet-hoofdlettergevoelig, exacte kop.
   */
  COLUMNS: {
    order_id: ['unique id', 'order_id', 'ordernummer', 'bestelnummer'],
    leverdatum: ['datum', 'leverdatum', 'bezorgdatum'],
    leverancier_naam: ['bezorger', 'leverancier_naam'],
    locatie_naam: ['naam onderneming', 'locatie_naam', 'naam'],
    contactpersoon: ['contactpersoon'],
    telefoon: ['contactpersoon telefoonnummer', 'telefoon', 'telefoonnummer'],
    email: ['email', 'e-mail', 'emailadres', 'info'],
    adres: ['bezorglocatie', 'adres', 'straat'],
    postcode: ['postcode'],
    plaats: ['plaats', 'woonplaats'],
    geplande_tijd: ['geplande_tijd', 'tijd', 'bezorgtijd'],
    status: ['status'],
    oliebollen_met_krenten: ['met krenten', 'oliebollen_met_krenten', 'met'],
    oliebollen_zonder_krenten: ['zonder krenten', 'oliebollen_zonder_krenten', 'zonder'],
    extra_notities: ['comments', 'extra_notities', 'opmerkingen', 'opmerking'],
    type_klant: ['type', 'type_klant', 'klanttype'],
    bedrag: ['bedrag', 'totaalbedrag', 'total'],
    besteldatum: ['besteldatum', 'unique id', 'tijdstempel', 'timestamp'],
    afhalen_bezorgen: ['afhalen/bezorgen'],
    afhaallocatie: ['pick up locatie', 'afhaallocatie'],
    flyers: ['flyers'],
    dozen_of_zakjes: ['dozen of zakjes'],
    aantal_dozen: ['dozen #'],
    aantal_zakjes: ['zakjes #'],
    bezorgomgeving: ['bezorgomgeving'],
    bezorgmoment: ['bezorgmoment'],
    // Only used when beheer edits an order: kept in line with the date and the counts.
    datum_volledig: ['datum volledig'],
    totaal: ['totaal']
  },
  /** Startpunt (en eindpunt) van elke bezorgroute. */
  START_ADDRESS: 'Aalsmeerderweg 85, Aalsmeer',
  /** Route eindigt weer bij de baklocatie. */
  ROUND_TRIP: true,
  /** Vertrektijd als er bij de route geen is opgegeven, en minuten per stop (parkeren, praatje, afgeven). */
  ROUTE_START_TIME: '09:00',
  MINUTES_PER_STOP: 15,
  /**
   * Startinhoud van het tabblad Agenda (alleen als het nog leeg is). Daarna past Mark de agenda in de
   * Sheet aan: één regel per dag, taak en dagdeel, met tijd, locatie en hoeveel mensen nodig zijn.
   */
  AGENDA_DEFAULT: {
    days: ['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22',
      '2026-12-23', '2026-12-24', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'],
    slots: [
      ['inpakken', '', '07:30'],
      ['fietskoerier', 'ochtend', '09:00–12:00'], ['fietskoerier', 'middag', '12:00–15:00'],
      ['autokoerier', 'ochtend', '09:00–12:00'], ['autokoerier', 'middag', '12:00–15:00'],
      ['oliebollenbar', '', '']
    ],
    needed: 4
  },
  /** Afzendernaam van de klantbevestiging. */
  MAIL_SENDER_NAME: "Oma Coby's Oliebollenbar",
  /**
   * Vrijwilligers: hier komt een melding van elke aanmelding binnen, en de antwoorden op de bevestigingsmail.
   * Instelling: vrijwilligers_melding_naar (staat die er niet, dan dit adres).
   */
  VOLUNTEERS_NOTIFY: 'planning@omacobysoliebollenbar.nl',
  /**
   * Afzender van de vrijwilligersmails. Werkt alleen als dit adres in Gmail van het account achter dit script
   * onder Instellingen → Accounts → "Verzenden als" staat; anders gaat de mail vanaf dat account zelf.
   * Instelling: vrijwilligers_afzender.
   */
  VOLUNTEERS_FROM: 'planning@omacobysoliebollenbar.nl',
  /** De aanmeldpagina; de link "Mijn aanmelding wijzigen" in de bevestiging wijst hierheen. Instelling: vrijwilligers_link. */
  VOLUNTEERS_SIGNUP_URL: 'https://cschoorl.github.io/Oma-Coby-s-platform/#/aanmelden',
  /** Het platform zelf, voor de inlogregels onder de WhatsApp-berichten in de roostermail. Instelling: platform_link. */
  PLATFORM_URL: 'https://cschoorl.github.io/Oma-Coby-s-platform/',
  /**
   * Dagelijkse roostermail aan de planner: wie er binnenkort een dienst heeft, met telefoonnummer en een klaargezet
   * WhatsApp-bericht. Alles is te overschrijven in het tabblad Instellingen:
   *   rooster_mail_naar          wie de mail krijgt (leeg hier én daar = geen mail)
   *   rooster_mail_afzender      afzender; moet in Gmail onder "Verzenden als" staan, anders gaat hij vanaf het account zelf
   *   rooster_mail_dagen_vooraf  hoeveel dagen voor de dienst (1 = de dag ervoor, 0 = op de dag zelf)
   *   rooster_app_bericht        het WhatsApp-bericht, met {voornaam}, {wanneer}, {dag} en {diensten}
   *   platform_link              de link in de inlogregels onder het bericht (standaard CONFIG.PLATFORM_URL)
   * Onder elk bericht staan de inlogregels: de link, "Naam: je eigen voor- en achternaam" en de code van de
   * rol (CODE_INPAKKER bij inpakken, CODE_BEZORGER bij bezorgen), zodat niemand ernaar hoeft te vragen.
   * De mail gaat alleen uit als de trigger is gezet: voer `installeer` één keer opnieuw uit.
   */
  ROSTER_MAIL: {
    to: 'planning@omacobysoliebollenbar.nl',
    from: 'planning@omacobysoliebollenbar.nl',
    daysAhead: 1,
    /** Het uur waarop de mail uitgaat (tijdzone van het script). */
    hour: 7,
    message: 'Hoi {voornaam}! Een berichtje van Oma Coby\'s Oliebollenbar: {wanneer} ({dag}) sta je op het rooster. {diensten}. ' +
      'Lukt dat nog? Laat het even weten als er iets tussenkomt. Tot dan!'
  },
  /**
   * Zakelijk bestellen (#/bestellen). Standaardprijzen en -dagen; overschrijf ze in het tabblad
   * Instellingen (zakelijk_minimum, zakelijk_dagen_vooraf, …; de prijs niet) en in het tabblad Zakelijke dagen.
   * Zelfde getallen als BUSINESS_DEFAULTS in src/config.ts.
   */
  BUSINESS: {
    /** Per oliebol, excl. 9% btw (€ 2,50 incl.), uit het zakelijk concept 2026. Instellingen kan hem niet overschrijven. */
    price: 2.29,
    /**
     * De ladder in stap 1: [sleutel (de medaille), naam, vanaf zo veel oliebollen]. Een pakket geldt tot het volgende; meer blijft
     * het pakket, minder valt terug. Aantal te overschrijven met zakelijk_pakket_brons, …_zilver, …_goud.
     */
    packages: [['brons', 'Schuifelpartner', 50], ['zilver', 'Danspartner', 150], ['goud', 'Polonaisepartner', 500]],
    /**
     * Feestpartner: feest op locatie met band, vanaf 510 oliebollen (we verkopen per 10, besluit 23 november). Alleen als de
     * klant hem kiest, nooit vanzelf op aantal. Totaal = feestprijs − € 1 per oliebol (het goede-doelendeel, tot € 0) + de
     * oliebollen: 510 oliebollen maakt € 1.990. Vanaf largeFrom gasten de hogere prijs (er komt een muzikant bij; het formulier
     * en de mail leggen dat uit). Btw over de feestprijs: 21% tot het definitief is afgestemd.
     * Instellingen: zakelijk_feest_minimum, _prijs, _prijs_groot, _gasten_groot, _korting, _btw.
     */
    party: { name: 'Feestpartner', minimum: 510, fee: 2500, feeLarge: 3100, largeFrom: 60, credit: 1, vatPercent: 21 },
    /** Bandpartner (een eigen muziekmiddag) staat niet meer op het formulier; oude rijen houden hun naam (readBusiness_). */
    adoptions: [],
    vatPercent: 9,
    minimum: 50,
    /** Hooguit zo veel oliebollen per bestelling; meer gaat via de mail. Instelling: zakelijk_maximum. */
    maximum: 10000,
    /**
     * Bezorgzones (besluit 23 november). Zone 1 en 2: een vast tarief en een lijst plaatsen. Zone 3 is elke andere plaats:
     * fees.zone3 plus perKm per kilometer (enkele reis vanaf START_ADDRESS, op aanvraag); vanaf fixedDeliveryFrom oliebollen
     * alleen fees.zone3 (besluit Mark, 19 november). De kilometers komen er bovenop, zodat zone 3 nooit goedkoper is dan
     * zone 2 (Max, 27 november). Zelfde getallen en plaatsen als BUSINESS_DEFAULTS in src/config.ts.
     * Instellingen: zakelijk_bezorgen_zone1, _zone2, _zone3_vast, zakelijk_bezorgen_per_km, zakelijk_bezorgen_vast_vanaf en
     * de plaatsen in zakelijk_zone1_plaatsen en zakelijk_zone2_plaatsen (gescheiden door komma's).
     */
    fees: { zone1: 10, zone2: 25, zone3: 25 },
    zones: {
      zone1: [
        'Aalsmeer',
        'Kudelstaart',
        'Amsterdam',
        // Betaalden via hun postcode (10xx, 11xx, 1380–1384) al het lage tarief en liggen tussen Aalsmeer en Amsterdam.
        'Amstelveen',
        'Diemen',
        'Duivendrecht',
        'Ouderkerk aan de Amstel',
        'Weesp'
      ],
      zone2: [
        'Haarlem',
        'Zaandam',
        'Noordwijk',
        'Leiden',
        'Alphen aan den Rijn',
        'Utrecht',
        'Hilversum',
        'Huizen',
        // Open vraag aan Mark: hoort Almere bij zone 2?
        'Almere'
        // Open vraag aan Mark: valt Den Haag onder € 25? Zo ja, zet hier 'Den Haag'.
      ]
    },
    perKm: 0.35,
    fixedDeliveryFrom: 500,
    /** Standaard 9:00–15:00 zonder toeslag; vóór 10:00 is een aanvraag (besluit 11 november). Vóór 9:00 bieden we niet aan; voor9 staat er alleen voor oude aanvragen. */
    surcharges: { regulier: 0, voor10: 20, voor9: 20 },
    /** Doel van de Partypot in euro's. Instelling: partypot_doel. */
    partypotGoal: 3000,
    /** Minimaal zo veel werkdagen van tevoren bestellen. Instelling: zakelijk_werkdagen_vooraf. */
    leadWorkdays: 3,
    /** Daarna is zakelijk bestellen dicht voor dit seizoen. Instelling: zakelijk_sluiting ("2026-12-28 12:00"). */
    closeAt: '2026-12-28T12:00',
    /** Doordeweekse dagen die geen werkdag zijn. */
    holidays: ['2026-12-25', '2026-12-26', '2027-01-01'],
    /** Alle doordeweekse dagen van maandag 7 december tot en met vrijdag 8 januari, behalve 25 december en 1 januari. */
    deliveryDays: ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-14', '2026-12-15', '2026-12-16',
      '2026-12-17', '2026-12-18', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-28', '2026-12-29', '2026-12-30',
      '2026-12-31', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08'],
    email: 'info@omacobysoliebollenbar.nl',
    /** Telefoonnummer van de stichting, voor vragen. Instelling: zakelijk_telefoon. */
    phone: '06 45 44 35 09',
    /** Wie een mail krijgt bij een nieuwe aanvraag (leeg = niemand). Instelling: zakelijk_melding_naar. */
    notify: 'info@omacobysoliebollenbar.nl',
    /** Plaatjes voor de bevestigingsmail (public/mail op de GitHub Pages-site). Leeg = een mail zonder plaatjes. */
    mailImages: 'https://cschoorl.github.io/Oma-Coby-s-platform/mail/'
  },
  /** Map in Google Drive voor foto's van bonnen. */
  RECEIPT_FOLDER: 'Oliebollen bonnen',
  /** Claude-model voor het uitlezen van bonnen. */
  CLAUDE_MODEL: 'claude-opus-5-5',
  /**
   * Aanmeldingen van vrijwilligers: het antwoordenblad van het Google Formulier.
   * Staat het in een ander bestand, zet dan de Script-eigenschap VOLUNTEERS_SPREADSHEET_ID
   * (het lange ID uit de URL). Zonder die eigenschap wordt dit bestand gebruikt.
   */
  VOLUNTEERS_SHEET: 'Formulierreacties 1',
  /** Kolomkoppen van het formulier. Een kop telt als hij precies zo is of zo begint. */
  VOLUNTEER_COLUMNS: {
    timestamp: ['tijdstempel'],
    name: ['naam + achternaam', 'naam'],
    city: ['woonplaats'],
    phone: ['telefoonnummer', 'telefoon'],
    email: ['emailadres', 'e-mailadres'],
    inpakken: ['wil je helpen inpakken'],
    inpakkenDays: ['op welke dag(en) wil je helpen inpakken'],
    fietskoerier: ['wil je helpen als fietskoerier'],
    cargoBike: ['kan je een bakfiets lenen'],
    fietskoerierDays: ['op welke dag(en) kan je helpen als fietskoerier', 'op welke dag(en) wil je helpen als fietskoerier'],
    autokoerier: ['wil je helpen als autokoerier'],
    autokoerierDays: ['op welke dag(en) wil je helpen als autokoerier', 'op welke dag(en) kan je helpen als autokoerier'],
    oliebollenbar: ['wil je helpen in de oliebollenbar'],
    oliebollenbarDays: ['op welke dag(en) wil je helpen in de oliebollenbar'],
    remark: ['wil je nog iets kwijt'],
    // The secret in the "Mijn aanmelding wijzigen" link, and when it was last changed that way.
    token: ['wijzigcode'],
    changedAt: ['gewijzigd op'],
    address: ['adres', 'straat + huisnummer'],
    // From the step-by-step signup on the platform; the old Google Form has none of these.
    mode: ['hoe aangemeld'],
    flexible: ['mag ingedeeld worden waar nodig'],
    maxShifts: ['maximaal aantal dagen', 'hoe vaak maximaal'],
    driving: ['rijbewijs'],
    reminder: ['herinnering 24 uur van tevoren'],
    // "nee": beheer zette de aanmelding uit (dubbel aangemeld, afgehaakt). Leeg of "ja" = doet mee.
    active: ['actief']
  }
};

const VOLUNTEER_ROLES = ['inpakken', 'fietskoerier', 'autokoerier', 'oliebollenbar'];

/** Headers used when the form tab does not exist yet (same as the 2025 form). */
const VOLUNTEER_DEFAULT_HEADERS = [
  'Tijdstempel', 'Wil je helpen inpakken?', 'Op welke dag(en) wil je helpen inpakken?',
  'Wil je helpen als fietskoerier?', 'Kan je een bakfiets lenen van iemand?', 'Op welke dag(en) kan je helpen als fietskoerier?',
  'Wil je helpen als autokoerier?', 'Op welke dag(en) wil je helpen als autokoerier?',
  'Wil je helpen in de Oliebollenbar?', 'Op welke dag(en) wil je helpen in de Oliebollenbar?',
  'Naam + achternaam', 'Woonplaats', 'Telefoonnummer', 'Emailadres', 'Wil je nog iets kwijt? Opmerkingen, vragen, ideeën, suggesties ?'
];

/** Columns the 2025 form does not have; added at the end of the tab the first time they get a value. */
const EXTRA_VOLUNTEER_HEADERS = {
  address: 'Adres',
  mode: 'Hoe aangemeld',
  flexible: 'Mag ingedeeld worden waar nodig',
  maxShifts: 'Maximaal aantal dagen',
  driving: 'Rijbewijs',
  reminder: 'Herinnering 24 uur van tevoren',
  token: 'Wijzigcode',
  changedAt: 'Gewijzigd op',
  active: 'Actief'
};

/** How the planning answers read in the sheet, and back. */
const PLANNING_TEXT = {
  mode: { taak: 'Taak in gedachten', dag: 'Dag in gedachten', flexibel: 'Maakt niet uit' },
  reminder: { whatsapp: 'WhatsApp', mail: 'Mail', geen: 'Nee' },
  driving: { auto: 'Rijbewijs en auto', rijbewijs: 'Rijbewijs, geen auto' }
};

function planningKey_(map, text) {
  const t = String(text || '').trim().toLowerCase();
  return Object.keys(map).filter(function (k) { return map[k].toLowerCase() === t; })[0] || '';
}

/*
 * Script-eigenschappen (Projectinstellingen → Script-eigenschappen):
 *   CODE_BEHEER, CODE_INPAKKER, CODE_BEZORGER  — toegangscodes per rol
 *   CODE_HELPER                                — toegangscode voor wie op een andere manier helpt (evenementen,
 *                                                techniek): alleen kosten indienen. Leeg = geen helpers
 *   ANTHROPIC_API_KEY                          — voor het uitlezen van bonnen
 *   SHOPIFY_SHOP, SHOPIFY_TOKEN                — voor de stand van de Partypot: de winkel ("…myshopify.com") en een
 *                                                Admin API-token van een eigen app met alleen de rechten read_orders
 *   WALL_CALLBACK_SECRET                       — geheim waarmee de logozoeker van de wall of fame (de dagelijkse taak, of
 *                                                n8n) de zoeklijst ophaalt en een gevonden logo terugmeldt
 *   WALL_N8N_WEBHOOK                           — optioneel: n8n-webhook die meteen na bevestigen een logo zoekt
 *   STAND_WACHTEN                              — optioneel, "ja": een verzoek wacht op de stand die een ander verzoek al
 *                                                opbouwt, in plaats van zelf alle tabbladen te lezen. Leeg = uit
 */

const TABS = {
  meta: ['Dashboard_Orders', ['order_id', 'opmerking_status', 'opmerking_aangepast', 'bevestiging_tekst', 'bevestiging_status', 'bevestiging_verzonden_op', 'bezorger', 'bijgewerkt_door', 'bijgewerkt_op',
    'bevestiging_verzonden_naar', 'bevestiging_fout', 'bevestiging_poging_op',
    // Contact on the delivery address, when it differs from the customer's contact (afl_contact_eigen = ja).
    'afl_contact_naam', 'afl_contact_telefoon', 'afl_contact_opmerking', 'afl_contact_eigen']],
  packing: ['Inpakken', ['order_id', 'geclaimd_door', 'geclaimd_op', 'met_klaar', 'zonder_klaar', 'totaal_klaar', 'ingepakt_door', 'ingepakt_op']],
  baked: ['Gebakken', ['leverdatum', 'met_krenten', 'zonder_krenten', 'bijgewerkt_op']],
  routes: ['Routes', ['sleutel', 'leverdatum', 'bezorger', 'vervoer', 'km', 'minuten', 'volgorde', 'maps_url', 'berekend_op', 'starttijd', 'tijden', 'dagdeel', 'eindpunt', 'maps_url_zonder_eindpunt']],
  costs: ['Kosten', ['id', 'ingevoerd_op', 'ingevoerd_door', 'datum', 'bedrag', 'leverancier', 'omschrijving', 'foto_url', 'iban', 'status', 'reden', 'beoordeeld_door', 'beoordeeld_op', 'uitbetaald_op',
    // Alleen bij een helper: waarmee die helpt ("evenementen", "techniek").
    'soort_hulp']],
  delivery: ['Bezorgstatus', ['order_id', 'afgeleverd_door', 'afgeleverd_op']],
  agenda: ['Agenda', ['datum', 'taak', 'dagdeel', 'tijd', 'locatie', 'nodig']],
  history: ['Historie', ['jaar', 'datum', 'bestellingen', 'oliebollen', 'omzet']],
  settings: ['Instellingen', ['sleutel', 'waarde']],
  packlog: ['Inpaklog', ['tijd', 'order_id', 'klant', 'actie', 'door', 'met_krenten', 'zonder_krenten']],
  business: ['Zakelijke aanvragen', ['ordernummer', 'ingediend_op', 'status', 'onderneming', 'contactpersoon', 'telefoon', 'email',
    'factuur_email', 'factuuradres', 'referentie', 'met_krenten', 'zonder_krenten', 'donatie_oliebollen', 'flyers', 'afhalen_bezorgen',
    'leverdatum', 'bezorgmoment', 'bezorgomgeving', 'adres', 'postcode', 'plaats', 'afhalen_afgestemd', 'opmerking', 'oliebollen',
    'bedrag_excl_btw', 'btw', 'bedrag_incl_btw', 'donatie_bedrag', 'factuurbedrag', 'ouderen', 'reden', 'behandeld_door', 'behandeld_op',
    'pakket', 'wall_of_fame', 'certificaat', 'naam_certificaat', 'linkedin_badge', 'herkomst', 'ambassadeur', 'via_link', 'aanleiding',
    'gasten', 'feest_bedrag', 'herinneren_volgend_jaar', 'vaste_partner', 'bezorgen_nacalculatie',
    // Zone 3: kilometers enkele reis vanaf de bakkerij en de kilometerprijs daarbij (km × € 0,35), excl. btw. Die komt
    // bovenop het vaste tarief van zone 3 en zit niet in bedrag_excl_btw.
    'bezorg_km', 'kilometerprijs_schatting',
    // Ja: beheer heeft de bezorgkosten uitgezet (Mark, 22 december); het vaste tarief en de kilometerprijs vervallen.
    'bezorgkosten_uit']],
  // Wall of fame: one row per company per season, with consent (see docs/wall-of-fame.md).
  wallOfFame: ['Wall of fame', ['sleutel', 'seizoen', 'naam_op_muur', 'onderneming', 'ordernummers', 'pakket', 'oliebollen', 'ouderen',
    'eerste_bestelling', 'vroegboeker', 'toestemming', 'zichtbaar', 'domein', 'logo_url', 'logo_status', 'inkt', 'logo_bron',
    'logo_toelichting', 'logo_zekerheid', 'bijgewerkt_door', 'bijgewerkt_op', 'logo_domein']],
  businessDays: ['Zakelijke dagen', ['datum', 'soort', 'tijd', 'open']],
  // Coordinates per address for the automatic planning, so each address is looked up only once.
  places: ['Locaties', ['adres', 'lat', 'lng', 'opgezocht_op']],
  // Every change to an order (and later other things): who changed what, when, from what to what.
  changelog: ['Wijzigingslog', ['tijd', 'soort', 'order_id', 'veld', 'oud', 'nieuw', 'door', 'rol', 'toelichting']],
  // What was sold of the extra stock taken to a pop-up (one row per pop-up, totals so far).
  popupSales: ['Pop-up verkoop', ['order_id', 'met_verkocht', 'zonder_verkocht', 'bedrag', 'bijgewerkt_door', 'bijgewerkt_op']],
  // Inpakken › Opmerkingen: which change or remark is processed, by whom and when.
  packNotes: ['Inpak opmerkingen', ['item_id', 'order_id', 'verwerkt_door', 'verwerkt_op']],
  // Beheer › Bakkerij: every time the bake counts were shared, with what was passed on.
  // Beheer › Bakkerij: every approval of baked counts (a correction is a new row; nothing is overwritten).
  bakeApprovals: ['Bakkerij goedkeuringen', ['id', 'leverdatum', 'met', 'zonder', 'totaal', 'benodigd_met', 'benodigd_zonder', 'soort', 'toelichting', 'door', 'goedgekeurd_op']],
  bakeShares: ['Bakkerij doorgegeven', ['id', 'leverdatum', 'met', 'zonder', 'totaal', 'kanaal', 'door', 'verzonden_op', 'opmerking']],
  // Beheer › Rooster: one row per planned shift, with the final times. This is the planning sheet.
  roster: ['Rooster', ['id', 'datum', 'weekdag', 'taak', 'dagdeel', 'begintijd', 'eindtijd', 'vrijwilliger', 'locatie', 'opmerking', 'ingepland_door', 'bijgewerkt_op']],
  // Inpakken › Printstation: labels die een telefoon naar de laptop met de DYMO stuurt.
  // geprint_op leeg = wacht nog; fout gevuld = printen mislukte op het printstation.
  printJobs: ['Printopdrachten', ['id', 'order_id', 'met_dozen', 'zonder_dozen', 'aangevraagd_door', 'aangevraagd_op', 'geprint_op', 'geprint_door', 'fout']]
};

const PERMISSIONS = {
  // A helper only hands in costs: state and version give them their own declarations and nothing else (viewFor_).
  state: ['beheer', 'inpakker', 'bezorger', 'helper'],
  version: ['beheer', 'inpakker', 'bezorger', 'helper'],
  claim: ['beheer', 'inpakker'],
  release: ['beheer', 'inpakker'],
  checkPart: ['beheer', 'inpakker'],
  complete: ['beheer', 'inpakker'],
  reopen: ['beheer', 'inpakker'],
  signupStats: ['public'],
  // Gebakken aantallen goedkeuren: alleen beheer (pagina Bakkerij). Inpakken toont ze alleen.
  approveBaked: ['beheer'],
  updateNote: ['beheer'],
  updateOrder: ['beheer'],
  createOrder: ['beheer'],
  setPopupSales: ['beheer'],
  setPackNoteDone: ['beheer', 'inpakker'],
  requestLabels: ['beheer', 'inpakker'],
  claimPrintJobs: ['beheer', 'inpakker'],
  setPrintError: ['beheer', 'inpakker'],
  stationHeartbeat: ['beheer', 'inpakker'],
  stationOff: ['beheer', 'inpakker'],
  logBakeShare: ['beheer'],
  // Het bakkersoverzicht: beheer maakt de link, de bakker opent hem zonder inloggen (gecontroleerd met CODE_BAKKER).
  bakerLink: ['beheer'],
  bakerView: ['public'],
  saveConfirmation: ['beheer'],
  sendConfirmation: ['beheer'],
  markConfirmed: ['beheer'],
  computeRoute: ['beheer'],
  assignCourier: ['beheer'],
  setDeliveryContact: ['beheer'],
  assignCouriers: ['beheer'],
  geocode: ['beheer'],
  extractReceipt: ['beheer', 'inpakker', 'bezorger', 'helper'],
  saveCost: ['beheer', 'inpakker', 'bezorger', 'helper'],
  registerVolunteer: ['public'],
  // With the secret from the link in the confirmation: read and change one's own signup.
  volunteerSignup: ['public'],
  updateVolunteer: ['public'],
  login: ['public'],
  setDelivered: ['beheer', 'bezorger'],
  reviewCost: ['beheer'],
  payCost: ['beheer'],
  anonymize: ['beheer'],
  setVolunteerActive: ['beheer'],
  volunteerEditToken: ['beheer'],
  businessInfo: ['public'],
  partypot: ['public'],
  submitBusinessOrder: ['public'],
  setBusinessStatus: ['beheer'],
  createBusinessOrder: ['beheer'],
  saveShift: ['beheer'],
  // Mails everyone who is planned and has not heard yet (Beheer › Rooster).
  notifyPlanned: ['beheer'],
  removeShift: ['beheer'],
  saveShifts: ['beheer'],
  removeShifts: ['beheer'],
  setNeeded: ['beheer'],
  wallOfFame: ['public'],
  saveWallEntry: ['beheer'],
  addWallEntry: ['beheer'],
  searchWallLogo: ['beheer'],
  refreshWall: ['beheer'],
  // The logo search (daily task or n8n) asks what to look for and reports what it found; both are checked with
  // WALL_CALLBACK_SECRET instead of a role code.
  wallTodo: ['public'],
  wallOfFameLogo: ['public']
};

// ---------------------------------------------------------------------------
// HTTP

/**
 * GET with ?p=<json> works the same as POST. The dashboard uses GET for small requests: a POST can
 * turn into a GET on a redirect (and then lose its body), a GET never does.
 */
function doGet(e) {
  const payload = e && e.parameter && e.parameter.p;
  if (!payload) return json_({ ok: true, message: 'Oma Coby dashboard API.' });
  return handle_(payload);
}

function doPost(e) {
  return handle_((e && e.postData && e.postData.contents) || '{}');
}

/** Keeps one part of a long request for 10 minutes. Anyone may send parts; the joined request is checked as usual. */
function storePart_(body) {
  const id = String(body.id || '');
  const n = Number(body.n);
  const text = String(body.text || '');
  if (!/^[a-z0-9]{8,40}$/.test(id) || !(n >= 0 && n < 40 && n === Math.floor(n)) || text.length > 4000) {
    throw new Error('Ongeldig deel van een verzoek.');
  }
  CacheService.getScriptCache().put('deel-' + id + '-' + n, text, 600);
  return { stored: n };
}

/** The parts of a long request put back together, in order; removed from the cache once used. */
function joinParts_(body) {
  const id = String(body.id || '');
  const total = Number(body.total);
  if (!/^[a-z0-9]{8,40}$/.test(id) || !(total >= 1 && total <= 40 && total === Math.floor(total))) {
    throw new Error('Ongeldig verzoek.');
  }
  const keys = [];
  for (let n = 0; n < total; n++) keys.push('deel-' + id + '-' + n);
  const cache = CacheService.getScriptCache();
  const parts = cache.getAll(keys);
  if (keys.some(function (k) { return typeof parts[k] !== 'string'; })) {
    throw new Error('Het verzoek kwam niet helemaal aan. Probeer het nog een keer.');
  }
  cache.removeAll(keys);
  const raw = keys.map(function (k) { return parts[k]; }).join('');
  const action = String(JSON.parse(raw).action || '');
  // Parts never contain parts.
  if (action === 'part' || action === 'parts') throw new Error('Ongeldig verzoek.');
  return raw;
}

function handle_(raw) {
  resetMemo_();
  try {
    const body = JSON.parse(raw);
    const action = String(body.action || '');
    // A request too long for one URL comes in parts (see call() in src/data/backend.ts).
    if (action === 'part') return json_({ ok: true, data: storePart_(body) });
    if (action === 'parts') return handle_(joinParts_(body));
    const allowed = PERMISSIONS[action];
    if (!allowed) return json_({ ok: false, error: 'Onbekende actie: ' + action });

    const role = roleForCode_(body.code);
    if (allowed.indexOf('public') === -1 && (!role || allowed.indexOf(role) === -1)) {
      return json_({ ok: false, error: 'Geen toegang. Controleer je toegangscode.' });
    }

    const handler = HANDLERS[action];
    return json_({ ok: true, data: handler(body, role) });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * Waarop een toegangscode wordt vergeleken: hoofdletters, spaties en het soort streepje of aanhalingsteken
 * tellen niet mee (Michael, 16 december: een code van vijftien tekens met een hoofdletter en streepjes, in een
 * veld dat alleen bolletjes toont). Dezelfde regel als codeKey in src/lib/loginText.ts.
 */
function codeKey_(code) {
  return String(code === null || code === undefined ? '' : code)
    .replace(/\s+/g, '')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/[\u2018\u2019\u201B\u0060\u00B4]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .toLowerCase();
}

function roleForCode_(code) {
  const value = codeKey_(code);
  if (!value) return null;
  const is = function (name) { return codeKey_(prop_(name)) === value; };
  if (is('CODE_BEHEER')) return 'beheer';
  if (is('CODE_INPAKKER')) return 'inpakker';
  if (is('CODE_BEZORGER')) return 'bezorger';
  if (is('CODE_HELPER')) return 'helper';
  return null;
}

/**
 * De codes waarmee inpakkers en bezorgers inloggen, voor de inlogregels onder de WhatsApp-berichten
 * (Mark, 7 december). Alleen beheer krijgt ze (viewFor_): de bezorgerscode geeft toegang tot klantadressen.
 */
function loginCodes_() {
  return { inpakker: String(prop_('CODE_INPAKKER') || ''), bezorger: String(prop_('CODE_BEZORGER') || '') };
}

const HANDLERS = {
  login: function (body) {
    const role = roleForCode_(body.code);
    if (!role) throw new Error('Onbekende toegangscode.');
    return { role: role };
  },
  version: function () {
    return { version: getVersion_() };
  },
  state: function (body, role) {
    // The platform asks "anything new since version X?"; then one request is enough for both.
    if (body.since && Number(body.since) === getVersion_()) return { unchanged: true, version: getVersion_() };
    return buildState_(role, String(body.name || '').trim());
  },
  setDelivered: function (body) {
    return withLock_(function () {
      const name = requireName_(body.name);
      if (!findOrder_(body.orderId)) throw new Error('Order niet gevonden.');
      const row = findOrCreate_('delivery', body.orderId);
      row.set(body.delivered ? { afgeleverd_door: name, afgeleverd_op: now_() } : { afgeleverd_door: '', afgeleverd_op: '' });
      return bump_();
    });
  },
  reviewCost: function (body) {
    const status = String(body.status || '');
    if (['goedgekeurd', 'afgekeurd', 'ingediend'].indexOf(status) === -1) throw new Error('Onbekende status.');
    const reason = String(body.reason || '').trim();
    if (status === 'afgekeurd' && !reason) throw new Error('Geef een reden waarom je de declaratie afkeurt.');
    return withLock_(function () {
      const row = findRow_('costs', body.id);
      if (row.values.status === 'uitbetaald') throw new Error('Deze declaratie is al uitbetaald.');
      row.set({ status: status, reden: status === 'afgekeurd' ? reason : '', beoordeeld_door: String(body.name || ''), beoordeeld_op: status === 'ingediend' ? '' : now_() });
      return bump_();
    });
  },
  payCost: function (body) {
    return withLock_(function () {
      const row = findRow_('costs', body.id);
      const current = row.values.status || 'ingediend';
      if (body.paid) {
        if (current !== 'goedgekeurd') throw new Error('Keur de declaratie eerst goed.');
        row.set({ status: 'uitbetaald', uitbetaald_op: String(body.date || '').trim() || now_().slice(0, 10) });
      } else {
        if (current !== 'uitbetaald') throw new Error('Deze declaratie is nog niet uitbetaald.');
        row.set({ status: 'goedgekeurd', uitbetaald_op: '' });
      }
      return bump_();
    });
  },
  anonymize: function (body) {
    if (String(body.confirm || '') !== 'VERWIJDER') throw new Error('Typ VERWIJDER om te bevestigen.');
    return withLock_(function () {
      const result = anonymize_();
      bump_();
      return result;
    });
  },
  setVolunteerActive: function (body) {
    return withLock_(function () {
      setVolunteerActive_(String(body.id || ''), String(body.volunteer || ''), !!body.active);
      return bump_();
    });
  },
  volunteerEditToken: function (body) {
    return withLock_(function () {
      return { token: volunteerEditToken_(String(body.id || ''), String(body.volunteer || '')) };
    });
  },
  claim: function (body) {
    return withLock_(function () {
      const name = requireName_(body.name);
      const row = findOrCreate_('packing', body.orderId);
      const current = row.values;
      if (current.ingepakt_door) throw new Error('Deze order is al ingepakt door ' + current.ingepakt_door + '.');
      if (current.geclaimd_door && current.geclaimd_door !== name) {
        throw new Error('Deze order is al geclaimd door ' + current.geclaimd_door + '.');
      }
      row.set({ geclaimd_door: name, geclaimd_op: now_() });
      return bump_();
    });
  },
  release: function (body, role) {
    return withLock_(function () {
      const name = requireName_(body.name);
      const row = findOrCreate_('packing', body.orderId);
      if (row.values.geclaimd_door && row.values.geclaimd_door !== name && role !== 'beheer') {
        throw new Error('Alleen ' + row.values.geclaimd_door + ' of beheer kan deze claim vrijgeven.');
      }
      row.set({ geclaimd_door: '', geclaimd_op: '', met_klaar: false, zonder_klaar: false, totaal_klaar: false });
      return bump_();
    });
  },
  checkPart: function (body) {
    return withLock_(function () {
      const name = requireName_(body.name);
      const column = { met: 'met_klaar', zonder: 'zonder_klaar', totaal: 'totaal_klaar' }[body.part];
      if (!column) throw new Error('Onbekend onderdeel.');
      const row = findOrCreate_('packing', body.orderId);
      if (row.values.geclaimd_door !== name) throw new Error('Claim de order eerst voordat je afvinkt.');
      if (row.values.ingepakt_door) throw new Error('Deze order is al afgerond.');
      const done = !!body.done;
      const update = {};
      update[column] = done;
      // GEHEEL (totaal) can only be ticked after MET and ZONDER; unticking either clears it again.
      if (body.part === 'totaal' && done && !(truthy_(row.values.met_klaar) && truthy_(row.values.zonder_klaar))) {
        throw new Error('Vink eerst MET en ZONDER af.');
      }
      if (body.part !== 'totaal' && !done) update.totaal_klaar = false;
      row.set(update);
      return bump_();
    });
  },
  complete: function (body) {
    return withLock_(function () {
      const name = requireName_(body.name);
      const row = findOrCreate_('packing', body.orderId);
      const v = row.values;
      if (v.geclaimd_door !== name) throw new Error('Alleen degene die de order claimde kan afronden.');
      if (!truthy_(v.met_klaar) || !truthy_(v.zonder_klaar) || !truthy_(v.totaal_klaar)) {
        throw new Error('Vink eerst MET, ZONDER en TOTAAL af.');
      }
      row.set({ ingepakt_door: name, ingepakt_op: now_() });
      logPacking_(body.orderId, 'ingepakt', name);
      return bump_();
    });
  },
  reopen: function (body) {
    return withLock_(function () {
      const name = requireName_(body.name);
      const row = findOrCreate_('packing', body.orderId);
      if (!row.values.ingepakt_door) throw new Error('Deze order is nog niet afgerond.');
      // The person reopening takes the order over; the ticks stay so only the change needs doing.
      row.set({ ingepakt_door: '', ingepakt_op: '', geclaimd_door: name, geclaimd_op: now_() });
      logPacking_(body.orderId, 'heropend', name);
      return bump_();
    });
  },
  signupStats: function () {
    // Only counts, never names: this is shown on the public signup page.
    const counts = {};
    VOLUNTEER_ROLES.forEach(function (role) { counts[role] = {}; });
    readVolunteers_().forEach(function (v) {
      VOLUNTEER_ROLES.forEach(function (role) {
        if (!v.roles[role].wants) return;
        v.roles[role].days.forEach(function (option) {
          const key = String(option).trim().toLowerCase();
          counts[role][key] = (counts[role][key] || 0) + 1;
        });
      });
    });
    return { counts: counts, agenda: readAgenda_() };
  },
  updateNote: function (body, role) {
    return withLock_(function () {
      const row = findOrCreate_('meta', body.orderId);
      // In the log: the remark as packers and couriers saw it before and after.
      const order = findOrder_(body.orderId) || {};
      const original = String(order.extra_notities || '').trim();
      const before = String(row.values.opmerking_aangepast || '').trim() || original;
      const after = String(body.note || '').trim() || original;
      if (before !== after) {
        logChanges_([{ soort: 'opmerking', order_id: body.orderId, veld: 'note', oud: before, nieuw: after, door: String(body.name || ''), rol: role }]);
      }
      row.set({
        opmerking_aangepast: String(body.note || ''),
        opmerking_status: body.reviewed ? 'beoordeeld' : 'nieuw',
        bijgewerkt_door: String(body.name || ''),
        bijgewerkt_op: now_()
      });
      return bump_();
    });
  },
  saveConfirmation: function (body) {
    return withLock_(function () {
      const row = findOrCreate_('meta', body.orderId);
      if (row.values.bevestiging_status === 'verzonden' && !body.allowResend) {
        throw new Error('Deze bevestiging is al verzonden.');
      }
      row.set({
        bevestiging_tekst: String(body.text || ''),
        bevestiging_status: 'concept',
        bijgewerkt_door: String(body.name || ''),
        bijgewerkt_op: now_()
      });
      return bump_();
    });
  },
  // "Verzonden" only once Gmail accepted the mail. A failed attempt is saved with its error, so the
  // order stays out of "Bevestigd" and beheer sees what went wrong.
  sendConfirmation: function (body) {
    const order = findOrder_(body.orderId);
    if (!order) throw new Error('Order niet gevonden.');
    if (!order.email) throw new Error('Deze order heeft geen e-mailadres.');
    const text = String(body.text || '').trim();
    if (!text) throw new Error('De bevestiging is leeg.');
    const subject = String(body.subject || ('Bevestiging van je bestelling ' + order.order_id));
    const by = String(body.name || '');
    let failure = '';
    try {
      MailApp.sendEmail({ to: order.email, subject: subject, body: text, name: CONFIG.MAIL_SENDER_NAME });
    } catch (err) {
      failure = String((err && err.message) || err || 'Onbekende fout');
    }
    const at = now_();
    const saved = withLock_(function () {
      const row = findOrCreate_('meta', body.orderId);
      // A new failure never undoes an earlier mail that did go out.
      const wasSent = row.values.bevestiging_status === 'verzonden';
      row.set(failure ? {
        bevestiging_tekst: text,
        bevestiging_status: wasSent ? 'verzonden' : 'mislukt',
        bevestiging_fout: failure,
        bevestiging_poging_op: at,
        bijgewerkt_door: by,
        bijgewerkt_op: at
      } : {
        bevestiging_tekst: text,
        bevestiging_status: 'verzonden',
        bevestiging_verzonden_op: at,
        bevestiging_verzonden_naar: order.email,
        bevestiging_fout: '',
        bevestiging_poging_op: at,
        bijgewerkt_door: by,
        bijgewerkt_op: at
      });
      logChanges_([{ soort: 'bevestiging', order_id: body.orderId, veld: 'confirmation', oud: '', nieuw: failure ? 'Mislukt: ' + failure : 'Verzonden', door: by, rol: 'beheer' }]);
      return bump_();
    });
    if (failure) throw new Error('Versturen is mislukt: ' + failure);
    return saved;
  },
  // Bevestigd without a mail from the platform: beheer agreed it by phone or in their own mail ("handmatig").
  // Taking it back is possible; a mail that really went out stays "verzonden".
  markConfirmed: function (body) {
    const by = requireName_(body.name);
    const how = String(body.how || '').trim().slice(0, 100);
    const confirmed = body.confirmed !== false && body.confirmed !== 'false';
    return withLock_(function () {
      const row = findOrCreate_('meta', body.orderId);
      if (row.values.bevestiging_status === 'verzonden') throw new Error('De bevestiging is al per mail verstuurd.');
      const at = now_();
      row.set(confirmed ? {
        bevestiging_status: 'handmatig', bevestiging_verzonden_op: at, bevestiging_verzonden_naar: how, bevestiging_fout: '',
        bijgewerkt_door: by, bijgewerkt_op: at
      } : {
        bevestiging_status: row.values.bevestiging_tekst ? 'concept' : 'geen', bevestiging_verzonden_op: '', bevestiging_verzonden_naar: '',
        bijgewerkt_door: by, bijgewerkt_op: at
      });
      logChanges_([{ soort: 'bevestiging', order_id: body.orderId, veld: 'confirmation', oud: '', nieuw: confirmed ? 'Bevestigd zonder mail' + (how ? ' (' + how + ')' : '') : 'Terug naar nog bevestigen', door: by, rol: 'beheer' }]);
      return bump_();
    });
  },
  assignCourier: function (body) {
    return withLock_(function () {
      findOrCreate_('meta', body.orderId).set({
        bezorger: String(body.courier || '').trim(),
        bijgewerkt_door: String(body.name || ''),
        bijgewerkt_op: now_()
      });
      return bump_();
    });
  },
  assignCouriers: function (body) {
    const list = (body.assignments || []).filter(function (a) { return a && a.orderId; });
    if (list.length === 0) throw new Error('Niets om in te delen.');
    return withLock_(function () {
      // One read of the tab for the whole day, not one per bezorging.
      const table = tabTable_('meta');
      list.forEach(function (a) {
        findOrCreate_('meta', a.orderId, table).set({
          bezorger: String(a.courier || '').trim(),
          bijgewerkt_door: String(body.name || ''),
          bijgewerkt_op: now_()
        });
      });
      return bump_();
    });
  },
  /** Coordinates for the automatic planning. Looked up once per address and kept in the tab Locaties. */
  geocode: function (body) {
    const wanted = [CONFIG.START_ADDRESS].concat((body.addresses || []).map(function (a) { return String(a || '').trim(); }).filter(String));
    const known = {};
    readTab_('places').forEach(function (r) {
      const lat = num_(r.lat);
      const lng = num_(r.lng);
      known[String(r.adres).trim().toLowerCase()] = lat && lng ? { lat: lat, lng: lng } : null;
    });
    const geocoder = Maps.newGeocoder().setRegion('nl').setLanguage('nl');
    const points = {};
    const fresh = [];
    wanted.slice(0, 300).forEach(function (address) {
      const key = address.toLowerCase();
      if (Object.prototype.hasOwnProperty.call(known, key)) { points[address] = known[key]; return; }
      let point = null;
      try {
        const res = geocoder.geocode(address);
        if (res.status === 'OK' && res.results && res.results.length) {
          const loc = res.results[0].geometry.location;
          point = { lat: loc.lat, lng: loc.lng };
        }
      } catch (err) {
        point = null;
      }
      known[key] = point;
      points[address] = point;
      fresh.push([address, point ? point.lat : '', point ? point.lng : '', now_()]);
    });
    if (fresh.length) {
      withLock_(function () {
        const sheet = sheet_('places');
        sheet.getRange(sheet.getLastRow() + 1, 1, fresh.length, 4).setValues(fresh);
      });
    }
    return { start: { address: CONFIG.START_ADDRESS, point: points[CONFIG.START_ADDRESS] || null }, points: points };
  },
  computeRoute: function (body) {
    const stops = (body.stops || []).filter(function (s) { return s && s.address; });
    if (stops.length === 0) throw new Error('Geen adressen voor deze route.');
    if (stops.length > 23) throw new Error('Maximaal 23 stops per route.');
    const mode = body.mode === 'bicycling' ? 'bicycling' : 'driving';
    const part = String(body.part || '').trim();
    // The last trip of the day may end at the courier's home: then the last stop is the one nearest home.
    const endAddress = String(body.endAddress || '').trim();
    const perStop = Number(body.minutesPerStop) > 0 ? Number(body.minutesPerStop) : CONFIG.MINUTES_PER_STOP;

    // One request to Google Maps: from `origin` past `via` to `dest`. With `optimize` Google picks the shortest order.
    const directions = function (origin, via, dest, optimize) {
      const finder = Maps.newDirectionFinder()
        .setOrigin(origin)
        .setDestination(dest)
        .setMode(mode === 'bicycling' ? Maps.DirectionFinder.Mode.BICYCLING : Maps.DirectionFinder.Mode.DRIVING)
        .setLanguage('nl')
        .setRegion('nl');
      via.forEach(function (s) { finder.addWaypoint(s.address); });
      if (optimize && via.length > 1) finder.setOptimizeWaypoints(true);
      const result = finder.getDirections();
      if (!result.routes || result.routes.length === 0) throw new Error('Google Maps vond geen route (' + result.status + ').');
      const found = result.routes[0];
      return { legs: found.legs, order: (found.waypoint_order || via.map(function (_, i) { return i; })).map(function (i) { return via[i]; }) };
    };

    // Stops with `first` (a delivery with a fixed early time, "vóór 10:00") go first, in the order given: Google
    // Maps picks the shortest order and does not know the time a customer asked for. The other stops follow in
    // the shortest order from the last of them.
    const firstStops = stops.filter(function (s) { return s.first; });
    const restStops = stops.filter(function (s) { return !s.first; });
    const lastIsStop = !endAddress && !CONFIG.ROUND_TRIP;
    const lastStop = restStops.length ? restStops[restStops.length - 1] : firstStops[firstStops.length - 1];
    const destination = endAddress ? endAddress : (CONFIG.ROUND_TRIP ? CONFIG.START_ADDRESS : lastStop.address);
    let legs = [];
    let order = [];
    if (firstStops.length === 0) {
      const found = directions(CONFIG.START_ADDRESS, lastIsStop ? stops.slice(0, -1) : stops, destination, true);
      legs = found.legs;
      order = found.order;
      if (lastIsStop) order.push(stops[stops.length - 1]);
    } else {
      const fixed = directions(CONFIG.START_ADDRESS, firstStops.slice(0, -1), firstStops[firstStops.length - 1].address, false);
      legs = fixed.legs;
      order = firstStops.slice();
      const from = firstStops[firstStops.length - 1].address;
      if (restStops.length) {
        const found = directions(from, lastIsStop ? restStops.slice(0, -1) : restStops, destination, true);
        legs = legs.concat(found.legs);
        order = order.concat(found.order);
        if (lastIsStop) order.push(restStops[restStops.length - 1]);
      } else if (!lastIsStop) {
        // Only early stops: the way to the end (home, or back to the loods) still counts.
        legs = legs.concat(directions(from, [], destination, false).legs);
      }
    }
    const route = { legs: legs };
    let meters = 0;
    let seconds = 0;
    route.legs.forEach(function (leg) {
      meters += leg.distance.value;
      seconds += leg.duration.value;
    });

    // Expected arrival per stop: departure + driving time of each leg + time spent at earlier stops.
    const startTime = /^\d{1,2}:\d{2}$/.test(String(body.startTime || '')) ? String(body.startTime) : CONFIG.ROUTE_START_TIME;
    let clock = Number(startTime.split(':')[0]) * 60 + Number(startTime.split(':')[1]);
    const stopTimes = order.map(function (_, i) {
      clock += Math.round(route.legs[i].duration.value / 60) + (i > 0 ? perStop : 0);
      return hhmm_(clock);
    });
    seconds += order.length * perStop * 60;
    // The way home after the last stop is not work time.
    if (endAddress) seconds -= route.legs[route.legs.length - 1].duration.value;

    const travelmode = mode === 'bicycling' ? 'bicycling' : 'driving';
    const enc = encodeURIComponent;
    const mapsUrl = 'https://www.google.com/maps/dir/?api=1&origin=' + enc(CONFIG.START_ADDRESS) +
      '&destination=' + enc(destination) +
      '&waypoints=' + order.slice(0, lastIsStop ? -1 : order.length).map(function (s) { return enc(s.address); }).join('%7C') +
      '&travelmode=' + travelmode;
    // Other volunteers see the route without the home address: it then ends at the last stop.
    const publicUrl = !endAddress ? mapsUrl : 'https://www.google.com/maps/dir/?api=1&origin=' + enc(CONFIG.START_ADDRESS) +
      '&destination=' + enc(order[order.length - 1].address) +
      '&waypoints=' + order.slice(0, -1).map(function (s) { return enc(s.address); }).join('%7C') +
      '&travelmode=' + travelmode;

    const info = {
      key: body.date + '|' + body.courier + (part ? '|' + part : ''),
      part: part,
      endAddress: endAddress,
      date: String(body.date),
      courier: String(body.courier),
      mode: mode,
      km: Math.round(meters / 100) / 10,
      minutes: Math.round(seconds / 60),
      orderIds: order.map(function (s) { return String(s.orderId); }),
      mapsUrl: mapsUrl,
      computedAt: now_(),
      startTime: startTime,
      stopTimes: stopTimes
    };
    withLock_(function () {
      findOrCreate_('routes', info.key).set({
        leverdatum: info.date,
        bezorger: info.courier,
        vervoer: info.mode,
        km: info.km,
        minuten: info.minutes,
        volgorde: info.orderIds.join(','),
        maps_url: info.mapsUrl,
        berekend_op: info.computedAt,
        starttijd: info.startTime,
        tijden: info.stopTimes.join(','),
        dagdeel: part,
        eindpunt: endAddress,
        maps_url_zonder_eindpunt: publicUrl
      });
      bump_();
    });
    return info;
  },
  registerVolunteer: function (body) {
    const values = volunteerValues_(body);
    values.timestamp = new Date();
    // The secret for "Mijn aanmelding wijzigen": only in the mail to the volunteer, never in the dashboard.
    values.token = Utilities.getUuid().replace(/-/g, '');
    // Save first, under the lock; the mails go after, outside it.
    withLock_(function () {
      writeVolunteerRow_(values, 0);
      bump_();
    });
    // The signup is saved; a mail that fails must not make it look like it was not.
    return { saved: true, mailed: sendVolunteerMails_(values, body.roles || {}, body.times || {}, { token: values.token }) };
  },
  /** The signup behind a wijzigcode, to fill in the form again. Without a valid code: an error, nothing else. */
  volunteerSignup: function (body) {
    const found = findVolunteerByToken_(body.token);
    const v = volunteerFromRow_(found.row, found.index, found.at);
    const space = v.name.indexOf(' ');
    return {
      firstName: space === -1 ? v.name : v.name.slice(0, space), lastName: space === -1 ? '' : v.name.slice(space + 1),
      phone: v.phone, email: v.email, city: v.city, address: v.address, remark: v.remark, roles: v.roles, planning: v.planning || null
    };
  },
  /** Changes the signup behind a wijzigcode in its own row: no second row, the first signup time stays. */
  updateVolunteer: function (body) {
    const values = volunteerValues_(body);
    values.changedAt = new Date();
    let before = null;
    withLock_(function () {
      const found = findVolunteerByToken_(body.token);
      before = volunteerFromRow_(found.row, found.index, found.at);
      values.token = String(body.token);
      writeVolunteerRow_(values, found.at);
      bump_();
    });
    return { saved: true, mailed: sendVolunteerMails_(values, body.roles || {}, body.times || {}, { token: values.token, before: before }) };
  },
  extractReceipt: function (body) {
    const base64 = String(body.imageBase64 || '');
    const mediaType = String(body.mediaType || 'image/jpeg');
    if (!base64) throw new Error('Geen foto ontvangen.');
    if (['image/jpeg', 'image/png', 'image/webp', 'image/gif'].indexOf(mediaType) === -1) {
      throw new Error('Alleen foto\'s (jpg, png, webp) worden ondersteund.');
    }

    const folder = receiptFolder_();
    const blob = Utilities.newBlob(Utilities.base64Decode(base64), mediaType, 'bon-' + now_().replace(/[: ]/g, '-') + '.jpg');
    const file = folder.createFile(blob);

    let fields = { date: '', amount: null, supplier: '', description: '' };
    let warning = '';
    try {
      fields = readReceiptWithClaude_(base64, mediaType);
    } catch (err) {
      warning = 'Automatisch uitlezen lukte niet: ' + (err && err.message ? err.message : err) + ' Vul de gegevens zelf in.';
    }
    return { fields: fields, photoUrl: file.getUrl(), warning: warning };
  },
  saveCost: function (body, role) {
    const amount = Number(body.amount);
    if (!body.date) throw new Error('Vul de datum in.');
    if (!isFinite(amount) || amount <= 0) throw new Error('Vul een geldig bedrag in.');
    if (!String(body.supplier || '').trim()) throw new Error('Vul de leverancier in.');
    const iban = String(body.iban || '').replace(/\s+/g, '').toUpperCase();
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{8,30}$/.test(iban)) throw new Error('Vul een geldig IBAN in, bijvoorbeeld NL91ABNA0417164300.');
    // A helper is on no list: the full name and what they help with tell beheer whose costs these are.
    const helper = role === 'helper';
    const helpKind = helper ? String(body.helpKind || '').trim().slice(0, 60) : '';
    if (helper && String(body.name || '').trim().split(/\s+/).length < 2) throw new Error('Log opnieuw in met je voor- en achternaam, zodat we weten van wie de declaratie is.');
    if (helper && !helpKind) throw new Error('Vul in waarmee je helpt, bijvoorbeeld evenementen of techniek.');
    return withLock_(function () {
      appendObject_('costs', {
        id: Utilities.getUuid(), ingevoerd_op: now_(), ingevoerd_door: String(body.name || ''), datum: String(body.date), bedrag: amount,
        leverancier: String(body.supplier).trim(), omschrijving: String(body.description || '').trim(), foto_url: String(body.photoUrl || ''),
        iban: iban, status: 'ingediend', soort_hulp: helpKind
      });
      bump_();
      return { saved: true };
    });
  }
};

// ---------------------------------------------------------------------------
// State

/**
 * The state for one person. The full state is built once per data version and kept in the
 * script cache, so opening the platform or refreshing does not read every tab again; any change
 * (dashboard, form or a cell in the Sheet) bumps the version and the next request rebuilds it.
 */
function buildState_(role, name) {
  const version = getVersion_();
  let full = readStateCache_(version);
  // Iemand anders bouwt deze versie al: daarop wachten in plaats van alles nog een keer te lezen (alleen als
  // de script-eigenschap STAND_WACHTEN op "ja" staat).
  const share = prop_('STAND_WACHTEN') === 'ja';
  if (!full && share) full = waitForState_(version);
  if (!full) {
    if (share) markBuilding_(version, true);
    try {
      full = buildFullStateOnce_();
      full.version = version;
      writeStateCache_(version, full);
    } finally {
      if (share) markBuilding_(version, false);
    }
  }
  return viewFor_(full, role, name);
}

/**
 * De stand opbouwen met elk tabblad één keer gelezen: Instellingen werd vier keer gelezen, Zakelijke dagen drie
 * keer en Zakelijke aanvragen twee keer (16 december). Schrijft erbij hoe lang het duurde (timing, voor beheer).
 */
function buildFullStateOnce_() {
  const started = Date.now();
  READ_MEMO_ = {};
  READ_MS_ = {};
  try {
    const full = buildFullState_();
    full.timing = { total: Date.now() - started, tabs: READ_MS_, at: now_() };
    return full;
  } finally {
    READ_MEMO_ = null;
    READ_MS_ = null;
  }
}

const STATE_WAIT_MS = 12000;
const STATE_WAIT_STEP_MS = 600;

/** Zet of wist de vlag "deze versie wordt opgebouwd". De vlag vervalt na een halve minuut vanzelf. */
function markBuilding_(version, on) {
  try {
    const cache = CacheService.getScriptCache();
    if (on) cache.put('building:' + version, '1', 30);
    else cache.remove('building:' + version);
  } catch (err) {
    // Zonder vlag bouwt ieder verzoek zelf, zoals altijd.
  }
}

/**
 * Wacht tot een ander verzoek deze versie heeft opgebouwd en geeft die terug. null als niemand bouwt, als de
 * bouwer klaar is zonder dat de stand in de cache staat, of na STATE_WAIT_MS: dan bouwt dit verzoek zelf.
 */
function waitForState_(version) {
  try {
    const cache = CacheService.getScriptCache();
    const key = 'building:' + version;
    if (!cache.get(key)) return null;
    const until = Date.now() + STATE_WAIT_MS;
    while (Date.now() < until) {
      Utilities.sleep(STATE_WAIT_STEP_MS);
      const full = readStateCache_(version);
      if (full) return full;
      if (!cache.get(key)) return readStateCache_(version);
    }
  } catch (err) {
    // Wachten lukt niet: zelf bouwen.
  }
  return null;
}

/** Everything, as beheer sees it; viewFor_ takes out what other roles may not see. */
function buildFullState_() {
  const state = {
    version: 0,
    rows: readOrders_(),
    meta: {},
    packing: {},
    baked: {},
    routes: {},
    volunteers: [],
    costs: [],
    history: [],
    pricePerPiece: null,
    kmRate: null,
    delivery: {},
    agenda: readAgenda_(),
    roster: readRoster_(),
    // Zakelijke aanvragen with contact details: beheer only (see viewFor_).
    business: readBusiness_(),
    wallOfFame: readWall_(),
    changes: [],
    popupSales: {},
    packNotes: {},
    bakeShares: [],
    printJobs: [],
    printStation: null,
    bakeApprovals: [],
    bakery: { phone: '', email: '' }
  };

  readTab_('meta').forEach(function (r) {
    state.meta[r.order_id] = {
      noteStatus: r.opmerking_status === 'beoordeeld' ? 'beoordeeld' : 'nieuw',
      noteOverride: String(r.opmerking_aangepast || ''),
      confirmationText: String(r.bevestiging_tekst || ''),
      confirmationStatus: r.bevestiging_status || 'geen',
      confirmationSentAt: String(r.bevestiging_verzonden_op || ''),
      confirmationSentTo: String(r.bevestiging_verzonden_naar || ''),
      confirmationError: String(r.bevestiging_fout || ''),
      confirmationAttemptAt: String(r.bevestiging_poging_op || ''),
      deliveryContact: truthy_(r.afl_contact_eigen)
        ? { name: String(r.afl_contact_naam || ''), phone: String(r.afl_contact_telefoon || ''), note: String(r.afl_contact_opmerking || '') }
        : null,
      courier: String(r.bezorger || ''),
      updatedBy: String(r.bijgewerkt_door || ''),
      updatedAt: String(r.bijgewerkt_op || '')
    };
  });
  readTab_('packing').forEach(function (r) {
    state.packing[r.order_id] = {
      claimedBy: String(r.geclaimd_door || ''),
      claimedAt: String(r.geclaimd_op || ''),
      met: truthy_(r.met_klaar),
      zonder: truthy_(r.zonder_klaar),
      totaal: truthy_(r.totaal_klaar),
      packedBy: String(r.ingepakt_door || ''),
      packedAt: String(r.ingepakt_op || '')
    };
  });
  // Approvals, newest first. Counts from the old Inpakken screen (tab Gebakken) that were not moved
  // yet show as an approval "van Inpakken" until the first approval moves them (migrateBaked_).
  state.bakeApprovals = readBakeApprovals_();
  const approvedDates = {};
  state.bakeApprovals.forEach(function (a) { approvedDates[a.date] = true; });
  readTab_('baked').forEach(function (r) {
    const date = isoDate_(r.leverdatum);
    if (!date || approvedDates[date]) return;
    state.bakeApprovals.push(legacyApproval_(r));
  });
  // Order = the order of the rows (newest first); old counts not yet moved come last, as the oldest.
  // What counts as baked: the latest approval per day.
  state.bakeApprovals.forEach(function (a) {
    if (!state.baked[a.date]) state.baked[a.date] = { withRaisins: a.withRaisins, withoutRaisins: a.withoutRaisins };
  });
  readTab_('routes').forEach(function (r) {
    state.routes[r.sleutel] = {
      key: r.sleutel, date: isoDate_(r.leverdatum), courier: String(r.bezorger), mode: r.vervoer,
      km: num_(r.km), minutes: num_(r.minuten),
      orderIds: String(r.volgorde || '').split(',').filter(String),
      mapsUrl: String(r.maps_url || ''),
      // For everyone but beheer: the route without the courier's home address.
      publicMapsUrl: String(r.maps_url_zonder_eindpunt || (r.eindpunt ? '' : r.maps_url) || ''),
      computedAt: String(r.berekend_op || ''),
      startTime: String(r.starttijd || ''), stopTimes: String(r.tijden || '').split(',').filter(String),
      part: String(r.dagdeel || ''), endAddress: String(r.eindpunt || '')
    };
  });
  readTab_('delivery').forEach(function (r) {
    if (r.afgeleverd_door) state.delivery[r.order_id] = { deliveredBy: String(r.afgeleverd_door), deliveredAt: String(r.afgeleverd_op || '') };
  });
  const everyone = readVolunteers_(true);
  state.volunteers = everyone.filter(function (v) { return v.active; });
  // Signups beheer switched off (signed up twice, dropped out): in no planning, only in the list to switch back on.
  state.volunteersOff = everyone.filter(function (v) { return !v.active; });

  const settings = {};
  readTab_('settings').forEach(function (r) { settings[r.sleutel] = r.waarde; });
  const price = num_(settings.prijs_per_oliebol);
  state.pricePerPiece = isFinite(price) && price > 0 ? price : null;
  const kmRate = num_(settings.km_vergoeding);
  state.kmRate = kmRate > 0 ? kmRate : null;
  // Optional: who the bake counts go to (Instellingen: bakkerij_whatsapp, bakkerij_email).
  state.bakery = { phone: String(settings.bakkerij_whatsapp || '').trim(), email: String(settings.bakkerij_email || '').trim() };
  // Newest first.
  state.bakeShares = readTab_('bakeShares').filter(function (r) { return r.id && r.leverdatum; }).map(function (r) {
    return {
      id: String(r.id), date: isoDate_(r.leverdatum) || String(r.leverdatum), withRaisins: num_(r.met), withoutRaisins: num_(r.zonder),
      total: num_(r.totaal), channel: String(r.kanaal || ''), by: String(r.door || ''), at: String(r.verzonden_op || ''), note: String(r.opmerking || '')
    };
  }).reverse();

  // Printstation: the latest 60 jobs, newest first (printed ones too, so a phone sees "geprint").
  state.printJobs = readTab_('printJobs').filter(function (r) { return r.id && r.order_id; }).slice(-60).map(function (r) {
    return {
      id: String(r.id), orderId: String(r.order_id), met: num_(r.met_dozen), zonder: num_(r.zonder_dozen),
      by: String(r.aangevraagd_door || ''), at: String(r.aangevraagd_op || ''),
      printedAt: String(r.geprint_op || ''), printedBy: String(r.geprint_door || ''),
      error: String(r.fout || '')
    };
  }).reverse();
  state.printStation = stationInfo_();

  state.costs = readTab_('costs').map(function (r) {
    return {
      id: String(r.id), createdAt: String(r.ingevoerd_op), createdBy: String(r.ingevoerd_door || ''),
      date: isoDate_(r.datum), amount: num_(r.bedrag), supplier: String(r.leverancier || ''),
      description: String(r.omschrijving || ''), photoUrl: String(r.foto_url || ''),
      iban: String(r.iban || ''),
      status: String(r.status || 'ingediend'), reason: String(r.reden || ''),
      reviewedBy: String(r.beoordeeld_door || ''), reviewedAt: String(r.beoordeeld_op || ''), paidAt: isoDate_(r.uitbetaald_op),
      helpKind: String(r.soort_hulp || '')
    };
  });
  readTab_('popupSales').forEach(function (r) {
    if (!r.order_id) return;
    state.popupSales[r.order_id] = {
      withRaisins: num_(r.met_verkocht), withoutRaisins: num_(r.zonder_verkocht),
      amount: r.bedrag === '' || r.bedrag === undefined ? null : num_(r.bedrag),
      updatedBy: String(r.bijgewerkt_door || ''), updatedAt: String(r.bijgewerkt_op || '')
    };
  });
  readTab_('packNotes').forEach(function (r) {
    if (r.item_id && r.verwerkt_door) state.packNotes[r.item_id] = { by: String(r.verwerkt_door), at: String(r.verwerkt_op || '') };
  });
  // Newest first: that is how every page shows them.
  state.changes = readTab_('changelog').filter(function (r) { return r.order_id && r.veld; }).map(function (r) {
    return {
      at: String(r.tijd), kind: String(r.soort || ''), orderId: String(r.order_id), field: String(r.veld),
      from: String(r.oud === undefined ? '' : r.oud), to: String(r.nieuw === undefined ? '' : r.nieuw),
      by: String(r.door || ''), note: String(r.toelichting || '')
    };
  }).reverse();
  state.history = readTab_('history').map(function (r) {
    const revenue = r.omzet === '' || r.omzet === null || r.omzet === undefined ? null : num_(r.omzet);
    return { year: Number(r.jaar), date: isoDate_(r.datum), orders: num_(r.bestellingen), oliebollen: num_(r.oliebollen), revenue: isFinite(revenue) ? revenue : null };
  }).filter(function (r) { return r.year && r.date; });
  return state;
}

/** What one role sees: contact details, home addresses, IBANs and other people's costs only for beheer. */
function viewFor_(full, role, name) {
  const isAdmin = role === 'beheer';
  if (role === 'helper') return helperView_(full, name);
  const routes = {};
  Object.keys(full.routes).forEach(function (key) {
    const r = full.routes[key];
    const out = Object.assign({}, r, isAdmin ? {} : { mapsUrl: r.publicMapsUrl, endAddress: '' });
    delete out.publicMapsUrl;
    routes[key] = out;
  });
  const lower = String(name || '').toLowerCase();
  return Object.assign({}, full, {
    routes: routes,
    // Not from the cache: the sign of life of the printstation does not raise the version (stationHeartbeat).
    printStation: stationInfo_(),
    // Everyone sees who is available when (agenda); contact details only for beheer.
    volunteers: isAdmin ? full.volunteers : full.volunteers.map(function (v) {
      return Object.assign({}, v, { phone: '', email: '', remark: '', address: '' });
    }),
    volunteersOff: isAdmin ? full.volunteersOff : [],
    // Beheer sees every declaration; a volunteer only their own, with the IBAN masked.
    costs: full.costs.filter(function (c) {
      return isAdmin || (lower && c.createdBy.toLowerCase() === lower);
    }).map(function (c) {
      return isAdmin || !c.iban ? c : Object.assign({}, c, { iban: '•••• ' + c.iban.slice(-4) });
    }),
    history: isAdmin ? full.history : [],
    business: isAdmin ? full.business : [],
    wallOfFame: isAdmin ? full.wallOfFame : [],
    // Hoe lang het opbouwen duurde: alleen voor beheer.
    timing: isAdmin ? full.timing : undefined,
    // The codes of the other roles, for the login lines under the WhatsApp messages: beheer only.
    loginCodes: isAdmin ? loginCodes_() : undefined,
    // Everyone sees what changed (packers need it), contact details only for beheer.
    changes: isAdmin ? full.changes : (full.changes || []).map(function (c) {
      return PRIVATE_LOG_FIELDS.indexOf(c.field) === -1 ? c : Object.assign({}, c, { from: '', to: '' });
    })
  });
}

/**
 * What a helper gets: their own declarations (IBAN masked) and the version, nothing else. Every other
 * part of the state comes back empty, also parts added later, so a helper never sees orders, addresses,
 * volunteers or routes.
 */
function helperView_(full, name) {
  const out = {};
  Object.keys(full).forEach(function (key) {
    const value = full[key];
    out[key] = Array.isArray(value) ? [] : (value && typeof value === 'object' ? {} : null);
  });
  const lower = String(name || '').toLowerCase();
  out.version = full.version;
  out.bakery = { phone: '', email: '' };
  out.costs = full.costs.filter(function (c) {
    return lower && c.createdBy.toLowerCase() === lower;
  }).map(function (c) {
    return c.iban ? Object.assign({}, c, { iban: '•••• ' + c.iban.slice(-4) }) : c;
  });
  return out;
}

// The script cache holds at most 100 KB per entry: the state is zipped and split into parts.
// A change that skips the triggers (e.g. via another app) shows up after at most 5 minutes.
const STATE_CACHE_SECONDS = 300;
const STATE_CACHE_PART = 90000;

function readStateCache_(version) {
  try {
    const cache = CacheService.getScriptCache();
    const count = Number(cache.get('state:' + version));
    if (!count) return null;
    const keys = [];
    for (let i = 0; i < count; i++) keys.push('state:' + version + ':' + i);
    const parts = cache.getAll(keys);
    let text = '';
    for (let i = 0; i < count; i++) {
      if (!parts[keys[i]]) return null;
      text += parts[keys[i]];
    }
    const blob = Utilities.newBlob(Utilities.base64Decode(text), 'application/x-gzip');
    return JSON.parse(Utilities.ungzip(blob).getDataAsString('UTF-8'));
  } catch (err) {
    return null;
  }
}

function writeStateCache_(version, state) {
  try {
    const zipped = Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(JSON.stringify(state), 'application/json')).getBytes());
    const entries = {};
    let count = 0;
    for (let at = 0; at < zipped.length; at += STATE_CACHE_PART) entries['state:' + version + ':' + count++] = zipped.slice(at, at + STATE_CACHE_PART);
    // Too big for the cache (very large Sheet): just build it every time.
    if (count > 50) return;
    const cache = CacheService.getScriptCache();
    cache.putAll(entries, STATE_CACHE_SECONDS);
    cache.put('state:' + version, String(count), STATE_CACHE_SECONDS);
  } catch (err) {
    // Without cache the platform still works, only slower.
  }
}

/** Reads the order tab and returns rows keyed by the dashboard field names. */
function readOrders_() {
  const sheet = ss_().getSheetByName(CONFIG.ORDERS_SHEET);
  if (!sheet) throw new Error('Tabblad "' + CONFIG.ORDERS_SHEET + '" niet gevonden. Pas CONFIG.ORDERS_SHEET aan.');
  const values = sheet.getDataRange().getValues();
  // No orders in the list yet (only the header): the confirmed business requests still count.
  if (values.length < 2) return businessOrderRows_([]);
  const headers = values[0].map(function (h) { return String(h).trim().toLowerCase(); });
  const index = {};
  Object.keys(CONFIG.COLUMNS).forEach(function (field) {
    const names = CONFIG.COLUMNS[field];
    for (let i = 0; i < names.length; i++) {
      const at = headers.indexOf(names[i].toLowerCase());
      if (at !== -1) { index[field] = at; break; }
    }
  });
  const seen = {};
  const tz = tz_();
  // Season = the most common year among the order timestamps; CONFIG.SEASON_YEAR when there are none.
  const yearCount = {};
  if (index.besteldatum !== undefined) {
    values.slice(1).forEach(function (row) {
      const v = row[index.besteldatum];
      if (v instanceof Date) yearCount[v.getFullYear()] = (yearCount[v.getFullYear()] || 0) + 1;
    });
  }
  const sheetSeason = Object.keys(yearCount).sort(function (a, b) { return yearCount[b] - yearCount[a]; })[0];
  const defaultSeason = sheetSeason ? Number(sheetSeason) : CONFIG.SEASON_YEAR;
  const rows = values.slice(1).map(function (row, i) {
    const out = {};
    Object.keys(index).forEach(function (field) {
      const value = row[index[field]];
      out[field] = value instanceof Date ? formatCell_(value, field) : value;
    });
    // A timestamp as Unique ID: keep it to the second, otherwise orders of one day collide.
    const rawId = index.order_id !== undefined ? row[index.order_id] : '';
    let id = rawId instanceof Date ? Utilities.formatDate(rawId, tz, 'yyyy-MM-dd HH:mm:ss') : String(rawId || '').trim();
    if (!id) id = 'rij-' + (i + 2);
    if (seen[id]) id = id + '-' + (i + 2);
    seen[id] = true;
    out.order_id = id;
    // Where the order lives, for editing (row number in the Sheet, 1-based).
    out._row = i + 2;
    // Zonder eigen kolommen staan postcode en plaats in Bezorglocatie ("Westbaan 110, 2841 MC Moordrecht"): uit elkaar
    // halen, zodat Routes, labels en het bewerken ze los zien.
    if (!out.postcode && !out.plaats) {
      const parts = splitOrderAddress_(out.adres);
      if (parts) Object.assign(out, parts);
    }

    const placed = index.besteldatum !== undefined ? row[index.besteldatum] : '';
    out.besteldatum = placed instanceof Date ? Utilities.formatDate(placed, tz, 'yyyy-MM-dd') : dutchDate_(placed, defaultSeason);
    // An order placed in January belongs to the season of the year before.
    const seasonYear = placed instanceof Date ? (placed.getMonth() < 6 ? placed.getFullYear() - 1 : placed.getFullYear()) : defaultSeason;
    if (!(row[index.leverdatum] instanceof Date)) out.leverdatum = dutchDate_(out.leverdatum, seasonYear);
    return out;
  }).filter(function (r) { return r.leverdatum && (num_(r.oliebollen_met_krenten) || num_(r.oliebollen_zonder_krenten) || r.locatie_naam); });
  // Confirmed business requests join the orders, unless someone already copied them in (same Unique ID).
  return rows.concat(businessOrderRows_(rows));
}

const DUTCH_MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];

/** "18 december", "Donderdag 18 december", "18-12-2025" or "2025-12-18" → "2025-12-18". January belongs to the next year. */
function dutchDate_(value, seasonYear) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const pad = function (n) { return (n < 10 ? '0' : '') + n; };
  let m = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return m[1] + '-' + pad(Number(m[2])) + '-' + pad(Number(m[3]));
  m = raw.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/);
  if (m) return m[3] + '-' + pad(Number(m[2])) + '-' + pad(Number(m[1]));
  m = raw.toLowerCase().match(/(\d{1,2})\s+([a-z]+)/);
  if (m) {
    const month = DUTCH_MONTHS.indexOf(m[2]);
    if (month !== -1) {
      const year = month < 6 && seasonYear ? seasonYear + 1 : seasonYear;
      return year + '-' + pad(month + 1) + '-' + pad(Number(m[1]));
    }
  }
  return '';
}

function logPacking_(orderId, action, name) {
  const order = findOrder_(orderId) || {};
  sheet_('packlog').appendRow([now_(), String(orderId), plainText_(String(order.locatie_naam || order.contactpersoon || '')), action, name,
    num_(order.oliebollen_met_krenten), num_(order.oliebollen_zonder_krenten)]);
}

function volunteerSheet_() {
  const id = prop_('VOLUNTEERS_SPREADSHEET_ID');
  const ss = id ? SpreadsheetApp.openById(id) : ss_();
  let sheet = ss.getSheetByName(CONFIG.VOLUNTEERS_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.VOLUNTEERS_SHEET);
    sheet.appendRow(VOLUNTEER_DEFAULT_HEADERS);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/** Column index per field, matching headers exactly first and then by prefix. */
function volunteerIndex_(headers) {
  const norm = headers.map(function (h) { return String(h).replace(/\s+/g, ' ').trim().toLowerCase(); });
  const index = {};
  const used = {};
  Object.keys(CONFIG.VOLUNTEER_COLUMNS).forEach(function (field) {
    const names = CONFIG.VOLUNTEER_COLUMNS[field];
    let at = -1;
    names.some(function (n) { at = norm.indexOf(n); return at !== -1 && !used[at]; });
    if (at === -1 || used[at]) {
      at = -1;
      names.some(function (n) {
        for (let i = 0; i < norm.length; i++) if (!used[i] && norm[i].indexOf(n) === 0) { at = i; return true; }
        return false;
      });
    }
    if (at !== -1) { index[field] = at; used[at] = true; }
  });
  return index;
}

/** The signups that count; with `all`, also the ones beheer switched off (kolom Actief = nee). */
function readVolunteers_(all) {
  const values = volunteerSheet_().getDataRange().getValues();
  if (values.length < 2) return [];
  const index = volunteerIndex_(values[0]);
  return values.slice(1).map(function (row, i) {
    return volunteerFromRow_(row, index, i + 2);
  }).filter(function (v) { return v.name && (all || v.active); });
}

/**
 * De rij van de aanmelding waar beheer op wijst ('rij-12' plus de naam zoals het platform die toont). De naam moet
 * nog kloppen met de rij: is de lijst intussen gesorteerd of een rij verwijderd, dan weigert dit in plaats van de
 * verkeerde rij te raken. Geeft { at, sheet, headers, index, row }.
 */
function volunteerRow_(id, name) {
  const at = Number(String(id).replace(/^rij-/, ''));
  const sheet = volunteerSheet_();
  if (!(at >= 2) || at > sheet.getLastRow()) throw new Error('Deze aanmelding staat niet (meer) in de Sheet. Ververs de pagina.');
  const headers = sheet.getRange(1, 1, 1, Math.max(1, sheet.getLastColumn())).getValues()[0];
  const index = volunteerIndex_(headers);
  const row = sheet.getRange(at, 1, 1, headers.length).getValues()[0];
  const found = index.name === undefined ? '' : String(row[index.name] || '').trim();
  if (found.toLowerCase() !== String(name || '').trim().toLowerCase()) {
    throw new Error('De lijst is intussen veranderd (rij ' + at + ' is nu ' + (found || 'leeg') + '). Ververs de pagina en probeer het opnieuw.');
  }
  return { at: at, sheet: sheet, headers: headers, index: index, row: row };
}

/** De kolom (1-based) van `field` uit EXTRA_VOLUNTEER_HEADERS; ontbreekt hij, dan komt hij achteraan bij. */
function volunteerColumn_(r, field) {
  if (r.index[field] === undefined) {
    r.sheet.getRange(1, r.headers.length + 1).setValue(EXTRA_VOLUNTEER_HEADERS[field]);
    r.headers = r.headers.concat([EXTRA_VOLUNTEER_HEADERS[field]]);
    r.index = volunteerIndex_(r.headers);
  }
  return r.index[field] + 1;
}

/**
 * Beheer zet een aanmelding uit (dubbel aangemeld, toch niet beschikbaar; Raquel, 7 december) of weer aan:
 * kolom `Actief` in het tabblad van de aanmeldingen wordt "nee" of "ja". De rij blijft staan, dus de
 * wijzigcode en de mails blijven werken. De kolom komt er de eerste keer vanzelf achteraan bij.
 */
function setVolunteerActive_(id, name, active) {
  const r = volunteerRow_(id, name);
  r.sheet.getRange(r.at, volunteerColumn_(r, 'active')).setValue(active ? 'ja' : 'nee');
}

/**
 * De wijzigcode van een aanmelding, zodat beheer hem kan aanpassen via Vrijwilligers → naam → "Aanmelding
 * aanpassen": hetzelfde formulier als "Mijn aanmelding wijzigen" (Raquel, 7 december: iemand koos inpakken maar
 * bedoelde bezorgen). Een rij zonder code (het oude formulier, vóór 29 november) krijgt er hier een.
 */
function volunteerEditToken_(id, name) {
  const r = volunteerRow_(id, name);
  const col = volunteerColumn_(r, 'token');
  let token = String(r.row[col - 1] || '').trim().toLowerCase();
  if (!/^[a-f0-9]{32}$/.test(token)) {
    token = Utilities.getUuid().replace(/-/g, '');
    r.sheet.getRange(r.at, col).setValue(token);
  }
  return token;
}

/** One row of the volunteer tab as the dashboard reads it (never the wijzigcode). */
function volunteerFromRow_(row, index, rowNumber) {
  const cell = function (row, field) {
    if (index[field] === undefined) return '';
    const v = row[index[field]];
    if (v instanceof Date) return Utilities.formatDate(v, tz_(), 'yyyy-MM-dd HH:mm:ss');
    return String(v === null || v === undefined ? '' : v).trim();
  };
  const roles = {};
  VOLUNTEER_ROLES.forEach(function (role) {
    // Een losse dag die Sheets toch als datum bewaarde (oudere rijen) wordt weer "Woensdag 9 december".
    const raw = index[role + 'Days'] === undefined ? '' : row[index[role + 'Days']];
    const days = raw instanceof Date ? [volunteerDayLabel_(raw)] : splitDays_(cell(row, role + 'Days'));
    roles[role] = { wants: truthy_(cell(row, role)) || days.length > 0, days: days };
  });
  return {
    id: 'rij-' + rowNumber,
    createdAt: cell(row, 'timestamp'),
    name: cell(row, 'name'),
    city: cell(row, 'city'),
    address: cell(row, 'address'),
    phone: volunteerPhone_(cell(row, 'phone')),
    email: cell(row, 'email'),
    roles: roles,
    cargoBike: truthy_(cell(row, 'cargoBike')),
    remark: cell(row, 'remark'),
    planning: readPlanning_(cell(row, 'mode'), cell(row, 'flexible'), cell(row, 'maxShifts'), cell(row, 'reminder'), cell(row, 'driving')),
    // Kolom Actief: "nee" (of "uit") is uitgezet door beheer; leeg, "ja" of geen kolom = doet mee.
    active: ['nee', 'uit', 'false'].indexOf(cell(row, 'active').toLowerCase()) === -1
  };
}

/**
 * Sheets reads "0612345678" as a number and drops the 0: "612345678". Give it back, so WhatsApp links and the
 * form's own check work: nine digits starting with 6 is a Dutch mobile, eleven starting with 316 is +316…
 */
function volunteerPhone_(phone) {
  const p = String(phone || '').trim();
  if (/^6\d{8}$/.test(p)) return '0' + p;
  if (/^316\d{8}$/.test(p)) return '+' + p;
  return p;
}

/** The planning columns of one row; undefined for rows from the old Google Form. */
function readPlanning_(mode, flexible, maxShifts, reminder, driving) {
  const m = planningKey_(PLANNING_TEXT.mode, mode);
  if (!m) return undefined;
  return {
    mode: m,
    flexible: truthy_(flexible),
    // "3 dagen" → 3; empty means no maximum given, so as many as they chose.
    maxShifts: parseInt(String(maxShifts), 10) || 0,
    driving: planningKey_(PLANNING_TEXT.driving, driving) || undefined,
    reminder: planningKey_(PLANNING_TEXT.reminder, reminder) || 'geen'
  };
}

/** "Westbaan 110, 2841 MC Moordrecht" → { adres, postcode, plaats }; null when the cell has no postcode in it. */
function splitOrderAddress_(cell) {
  const m = String(cell || '').trim().match(/^(.+?),?\s+(\d{4}\s?[A-Za-z]{2})\b,?\s*(.*)$/);
  if (!m) return null;
  return { adres: m[1].replace(/,\s*$/, '').trim(), postcode: neatPostcode_(m[2]), plaats: m[3].trim() };
}

/** "1012lg" → "1012 LG"; anything else stays as it was typed. */
function neatPostcode_(v) {
  const s = String(v || '').trim();
  const m = s.match(/^(\d{4})\s*([A-Za-z]{2})$/);
  return m ? m[1] + ' ' + m[2].toUpperCase() : s;
}

/** Street, postcode and place in one cell, the way Totaal_lijst bestellingen keeps them without own columns. */
function joinOrderAddress_(street, postcode, city) {
  const rest = [neatPostcode_(postcode), String(city || '').trim()].filter(String).join(' ');
  return [String(street || '').trim(), rest].filter(String).join(', ');
}

/**
 * The 1-based column of a header in the order list; adds it after the last header when it is not there yet
 * (Bezorgmoment: Totaal_lijst bestellingen had no such column, so a handmatige bestelling lost its moment).
 */
function ensureOrdersColumn_(sheet, label) {
  const width = Math.max(sheet.getLastColumn(), 1);
  const headers = sheet.getRange(1, 1, 1, width).getValues()[0].map(function (h) { return String(h).trim(); });
  const found = headers.map(function (h) { return h.toLowerCase(); }).indexOf(label.toLowerCase());
  if (found !== -1) return found + 1;
  let last = headers.length;
  while (last > 0 && !headers[last - 1]) last--;
  const at = last + 1;
  if (at > sheet.getMaxColumns()) sheet.insertColumnAfter(sheet.getMaxColumns());
  sheet.getRange(1, at).setValue(label);
  return at;
}

function findOrder_(orderId) {
  const rows = readOrders_();
  for (let i = 0; i < rows.length; i++) if (String(rows[i].order_id) === String(orderId)) return rows[i];
  return null;
}

// ---------------------------------------------------------------------------
// Receipt reading (Claude vision)

function readReceiptWithClaude_(base64, mediaType) {
  const apiKey = PropertiesService.getScriptProperties().getProperty('ANTHROPIC_API_KEY');
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY ontbreekt in de Script-eigenschappen.');

  const schema = {
    type: 'object',
    properties: {
      date: { type: 'string', description: 'Datum van de bon als YYYY-MM-DD, leeg als onleesbaar' },
      amount: { type: ['number', 'null'], description: 'Totaal te betalen bedrag in euro, inclusief btw' },
      supplier: { type: 'string', description: 'Naam van de winkel of leverancier' },
      description: { type: 'string', description: 'Korte omschrijving van wat er gekocht is, max 120 tekens' }
    },
    required: ['date', 'amount', 'supplier', 'description'],
    additionalProperties: false
  };

  const response = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post',
    contentType: 'application/json',
    muteHttpExceptions: true,
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-beta': 'server-side-fallback-2026-07-01'
    },
    payload: JSON.stringify({
      model: CONFIG.CLAUDE_MODEL,
      max_tokens: 2000,
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: schema } },
      messages: [{
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: mediaType, data: base64 } },
          { type: 'text', text: 'Dit is een foto van een kassabon of factuur van een uitgave voor een oliebollenactie. Lees de datum, het totaalbedrag, de leverancier en een korte omschrijving van de gekochte artikelen uit. Laat een veld leeg (of null voor het bedrag) als het niet leesbaar is; verzin niets.' }
        ]
      }]
    })
  });

  const status = response.getResponseCode();
  const result = JSON.parse(response.getContentText());
  if (status !== 200) throw new Error((result.error && result.error.message) || ('HTTP ' + status));
  if (result.stop_reason === 'refusal') throw new Error('Het model weigerde deze foto te verwerken.');
  const textBlock = (result.content || []).filter(function (b) { return b.type === 'text'; })[0];
  if (!textBlock) throw new Error('Geen antwoord ontvangen.');
  const parsed = JSON.parse(textBlock.text);
  return {
    date: String(parsed.date || ''),
    amount: typeof parsed.amount === 'number' ? parsed.amount : null,
    supplier: String(parsed.supplier || ''),
    description: String(parsed.description || '')
  };
}

function receiptFolder_() {
  const folders = DriveApp.getFoldersByName(CONFIG.RECEIPT_FOLDER);
  return folders.hasNext() ? folders.next() : DriveApp.createFolder(CONFIG.RECEIPT_FOLDER);
}

// ---------------------------------------------------------------------------
// Sheet helpers

// Every call to a Google service costs time (often 50–100 ms). Within one request we look up the
// spreadsheet, the tabs, the script properties and the time zone only once.
let SS_ = null;
let SP_ = null;
let PROPS_ = null;
let TZ_ = null;
/** Alleen tijdens het opbouwen van de stand: wat er al gelezen is per tabblad, en hoe lang dat duurde. */
let READ_MEMO_ = null;
let READ_MS_ = null;
const TAB_SHEETS_ = {};
const TAB_CHECKED_ = {};

/** Start of a request: forget lookups from an earlier one (the Sheet may have changed in between). */
function resetMemo_() {
  SS_ = null;
  SP_ = null;
  PROPS_ = null;
  READ_MEMO_ = null;
  READ_MS_ = null;
  Object.keys(TAB_SHEETS_).forEach(function (k) { delete TAB_SHEETS_[k]; });
  Object.keys(TAB_CHECKED_).forEach(function (k) { delete TAB_CHECKED_[k]; });
}

function ss_() {
  if (!SS_) SS_ = SpreadsheetApp.getActive();
  return SS_;
}

/** All script properties in one call; setProp_ keeps this copy up to date. */
function scriptProps_() {
  if (!SP_) SP_ = PropertiesService.getScriptProperties();
  return SP_;
}

function prop_(key) {
  if (!PROPS_) PROPS_ = scriptProps_().getProperties();
  return PROPS_[key] === undefined ? null : PROPS_[key];
}

function setProp_(key, value) {
  scriptProps_().setProperty(key, value);
  if (PROPS_) PROPS_[key] = value;
}

function tz_() {
  if (!TZ_) TZ_ = Session.getScriptTimeZone();
  return TZ_;
}

/** The tab for reading: no header or format checks, those happen when writing. */
function readSheet_(tab) {
  if (TAB_SHEETS_[tab]) return TAB_SHEETS_[tab];
  const sheet = ss_().getSheetByName(TABS[tab][0]);
  return sheet ? (TAB_SHEETS_[tab] = sheet) : sheet_(tab);
}

function sheet_(tab) {
  if (TAB_CHECKED_[tab]) return TAB_CHECKED_[tab];
  const def = TABS[tab];
  const ss = ss_();
  let sheet = TAB_SHEETS_[tab] || ss.getSheetByName(def[0]);
  if (!sheet) {
    sheet = ss.insertSheet(def[0]);
    // Keys stay text, so "001" or "2026-12-30" are not turned into numbers or dates.
    sheet.getRange('A:A').setNumberFormat('@');
    sheet.appendRow(def[1]);
    sheet.setFrozenRows(1);
    if (tab === 'agenda') defaultAgendaRows_().forEach(function (row) { sheet.appendRow(row); });
    if (tab === 'businessDays') defaultBusinessDays_().forEach(function (row) { sheet.appendRow(row); });
  } else {
    textKeys_(tab, sheet);
    // Add columns introduced by a newer script version to an existing tab. Checked once per set of
    // columns (remembered in the script properties), not on every click.
    const flag = 'HEADERS_' + tab;
    const want = def[1].join(',');
    if (prop_(flag) !== want) {
      const headers = sheet.getRange(1, 1, 1, Math.max(1, sheet.getLastColumn())).getValues()[0].map(String);
      def[1].forEach(function (h) {
        if (headers.indexOf(h) === -1) {
          headers.push(h);
          sheet.getRange(1, headers.length).setValue(h);
        }
      });
      setProp_(flag, want);
    }
  }
  TAB_SHEETS_[tab] = sheet;
  TAB_CHECKED_[tab] = sheet;
  return sheet;
}

function readTab_(tab) {
  // Tijdens het opbouwen van de stand: een tabblad dat al gelezen is niet nog eens lezen. Elke lezer krijgt
  // eigen kopieën van de rijen, net als bij opnieuw lezen.
  if (READ_MEMO_ && READ_MEMO_[tab]) return READ_MEMO_[tab].map(function (r) { return Object.assign({}, r); });
  const started = READ_MS_ ? Date.now() : 0;
  const rows = readTabNow_(tab);
  if (READ_MS_) READ_MS_[tab] = Date.now() - started;
  if (READ_MEMO_) {
    READ_MEMO_[tab] = rows;
    return rows.map(function (r) { return Object.assign({}, r); });
  }
  return rows;
}

function readTabNow_(tab) {
  const sheet = readSheet_(tab);
  const values = sheet.getDataRange().getValues();
  if (values.length < 2) return [];
  const headers = values[0].map(String);
  return values.slice(1).map(function (row) {
    const out = {};
    headers.forEach(function (h, i) {
      const v = row[i];
      // The first column and order_id are keys: a timestamp key keeps its time, or it no longer matches the order.
      out[h] = i === 0 || h === 'order_id' ? keyOf_(v) : v instanceof Date ? formatCell_(v, h) : v;
    });
    return out;
  });
}

/**
 * Tekst gaat de Sheet in zoals iemand hem typte. Een cel die met =, + of - begint leest Sheets als formule
 * of getal: zo werd het telefoonnummer "+31 6 42662727" #ERROR! (Mark, 7 december). Een apostrof ervoor
 * houdt het tekst; die is in de Sheet onzichtbaar en komt bij het lezen niet terug. Getallen, datums en
 * ja/nee laat dit met rust.
 */
function plainText_(v) {
  return typeof v === 'string' && /^[=+\-]/.test(v) ? "'" + v : v;
}

/** A tab with its rows, to find several rows with one read (see findOrCreate_). Call inside withLock_. */
function tabTable_(tab) {
  const sheet = sheet_(tab);
  return { sheet: sheet, values: sheet.getDataRange().getValues() };
}

/**
 * Returns a row handle for the first-column key, creating the row when missing. Call inside withLock_.
 * With `table` (tabTable_) the tab is not read again.
 */
function findOrCreate_(tab, key, table) {
  const id = String(key || '').trim();
  if (!id) throw new Error('Ontbrekende sleutel.');
  const from = table || tabTable_(tab);
  const sheet = from.sheet;
  const values = from.values;
  const headers = values[0].map(String);
  let rowIndex = -1;
  for (let i = 1; i < values.length; i++) {
    const cell = keyOf_(values[i][0]);
    if (cell === id) { rowIndex = i; break; }
  }
  if (rowIndex === -1) {
    const blank = headers.map(function (_, i) { return i === 0 ? id : ''; });
    sheet.appendRow(blank);
    values.push(blank);
    rowIndex = values.length - 1;
  }
  const current = {};
  headers.forEach(function (h, i) { current[h] = values[rowIndex][i]; });
  return {
    values: current,
    // One write for all changed cells (each call to the Sheet costs time): the span from the first
    // to the last changed column, with the cells in between as they are.
    set: function (update) {
      const cols = Object.keys(update).map(function (field) { return headers.indexOf(field); }).filter(function (c) { return c !== -1; });
      if (cols.length === 0) return;
      const from = Math.min.apply(null, cols);
      const to = Math.max.apply(null, cols);
      const row = values[rowIndex].slice(from, to + 1);
      while (row.length < to - from + 1) row.push('');
      Object.keys(update).forEach(function (field) {
        const col = headers.indexOf(field);
        if (col !== -1) {
          row[col - from] = plainText_(update[field]);
          values[rowIndex][col] = update[field];
          current[field] = update[field];
        }
      });
      sheet.getRange(rowIndex + 1, from + 1, 1, row.length).setValues([row]);
    }
  };
}

const LOCK_WAIT_MS = 20000;
/** The platform recognises this text and tries again by itself (LOCK_BUSY in src/data/backend.ts). */
const LOCK_BUSY_TEXT = 'Het is even druk: er wordt nog iets anders opgeslagen';

/** One change at a time. Nothing is saved yet when the lock does not come free, so trying again is safe. */
function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(LOCK_WAIT_MS)) throw new Error(LOCK_BUSY_TEXT + '.');
  try {
    return fn();
  } finally {
    // Also when writing fails: a lock that stays put makes everyone else wait.
    try {
      SpreadsheetApp.flush();
    } finally {
      lock.releaseLock();
    }
  }
}

function getVersion_() {
  return Number(prop_('DATA_VERSION')) || 1;
}

function bump_() {
  // Read fresh: another request may have bumped in the meantime.
  const next = (Number(scriptProps_().getProperty('DATA_VERSION')) || 1) + 1;
  setProp_('DATA_VERSION', String(next));
  return { version: next };
}

/** Simple trigger: handmatige wijzigingen in de Sheet zijn zo direct zichtbaar in het dashboard. */
function onEdit() {
  bump_();
}

/**
 * Eenmalig uitvoeren (kies "installeer" bovenin de editor en klik Uitvoeren).
 * onEdit ziet alleen getypte wijzigingen. Deze triggers zorgen dat ook nieuwe formulierinzendingen,
 * ingevoegde of verwijderde rijen, sorteren en geplakte blokken direct in het platform verschijnen.
 * Nog eens uitvoeren kan geen kwaad: oude triggers van dit script worden eerst verwijderd.
 */
function installeer() {
  const ss = SpreadsheetApp.getActive();
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (['bijWijziging', 'bijFormulier', 'dagelijkseRoosterMail'].indexOf(t.getHandlerFunction()) !== -1) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('bijWijziging').forSpreadsheet(ss).onChange().create();
  ScriptApp.newTrigger('bijFormulier').forSpreadsheet(ss).onFormSubmit().create();
  // Elke ochtend de roostermail aan de planner (zie CONFIG.ROSTER_MAIL).
  ScriptApp.newTrigger('dagelijkseRoosterMail').timeBased().everyDays(1).atHour(CONFIG.ROSTER_MAIL.hour).create();
  // Make sure every dashboard tab exists, with its key column as text.
  Object.keys(TABS).forEach(function (tab) { sheet_(tab); });
  bump_();
  return 'Klaar: wijzigingen in de Sheet komen nu direct door in het platform.';
}

/** Installable trigger (onChange): rijen invoegen/verwijderen, sorteren, plakken, tabbladen. */
function bijWijziging() {
  bump_();
}

/** Installable trigger (onFormSubmit): nieuwe bestelling of aanmelding via een Google Formulier. */
function bijFormulier() {
  bump_();
}

/** Appends a row to a dashboard tab, matching values to the columns by header name. */
function appendObject_(tab, obj) {
  const sheet = sheet_(tab);
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  sheet.appendRow(headers.map(function (h) { return plainText_(obj[h] !== undefined ? obj[h] : ''); }));
}

/** Like findOrCreate_, but the row must exist. Call inside withLock_. */
function findRow_(tab, key) {
  const id = String(key || '').trim();
  const table = tabTable_(tab);
  for (let i = 1; i < table.values.length; i++) if (keyOf_(table.values[i][0]) === id) return findOrCreate_(tab, id, table);
  throw new Error('Niet gevonden: ' + id);
}

function defaultAgendaRows_() {
  const rows = [];
  CONFIG.AGENDA_DEFAULT.days.forEach(function (day) {
    CONFIG.AGENDA_DEFAULT.slots.forEach(function (slot) {
      rows.push([day, slot[0], slot[1], slot[2], '', CONFIG.AGENDA_DEFAULT.needed]);
    });
  });
  return rows;
}

/** The signup moments from the Agenda tab; rows with an unknown task or date are skipped. */
function readAgenda_() {
  return readTab_('agenda').map(function (r) {
    // 0 is a real answer (nobody needed that moment); only an empty or unreadable cell gives the default.
    const raw = String(r.nodig === null || r.nodig === undefined ? '' : r.nodig).trim();
    const needed = /^\d+([.,]\d+)?$/.test(raw) ? Math.round(num_(raw)) : null;
    return {
      date: dutchDate_(isoDate_(r.datum), CONFIG.SEASON_YEAR),
      role: String(r.taak || '').trim().toLowerCase(),
      part: String(r.dagdeel || '').trim().toLowerCase(),
      time: r.tijd instanceof Date ? hhmm_(r.tijd.getHours() * 60 + r.tijd.getMinutes()) : String(r.tijd || '').trim(),
      location: String(r.locatie || '').trim(),
      needed: needed
    };
  }).filter(function (a) { return a.date && VOLUNTEER_ROLES.indexOf(a.role) !== -1; });
}

/** Clears names, contact details and IBANs after the action. Order numbers and amounts stay for the figures. */
function anonymize_() {
  const out = { volunteers: 0, orders: 0, costs: 0, receipts: 0 };
  // Volunteer form answers: remove the rows, keep the header.
  const vs = volunteerSheet_();
  out.volunteers = clearRows_(vs);

  // Orders: blank the personal columns.
  const os = SpreadsheetApp.getActive().getSheetByName(CONFIG.ORDERS_SHEET);
  if (os && os.getLastRow() > 1) {
    const headers = os.getRange(1, 1, 1, os.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim().toLowerCase(); });
    ['contactpersoon', 'telefoon', 'email', 'adres', 'extra_notities'].forEach(function (field) {
      CONFIG.COLUMNS[field].forEach(function (name) {
        const col = headers.indexOf(name.toLowerCase());
        if (col !== -1) os.getRange(2, col + 1, os.getLastRow() - 1, 1).clearContent();
      });
    });
    out.orders = os.getLastRow() - 1;
  }

  // Dashboard tabs: names and texts with personal data.
  const blank = function (tab, columns) {
    const sheet = sheet_(tab);
    if (sheet.getLastRow() < 2) return 0;
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
    columns.forEach(function (c) {
      const col = headers.indexOf(c);
      if (col !== -1) sheet.getRange(2, col + 1, sheet.getLastRow() - 1, 1).clearContent();
    });
    return sheet.getLastRow() - 1;
  };
  blank('meta', ['opmerking_aangepast', 'bevestiging_tekst', 'bezorger', 'bijgewerkt_door', 'bevestiging_verzonden_naar', 'bevestiging_fout', 'afl_contact_naam', 'afl_contact_telefoon', 'afl_contact_opmerking']);
  blank('packing', ['geclaimd_door', 'ingepakt_door']);
  blank('packlog', ['klant', 'door']);
  blank('delivery', ['afgeleverd_door']);
  blank('business', ['contactpersoon', 'telefoon', 'email', 'factuur_email', 'opmerking', 'behandeld_door']);
  out.costs = blank('costs', ['ingevoerd_door', 'iban', 'beoordeeld_door']);
  clearRows_(sheet_('routes'));
  // The rooster holds the names of volunteers.
  clearRows_(sheet_('roster'));
  // Looked-up addresses include volunteers' home addresses.
  clearRows_(sheet_('places'));
  // The change log holds names, addresses and remarks.
  clearRows_(sheet_('changelog'));
  blank('popupSales', ['bijgewerkt_door']);
  blank('packNotes', ['verwerkt_door']);
  blank('printJobs', ['aangevraagd_door', 'geprint_door']);
  // The station's sign of life carries the name of who switched it on.
  setProp_(STATION_PROP, '');
  blank('bakeShares', ['door']);
  blank('bakeApprovals', ['door']);

  // Receipt photos in Drive.
  const folders = DriveApp.getFoldersByName(CONFIG.RECEIPT_FOLDER);
  while (folders.hasNext()) {
    const files = folders.next().getFiles();
    while (files.hasNext()) { files.next().setTrashed(true); out.receipts++; }
  }
  return out;
}

/**
 * Empties everything below the header. Sheets refuses to delete all rows under a frozen header,
 * so row 2 is cleared instead of deleted. Returns the number of rows that had data.
 */
function clearRows_(sheet) {
  const last = sheet.getLastRow();
  if (last < 2) return 0;
  if (last > 2) sheet.deleteRows(3, last - 2);
  sheet.getRange(2, 1, 1, Math.max(1, sheet.getLastColumn())).clearContent();
  return last - 1;
}

function hhmm_(minutes) {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return (m < 600 ? '0' : '') + Math.floor(m / 60) + ':' + (m % 60 < 10 ? '0' : '') + (m % 60);
}

/** Key cell → text. Sheets may turn "2026-11-15 10:12:00" into a date; keep the time if it has one. */
function keyOf_(v) {
  if (v instanceof Date) {
    const tz = tz_();
    const hasTime = Utilities.formatDate(v, tz, 'HH:mm:ss') !== '00:00:00';
    return Utilities.formatDate(v, tz, hasTime ? 'yyyy-MM-dd HH:mm:ss' : 'yyyy-MM-dd');
  }
  return String(v === null || v === undefined ? '' : v).trim();
}

/** Keeps the key column of a dashboard tab as plain text, so new keys are not turned into dates. Once per tab. */
function textKeys_(tab, sheet) {
  if (tab === 'history') return;
  const flag = 'TEXT_KEYS_' + tab;
  if (prop_(flag)) return;
  // The packing log has the time first and the order number second.
  sheet.getRange(tab === 'packlog' ? 'B:B' : 'A:A').setNumberFormat('@');
  setProp_(flag, '1');
}

/** Number from a cell: 12.5, "12,5", "€ 1.234,50" and "" (→ 0) all work. */
function num_(v) {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  let raw = String(v === null || v === undefined ? '' : v).replace(/[€\s]/g, '');
  if (!raw) return 0;
  if (raw.indexOf(',') !== -1) raw = raw.replace(/\./g, '').replace(',', '.');
  const n = Number(raw);
  return isFinite(n) ? n : 0;
}

function requireName_(name) {
  const value = String(name || '').trim();
  if (!value) throw new Error('Vul eerst je naam in.');
  return value;
}

function truthy_(v) {
  return v === true || String(v).toLowerCase() === 'true' || String(v).toLowerCase() === 'ja';
}

function splitList_(v) {
  return String(v || '').split(',').map(function (s) { return s.trim(); }).filter(String);
}

/**
 * De dagen van een vrijwilliger: gescheiden door komma's, maar een komma tussen haakjes hoort bij de naam van
 * een evenement ("Woensdag 9 december (Olieborrel, Het Amstelhuis)") en splitst niet.
 */
function splitDays_(v) {
  return String(v || '').split(/,(?![^(]*\))/).map(function (s) { return s.trim(); }).filter(String);
}

/** Een datum uit de Sheet → "Woensdag 9 december". Sheets raadt het jaar; januari hoort bij het jaar na december. */
function volunteerDayLabel_(date) {
  const parts = Utilities.formatDate(date, tz_(), 'M-d').split('-').map(Number);
  const now = new Date();
  const season = now.getMonth() < 6 ? now.getFullYear() - 1 : now.getFullYear();
  const d = new Date(parts[0] < 7 ? season + 1 : season, parts[0] - 1, parts[1], 12);
  const weekday = ['Zondag', 'Maandag', 'Dinsdag', 'Woensdag', 'Donderdag', 'Vrijdag', 'Zaterdag'][d.getDay()];
  return weekday + ' ' + d.getDate() + ' ' + DUTCH_MONTHS[d.getMonth()];
}

function now_() {
  return Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd HH:mm:ss');
}

function isoDate_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, tz_(), 'yyyy-MM-dd');
  return String(v || '');
}

function formatCell_(date, field) {
  const tz = tz_();
  if (/tijd/.test(field) && date.getFullYear() < 1900) return Utilities.formatDate(date, tz, 'HH:mm');
  if (field === 'geplande_tijd') return Utilities.formatDate(date, tz, 'HH:mm');
  if (/_op$|tijdstempel|timestamp/.test(field)) return Utilities.formatDate(date, tz, 'yyyy-MM-dd HH:mm:ss');
  return Utilities.formatDate(date, tz, 'yyyy-MM-dd');
}

// ---------------------------------------------------------------------------
// Zakelijk bestellen (#/bestellen)
//
// Het bestelformulier schrijft in het tabblad Zakelijke aanvragen, nooit in Totaal_lijst bestellingen.
// Beheer bevestigt een aanvraag op de pagina Zakelijk; dan telt hij mee als order (zie businessOrderRows_).
// Prijzen en dagen: CONFIG.BUSINESS, te overschrijven in Instellingen en Zakelijke dagen.

/** De zone zoals hij in de Sheet staat (kolom bezorgomgeving). Zelfde als areaLabel in business.ts. */
const BUSINESS_AREAS = { zone1: 'Zone 1', zone2: 'Zone 2', zone3: 'Zone 3' };
/** Rijen van vóór de zones (23 november): de regio was zone 1, daarbuiten is nu zone 3. */
const BUSINESS_AREAS_OLD = { 'Amsterdam/Aalsmeer': 'zone1', 'Buiten Amsterdam': 'zone3' };
const BUSINESS_MOMENTS = { regulier: 'Tussen 9:00 en 15:00', voor10: 'Vóór 10:00 (op aanvraag)', voor9: 'Vóór 9:00' };
/** Wat er in de Sheet staat → sleutel, ook voor oude rijen ("Tussen 9:00 en 12:30", "Vóór 10:00"). */
function businessMomentKey_(label) {
  const l = String(label || '').trim().toLowerCase();
  if (/^v[óo]{1,2}r\s*10/.test(l)) return 'voor10';
  if (/^v[óo]{1,2}r\s*9/.test(l)) return 'voor9';
  return 'regulier';
}
const BUSINESS_TEXT_COLUMNS = ['ordernummer', 'telefoon', 'postcode', 'leverdatum', 'referentie'];
/** In de kolom afhalen_bezorgen bij een donatie zonder oliebollen. */
const BUSINESS_DONATION_ONLY = 'Alleen donatie';
/** "Hoe kwamen jullie bij ons terecht?": sleutel → wat er in de Sheet komt. Zelfde als sourceLabel in business.ts. */
// Waarvoor de oliebollen zijn (stap 1 van het formulier). Oude pagina's sturen niets mee: dan blijft het leeg.
const BUSINESS_OCCASIONS = { borrel: 'Borrel', event: 'Event', relatiegeschenk: 'Relatiegeschenk' };

const BUSINESS_SOURCES = {
  ambassadeur: 'Via een ambassadeur', collega: 'Via een collega of kennis', klant: 'Vorig jaar al klant', linkedin: 'LinkedIn',
  instagram: 'Instagram', pers: 'Pers of nieuws', google: 'Google', anders: 'Anders'
};

Object.assign(HANDLERS, {
  businessInfo: function () {
    return businessInfo_();
  },
  partypot: function () {
    return partypot_();
  },
  submitBusinessOrder: function (body) {
    // Honeypot: people never see this field, bots fill it in.
    if (String(body.website || '').trim()) throw new Error('Je bestelling kon niet worden verstuurd.');
    // The form only delivers; an old open page may still offer pickup.
    if (body.fulfilment === 'afhalen') throw new Error('Afhalen kan niet via dit formulier, we bezorgen alleen. Ververs de pagina en vul je bezorgadres in.');
    const info = businessInfo_();
    const input = businessInput_(body, info);
    const problem = validateBusiness_(input, info);
    if (problem) throw new Error(problem);
    let totals = businessTotals_(input, info);
    // Zone 3 met kilometerprijs: de rijafstand vanaf de bakkerij. Lukt dat niet, dan blijft de schatting van het formulier staan.
    let kmFrom = '';
    if (totals.deliveryLater) {
      const driven = businessDrivingKm_(input.street, input.postalCode, input.city);
      kmFrom = driven ? 'rijafstand' : input.distanceKm ? 'schatting van het formulier' : 'afstand onbekend';
      if (driven) input.distanceKm = driven;
      totals = businessTotals_(input, info);
    }

    const saved = withLock_(function () {
      const id = nextBusinessId_();
      writeBusinessRow_(businessRow_(id, input, totals, info, kmFrom, { status: 'nieuw' }));
      bump_();
      return id;
    });
    // A new contribution shows in the Partypot right away.
    if (totals.donation) CacheService.getScriptCache().remove('partypot');

    // Mail after saving: a mail problem never loses the request.
    let warning = '';
    try {
      sendBusinessMails_(saved, input, totals, info);
    } catch (err) {
      warning = 'Je bestelling is opgeslagen, maar de kopie per mail lukte niet.';
    }
    return { id: saved, warning: warning };
  },
  setBusinessStatus: function (body) {
    const status = String(body.status || '');
    if (['nieuw', 'bevestigd', 'afgewezen'].indexOf(status) === -1) throw new Error('Onbekende status.');
    const reason = String(body.reason || '').trim();
    if (status === 'afgewezen' && !reason) throw new Error('Schrijf kort waarom je de aanvraag afwijst.');
    const done = withLock_(function () {
      const row = findRow_('business', body.id);
      row.set({
        status: status, reden: status === 'afgewezen' ? reason : '',
        behandeld_door: status === 'nieuw' ? '' : String(body.name || ''), behandeld_op: status === 'nieuw' ? '' : now_()
      });
      // Confirming (or taking back) changes who is on the wall of fame. The wall never blocks a confirmation.
      let toSearch = [];
      try {
        toSearch = syncWall_().toSearch;
      } catch (err) {
        console.error('Wall of fame niet bijgewerkt: ' + err);
      }
      return { version: bump_().version, toSearch: toSearch };
    });
    // After the lock: n8n may take a while, and a failing webhook never blocks a confirmation.
    askWallLogos_(done.toSearch);
    return { version: done.version };
  },
  // Beheer enters a business order themselves (agreed by phone or mail): the same fields and prices as the form,
  // straight to bevestigd so it is in Bestellingen. No mails, and no lead time, closing date, minimum or tens.
  createBusinessOrder: function (body, role) {
    const by = requireName_(body.name);
    const info = businessInfo_();
    const input = businessInput_(body, info);
    // Alleen beheer kan de bezorgkosten uitzetten; het formulier voor klanten kent dit niet.
    input.noDeliveryFee = input.fulfilment === 'bezorgen' && body.noDeliveryFee === true;
    const problem = validateBusinessBeheer_(input);
    if (problem) throw new Error(problem);
    let totals = businessTotals_(input, info);
    let kmFrom = '';
    if (totals.deliveryLater) {
      const driven = businessDrivingKm_(input.street, input.postalCode, input.city);
      kmFrom = driven ? 'rijafstand' : input.distanceKm ? 'schatting' : 'afstand onbekend';
      if (driven) input.distanceKm = driven;
      totals = businessTotals_(input, info);
    }
    const done = withLock_(function () {
      const id = nextBusinessId_();
      writeBusinessRow_(businessRow_(id, input, totals, info, kmFrom, { status: 'bevestigd', by: by }));
      logChanges_([{ soort: 'bestelling', order_id: id, veld: 'created', oud: '', nieuw: 'Zakelijk: ' + input.company + ' (' + totals.oliebollen + ')', door: by, rol: role }]);
      let toSearch = [];
      try {
        toSearch = syncWall_().toSearch;
      } catch (err) {
        console.error('Wall of fame niet bijgewerkt: ' + err);
      }
      bump_();
      return { id: id, toSearch: toSearch };
    });
    if (totals.donation) CacheService.getScriptCache().remove('partypot');
    askWallLogos_(done.toSearch);
    return { id: done.id };
  }
});

/** Same rules as validateBusinessBeheer in business.ts: what beheer must fill in when entering an order themselves. */
function validateBusinessBeheer_(i) {
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const total = i.withRaisins + i.withoutRaisins;
  if (!i.company) return 'Vul de naam van de onderneming in.';
  if (total === 0 && i.donation === 0) return 'Vul in hoeveel oliebollen, of een bijdrage aan de Partypot.';
  if (!(i.donation >= 0 && i.donation <= 100000)) return 'Vul voor de Partypot een bedrag in hele euro\'s in.';
  if (total > 0) {
    if (i.pakket === 'feest' && !(i.guests > 0)) return 'Vul in hoeveel gasten je verwacht.';
    if (!i.street || !i.city || !/^\d{4}\s?[A-Z]{2}$/.test(i.postalCode)) return 'Vul het bezorgadres helemaal in, met een postcode zoals 1431 AB.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(i.date)) return 'Kies een dag.';
  }
  if (i.email && !email.test(i.email)) return 'Vul een geldig e-mailadres in.';
  if (i.invoiceEmail && !email.test(i.invoiceEmail)) return 'Vul een geldig e-mailadres voor de factuur in.';
  return '';
}

/**
 * De stand van de Partypot: bijdragen uit het zakelijke formulier (niet afgewezen) plus de Doneer-producten uit Shopify.
 * Instellingen: partypot_doel (euro's), partypot_shopify_vanaf (YYYY-MM-DD, standaard 1 september van het seizoen),
 * partypot_shopify_product (begin van de productnaam, standaard "Doneer"). Een kwartier in de cache.
 */
function partypot_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('partypot');
  if (hit) return JSON.parse(hit);
  const settings = {};
  readTab_('settings').forEach(function (r) { settings[String(r.sleutel).trim()] = r.waarde; });
  const form = readBusiness_().filter(function (b) { return b.status !== 'afgewezen'; })
    .reduce(function (sum, b) { return sum + (b.totals.donation || 0); }, 0);
  let shopify = 0;
  try {
    shopify = shopifyDonations_(String(settings.partypot_shopify_vanaf || (CONFIG.SEASON_YEAR + '-09-01')).slice(0, 10), String(settings.partypot_shopify_product || 'Doneer'));
  } catch (err) {
    // Shopify niet bereikbaar of nog niet ingesteld: dan telt alleen het formulier, de pagina werkt gewoon.
    console.error('Partypot: Shopify niet gelezen: ' + err);
  }
  const goal = settings.partypot_doel === undefined || settings.partypot_doel === '' ? CONFIG.BUSINESS.partypotGoal : num_(settings.partypot_doel);
  const result = { raised: Math.round((form + shopify) * 100) / 100, goal: goal };
  cache.put('partypot', JSON.stringify(result), 900);
  return result;
}

/** Som van de betaalde Doneer-regels in Shopify sinds `from`, via de Admin GraphQL API. 0 zonder SHOPIFY_TOKEN. */
function shopifyDonations_(from, prefix) {
  const shop = prop_('SHOPIFY_SHOP');
  const token = prop_('SHOPIFY_TOKEN');
  if (!shop || !token) return 0;
  const url = 'https://' + String(shop).replace(/^https?:\/\//, '').replace(/\/.*$/, '') + '/admin/api/2025-01/graphql.json';
  const query = 'query($after: String, $q: String) { orders(first: 100, after: $after, query: $q) { pageInfo { hasNextPage endCursor } ' +
    'nodes { lineItems(first: 30) { nodes { name discountedTotalSet { shopMoney { amount } } } } } } }';
  const start = prefix.toLowerCase();
  let after = null;
  let total = 0;
  for (let page = 0; page < 50; page++) {
    const res = UrlFetchApp.fetch(url, {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { 'X-Shopify-Access-Token': token },
      payload: JSON.stringify({ query: query, variables: { after: after, q: 'created_at:>=' + from + ' financial_status:paid' } })
    });
    if (res.getResponseCode() !== 200) throw new Error('Shopify gaf ' + res.getResponseCode());
    const body = JSON.parse(res.getContentText());
    if (body.errors) throw new Error(JSON.stringify(body.errors).slice(0, 200));
    const orders = body.data.orders;
    orders.nodes.forEach(function (o) {
      o.lineItems.nodes.forEach(function (l) {
        if (String(l.name).toLowerCase().indexOf(start) === 0) total += Number(l.discountedTotalSet.shopMoney.amount) || 0;
      });
    });
    if (!orders.pageInfo.hasNextPage) break;
    after = orders.pageInfo.endCursor;
  }
  return total;
}

/** Prijzen en dagen: CONFIG.BUSINESS, met wat er in Instellingen en Zakelijke dagen staat eroverheen. */
function businessInfo_() {
  const b = CONFIG.BUSINESS;
  const settings = {};
  readTab_('settings').forEach(function (r) { settings[String(r.sleutel).trim()] = r.waarde; });
  const number = function (key, fallback) {
    const v = settings[key];
    return v === undefined || v === '' ? fallback : num_(v);
  };
  // "Haarlem, Zaandam, Leiden" → ['Haarlem', 'Zaandam', 'Leiden']; leeg = de lijst uit CONFIG.
  const places = function (key, fallback) {
    const list = String(settings[key] || '').split(/[,;\n]+/).map(function (p) { return p.trim(); }).filter(String);
    return list.length ? list : fallback;
  };
  const days = readTab_('businessDays').filter(function (r) {
    return r.datum && String(r.open || 'ja').trim().toLowerCase() !== 'nee';
  });
  const iso = function (r) { return isoDate_(r.datum) || dutchDate_(r.datum, CONFIG.SEASON_YEAR); };
  // Afhalen kan niet meer: rijen met soort "afhalen" tellen niet mee.
  const delivery = days.filter(function (r) { return String(r.soort).trim().toLowerCase() !== 'afhalen'; }).map(iso).filter(String).sort();
  return {
    price: b.price,
    vatRate: number('zakelijk_btw', b.vatPercent) / 100,
    minimum: number('zakelijk_minimum', b.minimum),
    maximum: number('zakelijk_maximum', b.maximum),
    // De oude sleutels (zakelijk_bezorgen_regio en _buiten) tellen nog mee als de nieuwe er niet staan.
    fees: {
      zone1: number('zakelijk_bezorgen_zone1', number('zakelijk_bezorgen_regio', b.fees.zone1)),
      zone2: number('zakelijk_bezorgen_zone2', b.fees.zone2),
      zone3: number('zakelijk_bezorgen_zone3_vast', number('zakelijk_bezorgen_buiten', b.fees.zone3))
    },
    zones: { zone1: places('zakelijk_zone1_plaatsen', b.zones.zone1), zone2: places('zakelijk_zone2_plaatsen', b.zones.zone2) },
    perKm: number('zakelijk_bezorgen_per_km', b.perKm),
    fixedDeliveryFrom: number('zakelijk_bezorgen_vast_vanaf', b.fixedDeliveryFrom),
    surcharges: { regulier: 0, voor10: number('zakelijk_toeslag_voor_10', b.surcharges.voor10), voor9: number('zakelijk_toeslag_voor_10', b.surcharges.voor10) },
    leadWorkdays: number('zakelijk_werkdagen_vooraf', b.leadWorkdays),
    closeAt: settings.zakelijk_sluiting ? closeAt_(settings.zakelijk_sluiting) : b.closeAt,
    holidays: b.holidays,
    // An emptied tab means: no days yet, use the defaults.
    deliveryDays: days.length ? delivery : b.deliveryDays,
    packages: b.packages.map(function (p) { return { key: p[0], name: p[1], oliebollen: number('zakelijk_pakket_' + p[0], p[2]) }; }),
    party: {
      key: 'feest', name: b.party.name, oliebollen: number('zakelijk_feest_minimum', b.party.minimum),
      fee: number('zakelijk_feest_prijs', b.party.fee), feeLarge: number('zakelijk_feest_prijs_groot', b.party.feeLarge),
      largeFrom: number('zakelijk_feest_gasten_groot', b.party.largeFrom), credit: number('zakelijk_feest_korting', b.party.credit),
      vatRate: number('zakelijk_feest_btw', b.party.vatPercent) / 100
    },
    adoptions: b.adoptions.map(function (a) { return { key: a[0], name: a[1], oliebollen: a[2], ouderen: a[3] }; }),
    email: String(settings.zakelijk_email || b.email),
    phone: String(settings.zakelijk_telefoon || b.phone)
  };
}

/** "2026-12-28 12:00", a date cell or "28-12-2026 12:00" → "2026-12-28T12:00". */
function closeAt_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, tz_(), "yyyy-MM-dd'T'HH:mm");
  const raw = String(v).trim();
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})/);
  if (iso) return iso[1] + '-' + iso[2] + '-' + iso[3] + 'T' + ('0' + iso[4]).slice(-2) + ':' + iso[5];
  const nl = raw.match(/^(\d{1,2})-(\d{1,2})-(\d{4})\s+(\d{1,2}):(\d{2})/);
  if (nl) return nl[3] + '-' + ('0' + nl[2]).slice(-2) + '-' + ('0' + nl[1]).slice(-2) + 'T' + ('0' + nl[4]).slice(-2) + ':' + nl[5];
  return CONFIG.BUSINESS.closeAt;
}

/** "2026-12-07" ± days. */
function shiftDay_(iso, days) {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Monday to Friday, except the holidays. Same as isWorkday in business.ts. */
function isWorkday_(iso, info) {
  const day = new Date(iso + 'T12:00:00Z').getUTCDay();
  return day >= 1 && day <= 5 && info.holidays.indexOf(iso) === -1;
}

/**
 * Can this delivery day still be ordered? Until midnight of the day leadWorkdays working days before it, and
 * never after closeAt. Same as dayOpen in business.ts. The script's time zone is Amsterdam.
 */
function businessDayOpen_(date, info, now) {
  const at = now || new Date();
  if (at.getTime() >= businessTime_(info.closeAt).getTime()) return false;
  let day = date;
  for (let n = 0; n < info.leadWorkdays;) {
    day = shiftDay_(day, -1);
    if (isWorkday_(day, info)) n++;
  }
  return at.getTime() < businessTime_(shiftDay_(day, 1) + 'T00:00').getTime();
}

/** "2026-12-28T12:00" in Amsterdam time as a Date. */
function businessTime_(local) {
  const m = String(local).match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return new Date(local);
  // Amsterdam is UTC+1 in winter; Utilities knows the real offset for that day.
  const guess = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]));
  const offset = Utilities.formatDate(guess, tz_(), 'Z');
  const sign = offset.charAt(0) === '-' ? -1 : 1;
  const minutes = sign * (Number(offset.slice(1, 3)) * 60 + Number(offset.slice(3, 5)));
  return new Date(guess.getTime() - minutes * 60000);
}

function defaultBusinessDays_() {
  const b = CONFIG.BUSINESS;
  return b.deliveryDays.map(function (d) { return [d, 'bezorgen', '9:00–15:00', 'ja']; });
}

function businessInput_(body, info) {
  const text = function (v, max) { return String(v === undefined || v === null ? '' : v).trim().slice(0, max || 200); };
  const count = function (v) { const n = Math.round(Number(v)); return isFinite(n) && n > 0 ? n : 0; };
  const withRaisins = count(body.withRaisins);
  const withoutRaisins = count(body.withoutRaisins);
  const donation = count(body.donation);
  // Afhalen kan niet: we bezorgen altijd. Alleen een donatie (geen oliebollen) heeft niets te bezorgen.
  const only = withRaisins + withoutRaisins === 0 && donation > 0;
  const fulfilment = only ? 'donatie' : 'bezorgen';
  const input = {
    withRaisins: withRaisins, withoutRaisins: withoutRaisins, donation: donation,
    flyers: false, fulfilment: fulfilment,
    // Vóór 9:00 bieden we niet meer aan: een oude pagina die het nog stuurt, krijgt de standaardtijd.
    moment: body.moment === 'voor10' ? 'voor10' : 'regulier',
    date: only ? '' : text(body.date, 10), pickupAgreed: false,
    street: only ? '' : text(body.street), postalCode: only ? '' : text(body.postalCode, 10).toUpperCase(), city: only ? '' : text(body.city),
    company: text(body.company), contact: text(body.contact), phone: text(body.phone, 30), email: text(body.email),
    invoiceEmail: text(body.invoiceEmail), invoiceAddress: text(body.invoiceAddress, 400), reference: text(body.reference),
    remark: text(body.remark, 1000),
    source: BUSINESS_SOURCES[body.source] ? body.source : '', via: text(body.via, 100),
    occasion: !only && BUSINESS_OCCASIONS[body.occasion] ? body.occasion : ''
  };
  input.ambassador = input.source === 'ambassadeur' ? text(body.ambassador, 100) : '';
  // Feestpartner kiest de klant zelf; dan telt ook het aantal gasten (voor de feestprijs). Het is altijd een evenement.
  input.pakket = !only && body.pakket === 'feest' ? 'feest' : '';
  input.guests = input.pakket === 'feest' ? count(body.guests) : 0;
  if (input.pakket === 'feest') input.occasion = 'event';
  // Delivery costs follow from the town; what the browser chose does not count.
  input.area = fulfilment === 'bezorgen' ? areaFor_(input.city, info.zones) : '';
  // The form's own estimate of the distance (zone 3); only kept when the driving distance cannot be calculated.
  input.distanceKm = input.area === 'zone3' ? Math.min(500, count(body.distanceKm)) : 0;
  // The package follows from the number (businessPackage_); what it does not allow is left out.
  const pkg = only ? null : businessPackage_(input, info);
  const rank = pkg ? businessRank_(pkg) : 0;
  input.pakket = pkg ? pkg.key : '';
  input.wallOfFame = rank >= 1 && !!body.wallOfFame;
  input.certificate = rank >= 1 && !!body.certificate;
  input.certificateName = input.certificate ? text(body.certificateName) || input.company : '';
  input.linkedin = rank >= 2 && !!body.linkedin;
  input.remindNextYear = !only && !!body.remindNextYear;
  input.multiYear = !only && !!body.multiYear;
  return input;
}

/** Other spellings of the same town, already normalised. Same list as PLACE_ALIASES in business.ts. */
const BUSINESS_PLACE_ALIASES = {
  's gravenhage': 'den haag',
  'alphen a d rijn': 'alphen aan den rijn',
  'alphen ad rijn': 'alphen aan den rijn',
  'ouderkerk a d amstel': 'ouderkerk aan de amstel'
};

/** "'s-Gravenhage" → "den haag", "Amsterdam-Duivendrecht" → "amsterdam duivendrecht". Same as normalizePlace in business.ts. */
function normalizePlace_(city) {
  const c = String(city || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’`.]/g, '')
    .replace(/[-/]+/g, ' ').replace(/\s+/g, ' ').trim();
  return BUSINESS_PLACE_ALIASES[c] || c;
}

/**
 * Delivery zone from the town: in the list of zone 1 or zone 2 (info.zones) it is that zone, any other town is zone 3.
 * A district that starts with the town's name ("Amsterdam Zuidoost") counts; "Haarlemmermeer" is not Haarlem.
 * '' when the town is not filled in yet. Same rules as areaFor in business.ts.
 */
function areaFor_(city, zones) {
  const c = normalizePlace_(city);
  if (!c) return '';
  const inZone = function (list) {
    return (list || []).map(normalizePlace_).some(function (p) { return p && (c === p || c.indexOf(p + ' ') === 0); });
  };
  return inZone(zones.zone1) ? 'zone1' : inZone(zones.zone2) ? 'zone2' : 'zone3';
}

/**
 * Driving distance in whole kilometres, one way, from the bakery (CONFIG.START_ADDRESS) to this address. Uses the Maps
 * service built into Apps Script, the same one the routes use: no API key needed. 0 when Google finds no route.
 */
function businessDrivingKm_(street, postalCode, city) {
  try {
    const result = Maps.newDirectionFinder()
      .setOrigin(CONFIG.START_ADDRESS)
      .setDestination(street + ', ' + postalCode + ' ' + city + ', Nederland')
      .setMode(Maps.DirectionFinder.Mode.DRIVING)
      .setRegion('nl')
      .getDirections();
    const leg = result.routes && result.routes[0] && result.routes[0].legs && result.routes[0].legs[0];
    return leg ? Math.round(leg.distance.value / 1000) : 0;
  } catch (err) {
    console.error('Rijafstand niet berekend: ' + err);
    return 0;
  }
}

/** Same rules as validateBusiness in src/features/business/business.ts; returns the first problem. */
function validateBusiness_(i, info) {
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const total = i.withRaisins + i.withoutRaisins;
  if (Date.now() >= businessTime_(info.closeAt).getTime()) return 'Zakelijk bestellen is gesloten voor dit seizoen.';
  if (total === 0 && i.donation === 0) return 'Kies een pakket, stel zelf je aantal samen, of doe iets in de Partypot.';
  if (i.withRaisins % 10 || i.withoutRaisins % 10) return 'Kies de aantallen in tientallen.';
  if (!(i.donation >= 0 && i.donation <= 100000 && i.donation === Math.round(i.donation))) return 'Vul voor de Partypot een bedrag in hele euro\'s in.';
  // Alleen een donatie: geen minimum, geen adres en geen dag.
  if (total > 0) {
    if (total < info.minimum) return 'Bestel samen minimaal ' + info.minimum + ' oliebollen.';
    if (total > info.maximum) return 'Bestel samen hooguit ' + numberNl_(info.maximum) + ' oliebollen. Meer? Mail naar ' + info.email + '.';
    if (i.pakket === 'feest' && total < info.party.oliebollen) return 'Feestpartner is vanaf ' + info.party.oliebollen + ' oliebollen.';
    if (i.pakket === 'feest' && !(i.guests > 0)) return 'Vul in hoeveel gasten je verwacht.';
    if (!i.street || !i.city || !/^\d{4}\s?[A-Z]{2}$/.test(i.postalCode)) return 'Vul het bezorgadres helemaal in.';
    if (info.deliveryDays.indexOf(i.date) === -1) return 'Op deze dag komen we niet langs. Kies een andere dag.';
    if (!businessDayOpen_(i.date, info)) return 'Deze dag is te snel: bestel minimaal ' + info.leadWorkdays + ' werkdagen van tevoren.';
  }
  if (!i.company) return 'Vul de naam van je onderneming in.';
  if (!i.contact) return 'Vul de naam van de contactpersoon in.';
  if (i.phone.replace(/\D/g, '').length < 10) return 'Vul een geldig telefoonnummer in.';
  if (!email.test(i.email)) return 'Vul een geldig e-mailadres in.';
  if (!email.test(i.invoiceEmail)) return 'Vul een geldig e-mailadres voor de factuur in.';
  return '';
}

/** Same sums as businessTotals in src/features/business/business.ts. */
function businessTotals_(i, info) {
  const cents = function (n) { return Math.round(n * 100) / 100; };
  const oliebollen = i.withRaisins + i.withoutRaisins;
  const bollen = cents(oliebollen * info.price);
  const bezorgen = i.fulfilment === 'bezorgen' && oliebollen > 0;
  // Bezorgkosten uit (beheer): geen tarief en geen kilometers. De toeslag voor vóór 10:00 blijft.
  const free = !!i.noDeliveryFee;
  // Elke zone heeft een vast tarief. In zone 3 komt daar onder fixedDeliveryFrom de kilometerprijs bovenop: die is op
  // aanvraag en zit nog niet in het bedrag; de schatting staat er los bij.
  const deliveryLater = bezorgen && !free && i.area === 'zone3' && oliebollen < info.fixedDeliveryFrom;
  const delivery = bezorgen && !free && i.area ? info.fees[i.area] : 0;
  const km = deliveryLater && i.distanceKm > 0 ? Math.round(i.distanceKm) : 0;
  const surcharge = bezorgen ? info.surcharges[i.moment] || 0 : 0;
  // Feestpartner: de feestprijs bovenop de oliebollen, met een eigen btw-tarief.
  const party = i.pakket === 'feest' && oliebollen > 0 ? businessPartyFee_(i.guests, oliebollen, info) : 0;
  const subtotal = cents(bollen + delivery + surcharge + party);
  const vat = cents((bollen + delivery + surcharge) * info.vatRate + party * info.party.vatRate);
  const total = cents(subtotal + vat);
  // De Partypot: hele euro's, geen btw.
  const donation = cents(Math.max(0, i.donation));
  return { oliebollen: oliebollen, bollen: bollen, delivery: delivery, deliveryLater: deliveryLater, surcharge: surcharge, party: party, subtotal: subtotal, vat: vat, total: total,
    donation: donation, invoice: cents(total + donation), ouderen: businessOuderen_(oliebollen, info),
    deliveryKm: km, deliveryEstimate: cents(km * info.perKm) };
}

/** 1 oudere per 10 oliebollen; Bandpartner telt zijn gasten (60 of 100). De Partypot telt niet mee. Same as ouderenFor. */
function businessOuderen_(oliebollen, info) {
  const adopt = (info.adoptions || []).filter(function (a) { return a.oliebollen === oliebollen; })[0];
  return adopt ? adopt.ouderen : Math.floor(oliebollen / 10);
}

/** Feestprijs excl. btw vóór de korting: vanaf largeFrom gasten de hogere. Same as partyBaseFee in business.ts. */
function businessPartyBase_(guests, info) {
  return guests >= info.party.largeFrom ? info.party.feeLarge : info.party.fee;
}

/** Korting op het feest: € 1 per oliebol (het goede-doelendeel), tot de feestprijs op € 0 staat. Same as partyCredit. */
function businessPartyCredit_(guests, oliebollen, info) {
  return Math.min(businessPartyBase_(guests, info), Math.max(0, oliebollen) * info.party.credit);
}

/** Feestprijs excl. btw na de korting. Same as partyFee in business.ts. */
function businessPartyFee_(guests, oliebollen, info) {
  return businessPartyBase_(guests, info) - businessPartyCredit_(guests, oliebollen, info);
}

/** What a package allows: Schuifelpartner 1, Danspartner 2, Polonaisepartner 3, Feestpartner (and an old music afternoon) 4. Same as packageRank. */
function businessRank_(pkg) {
  if (pkg.ouderen || pkg.key === 'feest') return 4;
  return ({ brons: 1, zilver: 2, goud: 3 })[pkg.key] || 0;
}

/**
 * The package for this number: the biggest one it reaches (more stays that package, less falls back). Below Brons
 * "Zelf samengesteld" (key "zelf"). Same as tierFor / packageLabel in src/features/business/business.ts.
 */
function businessPackage_(i, info) {
  const total = i.withRaisins + i.withoutRaisins;
  if (i.pakket === 'feest' && total > 0) return info.party;
  // Precies 2.500 of 3.100: een muziekmiddag.
  const adopt = (info.adoptions || []).filter(function (a) { return a.oliebollen === total; })[0];
  if (adopt) return adopt;
  const reached = info.packages.filter(function (p) { return total >= p.oliebollen; });
  return reached.length ? reached[reached.length - 1] : { key: 'zelf', name: 'Zelf samengesteld', oliebollen: 0 };
}

/** What each package adds, from the ladder in the bouwplan. Same as packageCopy[…].perks in business.ts. */
const BUSINESS_PERKS = {
  brons: ['Impactcertificaat met jullie aantal ouderen', 'Jullie naam op de wall of fame', 'Kaartje met het verhaal bij de oliebollen'],
  zilver: ['LinkedIn-badge met een kant-en-klare post', 'Jullie logo op de wall of fame', 'Oma Coby\'s Oliebal (limited edition) voor in de kerstboom'],
  goud: ['Uitnodiging voor een muziekmiddag', 'Foto of kort filmpje van de middag die jullie mede mogelijk hebben gemaakt', 'Ereplek op de wall of fame', 'Bezorging door heel Nederland'],
  feest: ['Een live band op jullie eigen locatie', 'Wij regelen het feest, jullie de gasten'],
  middag60: ['Jullie naam op de middag', 'Jullie kiezen zelf de plek: een zorgcentrum of buurthuis', 'Collega\'s mogen komen (aantal in overleg)', 'Een foto of filmpje van de middag'],
  middag100: ['Jullie naam op de middag', 'Jullie kiezen zelf de plek: een zorgcentrum of buurthuis', 'Collega\'s mogen komen (aantal in overleg)', 'Een foto of filmpje van de middag']
};

/** What comes with this package, short: "Alles van <the package below>" and its own perks. Same as the confirmation page. */
function businessPerks_(pkg, info) {
  if (pkg.key === 'zelf' || pkg.key === 'donatie') return [];
  if (pkg.ouderen) return BUSINESS_PERKS[pkg.key] || [];
  const ladder = info.packages.concat([info.party]);
  const at = ladder.map(function (p) { return p.key; }).indexOf(pkg.key);
  return (at > 0 ? ['Alles van ' + ladder[at - 1].name] : []).concat(BUSINESS_PERKS[pkg.key] || []);
}

/** "Z26-0001", "Z26-0002", … per seizoen. Call inside withLock_. */
/** One row of Zakelijke aanvragen: from the form (status nieuw) or entered by beheer (bevestigd, with who did it). */
function businessRow_(id, input, totals, info, kmFrom, extra) {
  const only = input.fulfilment === 'donatie';
  const yes = function (v) { return v ? 'Ja' : 'Nee'; };
  return {
    ordernummer: id, ingediend_op: now_(), status: extra.status, behandeld_door: extra.by || '', behandeld_op: extra.by ? now_() : '',
    onderneming: input.company, contactpersoon: input.contact,
    telefoon: input.phone, email: input.email, factuur_email: input.invoiceEmail, factuuradres: input.invoiceAddress,
    referentie: input.reference, met_krenten: input.withRaisins, zonder_krenten: input.withoutRaisins,
    // Flyers vragen we niet meer: er gaat altijd een kaartje met het verhaal mee.
    // De Partypot is in euro's (donatie_bedrag); donatie_oliebollen staat alleen nog in oude rijen.
    donatie_oliebollen: '', flyers: '',
    afhalen_bezorgen: only ? BUSINESS_DONATION_ONLY : 'Bezorgen', leverdatum: input.date,
    bezorgmoment: only ? '' : BUSINESS_MOMENTS[input.moment], bezorgomgeving: only ? '' : BUSINESS_AREAS[input.area],
    adres: input.street, postcode: input.postalCode, plaats: input.city, afhalen_afgestemd: '',
    opmerking: input.remark, oliebollen: totals.oliebollen, bedrag_excl_btw: totals.subtotal, btw: totals.vat,
    bedrag_incl_btw: totals.total, donatie_bedrag: totals.donation, factuurbedrag: totals.invoice, ouderen: totals.ouderen,
    pakket: only ? '' : businessPackage_(input, info).name,
    gasten: input.guests || '', feest_bedrag: totals.party || '',
    wall_of_fame: yes(input.wallOfFame), certificaat: yes(input.certificate), naam_certificaat: input.certificateName,
    linkedin_badge: yes(input.linkedin), herkomst: BUSINESS_SOURCES[input.source] || '', ambassadeur: input.ambassador, via_link: input.via,
    aanleiding: BUSINESS_OCCASIONS[input.occasion] || '',
    herinneren_volgend_jaar: yes(input.remindNextYear), vaste_partner: yes(input.multiYear),
    bezorgen_nacalculatie: totals.deliveryLater ? 'Ja, per km (' + kmFrom + ')' : '',
    bezorg_km: totals.deliveryKm || '', kilometerprijs_schatting: totals.deliveryEstimate || '',
    bezorgkosten_uit: input.noDeliveryFee ? 'Ja' : ''
  };
}

function nextBusinessId_() {
  const prefix = 'Z' + String(CONFIG.SEASON_YEAR).slice(2) + '-';
  let max = 0;
  readTab_('business').forEach(function (r) {
    const id = String(r.ordernummer);
    if (id.indexOf(prefix) === 0) max = Math.max(max, Number(id.slice(prefix.length)) || 0);
  });
  return prefix + ('000' + (max + 1)).slice(-4);
}

/** Like appendObject_, but phone numbers, postcodes and dates stay text ("0612…" keeps its 0). */
function writeBusinessRow_(obj) {
  const sheet = sheet_('business');
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  const row = sheet.getLastRow() + 1;
  BUSINESS_TEXT_COLUMNS.forEach(function (h) {
    const col = headers.indexOf(h);
    if (col !== -1) sheet.getRange(row, col + 1).setNumberFormat('@');
  });
  sheet.getRange(row, 1, 1, headers.length).setValues([headers.map(function (h) { return obj[h] !== undefined ? obj[h] : ''; })]);
}

function readBusiness_() {
  const key = function (map, label) {
    return Object.keys(map).filter(function (k) { return map[k] === label; })[0] || '';
  };
  let info = null;
  return readTab_('business').filter(function (r) { return r.ordernummer; }).map(function (r) {
    const fulfilment = /donatie/i.test(String(r.afhalen_bezorgen)) ? 'donatie' : /afhal/i.test(String(r.afhalen_bezorgen)) ? 'afhalen' : 'bezorgen';
    const oliebollen = num_(r.met_krenten) + num_(r.zonder_krenten);
    const total = num_(r.bedrag_incl_btw);
    const subtotal = num_(r.bedrag_excl_btw);
    return {
      id: String(r.ordernummer), createdAt: String(r.ingediend_op || ''), status: String(r.status || 'nieuw').toLowerCase(),
      // Older rows have no package: "".
      // Namen sinds de herstructurering van november; rijen van daarvoor met Danspartner of Polonaisepartner schuiven één trede op.
      pakket: ({
        brons: 'brons', zilver: 'zilver', goud: 'goud', feest: 'feest',
        schuifelpartner: 'brons', shufflepartner: 'brons', danspartner: 'zilver', polonaisepartner: 'goud', feestpartner: 'feest',
        'muziekmiddag voor 60 ouderen': 'middag60', 'muziekmiddag voor 100 ouderen': 'middag100', 'zelf samengesteld': 'zelf',
        'bandpartner 60 gasten': 'middag60', 'bandpartner 100 gasten': 'middag100'
      })[String(r.pakket || '').trim().toLowerCase()] || '',
      company: String(r.onderneming || ''), contact: String(r.contactpersoon || ''), phone: String(r.telefoon || ''),
      email: String(r.email || ''), invoiceEmail: String(r.factuur_email || ''), invoiceAddress: String(r.factuuradres || ''),
      reference: String(r.referentie || ''), withRaisins: num_(r.met_krenten), withoutRaisins: num_(r.zonder_krenten),
      // In euro's; oude rijen hadden ook donatie_oliebollen, maar het bedrag stond er altijd bij.
      donation: num_(r.donatie_bedrag), flyers: truthy_(r.flyers), fulfilment: fulfilment,
      date: isoDate_(r.leverdatum), moment: businessMomentKey_(r.bezorgmoment),
      area: key(BUSINESS_AREAS, String(r.bezorgomgeving)) || BUSINESS_AREAS_OLD[String(r.bezorgomgeving).trim()] || '',
      // Rijen van vóór de zones: buiten de regio onder de 500 zat er nog geen vast tarief in het bedrag.
      oldArea: !!BUSINESS_AREAS_OLD[String(r.bezorgomgeving).trim()],
      distanceKm: num_(r.bezorg_km), street: String(r.adres || ''), postalCode: String(r.postcode || ''),
      city: String(r.plaats || ''), pickupAgreed: truthy_(r.afhalen_afgestemd), remark: String(r.opmerking || ''),
      reason: String(r.reden || ''), handledBy: String(r.behandeld_door || ''), handledAt: String(r.behandeld_op || ''),
      wallOfFame: truthy_(r.wall_of_fame), certificate: truthy_(r.certificaat), certificateName: String(r.naam_certificaat || ''),
      linkedin: truthy_(r.linkedin_badge), source: Object.keys(BUSINESS_SOURCES).filter(function (k) { return BUSINESS_SOURCES[k] === String(r.herkomst || ''); })[0] || '',
      ambassador: String(r.ambassadeur || ''), via: String(r.via_link || ''),
      occasion: key(BUSINESS_OCCASIONS, String(r.aanleiding || '')), guests: num_(r.gasten),
      remindNextYear: truthy_(r.herinneren_volgend_jaar), multiYear: truthy_(r.vaste_partner),
      noDeliveryFee: truthy_(r.bezorgkosten_uit),
      totals: {
        oliebollen: oliebollen, bollen: 0, delivery: 0, surcharge: 0, party: num_(r.feest_bedrag), subtotal: subtotal, vat: num_(r.btw), total: total,
        donation: num_(r.donatie_bedrag), invoice: num_(r.factuurbedrag), ouderen: num_(r.ouderen),
        // What the Sheet says wins: beheer may have typed the agreed amount for the kilometres over the estimate.
        deliveryEstimate: num_(r.kilometerprijs_schatting)
      }
    };
  }).map(function (b) {
    // Split the amount again for the details panel, from the prices of now.
    info = info || businessInfo_();
    const t = businessTotals_(b, info);
    b.totals.bollen = t.bollen;
    b.totals.delivery = b.oldArea && t.deliveryLater ? 0 : t.delivery;
    delete b.oldArea;
    b.totals.deliveryLater = t.deliveryLater;
    b.totals.deliveryKm = t.deliveryKm;
    b.totals.deliveryEstimate = t.deliveryLater ? b.totals.deliveryEstimate || t.deliveryEstimate : 0;
    b.totals.surcharge = t.surcharge;
    return b;
  });
}

/**
 * Confirmed requests as order rows (dashboard field names), skipping numbers the order list already has.
 * Every confirmed request also tells its row what goes in the box besides the oliebollen: the package
 * ("Danspartner") and, from Danspartner up, one Oma Coby's Oliebal (the Christmas ornament). A request whose
 * number is already in the order list gets those two on the row that is there (`orders` is changed in place).
 */
function businessOrderRows_(orders) {
  const known = {};
  orders.forEach(function (o) { known[String(o.order_id)] = o; });
  let info = null;
  const out = [];
  // A donation without oliebollen has nothing to pack or deliver.
  readBusiness_().filter(function (b) { return b.status === 'bevestigd' && b.totals.oliebollen > 0; }).forEach(function (b) {
    info = info || businessInfo_();
    const pkg = businessPackage_(b, info);
    // Same rule as businessToOrder in src/features/business/business.ts: rank 2 (Danspartner) and up.
    const inBox = { pakket: pkg.key === 'zelf' ? '' : String(pkg.name || ''), oliebal: businessRank_(pkg) >= 2 ? 'Ja' : '' };
    if (known[b.id]) {
      known[b.id].pakket = inBox.pakket;
      known[b.id].oliebal = inBox.oliebal;
      return;
    }
    const bezorgen = b.fulfilment === 'bezorgen';
    out.push({
      order_id: b.id, leverdatum: b.date, leverancier_naam: '', locatie_naam: b.company, contactpersoon: b.contact,
      telefoon: b.phone, email: b.email, adres: b.street, postcode: b.postalCode, plaats: b.city, geplande_tijd: '', status: 'open',
      oliebollen_met_krenten: b.withRaisins, oliebollen_zonder_krenten: b.withoutRaisins, extra_notities: b.remark,
      type_klant: 'Zakelijk', bedrag: b.totals.total, besteldatum: b.createdAt.slice(0, 10),
      afhalen_bezorgen: bezorgen ? 'Bezorgen' : 'Afhalen', flyers: b.flyers ? 'Ja' : 'Nee',
      bezorgomgeving: bezorgen ? BUSINESS_AREAS[b.area] || '' : '', bezorgmoment: bezorgen ? BUSINESS_MOMENTS[b.moment] : '',
      pakket: inBox.pakket, oliebal: inBox.oliebal, bezorgkosten: b.noDeliveryFee ? 'uit' : 'aan',
      _business: true
    });
  });
  return out;
}

/** Labels for the customer, the same as areaLabel in src/features/business/business.ts. */
const BUSINESS_AREA_LABELS = { zone1: 'zone 1', zone2: 'zone 2', zone3: 'zone 3' };
/**
 * The images in public/mail by name, sent along inside the mail (cid:) so they show without "load images".
 * The dancers (dans-1 … dans-10) are small animated GIFs of the oudjes from the disco hall; dans-9 and dans-10 have a darker skin.
 */
const BUSINESS_MAIL_FILES = {
  logo: 'logo.png', bedankt: 'bedankt.png', oma: 'oma.png', oliebol: 'oliebol.png', discobal: 'discobal.gif', slinger: 'slinger.png',
  'medaille-brons': 'medaille-brons.png', 'medaille-zilver': 'medaille-zilver.png', 'medaille-goud': 'medaille-goud.png',
  'dans-1': 'dans-1.gif', 'dans-2': 'dans-2.gif', 'dans-3': 'dans-3.gif', 'dans-4': 'dans-4.gif', 'dans-5': 'dans-5.gif',
  'dans-6': 'dans-6.gif', 'dans-7': 'dans-7.gif', 'dans-8': 'dans-8.gif', 'dans-9': 'dans-9.gif', 'dans-10': 'dans-10.gif'
};
const BUSINESS_MAIL_IMAGES = Object.keys(BUSINESS_MAIL_FILES);

/** "1.250" */
function numberNl_(n) {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** "€ 1.250,00", like formatEuro on the platform. */
function euroNl_(n) {
  const parts = Math.abs(n).toFixed(2).split('.');
  return (n < 0 ? '- ' : '') + '€ ' + parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + parts[1];
}

function escapeHtml_(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** Everything the confirmation shows, worked out once for the HTML and the plain text. */
function businessMailData_(id, i, t, info) {
  const day = function (iso) {
    const d = new Date(iso + 'T12:00:00');
    return ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'][d.getDay()] + ' ' + d.getDate() + ' ' + DUTCH_MONTHS[d.getMonth()];
  };
  const only = i.fulfilment === 'donatie';
  const moment = BUSINESS_MOMENTS[i.moment].charAt(0).toLowerCase() + BUSINESS_MOMENTS[i.moment].slice(1);
  const pkg = only ? { key: 'donatie', name: 'Donatie', oliebollen: 0 } : businessPackage_(i, info);
  // De Partypot is in euro's en heet altijd "bijdrage aan de Partypot"; hij telt niet mee in ouderen.
  const donated = euroNl_(t.donation) + ' bijdrage aan de Partypot';
  const band = !only && !!pkg.ouderen;
  const costs = [];
  if (!only) {
    if (pkg.key === 'feest') {
      // De feestprijs en de korting apart, zoals op het formulier.
      // Vanaf largeFrom gasten is de feestprijs hoger omdat er een muzikant bij komt: dat staat erbij.
      costs.push(['Feest op locatie, ' + numberNl_(i.guests) + ' gasten' + (i.guests >= info.party.largeFrom ? ' (met extra muzikant)' : ''), euroNl_(businessPartyBase_(i.guests, info)), ''],
        ['Korting: ' + numberNl_(t.oliebollen) + ' oliebollen × ' + euroNl_(info.party.credit), '− ' + euroNl_(businessPartyCredit_(i.guests, t.oliebollen, info)), '']);
    }
    costs.push([numberNl_(t.oliebollen) + ' oliebollen × ' + euroNl_(info.price), euroNl_(t.bollen), '']);
    costs.push(['Poedersuiker', 'gratis', '']);
    costs.push(['Bezorgen, ' + BUSINESS_AREA_LABELS[i.area] + ' (' + i.city + ')', euroNl_(t.delivery), '']);
    // Zone 3: de kilometers komen er nog bij en zitten niet in het bedrag; de schatting staat erbij als de afstand bekend is.
    if (t.deliveryLater) {
      costs.push(['Kilometers zone 3' + (t.deliveryKm ? ' (± ' + numberNl_(t.deliveryKm) + ' km × ' + euroNl_(info.perKm) + ')' : ' (' + euroNl_(info.perKm) + ' per km)'),
        t.deliveryKm ? 'op aanvraag, ± ' + euroNl_(t.deliveryEstimate) : 'op aanvraag', '']);
    }
    if (t.surcharge) costs.push([BUSINESS_MOMENTS[i.moment], euroNl_(t.surcharge), '']);
    costs.push(['Subtotaal excl. btw', euroNl_(t.subtotal), 'muted']);
    if (t.party) {
      // Twee tarieven: over de oliebollen en het bezorgen, en over het feest.
      const partyVat = Math.round(t.party * info.party.vatRate * 100) / 100;
      costs.push(['Btw ' + Math.round(info.vatRate * 100) + '% over oliebollen en bezorgen', euroNl_(t.vat - partyVat), 'muted'],
        ['Btw ' + Math.round(info.party.vatRate * 100) + '% over het feest', euroNl_(partyVat), 'muted']);
    } else {
      costs.push(['Btw ' + Math.round(info.vatRate * 100) + '%', euroNl_(t.vat), 'muted']);
    }
    costs.push(['Totaal incl. btw', euroNl_(t.total), 'total']);
  }
  if (t.donation) costs.push(['Bijdrage aan de Partypot (geen btw)', euroNl_(t.donation), ''], ['Op je factuur', euroNl_(t.invoice), 'total']);
  const when = only ? '' : day(i.date);
  const extras = [];
  if (i.wallOfFame) extras.push(['Wall of fame', 'Ja, met jullie naam' + (businessRank_(pkg) >= 2 ? ' en logo' : '') + ' en het aantal ouderen']);
  if (i.certificate) extras.push(['Impactcertificaat', 'Op naam van ' + i.certificateName]);
  if (i.linkedin) extras.push(['LinkedIn-badge', 'Ja, met een kant-en-klare post']);
  if (i.multiYear) extras.push(['Volgend jaar', 'Jullie willen vaste partner worden voor meerdere jaren: we nemen contact op']);
  else if (i.remindNextYear) extras.push(['Volgend jaar', 'We sturen jullie volgend jaar een herinnering']);
  const party = !only && pkg.key === 'feest';
  if (party) extras.unshift(['Feest', 'Op locatie, met live band, voor ± ' + numberNl_(i.guests) + ' gasten']);
  return {
    id: id, only: only, company: i.company, firstName: i.contact.split(' ')[0], email: i.email, contactEmail: info.email, contactPhone: info.phone,
    ouderen: t.ouderen, oliebollen: t.oliebollen, donation: t.donation, band: band, early: !only && i.moment === 'voor10', pkg: pkg, perks: businessPerks_(pkg, info),
    order: (only ? [] : [
      ['MET krenten', numberNl_(i.withRaisins)],
      ['ZONDER krenten', numberNl_(i.withoutRaisins)]
    ]).concat(t.donation ? [['Partypot', donated]] : []).concat(extras),
    when: only ? '' : when.charAt(0).toUpperCase() + when.slice(1) + ', ' + moment,
    where: only ? '' : i.street + ', ' + i.postalCode + ' ' + i.city,
    whereLines: [i.street, i.postalCode + ' ' + i.city],
    contact: i.contact + ', ' + i.phone,
    contactLines: [i.contact, i.phone],
    costs: costs,
    invoice: i.invoiceEmail + (i.reference ? ' (referentie ' + i.reference + ')' : ''),
    invoiceAddress: i.invoiceAddress,
    remark: i.remark,
    steps: only
      ? [['We kijken je bijdrage aan de Partypot na', 'en bevestigen hem per mail.'], ['De factuur volgt per mail', 'naar ' + i.invoiceEmail + '. Je betaalt achteraf.']]
      : [
          party
            ? ['We kijken of de band kan', 'en laten het binnen 2 werkdagen weten. Daarna stemmen we het feest met je af.']
            : i.moment === 'voor10'
            ? ['We kijken je bestelling na', 'en laten binnen 2 werkdagen weten of vóór 10:00 lukt. Lukt het niet, dan bezorgen we tussen 9:00 en 15:00 en vervalt de toeslag.']
            : t.deliveryLater
            ? ['We kijken je bestelling na', 'en bevestigen hem per mail. Daarin staan ook de kilometers: ' + euroNl_(info.perKm) + ' per km vanaf onze bakkerij in Aalsmeer, bovenop de ' + euroNl_(t.delivery) + ' bezorgkosten. Die kilometers zitten nog niet in het bedrag hierboven.']
            : ['We kijken je bestelling na', 'en bevestigen hem per mail.'],
          ['Op ' + when + ' bakken we vers', 'en komen we ' + moment + ' langs op ' + i.street + '. Met gratis poedersuiker en een kaartje met ons verhaal.'],
          ['De factuur volgt per mail', 'naar ' + i.invoiceEmail + '. Je betaalt achteraf.']
        ]
  };
}

/**
 * The confirmation as HTML: tables and inline styles, so it looks the same in Gmail, Outlook and
 * Apple Mail. Colours from tailwind.config.js; fonts fall back from Arvo/Vollkorn to Rockwell/Georgia.
 * src(name) gives the address of an image from public/mail, or '' to leave it out.
 */
function businessMailHtml_(d, src) {
  const e = escapeHtml_;
  const C = { meel: '#f9f3d9', papier: '#fffdf6', krent: '#261f1f', oliebol: '#5c4238', muted: '#6d5a4f', lijn: '#ebe1bf', gouwe50: '#fbf3cf', gouweInk: '#5b480b' };
  const TEXT = "Arvo,Rockwell,'Roboto Slab',Georgia,serif";
  const HEAD = "Vollkorn,Georgia,'Times New Roman',serif";
  // Numbers: Georgia only has old-style figures, Rockwell has straight ones (as tabular-nums on the platform).
  const NUM = "Vollkorn,Rockwell,'Roboto Slab',Georgia,serif";
  const img = function (name, w, h, alt, style) {
    return src(name) ? '<img src="' + src(name) + '" width="' + w + '" height="' + h + '" alt="' + e(alt) + '" style="display:block;border:0;outline:none;' + (style || '') + '">' : '';
  };
  const label = function (text) {
    return '<p style="margin:0 0 12px;font-family:' + TEXT + ';font-size:11px;line-height:16px;font-weight:bold;letter-spacing:0.12em;text-transform:uppercase;color:' + C.muted + ';">' + text + '</p>';
  };
  const rule = '<tr><td style="padding:32px 0 0;"><div style="height:1px;line-height:1px;font-size:1px;background:' + C.lijn + ';">&nbsp;</div></td></tr>';
  const section = function (title, inner) {
    return rule + '<tr><td style="padding:32px 0 0;">' + label(title) + inner + '</td></tr>';
  };
  const rows = function (list) {
    return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">' + list.map(function (r) {
      return '<tr><td class="oc-label" valign="top" style="padding:5px 16px 5px 0;width:150px;font-family:' + TEXT + ';font-size:15px;line-height:22px;color:' + C.muted + ';">' + r[0] + '</td>' +
        '<td class="oc-value" valign="top" style="padding:5px 0;font-family:' + TEXT + ';font-size:15px;line-height:22px;color:' + C.krent + ';">' + r[1] + '</td></tr>';
    }).join('') + '</table>';
  };
  // A music afternoon gets the gold medal: it is more than Feestpartner.
  const medalKey = d.pkg.ouderen ? 'goud' : d.pkg.key;
  const medal = BUSINESS_MAIL_FILES['medaille-' + medalKey] ? img('medaille-' + medalKey, 18, 22, '', 'display:inline-block;vertical-align:-5px;margin-right:6px;') : '';
  const order = (d.only ? [] : [['Pakket', medal + '<b>' + e(d.pkg.name) + '</b>']]).concat(d.order.map(function (r) { return [r[0], e(r[1])]; }));
  const lines = function (list) { return list.map(e).join('<br>'); };
  const delivery = [['Wanneer', e(d.when)], ['Adres', lines(d.whereLines)], ['Contactpersoon', lines(d.contactLines)]];
  const perks = d.perks.map(function (p) {
    return '<p style="margin:0 0 6px;font-family:' + TEXT + ';font-size:15px;line-height:22px;color:' + C.krent + ';"><span style="color:#4a6129;font-weight:bold;">✓</span>&nbsp; ' + e(p) + '</p>';
  }).join('');

  // The disco hall, as on the platform: one dancing oudje per 10 oliebollen. The fuller the hall, the smaller they get
  // (rows of 6 to 12, never wider than a phone); above 8 rows the rest stands there as a number.
  const room = function (n) {
    const size = n <= 6 ? [6, 44, 80] : n <= 24 ? [8, 33, 60] : n <= 60 ? [10, 26, 47] : [12, 21, 38];
    const cols = size[0];
    const shown = Math.min(n, cols * 8);
    let grid = '';
    for (let r = 0; r * cols < shown; r++) {
      let cells = '';
      for (let c = 0; c < cols && r * cols + c < shown; c++) {
        const k = r * cols + c;
        // Same mix as the hall: every tenth oudje (7, 17, 27, …) has a darker skin.
        const name = k % 10 === 6 ? 'dans-' + (9 + Math.floor(k / 10) % 2) : 'dans-' + ((k * 3 + Math.floor(k / 8)) % 8 + 1);
        cells += '<td valign="bottom" style="padding:0 1px;">' + img(name, size[1], size[2], '', '') + '</td>';
      }
      grid += '<tr><td align="center" style="padding:' + (r ? 2 : 14) + 'px 8px 0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>' + cells + '</tr></table></td></tr>';
    }
    const rest = n - shown;
    return '<tr><td bgcolor="#f6ebc4" style="background:#f6ebc4;border-radius:10px 10px 0 0;padding:0;">' +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">' +
      '<tr><td style="padding:0;line-height:0;">' + img('slinger', 512, 21, '', 'width:100%;height:auto;border-radius:10px 10px 0 0;') + '</td></tr>' +
      '<tr><td align="center" style="padding:0;">' + img('discobal', 42, 60, '', 'margin:-8px auto 0;') + '</td></tr>' +
      '<tr><td align="center" style="padding:8px 0 0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="#3a2f2c" style="background:#3a2f2c;border-radius:4px;padding:6px 12px 5px;">' +
      '<p style="margin:0;font-family:' + TEXT + ';font-size:10px;line-height:12px;letter-spacing:0.18em;text-transform:uppercase;color:#fffdf6;">Dankzij jullie</p>' +
      '<p style="margin:1px 0 0;font-family:' + NUM + ';font-size:16px;line-height:20px;font-weight:bold;letter-spacing:0.12em;text-transform:uppercase;color:#f4e5a6;">' + numberNl_(n) + (n === 1 ? ' oudje' : ' oudjes') + '</p>' +
      '</td></tr></table></td></tr>' +
      grid +
      (rest > 0 ? '<tr><td align="center" style="padding:8px 12px 0;font-family:' + TEXT + ';font-size:13px;line-height:18px;color:' + C.oliebol + ';">en nog ' + numberNl_(rest) + ' oudjes die niet meer op de foto passen</td></tr>' : '') +
      '<tr><td style="padding:6px 0 0;"><div style="height:16px;line-height:16px;font-size:1px;background:#e3cb9c;">&nbsp;</div></td></tr>' +
      '</table></td></tr>';
  };
  const costs = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">' + d.costs.map(function (c) {
    const total = c[2] === 'total';
    const color = c[2] === 'muted' ? C.muted : C.krent;
    return '<tr><td valign="baseline" style="padding:' + (total ? '10px' : '5px') + ' 16px 5px 0;font-family:' + TEXT + ';font-size:15px;line-height:22px;color:' + color + ';' + (total ? 'font-weight:bold;' : '') + '">' + e(c[0]) + '</td>' +
      '<td align="right" valign="baseline" style="padding:' + (total ? '10px' : '5px') + ' 0 5px;white-space:nowrap;font-family:' + (total ? NUM : TEXT) + ';font-size:' + (total ? '22px' : '15px') + ';line-height:' + (total ? '26px' : '22px') + ';color:' + color + ';' + (total ? 'font-weight:bold;' : '') + '">' + e(c[1]) + '</td></tr>';
  }).join('') + '</table>' +
    '<p style="margin:16px 0 0;font-family:' + TEXT + ';font-size:14px;line-height:22px;color:' + C.oliebol + ';">Je betaalt achteraf op factuur. Die gaat naar ' + e(d.invoice) + '.' +
    (d.invoiceAddress ? '<br>Factuuradres: ' + e(d.invoiceAddress).replace(/\n/g, ', ') : '') + '</p>';
  const steps = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">' + d.steps.map(function (s, n) {
    return '<tr><td valign="top" style="padding:0 14px 16px 0;width:28px;"><div style="width:28px;height:28px;border-radius:14px;background:' + C.krent + ';color:' + C.meel + ';font-family:' + NUM + ';font-size:15px;line-height:28px;font-weight:bold;text-align:center;">' + (n + 1) + '</div></td>' +
      '<td valign="top" style="padding:3px 0 16px;font-family:' + TEXT + ';font-size:15px;line-height:22px;color:' + C.oliebol + ';"><b style="color:' + C.krent + ';">' + e(s[0]) + '</b> ' + e(s[1]) + '</td></tr>';
  }).join('') + '</table>';
  const ouderen = numberNl_(d.ouderen);
  const headline = businessHeadline_(d);
  const preheader = d.only
    ? 'Bijdrage aan de Partypot ' + d.id + ' namens ' + d.company + ': ' + euroNl_(d.donation) + '.'
    : 'Bestelling ' + d.id + ' voor ' + d.company + ': ' + numberNl_(d.oliebollen) + ' oliebollen. ' + d.when + '.';

  return '<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>' + e(headline) + '</title>' +
    '<style>body{margin:0;padding:0;}img{-ms-interpolation-mode:bicubic;}a{color:' + C.krent + ';}' +
    '@media (max-width:620px){.oc-card{padding:28px 20px !important;}.oc-h1{font-size:26px !important;line-height:32px !important;}.oc-big{font-size:40px !important;}.oc-outer{padding:20px 12px !important;}.oc-label{display:block !important;width:auto !important;padding:8px 0 0 !important;font-size:13px !important;line-height:18px !important;}.oc-value{display:block !important;padding:0 0 6px !important;}}</style></head>' +
    '<body style="margin:0;padding:0;background:' + C.meel + ';">' +
    '<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:' + C.meel + ';">' + e(preheader) + new Array(60).join('&#847;&zwnj;&nbsp;') + '</div>' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="' + C.meel + '" style="background:' + C.meel + ';">' +
    '<tr><td class="oc-outer" align="center" style="padding:32px 16px 40px;">' +
    '<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">' +

    // Logo
    '<tr><td align="center" style="padding:0 0 24px;">' +
    (src('logo') ? img('logo', 200, 64, 'Oma Coby\'s Oliebollenbar', 'margin:0 auto;') : '<p style="margin:0;font-family:' + HEAD + ';font-size:22px;font-weight:bold;color:' + C.oliebol + ';">Oma Coby\'s Oliebollenbar</p>') +
    '</td></tr>' +

    // Card
    '<tr><td class="oc-card" bgcolor="' + C.papier + '" style="background:' + C.papier + ';border-radius:10px;padding:44px 44px 40px;">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">' +

    // Thanks
    '<tr><td style="padding:0 0 20px;">' + img('bedankt', 150, 63, 'Bedankt!', 'margin-left:-6px;') + '</td></tr>' +
    '<tr><td><h1 class="oc-h1" style="margin:0;font-family:' + HEAD + ';font-size:32px;line-height:38px;font-weight:bold;color:' + C.krent + ';">' + e(headline) + '</h1>' +
    '<p style="margin:16px 0 0;font-family:' + TEXT + ';font-size:16px;line-height:26px;color:' + C.oliebol + ';">Dankjewel, ' + e(d.firstName) + '! ' +
    (d.only ? 'Je bijdrage aan de Partypot namens ' : 'Je bestelling voor ') + e(d.company) + ' is binnen. ' +
    'We kijken alles na en bevestigen hem per mail. Hieronder staat alles nog even op een rij.</p></td></tr>' +

    // Impact
    (d.ouderen > 0
      ? '<tr><td style="padding:32px 0 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="' + C.gouwe50 + '" style="background:' + C.gouwe50 + ';border-radius:10px;">' +
        (src('dans-1') ? room(d.ouderen) : '') +
        '<tr><td style="padding:24px 28px 26px;">' +
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>' +
        '<td valign="middle" class="oc-big" style="padding:0 14px 0 0;font-family:' + NUM + ';font-size:48px;line-height:48px;font-weight:bold;color:' + C.krent + ';">' + ouderen + '</td>' +
        '<td valign="middle" style="font-family:' + TEXT + ';font-size:16px;line-height:21px;font-weight:bold;color:' + C.krent + ';">' + (d.band ? 'gasten op jullie<br>eigen muziekmiddag' : 'ouderen een middag<br>op de dansvloer') + '</td></tr></table>' +
        '<p style="margin:16px 0 0;font-family:' + TEXT + ';font-size:15px;line-height:24px;color:' + C.gouweInk + ';">' + e(businessImpactText_(d)) + '</p>' +
        '</td></tr></table></td></tr>'
      : '') +

    // Number
    '<tr><td style="padding:32px 0 0;">' + label('Bestelnummer') +
    '<p style="margin:-4px 0 0;font-family:' + NUM + ';font-size:30px;line-height:34px;font-weight:bold;letter-spacing:0.01em;color:' + C.krent + ';">' + e(d.id) + '</p>' +
    '<p style="margin:6px 0 0;font-family:' + TEXT + ';font-size:13px;line-height:20px;color:' + C.muted + ';">Noem dit nummer als je ons mailt.</p></td></tr>' +

    section('Je bestelling', rows(order)) +
    (d.perks.length ? section('Je krijgt erbij met ' + e(d.pkg.name), perks) : '') +
    (d.only ? '' : section('Oma komt langs', rows(delivery))) +
    section('Kosten', costs) +
    (d.remark
      ? section('Je opmerking', '<p style="margin:0;padding:2px 0 2px 14px;border-left:3px solid ' + C.lijn + ';font-family:' + TEXT + ';font-size:15px;line-height:24px;font-style:italic;color:' + C.oliebol + ';">' + e(d.remark).replace(/\n/g, '<br>') + '</p>')
      : '') +
    section('Wat gebeurt er nu?', steps) +

    // Questions
    rule +
    '<tr><td style="padding:32px 0 0;"><p style="margin:0 0 18px;font-family:' + TEXT + ';font-size:15px;line-height:24px;color:' + C.oliebol + ';">' +
    '<b style="color:' + C.krent + ';">Iets aanpassen of een vraag?</b> Beantwoord deze mail, mail naar ' +
    '<a href="mailto:' + e(d.contactEmail) + '" style="color:' + C.krent + ';font-weight:bold;">' + e(d.contactEmail) + '</a> of bel ' +
    '<a href="tel:' + e(d.contactPhone.replace(/\s/g, '')) + '" style="color:' + C.krent + ';font-weight:bold;white-space:nowrap;">' + e(d.contactPhone) + '</a>, en noem je bestelnummer.</p>' +
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="' + C.krent + '" style="border-radius:6px;">' +
    '<a href="mailto:' + e(d.contactEmail) + '?subject=' + encodeURIComponent('Bestelling ' + d.id) + '" style="display:inline-block;padding:13px 22px;font-family:' + TEXT + ';font-size:15px;line-height:20px;font-weight:bold;color:' + C.meel + ';text-decoration:none;border-radius:6px;">Mail ons over ' + e(d.id) + '</a>' +
    '</td></tr></table></td></tr>' +

    // Sign-off
    rule +
    '<tr><td style="padding:28px 0 0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>' +
    (src('oma') ? '<td valign="middle" style="padding:0 16px 0 0;">' + img('oma', 56, 56, 'Oma Coby', 'border-radius:28px;') + '</td>' : '') +
    '<td valign="middle" style="font-family:' + TEXT + ';font-size:15px;line-height:22px;color:' + C.oliebol + ';">Warme groet,<br><b style="color:' + C.krent + ';">Oma Coby (100) en het hele team</b></td>' +
    '</tr></table></td></tr>' +

    '</table></td></tr>' +

    // Footer
    '<tr><td align="center" style="padding:28px 12px 0;">' + img('oliebol', 24, 24, '', 'margin:0 auto 12px;') +
    '<p style="margin:0;font-family:' + TEXT + ';font-size:12px;line-height:19px;color:' + C.muted + ';">Oma Coby\'s Oliebollenbar is een initiatief van Stichting Uit Mijn Bol · Waalstraat 69-2, 1079 DP Amsterdam · KvK 95662391 · btw NL867229093B01<br>' +
    '<a href="mailto:' + e(d.contactEmail) + '" style="color:' + C.muted + ';">' + e(d.contactEmail) + '</a> · ' +
    '<a href="tel:' + e(d.contactPhone.replace(/\s/g, '')) + '" style="color:' + C.muted + ';white-space:nowrap;">' + e(d.contactPhone) + '</a> · ' +
    '<a href="https://www.omacobysoliebollenbar.nl" style="color:' + C.muted + ';">omacobysoliebollenbar.nl</a></p>' +
    '<p style="margin:10px 0 0;font-family:' + TEXT + ';font-size:12px;line-height:19px;color:' + C.muted + ';">Je krijgt deze mail omdat je zakelijk bij ons bestelde.</p>' +
    '</td></tr>' +

    '</table></td></tr></table></body></html>';
}

/** Kop van de bevestiging. Telregel: ouderen = oliebollen ÷ 10, Bandpartner zijn gasten; de Partypot telt niet mee. */
function businessHeadline_(d) {
  if (d.band) return 'Jullie eigen middag voor ' + numberNl_(d.ouderen) + ' gasten';
  if (d.ouderen > 0) return 'Jullie laten ' + numberNl_(d.ouderen) + (d.ouderen === 1 ? ' oudere' : ' ouderen') + ' rock\'n\'rollen';
  return d.only ? 'Je bijdrage aan de Partypot is binnen' : 'Je bestelling is binnen';
}

/** Het impactverhaal in de mail: feestelijk, zonder "de helft", bedragen of percentages. */
function businessImpactText_(d) {
  const base = d.band
    ? 'Jullie realiseren een eigen muziekmiddag met livemuziek, dansen en herinneringen, op naam van jullie bedrijf. Jullie kiezen samen met ons de plek.'
    : 'Met 10 oliebollen laat je één oudere rock\'n\'rollen. De opbrengst gaat naar speciaal georganiseerde muziekmiddagen voor ouderen, zoals Gouwe Ouwe: livemuziek, dansen en herinneringen.';
  return base + (d.donation && !d.only ? ' En met jullie bijdrage aan de Partypot geven jullie nog een extra zetje.' : '');
}

/** The same confirmation as plain text, for mail programs without HTML. */
function businessMailText_(d) {
  const lines = [
    'Dankjewel, ' + d.firstName + '!',
    '',
    (d.only ? 'Je bijdrage aan de Partypot namens ' : 'Je bestelling voor ') + d.company + ' is binnen. We kijken alles na en bevestigen hem per mail.',
    d.ouderen > 0 ? businessHeadline_(d) + '. ' + businessImpactText_(d) : '',
    '',
    'Bestelnummer: ' + d.id,
    '',
    d.only ? 'JE BIJDRAGE AAN DE PARTYPOT' : 'JE BESTELLING',
    d.only ? '' : 'Pakket: ' + d.pkg.name
  ].concat(d.order.map(function (r) { return r[0] + ': ' + r[1]; })).concat([
    '',
    d.perks.length ? 'JE KRIJGT ERBIJ MET ' + d.pkg.name.toUpperCase() + '\n' + d.perks.map(function (p) { return '- ' + p; }).join('\n') + '\n' : ''
  ]).concat(d.only ? [] : [
    'OMA KOMT LANGS',
    d.when,
    d.where,
    'Contactpersoon: ' + d.contact,
    ''
  ]).concat([
    'KOSTEN'
  ]).concat(d.costs.map(function (c) { return c[0] + ': ' + c[1]; })).concat([
    'Je betaalt achteraf op factuur. Die gaat naar ' + d.invoice + '.',
    d.invoiceAddress ? 'Factuuradres: ' + d.invoiceAddress.replace(/\n/g, ', ') : '',
    d.remark ? '\nJe opmerking: ' + d.remark : '',
    '',
    'WAT GEBEURT ER NU?'
  ]).concat(d.steps.map(function (s, n) { return (n + 1) + '. ' + s[0] + ' ' + s[1]; })).concat([
    '',
    'Iets aanpassen of een vraag? Beantwoord deze mail, mail naar ' + d.contactEmail + ' of bel ' + d.contactPhone + ', en noem je bestelnummer.',
    '',
    'Warme groet,',
    'Oma Coby (100) en het hele team',
    '',
    'Oma Coby\'s Oliebollenbar is een initiatief van Stichting Uit Mijn Bol, Waalstraat 69-2, 1079 DP Amsterdam. KvK 95662391, btw NL867229093B01.'
  ]);
  // No empty line twice in a row.
  return lines.filter(function (l, n, all) { return l !== '' || all[n - 1] !== ''; }).join('\n');
}

/** The images from public/mail as blobs by name; whatever can't be fetched is left out. */
function businessMailImages_() {
  const base = String(CONFIG.BUSINESS.mailImages || '');
  if (!base) return {};
  const images = {};
  try {
    const responses = UrlFetchApp.fetchAll(BUSINESS_MAIL_IMAGES.map(function (name) { return { url: base + BUSINESS_MAIL_FILES[name], muteHttpExceptions: true }; }));
    responses.forEach(function (r, n) {
      const name = BUSINESS_MAIL_IMAGES[n];
      if (r.getResponseCode() === 200) images[name] = r.getBlob().setName(BUSINESS_MAIL_FILES[name]);
    });
  } catch (err) {
    // No images: the mail still works, with text in place of the logo.
  }
  return images;
}

/** Shift times as the form shows them ("7:00–9:30"); anything else is left out of the mail. */
function volunteerTime_(value) {
  const t = String(value || '').trim();
  return /^\d{1,2}:\d{2}\s*[–-]\s*\d{1,2}:\d{2}$/.test(t) ? t : '';
}

const VOLUNTEER_ROLE_NAMES = { inpakken: 'Inpakken', fietskoerier: 'Fietskoerier', autokoerier: 'Autokoerier', oliebollenbar: 'Oliebollenbar' };

/** "Inpakken\n- Maandag 7 december, 7:00–9:30\n…" for each task they want. */
/**
 * The confirmation goes to an address typed into a public form, so it only repeats what looks like our own options:
 * "Maandag 7 december", "Maandag 7 december: ochtend" or "Woensdag 9 december (Olieborrel, Het Amstelhuis)".
 * No links, no @, no other free text: then nobody can use the form to send their own text to someone else.
 */
const VOLUNTEER_DAY_PATTERN = /^(Maandag|Dinsdag|Woensdag|Donderdag|Vrijdag|Zaterdag|Zondag) \d{1,2} (januari|februari|maart|april|mei|juni|juli|augustus|september|oktober|november|december)(: (ochtend|middag|avond|vroeg))?( \([A-Za-zÀ-ÿ0-9 ,&'’.-]{1,60}\))?$/;

function volunteerKnownDay_(day) {
  const text = String(day || '').trim();
  return VOLUNTEER_DAY_PATTERN.test(text) ? text : '';
}

/** Only the letters of the first name, for the greeting and the subject. */
function volunteerFirstName_(name) {
  return String(name || '').trim().split(/\s+/)[0].replace(/[^A-Za-zÀ-ÿ'’-]/g, '').slice(0, 30) || 'vrijwilliger';
}

/** `safe`: for the confirmation to the volunteer, only days that look like ours. The notice to planning gets everything. */
function volunteerChoicesText_(roles, times, safe) {
  return VOLUNTEER_ROLES.filter(function (role) { return roles[role] && roles[role].wants; }).map(function (role) {
    const roleTimes = Array.isArray(times[role]) ? times[role] : [];
    const days = [];
    (roles[role].days || []).slice(0, 60).forEach(function (day, n) {
      const text = safe ? volunteerKnownDay_(day) : String(day).slice(0, 120);
      if (!text) return;
      const time = volunteerTime_(roleTimes[n]);
      days.push('- ' + text + (time ? ', ' + time : ''));
    });
    return VOLUNTEER_ROLE_NAMES[role] + '\n' + (days.length ? days.join('\n') : '- Nog geen dag gekozen');
  }).join('\n\n');
}

/** Checks a signup from the form and turns it into the values of one row (without timestamp and code). */
function volunteerValues_(body) {
  const name = String(body.name || '').trim();
  const phone = String(body.phone || '').trim();
  const email = String(body.email || '').trim();
  if (!name) throw new Error('Vul je naam in.');
  // Naam, telefoon en e-mail zijn alle drie verplicht: rooster en herinneringen gaan via WhatsApp, de mail is de reserve.
  if (!phone) throw new Error('Vul je telefoonnummer in.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new Error('Vul een geldig e-mailadres in.');
  if (!body.consent) throw new Error('Geef toestemming voor het bewaren van je gegevens.');
  const roles = body.roles || {};
  const wantsSomething = VOLUNTEER_ROLES.some(function (r) { return roles[r] && roles[r].wants; });
  if (!wantsSomething) throw new Error('Kies minstens één taak waarmee je wilt helpen.');

  const values = { name: name, address: String(body.address || '').trim(), city: String(body.city || '').trim(), phone: phone, email: email, remark: String(body.remark || '').slice(0, 1000) };
  VOLUNTEER_ROLES.forEach(function (role) {
    const r = roles[role] || {};
    values[role] = r.wants ? 'Ja' : 'Nee';
    values[role + 'Days'] = r.wants ? (r.days || []).map(String).join(', ') : '';
  });
  values.cargoBike = roles.fietskoerier && roles.fietskoerier.wants ? (body.cargoBike ? 'Ja' : 'Nee') : '';
  const planning = body.planning || null;
  if (planning) {
    values.mode = PLANNING_TEXT.mode[planning.mode] || '';
    values.flexible = planning.flexible ? 'Ja' : 'Nee';
    const max = Math.round(Number(planning.maxShifts));
    values.maxShifts = max > 0 ? max + (max === 1 ? ' dag' : ' dagen') : '';
    values.driving = PLANNING_TEXT.driving[planning.driving] || '';
    values.reminder = PLANNING_TEXT.reminder[planning.reminder] || '';
  }
  return values;
}

/**
 * Writes `values` into the volunteer tab: a new row (at = 0) or over row `at`, keeping what `values` does not
 * mention (the first signup time, columns of the old form). Call inside withLock_.
 */
function writeVolunteerRow_(values, at) {
  const sheet = volunteerSheet_();
  let headers = sheet.getRange(1, 1, 1, Math.max(1, sheet.getLastColumn())).getValues()[0];
  let index = volunteerIndex_(headers);
  // The 2025 form has no address, planning or code columns: add those at the end when needed.
  Object.keys(EXTRA_VOLUNTEER_HEADERS).forEach(function (field) {
    if (!values[field] || index[field] !== undefined) return;
    sheet.getRange(1, headers.length + 1).setValue(EXTRA_VOLUNTEER_HEADERS[field]);
    headers = headers.concat([EXTRA_VOLUNTEER_HEADERS[field]]);
    index = volunteerIndex_(headers);
  });
  const row = at ? sheet.getRange(at, 1, 1, headers.length).getValues()[0] : headers.map(function () { return ''; });
  Object.keys(index).forEach(function (field) {
    if (values[field] !== undefined) row[index[field]] = values[field];
  });
  if (!at) {
    at = sheet.getLastRow() + 1;
    if (at > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 1);
  }
  // Eén losse dag ("Woensdag 9 december") ziet Sheets als datum en slaat hij dan als datum op. Daarom
  // krijgen de dagen-cellen eerst de opmaak "tekst" en schrijven we de rij daarna pas weg.
  VOLUNTEER_ROLES.forEach(function (role) {
    const column = index[role + 'Days'];
    if (column !== undefined) sheet.getRange(at, column + 1).setNumberFormat('@');
  });
  // Ook het telefoonnummer als tekst: anders maakt Sheets er een getal van en valt de 0 van "06" weg.
  if (index.phone !== undefined) sheet.getRange(at, index.phone + 1).setNumberFormat('@');
  // Zo geschreven toont Sheets van de tijdstempel alleen de datum; met deze opmaak staat de tijd er weer bij.
  ['timestamp', 'changedAt'].forEach(function (field) {
    if (index[field] !== undefined && values[field]) sheet.getRange(at, index[field] + 1).setNumberFormat('dd-MM-yyyy HH:mm:ss');
  });
  sheet.getRange(at, 1, 1, row.length).setValues([row]);
}

/** The row with this wijzigcode: { at, row, index }. A code is 32 hex characters; anything else never matches. */
function findVolunteerByToken_(token) {
  const code = String(token || '').trim().toLowerCase();
  const notFound = 'Deze link werkt niet (meer). Meld je opnieuw aan, of mail ' + CONFIG.VOLUNTEERS_NOTIFY + '.';
  if (!/^[a-f0-9]{32}$/.test(code)) throw new Error(notFound);
  const values = volunteerSheet_().getDataRange().getValues();
  const index = volunteerIndex_(values[0] || []);
  if (index.token === undefined) throw new Error(notFound);
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][index.token]).trim().toLowerCase() === code) return { at: i + 1, row: values[i], index: index };
  }
  throw new Error(notFound);
}

/**
 * Sends `mail` (MailApp's fields) from `from` when that address is a "Send mail as" alias of this account;
 * otherwise from the account itself, as MailApp does. Returns the address it was sent from ('' = the account).
 */
function sendMailFrom_(mail, from) {
  from = String(from || '').trim().toLowerCase();
  let aliases = [];
  if (from) {
    try {
      aliases = GmailApp.getAliases().map(function (a) { return String(a).toLowerCase(); });
    } catch (err) {
      console.error('Gmail-aliassen niet op te vragen: ' + err);
    }
  }
  if (from && aliases.indexOf(from) !== -1) {
    const options = { from: from, name: mail.name };
    // Sent from the reply address itself, a separate reply address is not needed.
    if (mail.replyTo && String(mail.replyTo).toLowerCase() !== from) options.replyTo = mail.replyTo;
    if (mail.htmlBody) options.htmlBody = mail.htmlBody;
    GmailApp.sendEmail(mail.to, mail.subject, mail.body, options);
    return from;
  }
  if (from) console.warn(from + ' staat niet als "Verzenden als" in Gmail; de mail gaat vanaf het account zelf.');
  MailApp.sendEmail(mail);
  return '';
}

/**
 * Confirmation to the volunteer (their answer goes to planning@) and a notice to planning@.
 * Each in its own try, so one failing never stops the other. Returns whether the confirmation went out.
 */
/**
 * `extra.token`: the wijzigcode, for the link in the confirmation. `extra.before`: the signup as it was (a change
 * through that link), so both mails say it is a change and planning sees what it was.
 */
function sendVolunteerMails_(values, roles, times, extra) {
  extra = extra || {};
  const settings = {};
  try {
    readTab_('settings').forEach(function (r) { settings[String(r.sleutel).trim()] = r.waarde; });
  } catch (err) {
    // No settings tab: CONFIG is used.
  }
  const planning = String(settings.vrijwilligers_melding_naar || CONFIG.VOLUNTEERS_NOTIFY).trim();
  const sender = String(settings.vrijwilligers_afzender || CONFIG.VOLUNTEERS_FROM).trim();
  const first = volunteerFirstName_(values.name);
  const changed = !!extra.before;
  // The link is built here, from the settings: never from what the form sent.
  const base = String(settings.vrijwilligers_link || CONFIG.VOLUNTEERS_SIGNUP_URL).trim();
  const link = extra.token && /^[a-f0-9]{32}$/.test(extra.token) && /^https:\/\//.test(base) ? base + (base.indexOf('?') === -1 ? '?' : '&') + 'wijzig=' + extra.token : '';
  const choices = volunteerChoicesText_(roles, times, false);
  const details = [
    values.flexible ? 'Mag ook ergens anders ingedeeld worden: ' + values.flexible : '',
    values.maxShifts ? 'Maximaal: ' + values.maxShifts : '',
    values.driving ? 'Rijbewijs: ' + values.driving : '',
    'Telefoon: ' + values.phone,
    values.city ? 'Woonplaats: ' + values.city : '',
    values.address ? 'Adres: ' + values.address : ''
  ].filter(String).join('\n');
  // The confirmation repeats only what cannot carry someone else's text: our days, and phone and city if they look normal.
  const safeChoices = volunteerChoicesText_(roles, times, true);
  const safeDetails = [
    values.flexible ? 'Mag ook ergens anders ingedeeld worden: ' + values.flexible : '',
    values.maxShifts ? 'Maximaal: ' + values.maxShifts : '',
    values.driving ? 'Rijbewijs: ' + values.driving : '',
    /^[+\d][\d\s()-]{5,19}$/.test(values.phone) ? 'Telefoon: ' + values.phone : '',
    /^[A-Za-zÀ-ÿ' -]{2,40}$/.test(values.city) ? 'Woonplaats: ' + values.city : ''
  ].filter(String).join('\n');

  let mailed = false;
  // At most 3 confirmations per address per hour, so the public form cannot be used to flood someone's inbox.
  const cache = CacheService.getScriptCache();
  const key = 'vrijwilliger-mail-' + values.email.toLowerCase();
  const sent = Number(cache.get(key) || 0);
  if (sent < 3) {
    try {
      const mail = {
        to: values.email,
        name: CONFIG.MAIL_SENDER_NAME,
        subject: changed ? 'Je wijziging is binnen, ' + first + '!' : 'Je staat erop, ' + first + '! Je aanmelding als vrijwilliger',
        body: [
          'Hoi ' + first + ',',
          '',
          changed ? 'Je wijziging is binnen. Zo staat het nu:' : 'Dankjewel dat je wilt helpen! Je aanmelding is binnen en je zit nu officieel in mijn team. Dit heb je opgegeven:',
          '',
          safeChoices,
          '',
          safeDetails,
          '',
          'Wat nu? Zodra ik weet hoeveel bestellingen er zijn, maak ik het rooster. Via WhatsApp hoor je dan waar en wanneer ik je verwacht.',
          '',
          link
            ? 'Iets veranderd, of kun je toch een keer niet? Pas het zelf aan via je eigen link:\n' + link + '\nDie link is alleen voor jou, dus stuur hem niet door. Liever even contact? Antwoord dan op deze mail.'
            : 'Iets veranderd, of kun je toch een keer niet? Antwoord gewoon op deze mail, dan passen we het aan.',
          '',
          'Warme groet,',
          'Oma Coby en het hele team',
          '',
          '--',
          'Oma Coby\'s Oliebollenbar is een initiatief van Stichting Uit Mijn Bol, Waalstraat 69-2, 1079 DP Amsterdam.'
        ].join('\n')
      };
      if (planning) mail.replyTo = planning;
      sendMailFrom_(mail, sender);
      cache.put(key, String(sent + 1), 3600);
      mailed = true;
    } catch (err) {
      console.error('Bevestiging vrijwilliger ' + values.email + ' niet verstuurd: ' + err);
    }
  }
  if (planning) {
    try {
      const tasks = VOLUNTEER_ROLES.filter(function (role) { return roles[role] && roles[role].wants; })
        .map(function (role) { return VOLUNTEER_ROLE_NAMES[role].toLowerCase(); });
      sendMailFrom_({
        to: planning,
        replyTo: values.email,
        name: CONFIG.MAIL_SENDER_NAME,
        subject: (changed ? 'Gewijzigd: ' : 'Nieuwe vrijwilliger: ') + values.name + ' (' + tasks.join(', ') + ')',
        body: [
          changed
            ? values.name + ' heeft de aanmelding zelf gewijzigd. De regel in het tabblad ' + CONFIG.VOLUNTEERS_SHEET + ' is bijgewerkt; er is geen nieuwe regel bij gekomen.'
            : 'Er is een nieuwe aanmelding. Je vindt hem in het tabblad ' + CONFIG.VOLUNTEERS_SHEET + ' en op de pagina Vrijwilligers in het platform.',
          '',
          'Naam: ' + values.name,
          'E-mail: ' + values.email,
          details,
          values.mode ? 'Hoe aangemeld: ' + values.mode : '',
          '',
          changed ? 'Nu:\n' + choices : choices,
          changed ? '\nWas:\n' + volunteerChoicesText_(extra.before.roles || {}, {}, false) : '',
          values.remark ? '\nOpmerking:\n' + values.remark : '',
          '',
          mailed ? 'De vrijwilliger heeft een bevestiging per mail gekregen. Antwoord je op deze mail, dan gaat je antwoord naar de vrijwilliger.'
            : 'Let op: de bevestiging naar de vrijwilliger is niet verstuurd. Neem zelf even contact op.'
        ].join('\n').replace(/\n{3,}/g, '\n\n')
      }, sender);
    } catch (err) {
      console.error('Melding vrijwilliger ' + values.email + ' niet verstuurd: ' + err);
    }
  }
  return mailed;
}

function sendBusinessMails_(id, i, t, info) {
  const d = businessMailData_(id, i, t, info);
  const images = businessMailImages_();
  const text = businessMailText_(d);
  MailApp.sendEmail({
    to: i.email, replyTo: info.email, name: CONFIG.MAIL_SENDER_NAME,
    subject: (d.band ? 'Gelukt: jullie eigen middag voor ' + numberNl_(d.ouderen) + ' gasten' : d.ouderen > 0 ? 'Gelukt: jullie laten ' + numberNl_(d.ouderen) + (d.ouderen === 1 ? ' oudere' : ' ouderen') + ' rock\'n\'rollen' : d.only ? 'Je bijdrage aan de Partypot is binnen' : 'Je bestelling is binnen') + ' (' + (d.only ? 'Partypot ' : 'bestelling ') + id + ')',
    body: text,
    htmlBody: businessMailHtml_(d, function (name) { return images[name] ? 'cid:' + name : ''; }),
    inlineImages: images
  });
  // Internal notice for the team; its own try, so a problem here never reads as a failed copy for the customer.
  try {
    const settings = {};
    readTab_('settings').forEach(function (r) { settings[String(r.sleutel).trim()] = r.waarde; });
    const notify = String(settings.zakelijk_melding_naar || CONFIG.BUSINESS.notify).trim();
    if (notify) {
      MailApp.sendEmail({
        to: notify, replyTo: i.email, name: CONFIG.MAIL_SENDER_NAME,
        subject: d.only
          ? 'Nieuwe bijdrage aan de Partypot ' + id + ': ' + i.company + ', ' + euroNl_(t.donation)
          : 'Nieuwe zakelijke bestelling ' + id + ': ' + i.company + ', ' + d.pkg.name + ', ' + numberNl_(t.oliebollen) + ' oliebollen op ' + d.when.split(',')[0].toLowerCase(),
        body: 'Nakijken en bevestigen op de pagina Zakelijk in het platform.\n\nOnderneming: ' + i.company + '\nE-mail: ' + i.email + '\n' +
          text.slice(text.indexOf('Bestelnummer'))
      });
    }
  } catch (err) {
    console.error('Melding zakelijke bestelling ' + id + ' niet verstuurd: ' + err);
  }
}


// ---------------------------------------------------------------------------
// Bestellingen bewerken + wijzigingslog
//
// Beheer past een bestelling aan op de pagina Bestellingen. Het script schrijft de nieuwe waarden
// in de bron (Totaal_lijst bestellingen, of Zakelijke aanvragen voor een bevestigde zakelijke
// aanvraag), zodat alles wat daarvan afhangt (totalen, inpaklijst, tussenstand, routes) vanzelf
// meeloopt. Elke wijziging komt in het tabblad Wijzigingslog: bestelling, veld, oud, nieuw, wie, wanneer.
// logChanges_ is algemeen: ook andere functies (opmerkingen, inpakken) schrijven erin.

/** Velden die beheer mag aanpassen: naam op het platform → kolom in Totaal_lijst / Zakelijke aanvragen. */
const ORDER_EDIT_FIELDS = {
  withRaisins: { sheet: 'oliebollen_met_krenten', business: 'met_krenten', kind: 'count' },
  withoutRaisins: { sheet: 'oliebollen_zonder_krenten', business: 'zonder_krenten', kind: 'count' },
  deliveryDate: { sheet: 'leverdatum', business: 'leverdatum', kind: 'date' },
  fulfilment: { sheet: 'afhalen_bezorgen', business: 'afhalen_bezorgen', kind: 'fulfilment' },
  deliveryMoment: { sheet: 'bezorgmoment', business: 'bezorgmoment', kind: 'text' },
  pickupLocation: { sheet: 'afhaallocatie', business: '', kind: 'text' },
  address: { sheet: 'adres', business: 'adres', kind: 'text' },
  postalCode: { sheet: 'postcode', business: 'postcode', kind: 'text' },
  city: { sheet: 'plaats', business: 'plaats', kind: 'text' },
  amount: { sheet: 'bedrag', business: '', kind: 'money' },
  // Soort bestelling (kolom Type): Zakelijk, Barter, Particulier of Pop-up (extra pop-upvoorraad).
  type: { sheet: 'type_klant', business: '', kind: 'type' },
  locationName: { sheet: 'locatie_naam', business: '', kind: 'text' },
  // Kolom Info (of E-mail); voor de klantbevestiging.
  email: { sheet: 'email', business: 'email', kind: 'email' },
  // Zakelijk: bezorgkosten aan of uit. Gewone bestellingen hebben een getypt bedrag zonder bezorgkosten.
  deliveryFee: { sheet: 'bezorgkosten', business: 'bezorgkosten_uit', kind: 'onoff' }
};

/** The order types in the column Type, as the platform knows them. */
const ORDER_TYPES = ['Zakelijk', 'Barter', 'Particulier', 'Pop-up'];

/** "pop-up voorraad", "Popup", "zakelijk", "" … → one of ORDER_TYPES ('' when empty). Same rules as the platform. */
function orderType_(value) {
  const v = String(value || '').trim().toLowerCase();
  if (!v) return '';
  if (/pop.?up/.test(v)) return 'Pop-up';
  if (/barter/.test(v)) return 'Barter';
  if (/zakelijk|b2b|bedrijf/.test(v)) return 'Zakelijk';
  return 'Particulier';
}

/** Contact details in the log are only shown to beheer. */
const PRIVATE_LOG_FIELDS = ['address', 'postalCode', 'city', 'contactPerson', 'phone', 'email', 'locationName', 'confirmation', 'deliveryContactName', 'deliveryContactPhone'];

/** Adds rows to the Wijzigingslog in one write. entries: {soort, order_id, veld, oud, nieuw, door, rol, toelichting}. */
function logChanges_(entries) {
  if (!entries.length) return;
  const sheet = sheet_('changelog');
  const headers = TABS.changelog[1];
  const at = now_();
  const rows = entries.map(function (e) {
    return headers.map(function (h) {
      if (h === 'tijd') return e.tijd || at;
      const v = e[h];
      return v === undefined || v === null ? '' : String(v);
    });
  });
  // Text, so "0612…" and "2026-12-16" stay exactly as written.
  sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, headers.length).setNumberFormat('@').setValues(rows);
}

/** The value as the platform shows it, to compare with what the person editing saw. */
function editValue_(field, value) {
  const def = ORDER_EDIT_FIELDS[field];
  if (value === null || value === undefined) value = '';
  if (def.kind === 'count' || def.kind === 'money') return value === '' ? '' : String(num_(value));
  if (def.kind === 'date') return value instanceof Date ? isoDate_(value) : String(value).trim();
  if (def.kind === 'fulfilment') return /afhal|ophal|pick/i.test(String(value)) ? 'afhalen' : 'bezorgen';
  if (def.kind === 'type') return orderType_(value);
  if (def.kind === 'onoff') return /^(uit|ja|true)$/i.test(String(value).trim()) ? 'uit' : 'aan';
  // "1431 AB" and "1431ab" are the same postcode.
  if (field === 'postalCode') return String(value).replace(/\s+/g, '').toUpperCase();
  return String(value).trim();
}

function checkEditValue_(field, value) {
  const def = ORDER_EDIT_FIELDS[field];
  const v = String(value === null || value === undefined ? '' : value).trim();
  if (def.kind === 'count') {
    if (!/^\d+$/.test(v)) throw new Error('Aantal moet een heel getal van 0 of meer zijn.');
    return Number(v);
  }
  if (def.kind === 'money') {
    if (v === '') return '';
    const n = num_(v);
    if (!isFinite(n) || n < 0) throw new Error('Bedrag klopt niet.');
    return Math.round(n * 100) / 100;
  }
  if (def.kind === 'date') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error('Kies een leverdatum.');
    return v;
  }
  if (def.kind === 'fulfilment') {
    if (v !== 'bezorgen' && v !== 'afhalen') throw new Error('Kies bezorgen of afhalen.');
    return v;
  }
  if (def.kind === 'email') {
    if (v && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) throw new Error('Dit e-mailadres klopt niet.');
    return v;
  }
  if (def.kind === 'onoff') {
    if (v !== 'aan' && v !== 'uit') throw new Error('Kies of de bezorgkosten aan of uit staan.');
    return v;
  }
  if (def.kind === 'type') {
    if (ORDER_TYPES.indexOf(v) === -1) throw new Error('Kies een soort: ' + ORDER_TYPES.join(', ') + '.');
    return v;
  }
  return v;
}

function weekdayLabel_(iso) {
  const d = new Date(iso + 'T12:00:00');
  return ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'][d.getDay()] + ' ' + d.getDate() + ' ' + DUTCH_MONTHS[d.getMonth()];
}

Object.assign(HANDLERS, {
  /**
   * body.orderId, body.changes: [{ field, from, to }]. "from" is what the person saw; when the order
   * changed in the meantime the edit is refused, so nobody overwrites someone else's change unseen.
   */
  updateOrder: function (body, role) {
    const name = requireName_(body.name);
    const changes = (body.changes || []).filter(function (c) { return c && ORDER_EDIT_FIELDS[c.field]; });
    if (changes.length === 0) throw new Error('Er is niets gewijzigd.');
    return withLock_(function () {
      const order = findOrder_(body.orderId);
      if (!order) throw new Error('Bestelling niet gevonden.');
      const business = order._business === true;
      const updates = [];
      changes.forEach(function (c) {
        const def = ORDER_EDIT_FIELDS[c.field];
        const column = business ? def.business : def.sheet;
        if (!column) throw new Error('Dit veld kun je bij deze bestelling niet aanpassen.');
        const current = editValue_(c.field, order[def.sheet]);
        if (current !== editValue_(c.field, c.from)) {
          throw new Error('Deze bestelling is net door iemand anders aangepast. Ververs en probeer het opnieuw.');
        }
        const next = checkEditValue_(c.field, c.to);
        if (editValue_(c.field, next) === current) return;
        updates.push({ field: c.field, column: column, from: current, to: next });
      });
      if (updates.length === 0) throw new Error('Er is niets gewijzigd.');

      const byField = {};
      updates.forEach(function (u) { byField[u.field] = u; });
      const log = updates.map(function (u) {
        return { soort: 'bestelling', order_id: order.order_id, veld: u.field, oud: u.from, nieuw: editValue_(u.field, u.to), door: name, rol: role };
      });

      if (business) {
        const row = findRow_('business', order.order_id);
        const set = {};
        updates.forEach(function (u) {
          set[u.column] = u.field === 'fulfilment' ? (u.to === 'afhalen' ? 'Afhalen' : 'Bezorgen') : u.field === 'deliveryFee' ? (u.to === 'uit' ? 'Ja' : '') : u.to;
        });
        // Het bedrag volgt uit de aantallen, bezorgen of afhalen, het moment en het adres. Verandert daar niets aan
        // (alleen de leverdag, een naam, een e-mailadres), dan blijven bedrag en zone staan zoals ze zijn afgesproken:
        // Z26-0022 uit november ging bij een andere leverdag van zone 1 naar zone 3 (Mark, 16 december).
        const priced = ['withRaisins', 'withoutRaisins', 'fulfilment', 'deliveryMoment', 'address', 'postalCode', 'city', 'deliveryFee']
          .some(function (f) { return !!byField[f]; });
        if (priced) {
          const b = readBusiness_().filter(function (x) { return x.id === order.order_id; })[0];
          const input = {
            withRaisins: byField.withRaisins ? byField.withRaisins.to : b.withRaisins,
            withoutRaisins: byField.withoutRaisins ? byField.withoutRaisins.to : b.withoutRaisins,
            fulfilment: byField.fulfilment ? byField.fulfilment.to : b.fulfilment,
            moment: byField.deliveryMoment ? businessMomentKey_(byField.deliveryMoment.to) : b.moment,
            donation: b.donation,
            // Feestpartner: de feestprijs hoort bij het bedrag.
            pakket: b.pakket, guests: b.guests,
            noDeliveryFee: byField.deliveryFee ? byField.deliveryFee.to === 'uit' : b.noDeliveryFee
          };
          // Een andere plaats kan een andere zone zijn. Blijft de plaats gelijk, dan blijft de zone van de aanvraag
          // staan: die kan van vóór de plaatsenlijst zijn, of door beheer met de klant zijn afgesproken.
          const info = businessInfo_();
          const city = byField.city ? byField.city.to : b.city;
          input.area = input.fulfilment !== 'bezorgen' ? '' : (byField.city || !b.area ? areaFor_(city, info.zones) : b.area);
          input.distanceKm = b.distanceKm;
          if (input.area !== b.area) set.bezorgomgeving = input.area ? BUSINESS_AREAS[input.area] : '';
          // Vóór 9:00 bieden we niet aan: alleen de standaardtijd en vóór 10:00 zijn te kiezen.
          if (byField.deliveryMoment && [BUSINESS_MOMENTS.regulier, BUSINESS_MOMENTS.voor10].indexOf(byField.deliveryMoment.to) === -1) {
            throw new Error('Kies een bezorgmoment: ' + BUSINESS_MOMENTS.regulier + ' of ' + BUSINESS_MOMENTS.voor10 + '.');
          }
          let t = businessTotals_(input, info);
          // Zone 3 met kilometerprijs: bij een ander adres (of als de afstand er nog niet stond) de rijafstand opnieuw. Verder
          // blijven de kolommen staan: beheer kan het afgesproken bedrag over de schatting hebben gezet.
          const moved = !!(byField.address || byField.postalCode || byField.city);
          if (!t.deliveryLater) {
            Object.assign(set, { bezorgen_nacalculatie: '', bezorg_km: '', kilometerprijs_schatting: '' });
          } else if (moved || !b.totals.deliveryLater || !b.distanceKm) {
            input.distanceKm = businessDrivingKm_(byField.address ? byField.address.to : b.street, byField.postalCode ? byField.postalCode.to : b.postalCode, city);
            t = businessTotals_(input, info);
            Object.assign(set, {
              bezorgen_nacalculatie: 'Ja, per km (' + (t.deliveryKm ? 'rijafstand' : 'afstand onbekend') + ')',
              bezorg_km: t.deliveryKm || '', kilometerprijs_schatting: t.deliveryEstimate || ''
            });
          }
          Object.assign(set, {
            oliebollen: t.oliebollen, bedrag_excl_btw: t.subtotal, btw: t.vat, bedrag_incl_btw: t.total,
            donatie_bedrag: t.donation, factuurbedrag: t.invoice, ouderen: t.ouderen, feest_bedrag: t.party || ''
          });
          if (t.total !== b.totals.total) {
            log.push({ soort: 'bestelling', order_id: order.order_id, veld: 'amount', oud: String(b.totals.total), nieuw: String(t.total), door: name, rol: role, toelichting: 'opnieuw berekend' });
          }
        }
        row.set(set);
      } else {
        const sheet = ss_().getSheetByName(CONFIG.ORDERS_SHEET);
        const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim().toLowerCase(); });
        const col = function (field) {
          const names = CONFIG.COLUMNS[field] || [];
          for (let i = 0; i < names.length; i++) {
            const at = headers.indexOf(names[i].toLowerCase());
            if (at !== -1) return at + 1;
          }
          return 0;
        };
        const r = order._row;
        // Without own columns for postcode and place, the three live together in Bezorglocatie.
        const joined = !col('postcode') || !col('plaats');
        const addressFields = ['address', 'postalCode', 'city'];
        if (joined && (byField.address || byField.postalCode || byField.city)) {
          const pick = function (field, current) { return byField[field] ? byField[field].to : current; };
          const cell = joinOrderAddress_(pick('address', order.adres), col('postcode') ? '' : pick('postalCode', order.postcode), col('plaats') ? '' : pick('city', order.plaats));
          if (!col('adres')) throw new Error('De kolom voor het adres staat niet in ' + CONFIG.ORDERS_SHEET + '.');
          sheet.getRange(r, col('adres')).setValue(plainText_(cell));
        }
        updates.forEach(function (u) {
          if (joined && addressFields.indexOf(u.field) !== -1 && !(u.field === 'postalCode' && col('postcode')) && !(u.field === 'city' && col('plaats'))) return;
          // Bezorgmoment had no column in Totaal_lijst bestellingen: make it.
          const c = u.field === 'deliveryMoment' && !col(u.column) ? ensureOrdersColumn_(sheet, 'Bezorgmoment') : col(u.column);
          if (!c) throw new Error('De kolom voor "' + u.field + '" staat niet in ' + CONFIG.ORDERS_SHEET + '.');
          let value = u.to;
          if (u.field === 'fulfilment') value = u.to === 'afhalen' ? 'Afhalen' : 'Bezorgen';
          if (u.field === 'deliveryDate') {
            const p = u.to.split('-').map(Number);
            value = new Date(p[0], p[1] - 1, p[2]);
          }
          sheet.getRange(r, c).setValue(plainText_(value));
        });
        // Columns derived from the edited ones, unless they hold a formula.
        const keep = function (c) { return c && !sheet.getRange(r, c).getFormula(); };
        const full = col('datum_volledig');
        if (byField.deliveryDate && keep(full)) sheet.getRange(r, full).setValue(weekdayLabel_(byField.deliveryDate.to));
        const total = col('totaal');
        if ((byField.withRaisins || byField.withoutRaisins) && keep(total)) {
          const met = byField.withRaisins ? byField.withRaisins.to : num_(order.oliebollen_met_krenten);
          const zonder = byField.withoutRaisins ? byField.withoutRaisins.to : num_(order.oliebollen_zonder_krenten);
          sheet.getRange(r, total).setValue(met + zonder);
        }
      }

      // Packed with the old counts: the order has to be packed again.
      if (byField.withRaisins || byField.withoutRaisins) {
        const p = readTab_('packing').filter(function (x) { return x.order_id === order.order_id; })[0];
        if (p && (p.ingepakt_door || truthy_(p.met_klaar) || truthy_(p.zonder_klaar) || truthy_(p.totaal_klaar))) {
          findOrCreate_('packing', order.order_id).set({ met_klaar: false, zonder_klaar: false, totaal_klaar: false, ingepakt_door: '', ingepakt_op: '' });
          log.push({ soort: 'inpakken', order_id: order.order_id, veld: 'packing', oud: p.ingepakt_door ? 'ingepakt door ' + p.ingepakt_door : 'deels afgevinkt', nieuw: 'opnieuw inpakken', door: name, rol: role, toelichting: 'aantallen gewijzigd' });
          logPacking_(order.order_id, 'opnieuw inpakken (aantallen gewijzigd)', name);
        }
      }
      // Another day: the courier of the old day no longer applies (set on the platform, or in the
      // Bezorger column of the Sheet).
      if (byField.deliveryDate) {
        const m = readTab_('meta').filter(function (x) { return x.order_id === order.order_id; })[0];
        const fromSheet = !business ? String(order.leverancier_naam || '').trim() : '';
        const was = (m && String(m.bezorger || '').trim()) || fromSheet;
        if (m && m.bezorger) findOrCreate_('meta', order.order_id).set({ bezorger: '', bijgewerkt_door: name, bijgewerkt_op: now_() });
        if (fromSheet) {
          const sheet = ss_().getSheetByName(CONFIG.ORDERS_SHEET);
          const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim().toLowerCase(); });
          const names = CONFIG.COLUMNS.leverancier_naam;
          for (let i = 0; i < names.length; i++) {
            const at = headers.indexOf(names[i]);
            if (at !== -1) { sheet.getRange(order._row, at + 1).setValue(''); break; }
          }
        }
        if (was) log.push({ soort: 'bestelling', order_id: order.order_id, veld: 'courier', oud: was, nieuw: '', door: name, rol: role, toelichting: 'andere leverdatum' });
      }
      logChanges_(log);
      return bump_();
    });
  }
});


// ---------------------------------------------------------------------------
// Soorten bestellingen: regulier (zakelijk/barter), particulier en extra pop-upvoorraad
//
// De soort staat in de kolom Type van Totaal_lijst bestellingen. Pop-upvoorraad is voorraad die we
// meenemen naar een pop-up zonder vaste koper: hij telt volledig mee voor het bakken, maar in de
// tussenstand en omzet alleen wat er verkocht is (tabblad Pop-up verkoop).

Object.assign(HANDLERS, {
  /** Beheer adds an order or pop-up stock: a new row in Totaal_lijst bestellingen. */
  createOrder: function (body, role) {
    const name = requireName_(body.name);
    const type = String(body.type || '').trim();
    if (ORDER_TYPES.indexOf(type) === -1) throw new Error('Kies een soort: ' + ORDER_TYPES.join(', ') + '.');
    const title = String(body.locationName || '').trim();
    if (!title) throw new Error(type === 'Pop-up' ? 'Geef de pop-up een naam of plek.' : 'Vul de naam van de klant in.');
    const met = checkEditValue_('withRaisins', body.withRaisins);
    const zonder = checkEditValue_('withoutRaisins', body.withoutRaisins);
    if (met + zonder === 0) throw new Error('Vul in hoeveel oliebollen.');
    const date = checkEditValue_('deliveryDate', body.deliveryDate);
    checkEditValue_('email', body.email);
    // Pop-upvoorraad wordt meestal opgehaald; wordt hij naar de pop-up gebracht, dan met adres en contact (Mark, 7 december).
    const fulfilment = checkEditValue_('fulfilment', body.fulfilment || (type === 'Pop-up' ? 'afhalen' : 'bezorgen'));

    const moment = fulfilment === 'bezorgen' ? String(body.deliveryMoment || '').trim() : '';

    return withLock_(function () {
      const sheet = ss_().getSheetByName(CONFIG.ORDERS_SHEET);
      // A moment needs its own column; without it the platform cannot see "vóór 9:00".
      if (moment) ensureOrdersColumn_(sheet, 'Bezorgmoment');
      const values = sheet.getDataRange().getValues();
      const headers = values[0].map(function (h) { return String(h).trim().toLowerCase(); });
      const col = function (field) {
        const names = CONFIG.COLUMNS[field] || [];
        for (let i = 0; i < names.length; i++) {
          const at = headers.indexOf(names[i].toLowerCase());
          if (at !== -1) return at;
        }
        return -1;
      };
      // Pop-ups get POP-001, POP-002…; other orders continue the OB-numbers.
      const prefix = type === 'Pop-up' ? 'POP-' : 'OB-';
      const idCol = col('order_id');
      let max = 0;
      values.slice(1).forEach(function (r) {
        const id = String(idCol === -1 ? '' : r[idCol]);
        if (id.indexOf(prefix) === 0) max = Math.max(max, Number(id.slice(prefix.length)) || 0);
      });
      const id = prefix + ('00' + (max + 1)).slice(-3);
      const p = date.split('-').map(Number);
      const cells = {
        order_id: id,
        type_klant: type,
        afhalen_bezorgen: fulfilment === 'afhalen' ? 'Afhalen' : 'Bezorgen',
        leverdatum: new Date(p[0], p[1] - 1, p[2]),
        datum_volledig: weekdayLabel_(date),
        locatie_naam: title,
        contactpersoon: String(body.contactPerson || '').trim(),
        telefoon: String(body.phone || '').trim(),
        email: String(body.email || '').trim(),
        adres: fulfilment === 'bezorgen' ? String(body.address || '').trim() : '',
        postcode: fulfilment === 'bezorgen' ? String(body.postalCode || '').trim() : '',
        plaats: String(body.city || '').trim(),
        afhaallocatie: fulfilment === 'afhalen' ? String(body.pickupLocation || (type === 'Pop-up' ? title : '')).trim() : '',
        bezorgmoment: moment,
        oliebollen_met_krenten: met,
        oliebollen_zonder_krenten: zonder,
        totaal: met + zonder,
        extra_notities: String(body.note || '').trim()
      };
      // No own columns for postcode and place (Totaal_lijst bestellingen): together in Bezorglocatie, as Mark does by hand.
      if (fulfilment === 'bezorgen' && (col('postcode') === -1 || col('plaats') === -1)) {
        cells.adres = joinOrderAddress_(cells.adres, col('postcode') === -1 ? cells.postcode : '', col('plaats') === -1 ? cells.plaats : '');
      }
      const row = headers.map(function () { return ''; });
      Object.keys(cells).forEach(function (field) {
        const c = col(field);
        if (c !== -1) row[c] = plainText_(cells[field]);
      });
      if (col('order_id') === -1 || col('type_klant') === -1) throw new Error('De kolommen Unique ID en Type moeten in ' + CONFIG.ORDERS_SHEET + ' staan.');
      sheet.appendRow(row);
      logChanges_([{ soort: 'bestelling', order_id: id, veld: 'created', oud: '', nieuw: type + ': ' + title + ' (' + (met + zonder) + ')', door: name, rol: role }]);
      bump_();
      return { id: id };
    });
  },

  /** Sold so far at a pop-up: totals MET and ZONDER, and the money taken (optional). */
  setPopupSales: function (body, role) {
    const name = requireName_(body.name);
    return withLock_(function () {
      const order = findOrder_(body.orderId);
      if (!order) throw new Error('Pop-up niet gevonden.');
      if (orderType_(order.type_klant) !== 'Pop-up') throw new Error('Alleen bij pop-upvoorraad leg je verkochte aantallen vast.');
      const met = checkEditValue_('withRaisins', body.withRaisins);
      const zonder = checkEditValue_('withoutRaisins', body.withoutRaisins);
      if (met > num_(order.oliebollen_met_krenten) || zonder > num_(order.oliebollen_zonder_krenten)) {
        throw new Error('Er is meer verkocht dan er mee ging. Pas eerst de voorraad aan.');
      }
      const amount = checkEditValue_('amount', body.amount);
      const row = findOrCreate_('popupSales', order.order_id);
      const before = row.values;
      const log = [];
      const note = function (field, from, to) {
        if (String(from) !== String(to)) log.push({ soort: 'pop-up', order_id: order.order_id, veld: field, oud: String(from), nieuw: String(to), door: name, rol: role });
      };
      note('soldWithRaisins', before.met_verkocht === '' || before.met_verkocht === undefined ? '' : num_(before.met_verkocht), met);
      note('soldWithoutRaisins', before.zonder_verkocht === '' || before.zonder_verkocht === undefined ? '' : num_(before.zonder_verkocht), zonder);
      note('soldAmount', before.bedrag === '' || before.bedrag === undefined ? '' : num_(before.bedrag), amount);
      row.set({ met_verkocht: met, zonder_verkocht: zonder, bedrag: amount, bijgewerkt_door: name, bijgewerkt_op: now_() });
      logChanges_(log);
      return bump_();
    });
  }
});

// ---------------------------------------------------------------------------
// Inpakken › Opmerkingen: een wijziging of opmerking afvinken als verwerkt.
// item_id komt van het platform: "wijziging|<order>|<tijd>" of "opmerking|<order>|<code van de tekst>".
// Een nieuwe wijziging heeft een nieuwe tijd en dus een nieuw item: die staat weer open.

Object.assign(HANDLERS, {
  setPackNoteDone: function (body) {
    const name = requireName_(body.name);
    const id = String(body.itemId || '').trim();
    if (!/^(wijziging|opmerking)\|/.test(id)) throw new Error('Onbekend item.');
    return withLock_(function () {
      const row = findOrCreate_('packNotes', id);
      row.set(body.done
        ? { order_id: String(body.orderId || ''), verwerkt_door: name, verwerkt_op: now_() }
        : { order_id: String(body.orderId || ''), verwerkt_door: '', verwerkt_op: '' });
      return bump_();
    });
  }
});

// ---------------------------------------------------------------------------
// Inpakken › Printstation. Een inpakker drukt op de telefoon op Afronden of "Naar de DYMO": dat wordt
// een regel in Printopdrachten. De laptop met de DYMO heeft de pagina Printstation open, ziet de regel
// bij de volgende verversing, neemt hem (claimPrintJobs) en print. Alleen wat nog niemand nam komt
// terug, zodat twee laptops nooit hetzelfde label printen.

/** Script property with the station's last sign of life: {"name","device","at","ms"}; empty when it is off. */
const STATION_PROP = 'PRINTSTATION';
/** After this long without a sign of life the station counts as off. Same as STATION_ONLINE_MS in station.ts. */
const STATION_ONLINE_MS = 150000;

function stationInfo_() {
  try {
    const raw = prop_(STATION_PROP);
    if (!raw) return null;
    const info = JSON.parse(raw);
    return { name: String(info.name || ''), device: String(info.device || ''), at: String(info.at || ''), ms: Number(info.ms) || 0 };
  } catch (err) {
    return null;
  }
}

Object.assign(HANDLERS, {
  requestLabels: function (body) {
    const name = requireName_(body.name);
    const boxes = function (v) { return Math.max(0, Math.min(99, Math.floor(num_(v)))); };
    // One order ({orderId, met, zonder}) or several at once ({items: [...]}: the button "Labels (N)" of a day).
    const items = (Array.isArray(body.items) ? body.items : [body]).map(function (item) {
      return { orderId: String(item.orderId || '').trim(), met: boxes(item.met), zonder: boxes(item.zonder) };
    });
    if (items.length === 0) throw new Error('Geen labels om te printen.');
    items.forEach(function (item) {
      if (item.met + item.zonder < 1) throw new Error('Kies minstens één doos.');
      if (!findOrder_(item.orderId)) throw new Error('Order niet gevonden: ' + item.orderId);
    });
    return withLock_(function () {
      const sheet = sheet_('printJobs');
      const stamp = now_();
      const base = 'P' + Date.now().toString(36);
      const rows = items.map(function (item, i) {
        return [items.length > 1 ? base + '-' + i : base, item.orderId, item.met, item.zonder, name, stamp, '', '', ''];
      });
      sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
      return bump_();
    });
  },
  setPrintError: function (body) {
    requireName_(body.name);
    const ids = (Array.isArray(body.ids) ? body.ids : []).map(String);
    const error = String(body.error || '').trim().slice(0, 300);
    if (ids.length === 0) return { version: getVersion_() };
    return withLock_(function () {
      const sheet = sheet_('printJobs');
      const values = sheet.getDataRange().getValues();
      const col = values[0].map(String).indexOf('fout');
      for (let i = 1; i < values.length; i++) {
        if (ids.indexOf(keyOf_(values[i][0])) !== -1) sheet.getRange(i + 1, col + 1).setValue(error);
      }
      return bump_();
    });
  },
  stationHeartbeat: function (body) {
    const name = requireName_(body.name);
    const device = String(body.device || '').trim().slice(0, 40);
    const before = stationInfo_();
    setProp_(STATION_PROP, JSON.stringify({ name: name, device: device, at: now_(), ms: Date.now() }));
    // A new version makes every open platform read all tabs again, so only when the station goes on (or is another
    // one), not every minute. The pages get the last sign of life with their own full refresh (viewFor_).
    const wasOn = before && before.name === name && before.device === device && Date.now() - before.ms < STATION_ONLINE_MS;
    return wasOn ? { version: getVersion_() } : bump_();
  },
  stationOff: function (body) {
    requireName_(body.name);
    setProp_(STATION_PROP, '');
    return bump_();
  },
  claimPrintJobs: function (body) {
    const name = requireName_(body.name);
    const ids = (Array.isArray(body.ids) ? body.ids : []).map(String);
    if (ids.length === 0) return { claimed: [] };
    return withLock_(function () {
      const sheet = sheet_('printJobs');
      const values = sheet.getDataRange().getValues();
      const headers = values[0].map(String);
      const at = headers.indexOf('geprint_op');
      const by = headers.indexOf('geprint_door');
      const stamp = now_();
      const claimed = [];
      for (let i = 1; i < values.length; i++) {
        const id = keyOf_(values[i][0]);
        if (ids.indexOf(id) !== -1 && !values[i][at]) {
          sheet.getRange(i + 1, at + 1).setValue(stamp);
          sheet.getRange(i + 1, by + 1).setValue(name);
          claimed.push(id);
        }
      }
      if (claimed.length === 0) return { claimed: [] };
      const out = bump_();
      out.claimed = claimed;
      return out;
    });
  }
});

// ---------------------------------------------------------------------------
// Beheer › Bakkerij: de aantallen per leverdag delen (WhatsApp, e-mail of het deelmenu van de
// telefoon). Elke keer delen komt als regel in "Bakkerij doorgegeven"; zo ziet het platform of de
// aantallen sindsdien veranderd zijn.

// 'gekopieerd': het bericht is gekopieerd en met de hand in een chat geplakt.
const BAKE_SHARE_CHANNELS = ['whatsapp', 'email', 'deelmenu', 'gekopieerd'];

Object.assign(HANDLERS, {
  logBakeShare: function (body) {
    const name = requireName_(body.name);
    const date = String(body.date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Kies een leverdag.');
    const channel = String(body.channel || '').trim();
    if (BAKE_SHARE_CHANNELS.indexOf(channel) === -1) throw new Error('Onbekend kanaal.');
    const met = checkEditValue_('withRaisins', body.withRaisins);
    const zonder = checkEditValue_('withoutRaisins', body.withoutRaisins);
    return withLock_(function () {
      const sheet = sheet_('bakeShares');
      const id = 'B' + Utilities.getUuid().slice(0, 8);
      // De opmerking voor de bakker die in het bericht meeging (hooguit 500 tekens).
      const typed = String(body.note || '').trim().slice(0, 500);
      const note = plainText_(typed);
      const values = { id: id, leverdatum: date, met: met, zonder: zonder, totaal: met + zonder, kanaal: channel, door: name, verzonden_op: now_(), opmerking: note };
      sheet.appendRow(TABS.bakeShares[1].map(function (h) { return values[h]; }));
      return bump_();
    });
  },
  // Beheer › Bakkerij: de geheime code in de link voor de bakker (#/bakker?k=…). renew: een nieuwe code, de oude
  // link werkt dan niet meer.
  bakerLink: function (body) {
    return withLock_(function () {
      let key = String(prop_('CODE_BAKKER') || '');
      if (!key || body.renew === true) {
        key = Utilities.getUuid().replace(/-/g, '').slice(0, 24);
        setProp_('CODE_BAKKER', key);
      }
      return { key: key };
    });
  },
  // Het bakkersoverzicht (Mark, 21 december): alleen aantallen per leverdag, zonder namen, adressen of bedragen.
  bakerView: function (body) {
    requireBakerKey_(body.key);
    const version = getVersion_();
    if (body.since && Number(body.since) === version) return { unchanged: true, version: version };
    const full = buildState_('beheer', '');
    // Laatst doorgegeven per leverdag (bakeShares staat nieuwste eerst).
    const shares = {};
    full.bakeShares.forEach(function (s) {
      if (!shares[s.date]) shares[s.date] = { date: s.date, withRaisins: s.withRaisins, withoutRaisins: s.withoutRaisins, total: s.total, at: s.at };
    });
    return {
      version: version,
      // Alleen wat het platform nodig heeft om aantallen, dozen en vroege bezorgingen te tellen. Van het adres
      // alleen óf er een is (pop-upvoorraad met adres wordt bezorgd, zonder niet).
      rows: full.rows.map(function (r) {
        return {
          leverdatum: r.leverdatum, oliebollen_met_krenten: r.oliebollen_met_krenten, oliebollen_zonder_krenten: r.oliebollen_zonder_krenten,
          geplande_tijd: r.geplande_tijd, bezorgmoment: r.bezorgmoment, afhalen_bezorgen: r.afhalen_bezorgen, type_klant: r.type_klant,
          adres: String(r.adres || '').trim() ? 'ja' : ''
        };
      }),
      // Zakelijke aanvragen die nog niet bevestigd zijn: wat er misschien nog bij komt.
      pending: full.business.filter(function (b) {
        return b.status === 'nieuw' && b.date && b.fulfilment !== 'donatie' && b.totals.oliebollen > 0;
      }).map(function (b) {
        return { date: b.date, withRaisins: b.withRaisins, withoutRaisins: b.withoutRaisins, moment: BUSINESS_MOMENTS[b.moment] || '' };
      }),
      shares: Object.keys(shares).map(function (d) { return shares[d]; })
    };
  }
});

/** The key from the baker's link; a wrong or missing key gets the same answer as no link at all. */
function requireBakerKey_(key) {
  const expected = String(prop_('CODE_BAKKER') || '');
  const given = String(key || '').trim().toLowerCase();
  if (!expected || !given || given !== expected.toLowerCase()) throw new Error('Deze link werkt niet (meer). Vraag om de nieuwe link.');
}

// ---------------------------------------------------------------------------
// Beheer › Bakkerij: gebakken aantallen goedkeuren. Elke goedkeuring is een nieuwe regel in
// "Bakkerij goedkeuringen" (wie, wanneer, aantallen, benodigd); een correctie ook, zodat de
// geschiedenis blijft. De laatste regel per leverdag telt. Het oude tabblad Gebakken (van het
// inpakscherm) wordt bij de eerste goedkeuring overgenomen en daarna bijgehouden met de laatste stand.

const LEGACY_BAKED_BY = 'Inpakken (vóór goedkeuring, zonder naam)';

function readBakeApprovals_() {
  return readTab_('bakeApprovals').filter(function (r) { return r.id && r.leverdatum; }).map(function (r) {
    return {
      id: String(r.id), date: isoDate_(r.leverdatum) || String(r.leverdatum),
      withRaisins: num_(r.met), withoutRaisins: num_(r.zonder), total: num_(r.totaal),
      neededWithRaisins: r.benodigd_met === '' ? null : num_(r.benodigd_met),
      neededWithoutRaisins: r.benodigd_zonder === '' ? null : num_(r.benodigd_zonder),
      kind: String(r.soort || 'goedkeuring'), note: String(r.toelichting || ''),
      by: String(r.door || ''), at: String(r.goedgekeurd_op || '')
    };
  }).reverse();
}

function legacyApproval_(r) {
  const met = num_(r.met_krenten), zonder = num_(r.zonder_krenten);
  return {
    id: 'oud-' + isoDate_(r.leverdatum), date: isoDate_(r.leverdatum), withRaisins: met, withoutRaisins: zonder, total: met + zonder,
    neededWithRaisins: null, neededWithoutRaisins: null, kind: 'overgenomen', note: 'Ingevuld op het inpakscherm',
    by: LEGACY_BAKED_BY, at: String(r.bijgewerkt_op || '')
  };
}

/** Moves the counts of the old tab Gebakken into the approvals, once. Call inside withLock_. */
function migrateBaked_() {
  if (prop_('BAKED_MIGRATED')) return;
  const have = {};
  readTab_('bakeApprovals').forEach(function (r) { have[isoDate_(r.leverdatum)] = true; });
  const sheet = sheet_('bakeApprovals');
  readTab_('baked').forEach(function (r) {
    const date = isoDate_(r.leverdatum);
    if (!date || have[date]) return;
    const a = legacyApproval_(r);
    const values = { id: a.id, leverdatum: date, met: a.withRaisins, zonder: a.withoutRaisins, totaal: a.total, benodigd_met: '', benodigd_zonder: '',
      soort: a.kind, toelichting: a.note, door: a.by, goedgekeurd_op: a.at };
    sheet.appendRow(TABS.bakeApprovals[1].map(function (h) { return values[h]; }));
  });
  setProp_('BAKED_MIGRATED', '1');
}

Object.assign(HANDLERS, {
  /**
   * body: date, withRaisins, withoutRaisins, neededWithRaisins, neededWithoutRaisins, note,
   * after (id of the approval the person saw, '' for none). A day that is already approved only
   * changes as a correction, with the latest approval as "after".
   */
  approveBaked: function (body) {
    const name = requireName_(body.name);
    const date = String(body.date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Kies een leverdag.');
    const met = checkEditValue_('withRaisins', body.withRaisins);
    const zonder = checkEditValue_('withoutRaisins', body.withoutRaisins);
    const neededMet = body.neededWithRaisins === undefined || body.neededWithRaisins === '' ? '' : checkEditValue_('withRaisins', body.neededWithRaisins);
    const neededZonder = body.neededWithoutRaisins === undefined || body.neededWithoutRaisins === '' ? '' : checkEditValue_('withoutRaisins', body.neededWithoutRaisins);
    const typed = String(body.note || '').trim().slice(0, 500);
      const note = plainText_(typed);
    return withLock_(function () {
      migrateBaked_();
      const latest = readBakeApprovals_().filter(function (a) { return a.date === date; })[0];
      const seen = String(body.after || '');
      if ((latest ? latest.id : '') !== seen) {
        throw new Error(latest
          ? 'Deze dag is net goedgekeurd door ' + latest.by + '. Ververs en kijk of een correctie nodig is.'
          : 'Ververs de pagina en probeer het opnieuw.');
      }
      // A correction of a named approval needs a reason; approving counts taken over from Inpakken does not.
      const correction = Boolean(latest) && latest.kind !== 'overgenomen';
      if (correction && !note) throw new Error('Deze dag is al goedgekeurd. Schrijf kort waarom je corrigeert.');
      const at = now_();
      const values = {
        id: 'G' + Utilities.getUuid().slice(0, 8), leverdatum: date, met: met, zonder: zonder, totaal: met + zonder,
        benodigd_met: neededMet, benodigd_zonder: neededZonder, soort: correction ? 'correctie' : 'goedkeuring',
        toelichting: note, door: name, goedgekeurd_op: at
      };
      sheet_('bakeApprovals').appendRow(TABS.bakeApprovals[1].map(function (h) { return values[h]; }));
      // The old tab follows the latest approval, for anything that still reads it.
      findOrCreate_('baked', date).set({ met_krenten: met, zonder_krenten: zonder, bijgewerkt_op: at });
      logChanges_([{ soort: 'bakkerij', order_id: '', veld: 'baked', oud: latest ? latest.withRaisins + ' / ' + latest.withoutRaisins : '',
        nieuw: met + ' / ' + zonder, door: name, rol: 'beheer', toelichting: date + (note ? ' – ' + note : '') }]);
      return bump_();
    });
  }
});

// ---------------------------------------------------------------------------
// Contactpersoon op het afleveradres. Standaard de contactpersoon van de klant (kolommen
// Contactpersoon en Contactpersoon telefoonnummer, of de zakelijke aanvraag); per bezorging aan te
// passen met naam, telefoon en opmerking. Dat staat in Dashboard_Orders, de bron blijft ongemoeid.

/** The customer's own contact for an order (the default for the delivery). */
function customerContact_(orderId) {
  const row = findOrder_(orderId);
  if (row) return { name: String(row.contactpersoon || '').trim(), phone: String(row.telefoon || '').trim() };
  const b = readBusiness_().filter(function (x) { return x.id === orderId && x.status === 'bevestigd'; })[0];
  if (b) return { name: String(b.contact || '').trim(), phone: String(b.phone || '').trim() };
  return null;
}

Object.assign(HANDLERS, {
  /**
   * body: orderId, name, phone, note; reset = true goes back to the customer's contact.
   * from: { name, phone, note } as the person saw it; refused when it changed in the meantime.
   */
  setDeliveryContact: function (body, role) {
    const by = requireName_(body.name);
    const orderId = String(body.orderId || '').trim();
    const customer = customerContact_(orderId);
    if (!customer) throw new Error('Bestelling niet gevonden.');
    const clean = function (v, max) { return String(v === undefined || v === null ? '' : v).trim().slice(0, max); };
    const next = body.reset
      ? { name: customer.name, phone: customer.phone, note: '' }
      : { name: clean(body.contactName, 120), phone: clean(body.phone, 40), note: clean(body.note, 300) };
    if (next.phone && next.phone.replace(/\D/g, '').length < 8) throw new Error('Dit telefoonnummer klopt niet.');
    return withLock_(function () {
      const row = findOrCreate_('meta', orderId);
      const own = truthy_(row.values.afl_contact_eigen);
      const before = own
        ? { name: String(row.values.afl_contact_naam || ''), phone: String(row.values.afl_contact_telefoon || ''), note: String(row.values.afl_contact_opmerking || '') }
        : { name: customer.name, phone: customer.phone, note: '' };
      const seen = body.from || {};
      if (['name', 'phone', 'note'].some(function (k) { return String(seen[k] === undefined ? before[k] : seen[k]) !== before[k]; })) {
        throw new Error('Het contact is net door iemand anders aangepast. Ververs en probeer het opnieuw.');
      }
      const fields = { name: 'deliveryContactName', phone: 'deliveryContactPhone', note: 'deliveryContactNote' };
      const log = Object.keys(fields).filter(function (k) { return before[k] !== next[k]; }).map(function (k) {
        return { soort: 'bezorging', order_id: orderId, veld: fields[k], oud: before[k], nieuw: next[k], door: by, rol: role, toelichting: body.reset ? 'terug naar contact van de klant' : '' };
      });
      if (!log.length && own === !body.reset) throw new Error('Er is niets gewijzigd.');
      row.set(body.reset
        ? { afl_contact_naam: '', afl_contact_telefoon: '', afl_contact_opmerking: '', afl_contact_eigen: '', bijgewerkt_door: by, bijgewerkt_op: now_() }
        : { afl_contact_naam: next.name, afl_contact_telefoon: next.phone, afl_contact_opmerking: next.note, afl_contact_eigen: 'ja', bijgewerkt_door: by, bijgewerkt_op: now_() });
      logChanges_(log);
      return bump_();
    });
  }
});

// ---------------------------------------------------------------------------
// Wall of fame (#/wall-of-fame)
//
// Wie in het bestelformulier het vinkje zet (of per mail akkoord geeft), komt na bevestigen op de muur: één rij per
// bedrijf per seizoen in het tabblad Wall of fame. Alleen bevestigde aanvragen tellen, nooit een testbestelling.
// Rekenregels gelijk aan src/features/wallOfFame/wall.ts; houd die twee gelijk. Logo's zoekt de logozoeker (de
// dagelijkse taak, of n8n uit automation/wall-of-fame); beheer keurt ze goed. Zonder goedgekeurd logo hangt het
// naambordje. De openbare muur krijgt nooit bedragen, oliebollen of contactgegevens. Zie docs/wall-of-fame.md.

/** Gratis mail zegt niets over het bedrijf. Zelfde lijst als FREE_MAIL in wall.ts. */
const WALL_FREE_MAIL = ['gmail.com', 'googlemail.com', 'hotmail.com', 'hotmail.nl', 'outlook.com', 'outlook.nl', 'live.nl', 'live.com',
  'msn.com', 'icloud.com', 'me.com', 'yahoo.com', 'yahoo.nl', 'ziggo.nl', 'kpnmail.nl', 'kpnplanet.nl', 'planet.nl', 'home.nl',
  'xs4all.nl', 'hetnet.nl', 'chello.nl', 'casema.nl', 'upcmail.nl', 'telfort.nl', 'tele2.nl', 'online.nl', 'proton.me', 'protonmail.com'];
const WALL_TEXT_COLUMNS = ['sleutel', 'ordernummers', 'eerste_bestelling', 'domein', 'logo_domein', 'bijgewerkt_op'];
const WALL_LOGO_STATUS = ['zoeken', 'nakijken', 'goedgekeurd', 'geen'];
const WALL_INK = ['donker', 'licht', 'kleur'];

Object.assign(HANDLERS, {
  /** Openbaar: de muur van dit seizoen. Een paar minuten in de cache, want de website vraagt hem bij elk bezoek. */
  wallOfFame: function () {
    const cache = CacheService.getScriptCache();
    const cacheKey = 'wall:' + getVersion_();
    const hit = cache.get(cacheKey);
    if (hit) return JSON.parse(hit);
    const wall = publicWall_(readWall_(), seasonOf_(now_().slice(0, 10)));
    cache.put(cacheKey, JSON.stringify(wall), 300);
    return wall;
  },
  saveWallEntry: function (body) {
    const name = requireName_(body.name);
    const patch = body.patch || {};
    return withLock_(function () {
      const row = findRow_('wallOfFame', body.key);
      const update = { bijgewerkt_door: name, bijgewerkt_op: now_() };
      if (patch.name !== undefined) {
        if (!String(patch.name).trim()) throw new Error('Vul de naam op de muur in.');
        update.naam_op_muur = wallText_(patch.name, 80);
      }
      if (patch.visible !== undefined) update.zichtbaar = patch.visible ? 'Ja' : 'Nee';
      if (patch.ink !== undefined && WALL_INK.indexOf(patch.ink) !== -1) update.inkt = patch.ink;
      if (patch.logoUrl !== undefined) {
        const url = String(patch.logoUrl || '').trim();
        if (url && !/^https:\/\//.test(url)) throw new Error('Een logo-link begint met https://.');
        Object.assign(update, { logo_url: url, logo_bron: 'handmatig', logo_toelichting: '', logo_zekerheid: '', logo_domein: '' });
      }
      if (patch.logoStatus !== undefined) {
        if (WALL_LOGO_STATUS.indexOf(patch.logoStatus) === -1) throw new Error('Onbekende logostatus.');
        update.logo_status = patch.logoStatus;
        // "Alleen het naambordje": remember that someone chose this, so the next sync does not search again.
        if (patch.logoStatus === 'geen' && !row.values.logo_bron) update.logo_bron = 'handmatig';
      }
      row.set(update);
      return bump_();
    });
  },
  /** Akkoord per mail, bijvoorbeeld voor een bestelling uit de gewone orderlijst. */
  addWallEntry: function (body) {
    const name = requireName_(body.name);
    const company = String(body.company || '').trim();
    if (company.length < 2) throw new Error('Vul de bedrijfsnaam in.');
    const date = String(body.date || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Kies de leverdatum.');
    const oliebollen = Math.round(num_(body.oliebollen));
    if (oliebollen < 1) throw new Error('Vul het aantal oliebollen in.');
    const season = seasonOf_(date);
    const key = wallKey_(company, season);
    const added = withLock_(function () {
      if (readWall_().some(function (w) { return w.key === key; })) throw new Error(company + ' staat al op de muur van ' + season + '.');
      const entry = Object.assign(newWallEntry_(company, season, 'mail', cleanDomain_(body.domain), now_()),
        wallCounts_(oliebollen, String(body.firstOrderAt || now_()), season, businessInfo_()),
        { orderIds: (body.orderIds || []).map(String), updatedBy: name });
      if (entry.tier !== 'brons') entry.logoStatus = 'zoeken';
      appendWall_(entry);
      bump_();
      return entry;
    });
    if (added.logoStatus === 'zoeken') askWallLogos_([key]);
    return { key: key };
  },
  /** Beheer: zet deze plek (opnieuw) klaar voor de logozoeker. Met n8n gaat het meteen, anders bij de volgende ronde. */
  searchWallLogo: function (body) {
    withLock_(function () {
      findRow_('wallOfFame', body.key).set({ logo_status: 'zoeken', logo_bron: '', bijgewerkt_door: String(body.name || ''), bijgewerkt_op: now_() });
      bump_();
    });
    if (!prop_('WALL_N8N_WEBHOOK')) return { message: 'Staat klaar. De logozoeker pakt het bij de volgende ronde op; tot dan hangt het naambordje.' };
    const sent = askWallLogos_([String(body.key)]);
    return { message: sent ? 'De logozoeker is bezig. Over een minuut staat het logo klaar om na te kijken.' : 'De logozoeker reageert niet. Probeer het later nog eens of zet het logo zelf.' };
  },
  /** Beheer: de muur nu bijwerken uit de bevestigde aanvragen (ook de eerste keer, voor wat al bevestigd was). */
  refreshWall: function () {
    const done = withLock_(function () {
      const synced = syncWall_();
      return { version: synced.changed ? bump_().version : getVersion_(), added: synced.added, toSearch: synced.toSearch };
    });
    askWallLogos_(done.toSearch);
    return { version: done.version, added: done.added };
  },
  /**
   * Voor de logozoeker (met WALL_CALLBACK_SECRET): werkt de muur bij uit de bevestigde aanvragen en zegt wat er te doen
   * is. `search`: plekken die een logo zoeken, met alleen wat daarvoor nodig is (bedrijfsnaam, plaats, domeinen; geen
   * contactpersonen, e-mailadressen, telefoonnummers of bedragen). `check`: logo's die hangen, om na te lopen of ze
   * nog laden. `review`: namen die op beheer wachten.
   */
  wallTodo: function (body) {
    requireWallSecret_(body);
    const synced = withLock_(function () {
      const r = syncWall_();
      if (r.changed) bump_();
      return r;
    });
    const season = seasonOf_(now_().slice(0, 10));
    const business = readBusiness_();
    const hanging = readWall_().filter(function (e) { return e.season === season && e.visible && e.ouderen > 0; });
    const withLogo = hanging.filter(function (e) { return e.tier !== 'brons'; });
    return {
      season: season,
      onWall: hanging.length,
      added: synced.added,
      search: withLogo.filter(function (e) { return e.logoStatus === 'zoeken'; }).map(function (e) { return wallLogoRequest_(e, business); }),
      check: withLogo.filter(function (e) { return e.logoStatus === 'goedgekeurd' && e.logoUrl; }).map(function (e) {
        return { key: e.key, name: e.name, logoUrl: e.logoUrl, logoDomain: e.logoDomain, ink: e.ink };
      }),
      review: withLogo.filter(function (e) { return e.logoStatus === 'nakijken'; }).map(function (e) { return e.name; })
    };
  },
  /**
   * De logozoeker meldt wat hij vond (met WALL_CALLBACK_SECRET). Alleen voor plekken die op "zoeken" staan: een
   * goedgekeurd logo wordt nooit overschreven. Niemand keurt hier zelf goed: een gevonden logo komt op "nakijken" en
   * tot beheer het goedkeurt hangt het naambordje.
   * Met `broken: true`: een logo dat al hing laadt niet meer of is leeg. Dan terug naar "nakijken".
   */
  wallOfFameLogo: function (body) {
    requireWallSecret_(body);
    return withLock_(function () {
      const row = findRow_('wallOfFame', body.key);
      const status = String(row.values.logo_status || '');
      const url = String(body.logoUrl || '').trim();
      if (body.broken === true) {
        if (status !== 'goedgekeurd' || String(row.values.logo_url || '') !== url) return { skipped: true };
        row.set({
          logo_status: 'nakijken', logo_toelichting: wallText_(body.note || 'Het logo laadt niet meer of is leeg. Tot je het nakijkt, hangt het naambordje.', 400),
          bijgewerkt_door: 'logozoeker', bijgewerkt_op: now_()
        });
        return bump_();
      }
      if (status !== 'zoeken') return { skipped: true };
      const found = body.found === true && /^https:\/\//.test(url) && url.length <= 2000;
      const confidence = Number(body.confidence);
      row.set({
        logo_url: found ? url : '', logo_status: found ? 'nakijken' : 'geen',
        inkt: WALL_INK.indexOf(body.ink) !== -1 ? body.ink : 'donker',
        logo_bron: wallText_(body.source || 'logozoeker', 40), logo_toelichting: wallText_(body.note, 400),
        logo_zekerheid: isFinite(confidence) && body.confidence !== null && body.confidence !== undefined ? Math.max(0, Math.min(1, confidence)) : '',
        bijgewerkt_door: 'logozoeker', bijgewerkt_op: now_(),
        // Where the logo comes from. Not the customer's own domain: beheer gets a warning (namesake or competitor).
        logo_domein: found ? cleanDomain_(body.logoDomain) : ''
      });
      return bump_();
    });
  }
});

function requireWallSecret_(body) {
  const secret = prop_('WALL_CALLBACK_SECRET');
  if (!secret || String(body.secret || '') !== secret) throw new Error('Geen toegang.');
}

/** Tekst voor het tabblad: ingekort, en nooit als formule (een naam die met = begint blijft tekst). */
function wallText_(v, max) {
  const text = String(v === undefined || v === null ? '' : v).trim().slice(0, max || 200);
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}

/** Het seizoen loopt van november tot begin januari: 2 januari 2027 hoort bij 2026. */
function seasonOf_(isoDate) {
  const year = Number(String(isoDate).slice(0, 4));
  const month = Number(String(isoDate).slice(5, 7));
  return month >= 7 ? year : year - 1;
}

function wallKey_(company, season) {
  const slug = String(company).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()
    .replace(/\b(b\.?\s?v\.?|n\.?\s?v\.?|v\.?o\.?f\.?|holding|c\.?v\.?)$/, '')
    .replace(/&/g, ' en ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return season + ':' + slug;
}

/** Een testbestelling hoort niet op de muur. Zelfde regel als isTestCompany in wall.ts. */
function wallIsTest_(company) {
  const name = String(company || '').trim().toLowerCase();
  return /^test(bestelling|order|bedrijf)?(?![a-z])/.test(name) || /(^|[^a-z])(test|testbestelling|testorder|proefbestelling)$/.test(name);
}

function cleanDomain_(site) {
  const host = String(site || '').trim().toLowerCase().replace(/^[a-z]+:\/\//, '').split(/[/?#\s]/)[0].replace(/^www\./, '');
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) ? host : '';
}

function domainFromEmail_(email) {
  const domain = cleanDomain_(String(email || '').split('@')[1] || '');
  return domain && WALL_FREE_MAIL.indexOf(domain) === -1 ? domain : '';
}

function wallDisplayName_(company) {
  return String(company).trim().replace(/\s*,?\s*\b(b\.?\s?v\.?|n\.?\s?v\.?)$/i, '').trim();
}

/** Pakket, ouderen en vroegboeker. Zelfde als countsFor in wall.ts; boven Goud blijft het Goud, onder Brons Brons. */
function wallCounts_(oliebollen, firstOrderAt, season, info) {
  const reached = info.packages.filter(function (p) { return oliebollen >= p.oliebollen; });
  return {
    oliebollen: oliebollen, ouderen: Math.floor(oliebollen / 10),
    tier: reached.length ? reached[reached.length - 1].key : 'brons',
    firstOrderAt: firstOrderAt, early: String(firstOrderAt).slice(0, 10) < season + '-12-01'
  };
}

function newWallEntry_(company, season, consent, domain, now) {
  return {
    key: wallKey_(company, season), season: season, name: wallDisplayName_(company), company: String(company).trim(), orderIds: [],
    tier: 'brons', oliebollen: 0, ouderen: 0, firstOrderAt: now, early: false, consent: consent, visible: true, domain: domain,
    logoUrl: '', logoStatus: 'geen', ink: 'donker', logoSource: '', logoDomain: '', logoNote: '', confidence: null, updatedBy: '', updatedAt: now
  };
}

function readWall_() {
  return readTab_('wallOfFame').filter(function (r) { return r.sleutel; }).map(function (r) {
    const status = String(r.logo_status || 'geen');
    const ink = String(r.inkt || 'donker');
    return {
      key: String(r.sleutel), season: num_(r.seizoen), name: String(r.naam_op_muur || ''), company: String(r.onderneming || ''),
      orderIds: splitList_(r.ordernummers), tier: ['brons', 'zilver', 'goud'].indexOf(r.pakket) !== -1 ? r.pakket : 'brons',
      oliebollen: num_(r.oliebollen), ouderen: num_(r.ouderen), firstOrderAt: String(r.eerste_bestelling || ''),
      early: truthy_(r.vroegboeker), consent: r.toestemming === 'mail' ? 'mail' : 'formulier',
      // Empty counts as visible: someone who typed a row by hand should not have to fill this in.
      visible: String(r.zichtbaar || '').toLowerCase() !== 'nee', domain: String(r.domein || ''), logoUrl: String(r.logo_url || ''),
      logoStatus: WALL_LOGO_STATUS.indexOf(status) !== -1 ? status : 'geen', ink: WALL_INK.indexOf(ink) !== -1 ? ink : 'donker',
      logoSource: String(r.logo_bron || ''), logoDomain: String(r.logo_domein || ''), logoNote: String(r.logo_toelichting || ''),
      confidence: r.logo_zekerheid === '' || r.logo_zekerheid === null || r.logo_zekerheid === undefined ? null : num_(r.logo_zekerheid),
      updatedBy: String(r.bijgewerkt_door || ''), updatedAt: String(r.bijgewerkt_op || '')
    };
  });
}

function wallRow_(e) {
  return {
    sleutel: e.key, seizoen: e.season, naam_op_muur: wallText_(e.name, 80), onderneming: wallText_(e.company, 200), ordernummers: e.orderIds.join(', '),
    pakket: e.tier, oliebollen: e.oliebollen, ouderen: e.ouderen, eerste_bestelling: e.firstOrderAt, vroegboeker: e.early ? 'Ja' : 'Nee',
    toestemming: e.consent, zichtbaar: e.visible ? 'Ja' : 'Nee', domein: e.domain, logo_url: e.logoUrl, logo_status: e.logoStatus,
    inkt: e.ink, logo_bron: e.logoSource, logo_toelichting: e.logoNote, logo_zekerheid: e.confidence === null ? '' : e.confidence,
    bijgewerkt_door: e.updatedBy, bijgewerkt_op: e.updatedAt, logo_domein: e.logoDomain
  };
}

/** One row at the bottom; timestamps and keys stay text. Call inside withLock_. */
function appendWall_(entry) {
  const sheet = sheet_('wallOfFame');
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  const row = sheet.getLastRow() + 1;
  WALL_TEXT_COLUMNS.forEach(function (h) {
    const col = headers.indexOf(h);
    if (col !== -1) sheet.getRange(row, col + 1).setNumberFormat('@');
  });
  const obj = wallRow_(entry);
  sheet.getRange(row, 1, 1, headers.length).setValues([headers.map(function (h) { return obj[h] !== undefined ? obj[h] : ''; })]);
}

/**
 * De muur bijwerken uit de zakelijke aanvragen. Zelfde als syncWall in wall.ts. Alleen bevestigde aanvragen tellen, en
 * nooit een testbestelling.
 * - Vinkje in het formulier: het bedrijf komt erop zodra een bevestigde aanvraag het vinkje heeft, en alleen de
 *   aanvragen mét vinkje tellen mee. Is er geen meer (teruggezet of afgewezen), dan gaat de plek op nul en hangt het
 *   bedrijf niet meer.
 * - Akkoord per mail (door beheer toegevoegd): alle bevestigde aanvragen van dat bedrijf tellen mee; zonder aanvragen
 *   (een bestelling uit de gewone orderlijst) houdt de plek zijn eigen aantallen.
 * Wat beheer aanpaste (naam, zichtbaar, logo) blijft staan. Geeft terug: de sleutels die een logo zoeken (toSearch),
 * de namen die er nu bij kwamen (added) en of er iets veranderde (changed). Call inside withLock_.
 */
function syncWall_() {
  const info = businessInfo_();
  const confirmed = readBusiness_().filter(function (b) { return b.status === 'bevestigd' && !wallIsTest_(b.company); });
  const keyOf = function (b) { return wallKey_(b.company, seasonOf_(b.date)); };
  const domainOf = function (b) { return domainFromEmail_(b.email); };
  const entries = readWall_();
  const known = {};
  entries.forEach(function (e) { known[e.key] = e; });
  const added = [];
  confirmed.filter(function (b) { return b.wallOfFame; }).forEach(function (b) {
    const key = keyOf(b);
    if (known[key]) return;
    known[key] = newWallEntry_(b.company, seasonOf_(b.date), 'formulier', domainOf(b), now_());
    added.push(known[key]);
  });

  const toSearch = [];
  const changed = {};
  entries.concat(added).forEach(function (e) {
    const before = JSON.stringify(wallRow_(e));
    const mine = confirmed.filter(function (b) { return keyOf(b) === e.key && (e.consent === 'mail' || b.wallOfFame); })
      .sort(function (a, b) { return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0; });
    if (mine.length) {
      const oliebollen = mine.reduce(function (s, b) { return s + b.withRaisins + b.withoutRaisins; }, 0);
      Object.assign(e, wallCounts_(oliebollen, mine[0].createdAt, e.season, info), { orderIds: mine.map(function (b) { return b.id; }) });
      if (!e.domain) e.domain = mine.map(domainOf).filter(String)[0] || '';
    } else if (e.consent === 'formulier') {
      // The consent came with a request that is no longer confirmed: off the wall (publicWall_ shows ouderen > 0 only).
      Object.assign(e, { oliebollen: 0, ouderen: 0, orderIds: [] });
    }
    if (e.ouderen > 0 && e.tier !== 'brons' && e.logoStatus === 'geen' && !e.logoSource) e.logoStatus = 'zoeken';
    if (e.ouderen > 0 && e.logoStatus === 'zoeken') toSearch.push(e.key);
    if (JSON.stringify(wallRow_(e)) !== before) changed[e.key] = true;
  });

  // Existing rows: only the ones that changed. New rows at the bottom.
  entries.forEach(function (e) {
    if (!changed[e.key]) return;
    const r = wallRow_(e);
    findRow_('wallOfFame', e.key).set({
      ordernummers: r.ordernummers, pakket: r.pakket, oliebollen: r.oliebollen, ouderen: r.ouderen, eerste_bestelling: r.eerste_bestelling,
      vroegboeker: r.vroegboeker, domein: r.domein, logo_status: r.logo_status
    });
  });
  added.forEach(appendWall_);
  return {
    toSearch: toSearch, added: added.map(function (e) { return e.name; }),
    changed: added.length > 0 || Object.keys(changed).length > 0
  };
}

/** Wat de logozoeker over één plek mag weten: bedrijfsnaam, plaats en domeinen. Geen namen, telefoonnummers of bedragen. */
function wallLogoRequest_(e, business) {
  const orders = business.filter(function (b) { return e.orderIds.indexOf(b.id) !== -1; });
  const domains = [e.domain].concat(orders.map(function (b) { return domainFromEmail_(b.email); }))
    .filter(function (d, i, all) { return d && all.indexOf(d) === i; });
  return { key: e.key, season: e.season, company: e.company, name: e.name, tier: e.tier, city: (orders[0] && orders[0].city) || '', domains: domains };
}

/**
 * Optioneel: vraag n8n meteen om logo's (alleen met WALL_N8N_WEBHOOK). Zonder webhook doet de dagelijkse taak het via
 * wallTodo. n8n antwoordt later met wallOfFameLogo. Geeft true als n8n het verzoek aannam.
 */
function askWallLogos_(keys) {
  const url = prop_('WALL_N8N_WEBHOOK');
  if (!url || !keys || !keys.length) return false;
  const wall = readWall_();
  const business = readBusiness_();
  const requests = keys.map(function (key) {
    const e = wall.filter(function (w) { return w.key === key; })[0];
    if (!e) return null;
    return {
      url: url, method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      // The n8n webhook checks this header, so nobody else can make it search (and spend on Claude).
      headers: { 'X-Oma-Coby-Secret': prop_('WALL_CALLBACK_SECRET') || '' },
      payload: JSON.stringify(wallLogoRequest_(e, business))
    };
  }).filter(Boolean);
  if (!requests.length) return false;
  try {
    return UrlFetchApp.fetchAll(requests).every(function (r) { return r.getResponseCode() < 300; });
  } catch (err) {
    return false;
  }
}

/**
 * Wat de website ziet: dit seizoen, zichtbaar, met ouderen; een logo alleen na goedkeuring (anders hangt het
 * naambordje). Zelfde als publicWall in wall.ts. Nooit bedragen, oliebollen of contactgegevens.
 */
function publicWall_(entries, season) {
  const order = { goud: 0, zilver: 1, brons: 2 };
  const shown = entries.filter(function (e) { return e.season === season && e.visible && e.ouderen > 0; }).sort(function (a, b) {
    return order[a.tier] - order[b.tier] || Number(b.early) - Number(a.early) ||
      (a.firstOrderAt < b.firstOrderAt ? -1 : a.firstOrderAt > b.firstOrderAt ? 1 : 0) || a.name.localeCompare(b.name, 'nl');
  });
  return {
    season: season,
    entries: shown.map(function (e) {
      const logo = e.tier !== 'brons' && e.logoStatus === 'goedgekeurd' && /^https:\/\//.test(e.logoUrl);
      return {
        key: e.key, name: e.name || wallDisplayName_(e.company), tier: e.tier, ouderen: e.ouderen, early: e.early,
        logoUrl: logo ? e.logoUrl : '', ink: e.ink
      };
    })
  };
}

// ---------------------------------------------------------------------------
// Beheer › Rooster: wie staat wanneer. Elke ingeplande dienst is één regel in het tabblad Rooster, met de
// definitieve tijden; dat tabblad is de planningssheet en mag ook met de hand worden bijgewerkt. Hoeveel mensen
// een dienst nodig heeft, staat in de kolom "nodig" van het tabblad Agenda (setNeeded).

const ROSTER_PARTS = ['', 'ochtend', 'middag', 'avond'];
const ROSTER_WEEKDAYS = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];

/** "07:00", "7.00" or a time cell → "7:00"; "" when it is no time. */
function rosterTime_(v) {
  const m = String(v === null || v === undefined ? '' : v).trim().match(/^(\d{1,2})[:.](\d{2})/);
  return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? Number(m[1]) + ':' + m[2] : '';
}

/** The planned shifts. A row typed into the Sheet by hand has no id yet and gets its row number until it is saved. */
function readRoster_() {
  return readTab_('roster').map(function (r, i) {
    return {
      id: String(r.id || 'rij-' + (i + 2)),
      date: dutchDate_(isoDate_(r.datum), CONFIG.SEASON_YEAR),
      role: String(r.taak || '').trim().toLowerCase(),
      part: String(r.dagdeel || '').trim().toLowerCase(),
      start: rosterTime_(r.begintijd),
      end: rosterTime_(r.eindtijd),
      name: String(r.vrijwilliger || '').trim(),
      location: String(r.locatie || '').trim(),
      note: String(r.opmerking || '').trim(),
      by: String(r.ingepland_door || ''),
      at: String(r.bijgewerkt_op || '')
    };
  }).filter(function (r) { return r.date && r.name && VOLUNTEER_ROLES.indexOf(r.role) !== -1; });
}

/** The tab with its rows, for finding and writing a shift. Dates and times stay text, so they sort and read back as written. */
function rosterTable_() {
  const sheet = sheet_('roster');
  const values = sheet.getDataRange().getValues();
  const headers = values[0].map(String);
  if (!prop_('ROSTER_TEXT_COLUMNS')) {
    ['datum', 'begintijd', 'eindtijd'].forEach(function (h) {
      const col = headers.indexOf(h);
      if (col !== -1) sheet.getRange(1, col + 1, sheet.getMaxRows(), 1).setNumberFormat('@');
    });
    setProp_('ROSTER_TEXT_COLUMNS', '1');
  }
  return { sheet: sheet, headers: headers, values: values };
}

/** Index of the shift in table.values, or -1. "rij-7" is a row without an id (typed into the Sheet). */
function rosterIndex_(table, id) {
  const col = table.headers.indexOf('id');
  for (let i = 1; i < table.values.length; i++) if (keyOf_(table.values[i][col]) === id) return i;
  const m = /^rij-(\d+)$/.exec(id);
  const at = m ? Number(m[1]) - 1 : -1;
  return at >= 1 && at < table.values.length && !keyOf_(table.values[at][col]) ? at : -1;
}

/** Keeps the tab in the order of the days and the times, so it reads as a planning. */
function sortRoster_(table) {
  const rows = table.sheet.getLastRow() - 1;
  const date = table.headers.indexOf('datum');
  const start = table.headers.indexOf('begintijd');
  if (rows < 2 || date === -1 || start === -1) return;
  table.sheet.getRange(2, 1, rows, table.sheet.getLastColumn()).sort([{ column: date + 1, ascending: true }, { column: start + 1, ascending: true }]);
}

/** A shift as the platform sends it, checked. The volunteer comes as `volunteer`: `name` in a request is who is logged in. */
function checkShift_(input) {
  const date = String(input.date || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Kies een dag.');
  const role = String(input.role || '').trim().toLowerCase();
  if (VOLUNTEER_ROLES.indexOf(role) === -1) throw new Error('Onbekende taak.');
  const part = String(input.part || '').trim().toLowerCase();
  if (ROSTER_PARTS.indexOf(part) === -1) throw new Error('Onbekend dagdeel.');
  const start = rosterTime_(input.start);
  const end = rosterTime_(input.end);
  if (!start || !end) throw new Error('Vul de tijden in als 7:00 en 9:30.');
  const volunteer = String(input.volunteer || '').trim();
  if (!volunteer) throw new Error('Kies een vrijwilliger.');
  return {
    id: String(input.id || '').trim(), date: date, role: role, part: part, start: start, end: end, volunteer: volunteer,
    location: String(input.location || '').trim(), note: String(input.note || '').trim()
  };
}

/**
 * Writes checked shifts (checkShift_) with one read of the tab. Everything is checked before the first write, so it is
 * all or nothing. `strict`: a new shift for someone who already stands there is an error instead of skipped.
 * Call inside withLock_.
 */
function saveShifts_(shifts, by, strict) {
  const table = rosterTable_();
  const cell = function (row, h) { const c = table.headers.indexOf(h); return c === -1 ? '' : row[c]; };
  const pad = function (t) { return t.length < 5 ? '0' + t : t; };
  const keyFor = function (row) {
    return [dutchDate_(isoDate_(cell(row, 'datum')), CONFIG.SEASON_YEAR), cell(row, 'taak'), cell(row, 'dagdeel'), cell(row, 'vrijwilliger')]
      .map(function (v) { return String(v).trim().toLowerCase(); }).join('|');
  };
  const inTab = table.values.length;
  const keys = table.values.map(function (row, i) { return i === 0 ? '' : keyFor(row); });
  const touched = {};
  let moved = false;
  shifts.forEach(function (s) {
    const at = s.id ? rosterIndex_(table, s.id) : -1;
    const key = [s.date, s.role, s.part, s.volunteer.toLowerCase()].join('|');
    if (keys.some(function (k, i) { return i > 0 && i !== at && k === key; })) {
      if (!strict && at === -1) return;
      throw new Error(s.volunteer + ' staat al op deze dienst.');
    }
    const id = !s.id || /^rij-\d+$/.test(s.id) ? 'R' + Utilities.getUuid().slice(0, 8) : s.id;
    const d = s.date.split('-').map(Number);
    const values = {
      id: id, datum: s.date, weekdag: ROSTER_WEEKDAYS[new Date(d[0], d[1] - 1, d[2], 12).getDay()], taak: s.role, dagdeel: s.part,
      begintijd: pad(s.start), eindtijd: pad(s.end), vrijwilliger: s.volunteer, locatie: s.location,
      opmerking: s.note, ingepland_door: by, bijgewerkt_op: now_()
    };
    // Columns someone added to the tab by hand keep what is in them.
    const old = at === -1 ? [] : table.values[at];
    const row = table.headers.map(function (h, i) { return values[h] !== undefined ? values[h] : (old[i] === undefined ? '' : old[i]); });
    // Only a new day or time changes the order of the tab; a note (ingelicht, definitief) does not.
    if (at === -1 || dutchDate_(isoDate_(cell(old, 'datum')), CONFIG.SEASON_YEAR) !== s.date || rosterTime_(cell(old, 'begintijd')) !== s.start) moved = true;
    const index = at === -1 ? table.values.length : at;
    table.values[index] = row;
    keys[index] = key;
    touched[index] = true;
  });
  // First the reading is done, then all writing: reading in between makes Sheets work through every write separately.
  Object.keys(touched).map(Number).forEach(function (i) {
    const row = table.values[i].map(plainText_);
    if (i >= inTab) table.sheet.appendRow(row);
    else table.sheet.getRange(i + 1, 1, 1, row.length).setValues([row]);
  });
  if (moved) sortRoster_(table);
}

/** Takes shifts off the tab; an id that is already gone (someone else removed it) is fine. Call inside withLock_. */
function removeShifts_(ids) {
  const table = rosterTable_();
  const seen = {};
  const rows = ids.map(function (id) { return rosterIndex_(table, String(id || '').trim()); })
    .filter(function (at) { return at !== -1 && !seen[at] && (seen[at] = true); })
    // From the bottom up, so the rows above keep their number.
    .sort(function (a, b) { return b - a; });
  let left = table.values.length - 1;
  rows.forEach(function (at) {
    // Sheets refuses to delete the only row under a frozen header: clear it instead.
    if (left === 1) table.sheet.getRange(2, 1, 1, table.sheet.getLastColumn()).clearContent();
    else table.sheet.deleteRow(at + 1);
    left--;
  });
}

Object.assign(HANDLERS, {
  saveShift: function (body) {
    const by = requireName_(body.name);
    const shift = checkShift_(body);
    return withLock_(function () {
      saveShifts_([shift], by, true);
      return bump_();
    });
  },
  /**
   * Several shifts in one go ("Neem over", ingelicht of definitief voor meer diensten): one time the lock, one time
   * reading the tab. A new shift for someone who already stands there is skipped: that is what was asked for.
   */
  saveShifts: function (body) {
    const by = requireName_(body.name);
    const shifts = (body.shifts || []).map(checkShift_);
    if (shifts.length === 0) throw new Error('Niets om op te slaan.');
    return withLock_(function () {
      saveShifts_(shifts, by, false);
      return bump_();
    });
  },
  removeShift: function (body) {
    requireName_(body.name);
    return withLock_(function () {
      removeShifts_([body.id]);
      return bump_();
    });
  },
  /** Several shifts off the rooster in one go ("Maak leeg"). */
  removeShifts: function (body) {
    requireName_(body.name);
    const ids = body.ids || [];
    if (ids.length === 0) throw new Error('Niets om weg te halen.');
    return withLock_(function () {
      removeShifts_(ids);
      return bump_();
    });
  },
  setNeeded: function (body) {
    requireName_(body.name);
    const entries = (body.entries || []).map(function (e) {
      const date = String(e.date || '').trim();
      const role = String(e.role || '').trim().toLowerCase();
      const part = String(e.part || '').trim().toLowerCase();
      const needed = Number(e.needed);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Kies een dag.');
      if (VOLUNTEER_ROLES.indexOf(role) === -1) throw new Error('Onbekende taak.');
      if (ROSTER_PARTS.indexOf(part) === -1) throw new Error('Onbekend dagdeel.');
      if (!(needed >= 0 && needed <= 99 && Math.floor(needed) === needed)) throw new Error('Vul een heel aantal van 0 tot 99 in.');
      return { date: date, role: role, part: part, needed: needed };
    });
    if (entries.length === 0) throw new Error('Niets om op te slaan.');
    return withLock_(function () {
      const sheet = sheet_('agenda');
      const values = sheet.getDataRange().getValues();
      const headers = values[0].map(function (h) { return String(h).trim().toLowerCase(); });
      const col = { date: headers.indexOf('datum'), role: headers.indexOf('taak'), part: headers.indexOf('dagdeel'), needed: headers.indexOf('nodig') };
      if (col.date === -1 || col.role === -1 || col.needed === -1) throw new Error('Het tabblad Agenda mist de kolom datum, taak of nodig.');
      const added = [];
      let changed = false;
      entries.forEach(function (e) {
        let found = false;
        // Every row of that day, task and dagdeel: the Agenda may hold the same moment twice.
        for (let i = 1; i < values.length; i++) {
          const row = values[i];
          if (dutchDate_(isoDate_(row[col.date]), CONFIG.SEASON_YEAR) !== e.date || String(row[col.role]).trim().toLowerCase() !== e.role) continue;
          if ((col.part === -1 ? '' : String(row[col.part]).trim().toLowerCase()) !== e.part) continue;
          row[col.needed] = e.needed;
          found = true;
          changed = true;
        }
        if (!found) {
          const row = headers.map(function () { return ''; });
          row[col.date] = e.date;
          row[col.role] = e.role;
          if (col.part !== -1) row[col.part] = e.part;
          row[col.needed] = e.needed;
          added.push(row);
        }
      });
      // One write for the column and one for the new rows: a click on "alle dagen" changes some twenty rows.
      if (changed && values.length > 1) {
        sheet.getRange(2, col.needed + 1, values.length - 1, 1).setValues(values.slice(1).map(function (row) { return [row[col.needed]]; }));
      }
      if (added.length) sheet.getRange(sheet.getLastRow() + 1, 1, added.length, headers.length).setValues(added);
      return bump_();
    });
  }
});

// ---------------------------------------------------------------------------
// Dagelijkse roostermail aan de planner: wie heeft er binnenkort een dienst, met telefoonnummer en een klaargezet
// WhatsApp-bericht. De planner stuurt de berichten zelf; dit script appt niemand. Instellingen: CONFIG.ROSTER_MAIL.

/** "06 12345678", "+31 6 12345678" or 612345678 (Sheets dropped the 0) → "31612345678" for wa.me; "" when unusable. */
function rosterWhatsapp_(phone) {
  let digits = String(phone === null || phone === undefined ? '' : phone).replace(/[^\d+]/g, '');
  if (digits.charAt(0) === '+') digits = digits.slice(1);
  else if (digits.indexOf('00') === 0) digits = digits.slice(2);
  else if (digits.charAt(0) === '0') digits = '31' + digits.slice(1);
  else if (/^6\d{8}$/.test(digits)) digits = '31' + digits;
  return /^\d{9,15}$/.test(digits) ? digits : '';
}

/** One shift as it reads in a message: "inpakken van 7:00 tot 9:30 (Aalsmeerderweg 85, Aalsmeer)". */
function rosterShiftText_(shift) {
  const time = ' van ' + shift.start + ' tot ' + shift.end;
  if (shift.role === 'inpakken') return 'inpakken' + time + ' (' + CONFIG.START_ADDRESS + ')';
  if (shift.role === 'autokoerier') return 'bezorgen' + time + ', je vertrekt vanaf ' + CONFIG.START_ADDRESS;
  if (shift.role === 'oliebollenbar') return 'helpen bij de Oliebollenbar' + time + (shift.location ? ' (' + shift.location + ')' : '');
  return VOLUNTEER_ROLE_NAMES[shift.role].toLowerCase() + time;
}

/**
 * De inlogregels onder een bericht (Mark, 7 december): de link, de naam om mee in te loggen en de code van de
 * rol. Dezelfde regels als loginLines in src/lib/loginText.ts. Leeg zonder inpak- of bezorgdienst, of zonder `login`.
 */
function rosterLoginText_(shifts, login) {
  if (!login) return '';
  const roles = [];
  if (shifts.some(function (s) { return s.role === 'inpakken'; })) roles.push('inpakker');
  if (shifts.some(function (s) { return s.role === 'autokoerier'; })) roles.push('bezorger');
  if (!roles.length) return '';
  const names = { inpakker: 'inpakkerscode', bezorger: 'bezorgerscode' };
  const tasks = { inpakker: 'inpakken', bezorger: 'bezorgen' };
  const codeOf = function (r) { return (login.codes && login.codes[r]) || 'de ' + names[r]; };
  const lines = ['Inloggen op het platform: ' + login.link, 'Naam: je eigen voor- en achternaam'];
  if (roles.length === 1) lines.push('Code: ' + codeOf(roles[0]));
  else roles.forEach(function (r) { lines.push('Code voor ' + tasks[r] + ': ' + codeOf(r)); });
  return lines.join('\n');
}

/** The tasks as the rooster calls them. */
const ROSTER_MAIL_TASKS = { inpakken: 'Inpakken', fietskoerier: 'Fietskoerier', autokoerier: 'Bezorgen', oliebollenbar: 'Oliebollenbar' };

/** 0 → "vandaag", 1 → "morgen", 2 → "overmorgen", else "over 3 dagen". */
function rosterWhen_(daysAhead) {
  return ['vandaag', 'morgen', 'overmorgen'][daysAhead] || 'over ' + daysAhead + ' dagen';
}

/**
 * Everything the mail shows for one day: per person their shifts, phone and the message to send.
 * Pure (no Sheet), so it can be previewed: `shifts` as readRoster_ gives them, `volunteers` as readVolunteers_,
 * `login` the link and codes for the login lines ({ link, codes: { inpakker, bezorger } }; null = no login lines).
 */
function rosterMailData_(date, daysAhead, shifts, volunteers, template, login) {
  const day = weekdayLabel_(date);
  const when = rosterWhen_(daysAhead);
  const phones = {};
  volunteers.forEach(function (v) {
    const key = String(v.name || '').trim().toLowerCase();
    // Signed up twice: the latest row with a phone number counts.
    if (key && v.phone) phones[key] = String(v.phone);
  });
  const known = {};
  volunteers.forEach(function (v) { known[String(v.name || '').trim().toLowerCase()] = true; });
  const byName = {};
  const order = [];
  shifts.filter(function (s) { return s.date === date; })
    .sort(function (a, b) { return rosterMinutes_(a.start) - rosterMinutes_(b.start); })
    .forEach(function (s) {
      const key = s.name.trim().toLowerCase();
      if (!byName[key]) { byName[key] = { name: s.name.trim(), shifts: [] }; order.push(key); }
      byName[key].shifts.push(s);
    });
  const people = order.map(function (key) {
    const p = byName[key];
    // Sheets drops the first 0 of a number typed as a number: show it as people know it.
    const phone = /^6\d{8}$/.test(phones[key] || '') ? '0' + phones[key] : phones[key] || '';
    const whatsapp = rosterWhatsapp_(phone);
    // Morning and afternoon of the same task in a row read as one shift: "bezorgen van 9:00 tot 15:00".
    const joined = [];
    p.shifts.forEach(function (s) {
      const last = joined[joined.length - 1];
      if (last && last.role === s.role && last.location === s.location && last.end === s.start) last.end = s.end;
      else joined.push({ role: s.role, location: s.location, start: s.start, end: s.end });
    });
    const list = joined.map(rosterShiftText_).join(' en ');
    const text = String(template || CONFIG.ROSTER_MAIL.message)
      .replace(/\{voornaam\}/g, volunteerFirstName_(p.name))
      .replace(/\{wanneer\}/g, when)
      .replace(/\{dag\}/g, day)
      .replace(/\{diensten\}/g, list.charAt(0).toUpperCase() + list.slice(1));
    // Onder het bericht de inlogregels (link, naam, code van de rol), zoals het platform ze ook meestuurt.
    const loginText = rosterLoginText_(joined, login);
    const message = loginText ? text + '\n\n' + loginText : text;
    return {
      name: p.name,
      phone: phone,
      known: !!known[key],
      shifts: p.shifts.map(function (s) {
        return { label: ROSTER_MAIL_TASKS[s.role] + (s.part ? ' ' + s.part : ''), time: s.start + '–' + s.end, location: s.location, note: s.note };
      }),
      message: message,
      link: whatsapp ? 'https://wa.me/' + whatsapp + '?text=' + encodeURIComponent(message) : ''
    };
  });
  return { date: date, day: day, when: when, people: people, shiftCount: people.reduce(function (n, p) { return n + p.shifts.length; }, 0) };
}

function rosterMinutes_(time) {
  const parts = String(time || '').split(':');
  return (Number(parts[0]) || 0) * 60 + (Number(parts[1]) || 0);
}

function rosterMailSubject_(d) {
  return 'Rooster ' + d.when + ' (' + d.day + '): ' + d.people.length + (d.people.length === 1 ? ' vrijwilliger' : ' vrijwilligers') + ' om te appen';
}

function rosterMailText_(d) {
  const lines = [
    capitalize_(d.when) + ', ' + d.day + ', ' + (d.people.length === 1 ? 'staat er 1 vrijwilliger' : 'staan er ' + d.people.length + ' vrijwilligers') + ' op het rooster.',
    'Hieronder per persoon het telefoonnummer en een bericht dat je kunt sturen. De link opent WhatsApp met het bericht al ingevuld.',
    ''
  ];
  d.people.forEach(function (p) {
    lines.push(p.name + (p.phone ? ' · ' + p.phone : ' · geen telefoonnummer bekend'));
    p.shifts.forEach(function (s) {
      lines.push('  ' + s.label + ' ' + s.time + (s.location ? ' · ' + s.location : '') + (s.note ? ' · opmerking: ' + s.note : ''));
    });
    if (!p.known) lines.push('  Staat niet bij de aanmeldingen.');
    lines.push('  Bericht: ' + p.message);
    if (p.link) lines.push('  WhatsApp: ' + p.link);
    lines.push('');
  });
  lines.push('Het rooster wijzig je op de pagina Rooster van het platform of in het tabblad Rooster van de Sheet.');
  return lines.join('\n');
}

function capitalize_(text) {
  return String(text).charAt(0).toUpperCase() + String(text).slice(1);
}

/** The mail in the house style, within what mail programs can do: tables and inline styles, no images. */
function rosterMailHtml_(d) {
  const font = "font-family:Rockwell,'Rockwell Nova',Georgia,serif;";
  const people = d.people.map(function (p, i) {
    const shifts = p.shifts.map(function (s) {
      return '<div style="' + font + 'font-size:14px;line-height:20px;color:#5c4238;"><b style="color:#261f1f;">' + escapeHtml_(s.label) + '</b> ' + escapeHtml_(s.time) +
        (s.location ? ' · ' + escapeHtml_(s.location) : '') + (s.note ? ' · <i>' + escapeHtml_(s.note) + '</i>' : '') + '</div>';
    }).join('');
    const phone = p.phone
      ? '<a href="tel:' + escapeHtml_(String(p.phone).replace(/[^\d+]/g, '')) + '" style="color:#5c4238;">' + escapeHtml_(p.phone) + '</a>'
      : 'geen telefoonnummer bekend';
    const button = p.link
      ? '<a href="' + escapeHtml_(p.link) + '" style="' + font + 'display:inline-block;background:#261f1f;color:#f9f3d9;font-size:14px;font-weight:bold;text-decoration:none;padding:10px 16px;border-radius:6px;">Open in WhatsApp</a>'
      : '<span style="' + font + 'font-size:13px;color:#6d5a4f;">Geen bruikbaar nummer voor WhatsApp: kopieer het bericht en stuur het zelf.</span>';
    return '<tr><td style="padding:' + (i ? '24px' : '0') + ' 0 0 0;' + (i ? 'border-top:1px solid #ebe1bf;' : '') + '">' +
      '<div style="' + font + 'font-size:18px;line-height:24px;font-weight:bold;color:#261f1f;">' + escapeHtml_(p.name) + '</div>' +
      '<div style="' + font + 'font-size:14px;line-height:20px;color:#5c4238;padding-bottom:6px;">' + phone + (p.known ? '' : ' · staat niet bij de aanmeldingen') + '</div>' +
      shifts +
      '<div style="' + font + 'font-size:14px;line-height:21px;color:#261f1f;background:#fbf3cf;border-radius:6px;padding:12px 14px;margin:12px 0;">' + escapeHtml_(p.message) + '</div>' +
      button +
      '<div style="height:24px;line-height:24px;font-size:0;">&nbsp;</div>' +
      '</td></tr>';
  }).join('');
  return '<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>' +
    '<body style="margin:0;padding:0;background:#f9f3d9;">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f9f3d9;"><tr><td align="center" style="padding:24px 12px;">' +
    '<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#fffdf6;border-radius:10px;"><tr><td style="padding:32px 28px 8px 28px;">' +
    '<div style="' + font + 'font-size:12px;line-height:16px;letter-spacing:1.5px;text-transform:uppercase;font-weight:bold;color:#6d5a4f;">Rooster ' + escapeHtml_(d.when) + '</div>' +
    '<div style="' + font + 'font-size:24px;line-height:30px;font-weight:bold;color:#261f1f;padding:4px 0 8px 0;">' + escapeHtml_(capitalize_(d.day)) + '</div>' +
    '<div style="' + font + 'font-size:15px;line-height:22px;color:#5c4238;padding-bottom:24px;">' +
    (d.people.length === 1 ? 'Er staat 1 vrijwilliger' : 'Er staan ' + d.people.length + ' vrijwilligers') + ' op het rooster. Per persoon staat het bericht klaar; de knop opent WhatsApp met het bericht al ingevuld.</div>' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">' + people + '</table>' +
    '<div style="' + font + 'font-size:12px;line-height:18px;color:#6d5a4f;border-top:1px solid #ebe1bf;padding:16px 0 24px 0;">Het rooster wijzig je op de pagina Rooster van het platform of in het tabblad Rooster van de Sheet. ' +
    'Deze mail komt elke ochtend, alleen als er iemand op het rooster staat.</div>' +
    '</td></tr></table></td></tr></table></body></html>';
}

/**
 * Sends the planner the mail for the day that is `rooster_mail_dagen_vooraf` days ahead. Once per day, unless `force`
 * (testRoosterMail). Returns what happened, as a sentence for the log.
 */
// ---------------------------------------------------------------------------
// Beheer › Rooster: de eerste mail aan wie is ingepland (planningscall 1 december). Wie een komende dienst heeft
// en nog niet is ingelicht, krijgt één mail met al zijn nieuwe dagen, zonder route. Daarna staat achter de
// opmerking van die diensten "[ingelicht 3-12 mail]": zo krijgt niemand de mail twee keer, en zo leest het
// dashboard de status (src/features/rooster/status.ts). Wie geen e-mailadres heeft, slaan we over en melden we terug.

const ROSTER_NOTICE_TASKS = { inpakken: 'inpakken', fietskoerier: 'bezorgen', autokoerier: 'bezorgen', oliebollenbar: 'helpen bij de Oliebollenbar' };

/** De tekst van de mail; `shifts` zoals readRoster_ ze geeft, van één persoon, op datum. Zonder Sheet, dus te testen. */
function rosterNoticeText_(name, shifts) {
  const lines = shifts.map(function (s) {
    return '- ' + weekdayLabel_(s.date) + ': ' + (ROSTER_NOTICE_TASKS[s.role] || 'helpen') + ' van ' + s.start + ' tot ' + s.end +
      (s.role === 'oliebollenbar' ? (s.location ? ' (' + s.location + ')' : '') : ' (' + CONFIG.START_ADDRESS + ')');
  });
  const delivers = shifts.some(function (s) { return s.role === 'autokoerier' || s.role === 'fietskoerier'; });
  return 'Hoi ' + volunteerFirstName_(name) + '!\n\n' +
    'Leuk dat je meehelpt bij Oma Coby\'s Oliebollenbar. Je staat ingepland:\n' + lines.join('\n') + '\n\n' +
    'De avond van tevoren krijg je de definitieve tijden' + (delivers ? ' en je route' : '') + '. ' +
    'Kun je toch niet? Laat het ons zo snel mogelijk weten door op deze mail te antwoorden.\n\n' +
    'Tot dan!\nOma Coby en het hele team';
}

Object.assign(HANDLERS, {
  /**
   * body.ids (optioneel): alleen deze diensten; anders alle komende diensten zonder "[ingelicht".
   * Geeft terug wie een mail kreeg en wie geen e-mailadres heeft.
   */
  notifyPlanned: function (body) {
    requireName_(body.name);
    const only = Array.isArray(body.ids) && body.ids.length ? body.ids.map(String) : null;
    const today = Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd');
    const fresh = readRoster_().filter(function (s) {
      return s.date >= today && !/\[ingelicht/i.test(s.note) && (!only || only.indexOf(s.id) !== -1);
    });
    const emails = {};
    readVolunteers_().forEach(function (v) {
      const key = String(v.name || '').trim().toLowerCase();
      // Signed up twice: the latest row with an address counts.
      if (key && v.email) emails[key] = String(v.email).trim();
    });
    const byName = {};
    const names = [];
    fresh.forEach(function (s) {
      const key = s.name.toLowerCase();
      if (!byName[key]) { byName[key] = []; names.push(key); }
      byName[key].push(s);
    });
    let settings = {};
    try {
      readTab_('settings').forEach(function (r) { settings[String(r.sleutel).trim()] = r.waarde; });
    } catch (err) {
      settings = {};
    }
    const sender = String(settings.rooster_mail_afzender || settings.vrijwilligers_afzender || CONFIG.ROSTER_MAIL.from).trim();
    const sent = [];
    const noAddress = [];
    const failed = [];
    const doneIds = [];
    names.forEach(function (key) {
      const shifts = byName[key].sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : rosterMinutes_(a.start) - rosterMinutes_(b.start); });
      const name = shifts[0].name;
      if (!emails[key]) { noAddress.push(name); return; }
      try {
        sendMailFrom_({ to: emails[key], name: CONFIG.MAIL_SENDER_NAME, replyTo: sender, subject: 'Je staat ingepland bij Oma Coby\'s Oliebollenbar', body: rosterNoticeText_(name, shifts) }, sender);
        sent.push(name);
        shifts.forEach(function (s) { doneIds.push(s.id); });
      } catch (err) {
        console.error('Mail aan ' + name + ' niet verstuurd: ' + err);
        failed.push(name);
      }
    });
    if (doneIds.length === 0) return { sent: sent, noAddress: noAddress, failed: failed };
    const now = new Date();
    const tag = '[ingelicht ' + Number(Utilities.formatDate(now, tz_(), 'd')) + '-' + Number(Utilities.formatDate(now, tz_(), 'M')) + ' mail]';
    const saved = withLock_(function () {
      const table = rosterTable_();
      const col = table.headers.indexOf('opmerking');
      if (col === -1) throw new Error('Het tabblad Rooster heeft geen kolom opmerking.');
      doneIds.forEach(function (id) {
        const at = rosterIndex_(table, id);
        if (at === -1) return;
        const note = String(table.values[at][col] || '').trim();
        if (/\[ingelicht/i.test(note)) return;
        table.sheet.getRange(at + 1, col + 1).setValue(plainText_((note ? note + ' ' : '') + tag));
      });
      return bump_();
    });
    return Object.assign({ sent: sent, noAddress: noAddress, failed: failed }, saved || {});
  }
});

function sendRosterMail_(force) {
  const settings = {};
  try {
    readTab_('settings').forEach(function (r) { settings[String(r.sleutel).trim()] = r.waarde; });
  } catch (err) {
    // No settings tab: CONFIG is used.
  }
  const to = String(settings.rooster_mail_naar === undefined || settings.rooster_mail_naar === '' ? CONFIG.ROSTER_MAIL.to : settings.rooster_mail_naar).trim();
  if (!to) return 'Geen roostermail: er is geen adres ingesteld (rooster_mail_naar).';
  const rawAhead = String(settings.rooster_mail_dagen_vooraf === undefined ? '' : settings.rooster_mail_dagen_vooraf).trim();
  const daysAhead = /^\d$/.test(rawAhead) ? Number(rawAhead) : CONFIG.ROSTER_MAIL.daysAhead;
  const today = Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd');
  if (!force && prop_('ROSTER_MAIL_SENT') === today) return 'Geen roostermail: die van vandaag is al verstuurd.';
  const date = shiftDay_(today, daysAhead);
  const login = { link: String(settings.platform_link || CONFIG.PLATFORM_URL).trim(), codes: loginCodes_() };
  const d = rosterMailData_(date, daysAhead, readRoster_(), readVolunteers_(), String(settings.rooster_app_bericht || '').trim(), login);
  if (d.people.length === 0) return 'Geen roostermail: op ' + d.day + ' staat er niemand op het rooster.';
  const sender = String(settings.rooster_mail_afzender || settings.vrijwilligers_afzender || CONFIG.ROSTER_MAIL.from).trim();
  const from = sendMailFrom_({ to: to, name: CONFIG.MAIL_SENDER_NAME, subject: rosterMailSubject_(d), body: rosterMailText_(d), htmlBody: rosterMailHtml_(d) }, sender);
  if (!force) setProp_('ROSTER_MAIL_SENT', today);
  return 'Roostermail voor ' + d.day + ' verstuurd naar ' + to + (from ? ' vanaf ' + from : ' vanaf het account van het script') + ' (' + d.people.length + ' personen).';
}

/** Time trigger (set by `installeer`): every morning. A failure is logged, never thrown at the trigger. */
function dagelijkseRoosterMail() {
  try {
    console.log(sendRosterMail_(false));
  } catch (err) {
    console.error('Roostermail niet verstuurd: ' + err);
  }
}

/** Kies deze functie bovenin de editor en klik Uitvoeren om de roostermail nu te versturen (ook als hij vandaag al ging). */
function testRoosterMail() {
  const result = sendRosterMail_(true);
  console.log(result);
  return result;
}
