# Google Sheet-koppeling (Apps Script)

Het dashboard praat met de Google Sheet via één Apps Script (`Code.gs`). Zet het script in het bestand
**"oma coby's database"**: daar staan alle tabbladen bij elkaar (bestellingen, vrijwilligers en de tabbladen
van het dashboard). Het tabblad `Uitleg` beschrijft per tabblad wat erin staat.

Gebruik je toch losse bestanden (bijv. de formulierantwoorden in een eigen bestand), zet dan het script in het
bestand met de bestellingen en koppel het vrijwilligersbestand met de Script-eigenschap `VOLUNTEERS_SPREADSHEET_ID`.

Het script:

- leest de bestellingen uit het tabblad **Totaal_lijst bestellingen** (zakelijk, particulier, barter en pop-up); het script schrijft daar alleen bij **Bewerken** en bij een **nieuwe bestelling of pop-upvoorraad** uit het beheer;
- bewaart alles van het dashboard in eigen tabbladen (maakt ze aan als ze ontbreken):
  `Dashboard_Orders`, `Inpakken`, `Gebakken`, `Routes`, `Kosten`, `Historie`, `Instellingen`, `Inpaklog`,
  `Bezorgstatus`, `Agenda`, `Locaties` (opgezochte adressen voor het automatisch indelen), `Zakelijke aanvragen`, `Zakelijke dagen`, `Wall of fame`, `Wijzigingslog`, `Pop-up verkoop` en `Rooster` (de planning: wie staat wanneer, zie hieronder);
- ontvangt zakelijke aanvragen van het bestelformulier (`#/bestellen`), stuurt de klant een kopie en info@ een melding,
  en telt bevestigde aanvragen mee als order (zie `docs/zakelijk-bestellen.md`);
- zet bij bevestigen bedrijven met toestemming op de wall of fame (tabblad Wall of fame) en geeft de logozoeker
  door welke logo's gezocht moeten worden (zie `docs/wall-of-fame.md`);
- leest en schrijft vrijwilligers in het antwoordenblad van het Google Formulier (`Formulierreacties 1`),
  zodat formulier en aanmeldpagina in één lijst terechtkomen;
- zet claims van inpakkers vast met een slot (`LockService`), zodat twee mensen nooit dezelfde order pakken;
- logt elke afgeronde en heropende order met naam en tijd in het tabblad `Inpaklog`;
- berekent routes en kilometers met de ingebouwde Google Maps-dienst (geen API-sleutel nodig): één route per
  bezorger per dagdeel ("rit"), vanaf de loods (`CONFIG.START_ADDRESS`), met `CONFIG.MINUTES_PER_STOP` (15) minuten
  per stop; de laatste rit van de dag eindigt bij het woonadres van de bezorger. Andere vrijwilligers zien de route
  zonder dat woonadres;
- zoekt voor **Routes → Automatisch indelen** de adressen van bestellingen en bezorgers op (Google Maps-geocoder)
  en bewaart ze in `Locaties`, zodat elk adres maar één keer wordt opgezocht. Staat een adres verkeerd, pas het dan
  aan in de bestelling; een oude regel in `Locaties` mag je weggooien;
- berekent per stop de verwachte aankomsttijd (vertrektijd + rijtijd + 5 minuten per stop);
- houdt bij welke stops de bezorgers als afgeleverd hebben afgevinkt (`Bezorgstatus`);
- verstuurt klantbevestigingen vanuit het Google-account van de Sheet (`MailApp`);
- beheert declaraties: ingediend → goedgekeurd of afgekeurd (met reden) → uitbetaald (met datum);
- laat bonnen uitlezen door Claude en bewaart de foto's in Google Drive.

## Installeren (± 15 minuten)

1. Open "oma coby's database" → **Extensies → Apps Script**.
2. Vervang de inhoud van `Code.gs` door [`Code.gs`](./Code.gs) uit deze map.
3. Pas bovenin `CONFIG` aan:
   - `ORDERS_SHEET`: naam van het tabblad met bestellingen (standaard `Totaal_lijst bestellingen`).
   - `COLUMNS`: alleen aanpassen als kolomkoppen veranderen.
   - `START_ADDRESS`: de baklocatie.
   - `SEASON_YEAR`: alleen nodig als er geen tijdstempels in het blad staan.
4. **Projectinstellingen (tandwiel) → Script-eigenschappen**, voeg toe:

   | Eigenschap | Waarde |
   |---|---|
   | `CODE_BEHEER` | een lange, zelfbedachte code voor beheer |
   | `CODE_INPAKKER` | code voor inpakkers |
   | `CODE_BEZORGER` | code voor bezorgers |
   | `CODE_HELPER` | code voor wie op een andere manier helpt (evenementen, techniek): daarmee kun je alleen kosten indienen en zie je verder niets. Leeg laten = geen helpers |
   | `CODE_BAKKER` | de code in de link van het bakkersoverzicht (`#/bakker?k=…`). Niet zelf invullen: het script maakt hem aan zodra beheer op Bakkerij op **Toon de link** klikt; **Nieuwe link maken** vervangt hem |
   | `ANTHROPIC_API_KEY` | API-sleutel van console.anthropic.com (alleen nodig voor het uitlezen van bonnen) |
   | `SHOPIFY_SHOP` | `oma-cobys-olliebollenbar.myshopify.com` (voor de stand van de Partypot) |
   | `WALL_CALLBACK_SECRET` | lang willekeurig geheim voor de logozoeker van de wall of fame (de dagelijkse taak, of n8n): daarmee haalt hij de zoeklijst op en meldt hij een gevonden logo terug. Leeg = geen logozoeker; beheer zet logo's dan zelf |
   | `WALL_N8N_WEBHOOK` | optioneel: productie-URL van de n8n-webhook uit `automation/wall-of-fame`, als logo's meteen na het bevestigen gezocht moeten worden |
   | `SHOPIFY_TOKEN` | Admin API-token: Shopify-beheer → Instellingen → Apps → Apps ontwikkelen → eigen app met alleen `read_orders` |
   | `VOLUNTEERS_SPREADSHEET_ID` | Alleen nodig als de formulierantwoorden in een **ander** bestand staan. Het ID is het lange stuk in de URL tussen `/d/` en `/edit`. Zet het hier en niet in de code: de repo is openbaar. |

5. Kies bovenin de editor de functie **`installeer`** en klik **Uitvoeren** (één keer; geef toestemming).
   Daarmee komen ook nieuwe formulierinzendingen, ingevoegde/verwijderde rijen, sorteren en plakken
   direct door in het platform. Nog eens uitvoeren kan geen kwaad.
6. **Implementeren → Nieuwe implementatie → Web-app**
   - Uitvoeren als: **Ik**
   - Wie heeft toegang: **Iedereen**
   - Geef toestemming voor Sheets, Gmail (versturen), Drive, Maps en externe verzoeken.
7. Kopieer de web-app-URL (eindigt op `/exec`).
8. In GitHub → **Settings → Secrets and variables → Actions → New repository secret**:
   `VITE_APPS_SCRIPT_URL` = die URL. Push of start de deploy-workflow opnieuw.

Lokaal testen kan met `VITE_APPS_SCRIPT_URL=... npm run dev` (of zet hem in `.env`).

Na elke wijziging aan `Code.gs`: **Implementeren → Implementaties beheren → bewerken → Nieuwe versie**,
anders draait de oude versie.

## Kolommen in Totaal_lijst bestellingen

| Kolom | Gebruikt voor |
|---|---|
| `Unique ID` | ordernummer en besteldatum (tijdstempel) voor de tussenstand |
| `Type` (Zakelijk / Barter / Particulier / Pop-up) | soort: Zakelijk en Barter (en leeg) zijn regulier; Pop-up is extra voorraad zonder vaste koper |
| `Info` | e-mailadres voor de klantbevestiging |
| `Afhalen/Bezorgen`, `Pick up locatie` | afhaalorders komen niet in de routes |
| `Datum` ("18 december") | leverdag; het jaar komt uit de tijdstempels |
| `Bezorglocatie` | adres voor de route (mag in één cel) |
| `Naam onderneming`, `Contactpersoon`, `Contactpersoon telefoonnummer` | inpakken, bezorgen, bevestiging |
| `MET krenten`, `ZONDER krenten` | aantallen |
| `Comments` | opmerkingen beoordelen |
| `Flyers`, `Dozen #`, `Zakjes #` | getoond bij inpakken en bezorgen |
| `Bezorgmoment` (optioneel) | getoond bij de bezorger |
| `Bezorger` (optioneel) | wordt anders in het dashboard ingedeeld (Routes → Bezorgers indelen) |

Een omzetkolom is er niet: de tussenstand rekent met `prijs_per_oliebol` uit het tabblad `Instellingen`.

## Vrijwilligers (Google Formulier)

Het script leest het tabblad `Formulierreacties 1` (instelbaar via `CONFIG.VOLUNTEERS_SHEET`) en herkent de kolommen
aan het begin van de vraag, bijv. "Op welke dag(en) kan je helpen als fietskoerier?". Extra kolommen achteraan
mogen blijven staan. Aanmeldingen via de aanmeldpagina (`#/aanmelden`) worden in hetzelfde tabblad toegevoegd,
in dezelfde kolommen en hetzelfde formaat als het formulier ("Vrijdag 18 december: middag").

- De aanmeldpagina zet vijf extra kolommen achteraan zodra ze voor het eerst gevuld worden: *Hoe aangemeld*,
  *Mag ingedeeld worden waar nodig*, *Maximaal aantal dagen*, *Herinnering 24 uur van tevoren* en *Rijbewijs*
  (zie `docs/vrijwilligers-aanmelding.md`). Rijen uit het Google Formulier laten die leeg.
- De pagina's Vrijwilligers en Rooster lezen de beschikbaarheid uit deze aanmeldingen. Het definitieve rooster staat in het tabblad `Rooster`.
- Inpakkers en bezorgers zien alleen namen en dagen; telefoon, e-mail en opmerkingen ziet alleen beheer.
- De dagen op de aanmeldpagina staan in `src/config.ts` (`SIGNUP_OPTIONS`), het aantal benodigde mensen per
  taak per dag(deel) in `STAFFING_TARGETS`. Daarmee kleurt de bezettingskalender en stelt de aanmeldpagina
  rustige momenten voor (de aanmeldpagina krijgt alleen aantallen, geen namen).
- Vult iemand een adres in, dan voegt het script achteraan een kolom `Adres` toe (het 2025-formulier had die niet).
- Beheer kan een aanmelding **uitzetten** (Vrijwilligers → naam → *Aanmelding uitzetten*; actie `setVolunteerActive`,
  alleen beheer), bijvoorbeeld als iemand zich twee keer heeft aangemeld. Het script zet dan achteraan een kolom `Actief`
  met `nee`. De rij blijft staan (de wijzigcode blijft werken), maar telt nergens meer mee: niet in Vrijwilligers, het
  Rooster, Routes, de roostermail of de aantallen op de aanmeldpagina. Beheer ziet zo'n rij onder *Uitgezet* en kan hem
  weer aanzetten (`ja`). In de Sheet zelf `nee` typen in die kolom werkt ook.
- Beheer kan een aanmelding ook **aanpassen** (Vrijwilligers → naam → *Aanmelding aanpassen*; actie `volunteerEditToken`,
  alleen beheer): het script geeft de wijzigcode van die rij terug (een rij van het oude formulier krijgt er dan een) en het
  platform opent `#/aanmelden?wijzig=…`, hetzelfde formulier als "Mijn aanmelding wijzigen". Opslaan gaat via `updateVolunteer`,
  dus de vrijwilliger krijgt de mail "Je wijziging is binnen" en planning@ de melding met wat het was.

Het Google Formulier blijft gewoon werken; je kunt het naast de aanmeldpagina gebruiken of de aanmeldpagina
in de plaats ervan delen.

## Tabbladen die je zelf vult

- **Agenda**: per dag, taak en dagdeel hoeveel mensen er nodig zijn, en voor de Oliebollenbar hoe laat de helpers er moeten zijn. Welke dagen er op de aanmeldpagina staan, en de tijden van inpakken en bezorgen, staan vast in het platform (`src/config.ts`: `SEASON_WORKDAYS`, `SHIFT_TIMES`, `BAR_EVENTS`):

  | datum | taak | dagdeel | tijd | locatie | nodig |
  |---|---|---|---|---|---|
  | 2026-12-29 | inpakken | | | | 4 |
  | 2026-12-30 | autokoerier | ochtend | | | 3 |
  | 2026-12-09 | oliebollenbar | | 13:30–17:30 | | 6 |

  - `taak` is `inpakken`, `autokoerier` of `oliebollenbar`. De fietskoerier doet niet meer mee; regels met `fietskoerier` worden overgeslagen.
  - `dagdeel` is `ochtend`, `middag`, `avond` of leeg (hele dag).
  - `datum` mag ook "26 december" zijn.
  - `nodig` leeg = standaard (4); `0` = niemand nodig op dat moment. De pagina **Rooster** vult deze kolom als de planner per dag instelt hoeveel mensen er nodig zijn (en voegt een regel toe als het moment er nog niet staat).
  - `tijd` telt alleen bij `oliebollenbar`, op een dag met een evenement uit `BAR_EVENTS`: dan zien vrijwilligers die tijd op de aanmeldpagina ("Aanwezig 13:30–17:30", onder de tijd van het evenement zelf) en krijgt een nieuwe dienst op het Rooster die tijd. Leeg of onleesbaar = de tijd uit het platform. Diensten die al op het Rooster staan houden hun tijd; pas die op het Rooster per persoon aan. Bij inpakken en bezorgen doet `tijd` niets.
  - Het script vult de agenda de eerste keer met 15–24 en 27–31 december. Daarna pas je hem gewoon in de Sheet aan; de aanmeldpagina en het Rooster volgen bij de volgende keer laden.
  - Aanmeldingen bewaren de gekozen tekst ("Woensdag 30 december: middag"). Verander je een moment waarvoor al mensen zijn aangemeld, dan tellen die niet meer mee voor het nieuwe moment.
- **Historie**: één regel per dag van eerdere jaren: `jaar`, `datum` (JJJJ-MM-DD), `bestellingen`, `oliebollen`, `omzet`.
  Totalen per week of per seizoen mogen ook (zet dan de laatste dag van die periode als datum).
- **Instellingen** (`sleutel`, `waarde`):
  - `prijs_per_oliebol` (bijv. `0,95`) als de Sheet geen bedrag per order heeft;
  - `km_vergoeding` (bijv. `0,23`), dan toont Kosten per bezorger het bedrag voor de gereden routekilometers;
  - zakelijk bestellen (leeg = standaard uit `CONFIG.BUSINESS`): `zakelijk_btw` (9),
    `zakelijk_minimum` (50), `zakelijk_maximum` (10000, meer gaat via de mail), `zakelijk_bezorgen_zone1` (10), `zakelijk_bezorgen_zone2` (25), `zakelijk_bezorgen_zone3_vast` (25: het vaste tarief van zone 3), `zakelijk_bezorgen_per_km` (0,35: komt er in zone 3 per km bovenop, op aanvraag, tot `zakelijk_bezorgen_vast_vanaf`, 500 oliebollen), `zakelijk_zone1_plaatsen` en `zakelijk_zone2_plaatsen` (de plaatsen per zone met een komma ertussen; leeg = de lijst uit `CONFIG.BUSINESS.zones`; elke andere plaats is zone 3; zie `docs/zakelijk-bestellen.md`), `zakelijk_toeslag_voor_10` (20: vóór 10:00 is een aanvraag;
    let op: staat hier nog 10 uit vorig jaar, maak het dan 15 of maak het vak leeg), `zakelijk_werkdagen_vooraf` (3 werkdagen van tevoren bestellen),
    `zakelijk_sluiting` (`2026-12-28 12:00`: daarna is zakelijk bestellen dicht),
    `zakelijk_pakket_brons` (50, Schuifelpartner), `zakelijk_pakket_zilver` (150, Danspartner), `zakelijk_pakket_goud` (500,
    Polonaisepartner): vanaf die aantallen geldt het pakket. Feestpartner (alleen als de klant hem kiest):
    `zakelijk_feest_minimum` (510), `zakelijk_feest_prijs` (2500 excl. btw), `zakelijk_feest_prijs_groot` (3100),
    `zakelijk_feest_gasten_groot` (60: vanaf zo veel gasten de hogere prijs), `zakelijk_feest_korting` (1: zo veel euro per
    oliebol gaat van de feestprijs af, tot € 0) en `zakelijk_feest_btw` (21, nog te bevestigen),
    `zakelijk_email`, `zakelijk_telefoon` (06 45 44 35 09) en `zakelijk_melding_naar` (wie bij elke nieuwe
    aanvraag direct een mail krijgt; leeg = info@, meerdere adressen met een komma).
  - de Partypot: `partypot_doel` (3000 euro), `partypot_shopify_vanaf` (standaard 1 september van het seizoen) en
    `partypot_shopify_product` (`Doneer`: elke Shopify-regel waarvan de naam zo begint telt mee). Zonder `SHOPIFY_SHOP`
    en `SHOPIFY_TOKEN` telt de stand alleen het zakelijke formulier.
    De prijs per oliebol (€ 2,29 excl. btw, uit het zakelijk concept 2026) staat vast in `CONFIG.BUSINESS.price`; een regel `zakelijk_prijs` in
    Instellingen telt niet meer mee. De oude `zakelijk_uren_vooraf` en `zakelijk_dagen_vooraf` ook niet.
  - De bevestigingsmail van een zakelijke bestelling is opgemaakt (HTML, met een tekstversie erbij). De plaatjes komen uit
    `public/mail` op de GitHub Pages-site (`CONFIG.BUSINESS.mailImages`) en gaan als bijlage in de mail mee, zodat ze ook
    zonder "afbeeldingen laden" te zien zijn. Lukt het ophalen niet, dan gaat de mail zonder plaatjes. Voorbeeld bekijken:
    `node apps-script/mail-preview.mjs`, dan `docs/mail-zakelijke-bevestiging.html` openen.
- **Zakelijke dagen** (`datum`, `soort`, `tijd`, `open`): de dagen op het zakelijke bestelformulier. `soort` is `bezorgen`
  (afhalen kan niet meer; rijen met `afhalen` tellen niet mee); `open` = `nee` sluit een dag zonder hem te wissen. Het script
  vult het tabblad de eerste keer met de dagen uit Marks formulier (14–31 december en 4–8 januari).

## Kosten en declaraties

Een vrijwilliger dient een declaratie in met bon, bedrag en IBAN. Daarna:

- de vrijwilliger ziet onder **Mijn declaraties** alleen zijn eigen declaraties, op naam waarmee hij inlogt, met de status en het IBAN afgeschermd (`•••• 4300`);
- beheer keurt goed of af (afkeuren vraagt een reden) en markeert als uitbetaald met de datum;
- alleen beheer ziet de volledige IBANs en kan de status wijzigen.

De tabel `Kosten` krijgt daarvoor de kolommen `iban`, `status`, `reden`, `beoordeeld_door`, `beoordeeld_op` en `uitbetaald_op`; het script voegt ze zelf toe. Bestaande regels zonder status tellen als "ingediend".

## Bestellingen bewerken en het wijzigingslog

Op **Bestellingen → Bewerken** past beheer een bestelling aan. Het script (`updateOrder`):

- schrijft de nieuwe waarden in de bron: `Totaal_lijst bestellingen` (alleen de gewijzigde cellen; `Datum volledig` en `TOTAAL` gaan mee, tenzij daar een formule staat), of `Zakelijke aanvragen` voor een bevestigde zakelijke aanvraag (het bedrag wordt dan opnieuw berekend);
- weigert de wijziging als iemand anders de bestelling net heeft aangepast ("Ververs en probeer het opnieuw");
- zet een (deels) ingepakte order terug naar "opnieuw inpakken" als de aantallen veranderen, en haalt de bezorger weg als de leverdatum verandert;
- legt elke wijziging vast in het tabblad **`Wijzigingslog`**: tijd, soort, bestelling, veld, oud, nieuw, door, rol, toelichting. Ook wijzigingen in de opmerking komen erin.

Inpakkers en bezorgers zien welke velden zijn gewijzigd, maar niet de oude en nieuwe adresgegevens. Bij "Na de actie" wordt het log gewist.

**Tekst blijft tekst.** Een cel die met `=`, `+` of `-` begint leest Sheets als formule of getal: zo werd het
telefoonnummer "+31 6 …" van een pop-upbestelling `#ERROR!` (7 december). Alles wat het platform in de Sheet schrijft
gaat daarom door `plainText_`: begint een tekst met zo'n teken, dan komt er een apostrof voor. Die is in de Sheet
onzichtbaar en komt bij het lezen niet terug. Dit geldt voor nieuwe bestellingen, bewerkingen, contact bij aflevering,
het rooster, de bakkerij en alle dashboard-tabbladen. Een nummer dat al als `#ERROR!` in de Sheet staat, herstel je
zelf: typ in die cel `'+31 6 …` (met apostrof) of `06 …`.

## Klantbevestiging en het tabblad Bevestigd

- **Versturen per e-mail** (`sendConfirmation`) verstuurt de mail met `MailApp`. Pas als dat lukt, wordt in `Dashboard_Orders` vastgelegd: `bevestiging_status` = `verzonden`, `bevestiging_verzonden_op` (tijdstip), `bevestiging_verzonden_naar` (adres).
- Lukt het niet (ongeldig adres, dagquotum op, storing), dan wordt `bevestiging_status` = `mislukt`, met de fout in `bevestiging_fout` en het tijdstip in `bevestiging_poging_op`. De order blijft dan uit **Bevestigd** en de fout staat bij de order. Een mislukte nieuwe poging maakt een eerder verstuurde mail niet ongedaan.
- **Bevestigd zonder mail** (`markConfirmed`): beheer heeft het al met de klant afgesproken (telefonisch, per eigen mail, via WhatsApp of persoonlijk). Dan wordt `bevestiging_status` = `handmatig`, met het tijdstip in `bevestiging_verzonden_op` en de manier in `bevestiging_verzonden_naar`. Terugzetten kan; een echt verstuurde mail blijft `verzonden`.
- Orders met `verzonden` of `handmatig` staan op het tabblad **Bevestigd**. Dat staat los van *Beoordeeld* (de opmerking) en van een opgeslagen concept.
- Bestaande regels met `verzonden` (van vóór deze versie) tellen gewoon mee, met hun tijdstip. De nieuwe kolommen komen er vanzelf bij.
- Pogingen staan ook in het wijzigingslog (veld *Bevestigingsmail*).
- Het e-mailadres pas je aan via **Bewerken → E-mail** (kolom `Info`).

Let op: "verzonden" betekent dat Gmail de mail heeft aangenomen. Een mail die later terugkomt (bounce) ziet het script niet; die komt binnen in de mailbox van het account dat het script draait.

## Bakkerij (beheer)

De pagina **Bakkerij** (alleen beheer) opent op de leverdag van morgen: een dag van tevoren zet je de bestellijst klaar en stuur je hem naar de bakker. Je deelt de aantallen van een leverdag (met, zonder, totaal; pop-upvoorraad telt mee) via WhatsApp, e-mail of het deelmenu van de telefoon, of je kopieert het bericht en plakt het zelf in een chat. In het veld **Opmerking voor de bakker** typ je wat erbij moet; dat gaat in het bericht mee. Elke keer delen legt het script vast (`logBakeShare`, alleen beheer) in het tabblad **`Bakkerij doorgegeven`**: `id`, `leverdatum`, `met`, `zonder`, `totaal`, `kanaal` (`whatsapp`, `email`, `deelmenu` of `gekopieerd`), `door`, `verzonden_op`, `opmerking`. De kolom `opmerking` voegt het script zelf toe aan een bestaand tabblad. Veranderen de aantallen daarna, dan toont het platform het verschil per product en kun je opnieuw delen.

Optioneel in **Instellingen**: `bakkerij_whatsapp` (telefoonnummer, bijv. `06 12345678`) en `bakkerij_email`. Dan gaat het bericht meteen naar de bakkerij; anders kies je bij het delen zelf de ontvanger.

Let op: bij WhatsApp en e-mail wordt het delen vastgelegd op het moment dat je op de knop drukt (het platform kan niet zien of je het bericht daarna echt verstuurt). Bij het deelmenu van de telefoon pas als je een app kiest; sluit je het menu, dan wordt niets vastgelegd. Na kopiëren leg je het zelf vast met "Verstuurd? Leg vast als doorgegeven".

## Contact bij aflevering

Standaard is het contact op het afleveradres de contactpersoon van de klant: de kolommen `Contactpersoon` en `Contactpersoon telefoonnummer` (of `contactpersoon`/`telefoon` van een zakelijke aanvraag). Op **Bestellingen → Contact bij aflevering** past beheer dat per bezorging aan, met naam, telefoon en een opmerking (bijv. "bel bij aankomst") (`setDeliveryContact`, alleen beheer). Dat staat in `Dashboard_Orders` (`afl_contact_naam`, `afl_contact_telefoon`, `afl_contact_opmerking`, `afl_contact_eigen`); de bron blijft ongemoeid. "Terug naar contact van de klant" maakt het weer leeg. Elke wijziging staat in het wijzigingslog (naam en telefoon alleen zichtbaar voor beheer). Inpakken, Routes, Bezorgen en de pakbon tonen het contact, met een klikbaar telefoonnummer.

## Gebakken aantallen goedkeuren (Bakkerij)

Op **Bakkerij** keurt beheer per leverdag goed hoeveel er echt gebakken is, per product (met en zonder), naast wat de bestellingen nodig hebben (`approveBaked`, alleen beheer). Elke goedkeuring is een nieuwe regel in **`Bakkerij goedkeuringen`**: `id`, `leverdatum`, `met`, `zonder`, `totaal`, `benodigd_met`, `benodigd_zonder`, `soort` (`goedkeuring`, `correctie` of `overgenomen`), `toelichting`, `door`, `goedgekeurd_op`. De laatste regel per dag telt.

- Na goedkeuring ligt een dag vast. Een correctie kan, maar vraagt een reden en komt als nieuwe regel met naam en tijdstip; eerdere regels blijven staan.
- Keuren twee mensen tegelijk goed, dan wordt de tweede geweigerd ("Ververs en kijk of een correctie nodig is").
- Inpakken toont de goedgekeurde aantallen alleen nog (met "goedgekeurd door … om …"); "nog bakken" telt daarvan af. Invullen op het inpakscherm kan niet meer (`setBaked` is weg).
- **Oude aantallen** uit het tabblad `Gebakken` (van het inpakscherm, zonder naam) staan als *Overgenomen van Inpakken* op Bakkerij. Bij de eerste goedkeuring zet het script ze één keer als regels in `Bakkerij goedkeuringen`; daarna keur je ze op naam goed (zonder reden). Het tabblad `Gebakken` blijft bestaan en volgt de laatste goedkeuring.

## Inpakken › Opmerkingen

Op de pagina Inpakken staat het tabblad **Opmerkingen**: per bestelling de wijzigingen uit het `Wijzigingslog` die voor het inpakken tellen (aantallen, datum, soort, naam, bezorgen/afhalen, adres, opnieuw inpakken, nieuwe bestelling) en de opmerking zoals inpakkers die zien. Inpakkers en beheer vinken een item af als verwerkt (`setPackNoteDone`). Dat staat in het tabblad **`Inpak opmerkingen`** (`item_id`, `order_id`, `verwerkt_door`, `verwerkt_op`).

`item_id` is `wijziging|<order>|<tijd>` of `opmerking|<order>|<code van de tekst>`. Een nieuwe wijziging (of een aangepaste opmerking) krijgt dus een nieuw item en staat weer open. Terugzetten kan ook (de cellen worden dan leeg).

## Particulier en pop-upvoorraad

- **+ Bestelling** en **+ Pop-upvoorraad** op de pagina Bestellingen zetten een nieuwe regel onderaan `Totaal_lijst bestellingen` (`createOrder`). Pop-upvoorraad krijgt een nummer `POP-001`, `POP-002`, …; andere bestellingen `OB-001`, …. Pop-upvoorraad gaat standaard mee met wie de pop-up doet (*Afhalen*, niet in de routes). Kies je **Bezorgen op de pop-up**, dan vul je adres, contactpersoon en telefoon in: dan is het een gewone stop in Routes, met het blok *Contact bij aflevering* (Mark, 7 december).
- **+ Bestelling** met soort *Zakelijk* vraagt alles wat het zakelijke bestelformulier vraagt (pakket, waarvoor, bezorgmoment met vóór 10:00, zone, factuur-e-mail, factuuradres, referentie, Partypot, wall of fame, certificaat, LinkedIn-badge, herkomst). `createBusinessOrder` zet hem in `Zakelijke aanvragen` als *bevestigd* (met wie en wanneer), met dezelfde prijzen als het formulier en zonder mails. De besteltermijn, de sluitingsdatum, het minimum en de tientallen gelden hier niet; een compleet adres, een dag en de naam wel.
- Bij een nieuwe bestelling kiest beheer of de klant straks een bevestigingsmail krijgt, of dat het al is afgesproken: dan staat hij meteen op **Bevestigd** (zonder mail).
- De soort van een bestaande bestelling pas je aan via **Bewerken → Soort** (of direct in de kolom `Type`).
- Per pop-up legt beheer vast hoeveel er verkocht is (`setPopupSales`). Dat staat in het tabblad **`Pop-up verkoop`** (`order_id`, `met_verkocht`, `zonder_verkocht`, `bedrag`, `bijgewerkt_door`, `bijgewerkt_op`) en in het wijzigingslog. Is `bedrag` leeg, dan rekent de tussenstand met `prijs_per_oliebol`.
- Tussenstand en omzet tellen van een pop-up alleen het verkochte deel; bakken en inpakken tellen de hele voorraad.

## Na de actie: persoonsgegevens verwijderen

Onder **Vrijwilligers → Na de actie** kan beheer met één knop (na het typen van VERWIJDER) alles wissen wat de toestemmingstekst belooft:

- alle aanmeldingen in `Formulierreacties 1`;
- in `Totaal_lijst bestellingen`: contactpersoon, telefoon, e-mail (`Info`), adres (`Bezorglocatie`) en opmerkingen (`Comments`);
- namen in de dashboardtabbladen, IBANs in `Kosten`, de routes, de opgezochte adressen in `Locaties`, en de bonfoto's in de Drive-map.

Aantallen, bedragen en datums blijven staan, zodat de tussenstand van volgend jaar kan vergelijken. Maak eventueel eerst een kopie van de Sheet.

## Rooster (wie staat wanneer)

Op de pagina **Rooster** (alleen beheer) stelt de planner per dag in hoeveel mensen een dienst nodig heeft en zet
vrijwilligers op een dienst. Het script bewaart dat op twee plekken:

- **Tabblad `Rooster`**: één regel per ingeplande dienst, met de definitieve tijden. Dit is de planningssheet.

  | id | datum | weekdag | taak | dagdeel | begintijd | eindtijd | vrijwilliger | locatie | opmerking | ingepland_door | bijgewerkt_op |
  |---|---|---|---|---|---|---|---|---|---|---|---|
  | R3f9a1c2 | 2026-12-07 | maandag | inpakken | | 07:00 | 09:30 | Ria de Vries | | | Raquel | 2026-11-30 10:12:00 |
  | R8b21d04 | 2026-12-09 | woensdag | oliebollenbar | | 13:00 | 17:30 | Lotte Bos | Olieborrel, Het Amstelhuis | | Raquel | 2026-11-30 10:14:00 |

  - Het script houdt het tabblad op volgorde van dag en begintijd.
  - Met de hand bijwerken mag: pas een tijd aan, of typ een regel erbij met `datum`, `taak`, `begintijd`, `eindtijd`
    en `vrijwilliger` (laat `id` leeg; het platform vult hem in zodra je de dienst daar wijzigt).
  - De vrijwilliger staat er met naam, niet met een rijnummer: dat verschuift als iemand een aanmelding verwijdert.
  - *Persoonsgegevens verwijderen* (pagina Vrijwilligers) leegt ook dit tabblad.
- **Kolom `nodig` in het tabblad `Agenda`**: hoeveel mensen een dienst op een dag nodig heeft (`setNeeded`).

Acties (alleen beheer): `saveShift` (inplannen, verplaatsen, tijden wijzigen), `removeShift` en `setNeeded`.
Zie `docs/rooster.md` voor het scherm.

## Als het druk is: opslaan met een slot

Het script slaat één wijziging tegelijk op (`withLock_`). Komt het slot binnen 20 seconden niet vrij, dan zegt het
*Het is even druk* en is er niets opgeslagen. Het platform probeert het dan zelf nog twee keer, behalve bij acties die
eerst mailen. Blijft een antwoord van Google weg, dan gaat alleen een actie opnieuw die twee keer uitvoeren kan zonder
dat er iets dubbel komt te staan (`mayRetry` in `src/data/backend.ts`). Meer diensten tegelijk gaan in één verzoek:
`saveShifts` (`shifts`) en `removeShifts` (`ids`); kent het geplaatste script die nog niet, dan één voor één.

Blijft het traag, zet dan de script-eigenschap `STAND_WACHTEN` op `ja`: open platforms lezen de Sheet dan niet meer
allemaal tegelijk na een wijziging.

## Printstation (labels vanaf de telefoon naar de DYMO)

Inpakkers ronden af op hun telefoon; de laptop in de loods met de DYMO heeft de pagina **Printstation** open en
print de labels. Zie `docs/printstation.md` voor het scherm en het klaarzetten van de laptop.

- **Tabblad `Printopdrachten`** (maakt het script zelf aan): `id`, `order_id`, `met_dozen`, `zonder_dozen`,
  `aangevraagd_door`, `aangevraagd_op`, `geprint_op`, `geprint_door`, `fout`. Leeg `geprint_op` = wacht op het
  station; `fout` gevuld = printen mislukte daar (de telefoon ziet de reden). Het platform krijgt de laatste 60.
- **Script-eigenschap `PRINTSTATION`**: `{"name","device","at","ms"}`, de hartslag van het station (elke minuut terwijl
  het aan staat); leeg als het uit staat. *Persoonsgegevens verwijderen* maakt hem ook leeg.
- Acties (inpakker en beheer): `requestLabels` (`orderId`, `met`, `zonder`, of `items: [...]` voor een hele dag),
  `claimPrintJobs` (`ids`: alleen wat nog niemand nam komt terug, zodat twee stations nooit dubbel printen),
  `setPrintError` (`ids`, `error`; `""` haalt de fout weg), `stationHeartbeat` (`device`) en `stationOff`.
- Elke actie hoogt de versie op. De hartslag doet dat alleen als het station aangaat (of een ander station het
  overneemt), niet elke minuut: elke nieuwe versie laat alle open platforms de hele Sheet opnieuw lezen, en dat maakte
  opslaan zo traag dat het soms mislukte (22 december). De laatste hartslag krijgen de pagina's elke minuut mee.

## Dagelijkse roostermail aan de planner

Elke ochtend rond 7:00 mailt het script de planner wie er **de volgende dag** op het rooster staat: per persoon het
telefoonnummer, de diensten met tijden, een klaargezet bericht en een knop die WhatsApp opent met dat bericht al
ingevuld. De planner stuurt de berichten zelf; het script appt niemand. Staat er niemand op het rooster, dan komt er
geen mail. Voorbeeld: [`docs/mail-rooster.html`](../docs/mail-rooster.html).

**Aanzetten:** voer na het plaatsen van `Code.gs` de functie **`installeer`** één keer opnieuw uit; die zet de
dagelijkse trigger. Met **`testRoosterMail`** (kiezen bovenin de editor, Uitvoeren) stuur je de mail meteen.

Instellen in het tabblad **Instellingen** (`sleutel`, `waarde`); zonder regel geldt de standaard uit `CONFIG.ROSTER_MAIL`:

| Sleutel | Standaard | Wat |
|---|---|---|
| `rooster_mail_naar` | `planning@omacobysoliebollenbar.nl` | wie de mail krijgt |
| `rooster_mail_afzender` | de afzender van de vrijwilligersmails (`vrijwilligers_afzender`, anders planning@) | het afzenderadres. Het moet in Gmail van het account achter het script onder Instellingen → Accounts → *Verzenden als* staan; anders gaat de mail vanaf dat account zelf |
| `rooster_mail_dagen_vooraf` | `1` | hoeveel dagen voor de dienst: `1` is de dag ervoor, `0` de dag zelf, `2` twee dagen ervoor |
| `rooster_app_bericht` | zie `CONFIG.ROSTER_MAIL.message` | de tekst van het WhatsApp-bericht, met `{voornaam}`, `{wanneer}` (morgen), `{dag}` (woensdag 9 december) en `{diensten}` |
| `platform_link` | `CONFIG.PLATFORM_URL` | de link in de inlogregels onder het bericht |

Onder elk bericht staan de **inlogregels** (Mark, 7 december): de link naar het platform, "Naam: je eigen voor- en
achternaam" en de code van de rol (`CODE_INPAKKER` bij inpakken, `CODE_BEZORGER` bij bezorgen; `rosterLoginText_`).
Dezelfde regels staan onder de berichten op de pagina's Routes en Rooster; daarvoor krijgt beheer die twee codes mee in
de stand van het platform (`loginCodes` in `viewFor_`). Inpakkers, bezorgers en helpers krijgen ze niet.

Het telefoonnummer komt uit de aanmelding met dezelfde naam als in het rooster. Zonder bruikbaar nummer staat het
bericht er wel, zonder knop. Het uur van verzenden (`CONFIG.ROSTER_MAIL.hour`) wijzig je in de code; voer daarna
`installeer` opnieuw uit.

## Realtime

Elke wijziging verhoogt een versienummer. Het dashboard vraagt elke 3 seconden "iets nieuw sinds versie X?";
het antwoord is klein als er niets veranderd is, en bevat meteen de nieuwe stand als er wel iets veranderd is.
Wijzigingen in de Sheet zelf verhogen het versienummer ook:

| Wat er in de Sheet gebeurt | Trigger | Zichtbaar in het platform |
|---|---|---|
| Een cel typen of aanpassen (elk tabblad) | `onEdit` (werkt altijd) | binnen een paar seconden |
| Rijen invoegen/verwijderen, sorteren, plakken | `bijWijziging` (na `installeer`) | binnen een paar seconden |
| Nieuwe bestelling of aanmelding via Google Formulier | `bijFormulier` (na `installeer`) | binnen een paar seconden |
| Iets anders (formules, import, ander script) | — | uiterlijk na 5 minuten |

**Snelheid.** Het script bouwt de stand (alle tabbladen samen) één keer per versie op en bewaart die 5 minuten
in de scriptcache (`CacheService`). Openen en verversen leest dan niets uit de Sheet; alleen na een wijziging
wordt de stand opnieuw opgebouwd. Het platform onthoudt in de browser de laatst bekende stand, zodat een pagina
direct opent en daarna op de achtergrond bijwerkt ("Bijwerken…" → "Live"). Bij uitloggen wordt die gewist.

Je kunt dus in elk tabblad met de hand corrigeren: een bezorger in `Dashboard_Orders`, een claim in `Inpakken`,
aantallen in `Gebakken`, de prijs in `Instellingen`. Pas alleen de kolomnamen in rij 1 niet aan.
Order-ID's (de eerste kolom) houdt het script als tekst, zodat Sheets er geen datum van maakt.

## Privacy

- Klantgegevens zijn in het dashboard alleen zichtbaar na inloggen met een toegangscode. Kies lange codes en wissel ze na de actie.
- Zet de Google-bestanden zelf op **Delen → Algemene toegang → Beperkt**. Het script heeft geen openbare link nodig.
- Alleen **beheer** ziet aanmeldingen van vrijwilligers en de kostenlijst.
- Verwijder na de actie de aanmeldingen en (zo nodig) de bonnenmap in Drive; dat staat in de toestemmingstekst.
