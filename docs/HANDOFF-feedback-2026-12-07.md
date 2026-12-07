# Handover: feedback 7 december (Mark en Raquel)

Voor de chat die dit bouwt. Lees dit helemaal voordat je begint. De planning in gewone taal staat in
`docs/todo-feedback-2026-12-07.md`.

## Uitgangspunt

- Repo: `upstream` = `Cschoorl/Oma-Coby-s-platform` (Caesar). Een push naar `main` gaat live via GitHub Pages.
  De push-URL van `upstream` staat lokaal op DISABLED. Push daarom met de volledige URL:
  `git push https://github.com/Cschoorl/Oma-Coby-s-platform.git <branch>`. Open de PR met
  `gh pr create --repo Cschoorl/Oma-Coby-s-platform`. Merge pas na akkoord van Max.
- Git-identiteit staat niet ingesteld. Geef bij elke commit mee:
  `git -c user.name="Max Helmantel" -c user.email=maxhelmantel@Maxs-MacBook-Pro.local commit …`
- Begin vanaf `upstream/main` (stand: PR #70, commit f7be2d3).
- Bouw met `npm run build`. Volg `CLAUDE.md`: huisstijl-regels, bouwstenen uit `src/components/ui.tsx`, alleen de
  eigen kleuren en teksten in het Nederlands met je/jij.
- Max leest geen code. Geef hem uitleg in gewone taal: wat er nu kan, en wat hij zelf moet doen met de namen van
  knoppen. Laat regelnummers en diffs weg. Noem in de terugkoppeling alle zes punten, ook wat niet gebouwd is.

## Samenloop met PR #71 (printstation) en het Apps Script

PR #71 (`feat/printstation`) staat open en verandert ook `apps-script/Code.gs`. Hij voegt `TABS.printJobs`,
vijf acties in `PERMISSIONS` en een blok `HANDLERS` toe, en raakt ook `buildFullState_` en `anonymize_`.
Van deze feedback raakt alleen punt 2 het script, en mogelijk punt 1b (pdf). Afspraak:

1. Bouw het scriptwerk op een eigen branch vanaf `upstream/main`, los van de frontend-punten, of in één branch
   met de rest. Houd het klein en op andere plekken in `Code.gs` dan #71, dan voegt git het zonder conflict samen.
2. Wordt #71 eerst gemerged? Rebase dan op `upstream/main` voordat je de PR opent.
3. Plaats het script één keer, als #71 en deze wijziging allebei in `main` staan: plak `Code.gs` in de Sheet en
   maak een nieuwe versie van de implementatie. Twee keer plaatsen kan ook, maar dan moet de tweede keer de
   versie uit `main` zijn, met beide wijzigingen. Plak nooit een branch-versie, want dan valt #71 of deze
   wijziging weer weg.
4. Zeg in de PR en tegen Max duidelijk dat punt 2 pas werkt nadat het script opnieuw is geplaatst.

## De zes punten

### 1. Declaraties via een link (vraag van een vrijwilliger via Mark)

Bestaat al: `https://cschoorl.github.io/Oma-Coby-s-platform/#/kosten`, inloggen met de bezorgerscode. Bouwen:

- **1a. Inpakkers zien Kosten in hun menu.** In `src/App.tsx`, `NAV`, item `/kosten`: `roles` wordt
  `["beheer", "inpakker", "bezorger"]`. Het script staat `extractReceipt` en `saveCost` al toe voor inpakkers.
  Raakt het script dus niet.
- **1b. Pdf-facturen** (optioneel, eerst aan Max vragen). In `CostsPage.tsx` staat `accept="image/*"` en
  `photoToJpeg`. Een pdf meesturen vraagt een wijziging in `extractReceipt` in het script (bestand opslaan in Drive,
  uitlezen of overslaan). Raakt het script wel. Niet bouwen zonder akkoord.

### 2. #ERROR! bij een telefoonnummer met +31 (Mark)

Oorzaak: Sheets leest een tekst die begint met `+` of `=` als formule. Zo werd "+31 6 42662727" `#ERROR!`
bij een pop-upbestelling (Emmi Mulder). Vrijwilligers (`setNumberFormat('@')`), zakelijke aanvragen
(`BUSINESS_TEXT_COLUMNS`) en de bakkerij-opmerking zijn al veilig. Nog niet veilig:

- `createOrder` in `Code.gs`: `cells` gaan met `sheet.appendRow(row)` in Bestellingen (telefoon, contactpersoon,
  e-mail, adres, notities, locatie_naam).
- `updateOrder` in `Code.gs`, de tak zonder `row.set`: `sheet.getRange(r, c).setValue(value)` per veld.
- `setDeliveryContact` in `Code.gs`: via `findOrCreate_('meta', …).set(...)` (afl_contact_naam/telefoon/opmerking).
- Algemeen: `findOrCreate_(...).set` en `appendObject_` schrijven ongefilterd.

Aanpak: één helper, bijvoorbeeld `plainText_(v)`. Is `v` een string die begint met `=`, `+`, `-` of `@`, dan geeft
hij `"'" + v` terug, anders `v` ongewijzigd (getallen en datums laten). Pas hem toe in `findOrCreate_().set`,
`appendObject_`, `createOrder` (de `cells`) en `updateOrder` (`setValue`). Sheets toont de apostrof niet en geeft
bij het lezen de tekst zonder apostrof terug. Controleer dat de bestaande `/^[=+]/`-regel bij de bakkerij-opmerking
niet dubbel een apostrof krijgt. Ook in de demo-backend (`src/data/backend.ts`) hoeft niets.

Herstel van het bestaande kapotte nummer: in de Sheet, tabblad Bestellingen, de POP-rij van Emmi Mulder, kolom
telefoon. Typ daar `'+31 6 42662727` (met apostrof) of `06 42662727`. Dat doet Max of Mark in de Sheet. De
Drive-koppeling kan deze Sheet niet bewerken.

### 3. Contact bij pop-upvoorraad die bezorgd wordt (Mark)

Het blok "Contact bij aflevering" (`DeliveryContactCard.tsx`) bestaat al. Het formulier voor een nieuwe bestelling
(`NewOrderCard` in `src/features/orders/OrderCategoryCards.tsx`) verbergt voor Pop-up de keuze Bezorgen/Afhalen,
het adres en contact + telefoon (`{!popup ? (…) : null}`). Bouwen: voor Pop-up ook Bezorgen of Afhalen laten
kiezen (standaard Afhalen, zodat het huidige gedrag blijft), en bij Bezorgen het adres, contactpersoon en
telefoon tonen. `createOrder` in het script neemt `fulfilment`, `address` en `phone` voor Pop-up al aan; controleer
dat. Let op: pop-upvoorraad komt nu niet in de routes (`OrderEditCard`: "komt hij niet meer in de routes").
Nagaan of een bezorgde pop-up wel in Routes moet komen, en zo ja waar dat filter zit (`deliveryOrders` in
`src/features/routes/routeUtils.ts`). Bij twijfel aan Max vragen.

### 4. Bezorger kiezen in Routes zet diegene ook in het Rooster (Raquel)

`RoutesPage.tsx`, functie `assign` roept `backend.assignCourier` aan. Er wordt geen rooster-dienst gemaakt. Nu
staat er alleen de waarschuwing "staat niet op het rooster" (`onRoster`, `rosterCouriers` in `routeUtils.ts`).
Bouwen: staat de gekozen bezorger die dag(deel) niet op het rooster, roep dan na `assignCourier` ook
`backend.saveShift` aan voor de bezorg-dienst van dat dagdeel (Bezorgen ochtend of Bezorgen middag, met de tijden
van die dienst uit de rooster-config of `src/features/rooster`), en toon een toast ("X staat nu ook op het
rooster"). Haal je iemand weer van alle stops af, laat de dienst dan staan. Ook voor de automatische indeling
(`assignCouriers`) nagaan. Raakt het script niet (saveShift bestaat al, alleen beheer).

### 5. Zien of iemand is ingelicht en de route heeft gehad (Raquel)

Het Rooster heeft al een status per dienst, opgeslagen in de kolom opmerking: `[ingelicht 2-12 whatsapp]` en
`[definitief 21-12]` (`src/features/rooster/status.ts`, `StatusMark.tsx`). Het eindbericht vanuit het Rooster bevat
de route al (`briefing.ts`). Bouwen:

- In `RoutesPage.tsx`, op elke bezorgerkaart, en in de keuzelijst of tabel van stap 1, de `StatusMark` van de
  bezorg-dienst van die persoon op die dag.
- "Stuur via WhatsApp" en "Kopieer bericht" op de bezorgerkaart zetten die dienst op definitief met
  `withStatus(note, { final: true }, today)` en `backend.saveShift`. Dan staat het vlaggetje ook in het Rooster.
  Is er nog geen dienst, maak die dan eerst aan (zie punt 4).
- Overweeg in de legenda "definitief" te verduidelijken als "definitief (met route)" voor bezorgers.
- Raakt het script niet.

### 6. In het Rooster op Bestellingen klikken (Raquel)

`DaySummary` in `src/features/rooster/DayPlanner.tsx`: het vak "Bestellingen" wordt een knop die een lijst openklapt
(of een paneel) met de bestellingen van die dag: naam of bedrijf, aantal oliebollen, bezorgen/afhalen, tijd, bezorger
(`state.meta[id].courier`), en specials gemarkeerd. Elke regel linkt naar de bestelling op Bestellingen. Gebruik
dezelfde selectie als `demand.orders` (zie `src/features/rooster/demand.ts`), zodat het getal en de lijst kloppen.
Raakt het script niet.

## Volgorde en oplevering

1. Punt 2 (script), dan 6, 4, 5, dan 3 en 1a. 1b alleen na akkoord.
2. Eén PR naar Caesars repo met alle punten, of twee: "frontend" en "script". Kies één PR, tenzij #71 dan nog
   openstaat en het script lastig samenvoegt.
3. Test in demo-modus (`npm run dev`) in de browser. Doe ook een mobiele breedte voor Routes en Rooster.
   `npm run build` moet zonder fouten gaan.
4. In de PR-tekst: per punt wat er is veranderd, en het blok "Live zetten": na het mergen `Code.gs` uit `main` in
   de Sheet plakken (Extensies → Apps Script), dan Implementeren → Implementaties beheren → bewerken →
   Nieuwe versie.
5. Terugkoppeling aan Max: per punt (1 t/m 6) de stand in gewone taal, met wat hij of Mark zelf moet doen
   (link en code delen, het nummer van Emmi Mulder herstellen, het script plaatsen).
