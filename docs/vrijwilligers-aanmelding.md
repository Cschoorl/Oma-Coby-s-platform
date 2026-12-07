# Vrijwilligersaanmelding als gesprek

De aanmelding (`#/aanmelden`, `src/features/volunteers/SignupPage.tsx`) is een gesprek met Oma Coby. Ze stelt zich voor, vraagt één ding tegelijk en reageert kort op elk antwoord. Eerdere antwoorden blijven als chat erboven staan, elk met *Wijzig*. De logica staat los in `signupFlow.ts`.

## Feedback van Mark, 26 november (avond)

- **Eén keer dagen kiezen, daarna je diensten.** Bij *Ik weet welk type taak ik wil doen* vroeg Oma de dagen per taak
  opnieuw, waardoor je na "9 en 10 december" voor het inpakken alsnog alle evenementen van de Oliebollenbar kreeg en
  nergens een inpakdienst zag. Nu kies je na je taken één keer je dagen en zie je daarna per dag je diensten met de
  tijd erbij: *Inpakken 7:00–9:30*, *Bezorgen ochtend/middag* en op evenementdagen *Oliebollenbar* met het evenement.
  Sinds 29 november staat alles eerst uit en klik je aan wanneer je kunt (zie hieronder). Het is dezelfde opzet als bij *Ik ben flexibel*.
- **Alleen de Oliebollenbar.** Dan zijn de evenementen zelf de keuze (naam en tijd per evenement) en volgt er geen
  vraag per dag.
- **Evenementdagen herkenbaar.** In de dagenlijst staat "evenement" bij de dagen waarop de Oliebollenbar ergens staat.
  Koos je de bar, maar geen dag met een evenement, dan zegt Oma dat erbij.
- **Herinneringen via WhatsApp.** Het rooster en de herinneringen gaan vooral via WhatsApp. Dat staat nu bij het
  telefoonnummer, in de samenvatting en op het bedankscherm; het e-mailadres is de reserve.
- **Bedankscherm.** "Fijn dat je wilt helpen. Je zit nu officieel in mijn team." en "Samen laten we ouderen rock 'n rollen!"
- **Dagen in de Sheet.** Eén losse dag ("Woensdag 9 december") sloeg Google Sheets op als datum; in de planning gaf dat
  kolommen "20 NaN". En een evenement met een komma in de naam ("Olieborrel, Het Amstelhuis") kwam in twee helften
  terug. Het Apps Script schrijft de dagen nu als tekst en splitst niet meer binnen haakjes; de app herstelt bestaande
  rijen zelf (`src/lib/volunteerDays.ts`). **Het Apps Script moet hiervoor opnieuw worden geplaatst.**

## Feedback van Mark, Mies en Paul, 29 november

- **Eerst dagen, dan tijden.** Bij de dagen dachten mensen dat ze de hele dag moesten kunnen, en lieten ze een dag weg
  als ze 's avonds niet konden. Nu zegt Oma bij de dagen: "Je hoeft niet de hele dag te kunnen: in de volgende stap
  kies je per dag de momenten." Die zin staat er alleen als er ook echt een volgende stap komt.
- **Beschikbaarheid, geen rooster.** Mensen lazen wat ze invulden als hun planning. Oma zegt nu bij de opening en bij
  het overzicht dat het rooster later komt. "Diensten" heet in het formulier overal "momenten waarop je kunt", en het
  kopje "Planning" in het overzicht heet nu "Indelen".
- **Momenten staan eerst uit.** Alles stond aan, en wie erop klikte vinkte juist uit (Paul vinkte zo zijn ochtend
  weg). Nu staat alles uit en klik je aan wanneer je kunt. Een aangeklikt blokje krijgt een vinkje rechtsonder.
  Elke gekozen dag moet minstens één moment hebben; anders blijft Verder grijs en zegt Oma bij welke dag het nog
  ontbreekt. Zo valt een dag nooit stilletjes weg.
- **Elke gekozen dag in beeld.** Bij *dag* en *flexibel* staan bij de momenten alle gekozen dagen, ook een dag met
  één moment (zo 20 dec heeft alleen de Ochtendgymnastiek). Dat ene moment staat al aan, met de naam van het
  evenement en de tijd, zodat je ziet wat je kiest en hoe laat.
- **De momenten bepalen de taak.** Vroeg is inpakken, ochtend en middag zijn bezorgen, een evenement is de
  Oliebollenbar. Bij *dag* en *flexibel* staan bij "Wat wil je doen?" alleen nog de taken van de gekozen momenten,
  allemaal al aangevinkt (je haalt weg wat je niet wilt);
  past er maar één, dan vraagt Oma het niet (bij bezorgen volgt wel de vraag naar rijbewijs en auto). Wie alleen
  ochtend/middag koos en geen rijbewijs én auto heeft, gaat terug naar de momenten: "Kies dan een ander moment".
- **Eén moment op een dag bij een taak: geen vraag.** Koos je alleen inpakken, dan is er per dag één moment en hoef je niets aan
  te klikken. Voeg je daarna met "Wijzig" bezorgen toe, dan blijft inpakken op die dagen aangevinkt.
- **Geen verspringen na Wijzig.** Na het wijzigen van taken blijven de momenten staan die bij je taken horen; nieuwe
  momenten staan uit. Haal je bij "wat wil je doen" een taak weg waardoor een dag geen moment meer heeft, dan zegt
  Oma welke dagen wegvallen.
- **Zelf je aanmelding wijzigen.** Zie hieronder.

## Mijn aanmelding wijzigen

Elke nieuwe aanmelding krijgt een geheime **wijzigcode** (32 tekens) in de kolom *Wijzigcode* van het tabblad
Formulierreacties 1. De bevestigingsmail heeft een persoonlijke link: `…/#/aanmelden?wijzig=<code>`.

- De link opent hetzelfde gesprek met Oma, met alles al ingevuld, bij het overzicht. Met *Wijzig* pas je elk antwoord
  aan; *Wijziging opslaan* schrijft over **dezelfde regel** (geen tweede regel). De tijdstempel van de eerste aanmelding
  blijft staan; de kolom *Gewijzigd op* krijgt de tijd van de wijziging.
- Daarna krijgt de vrijwilliger een mail "Je wijziging is binnen" (weer met de link) en planning@ een mail "Gewijzigd:
  …" met wat het nu is en wat het was.
- De code staat alleen in de mail aan de vrijwilliger, nooit in de melding aan planning@. Het adres van de link komt
  uit de instellingen (`vrijwilligers_link`, anders `CONFIG.VOLUNTEERS_SIGNUP_URL`), nooit uit wat het formulier meestuurt.
- **Beheer kan een aanmelding aanpassen** (sinds 7 december; Raquel: iemand koos inpakken maar bedoelde bezorgen): op
  Vrijwilligers → naam → *Aanmelding aanpassen*. Het script geeft beheer de wijzigcode van die rij (`volunteerEditToken`,
  alleen beheer; een rij zonder code krijgt er een) en het platform opent hetzelfde formulier, ingevuld. Opslaan werkt
  als een eigen wijziging: dezelfde rij, dezelfde mails. Bovenin staat *Terug naar Vrijwilligers*.
- Een onbekende of oude link geeft "Deze link werkt niet (meer)" met een knop om opnieuw aan te melden.
- **Telefoonnummers:** Sheets maakte van "0612345678" een getal zonder 0. Het script zet de telefooncel nu eerst
  op tekst, en leest een oud nummer zonder 0 (9 cijfers die met 6 beginnen) weer als 06…; zo werken WhatsApp en het
  wijzigen ook voor wie zich eerder aanmeldde.
- **Aanmeldingen van vóór 29 november hebben geen code** en dus geen link. Die mensen wijzigen nog via een antwoord op
  de mail; planning@ past de regel dan met de hand aan.
- Script: `volunteerSignup` en `updateVolunteer` (openbaar, alleen met een geldige code), `volunteerValues_`,
  `writeVolunteerRow_` en `findVolunteerByToken_`.

## Seizoen 2026 (wijzigingen 26 november)

- **Start.** Drie keuzes, in deze volgorde: *Ik weet welke data ik kan* (`dag`), *Ik weet welk type taak ik wil doen* (`taak`),
  *Ik ben flexibel* (`flexibel`). De sleutels zijn gelijk gebleven, dus de kolom *Hoe aangemeld* ook.
- **Dagen.** Eén lijst voor alles: `SEASON_WORKDAYS` in `src/config.ts`, ma t/m vr van 7 december tot en met 8 januari,
  zonder 25, 26, 27 december en 1 januari. Het zakelijke bestelformulier gebruikt dezelfde lijst (`deliveryDays`).
  Het tabblad Agenda bepaalt niet meer welke dagen of tijden je kunt kiezen; het geeft alleen nog *nodig* per moment.
- **Taken.** Inpakken 7:00 tot 9:30, met koffie. Autokoerier ca. 9:00 tot 15:00, met eigen auto (ochtend tot 12:30,
  middag tot 15:00). Oliebollenbar alleen op evenementdagen: `BAR_EVENTS` in `src/config.ts`, met per evenement de naam (die komt
  tussen haakjes in de Sheet, bijvoorbeeld "Woensdag 9 december (Olieborrel, Het Amstelhuis)") en de tijd van de
  helpende handjes. Geen fiets meer.
- **Momenten per dag.** Bij alle drie de ingangen kiezen mensen per dag de momenten met hun
  eigen tijd: Vroeg (inpakken 7:00–9:30), Ochtend en Middag (bezorgen 9:00–12:30 en 12:30–15:00) en op evenementdagen
  Evenement (naam en tijd uit `BAR_EVENTS`). Een taak telt alleen op een moment dat is aangevinkt (`partOf` in
  `signupFlow.ts`).
- **Geen herinneringsvraag.** Rooster en herinneringen gaan via WhatsApp (zie hierboven). De kolom
  *Herinnering 24 uur van tevoren* blijft voor nieuwe aanmeldingen leeg.
- **Contact.** Voornaam, achternaam, telefoon, e-mail en woonplaats zijn verplicht. Woonplaats en (voor bezorgers) adres
  komen uit een zoeklijst van PDOK, zodat ze goed gespeld zijn; bij *Verder* staat per veld wat er mist of
  niet klopt. Het Apps Script controleert telefoon en e-mail ook.
- **Toestemming.** "Vind je het oké als Oma Coby je gegevens in haar notitieboekje bijhoudt? Na de actie gooit ze ze weg."

## Persona: Oma Coby

- **Toon.** Warm, een beetje ondeugend, korte zinnen, je/jij. Zodra ze je naam weet, gebruikt ze die ("Dankjewel, Ria!").
- **Eerlijk dat ze digitaal is.** "Oma Coby hier, nou ja, mijn digitale versie." Door de typ-puntjes zou je anders kunnen denken dat er echt iemand typt.
- **Rustige opening.** Twee berichtjes: wie ze is, wat dit is en dat het kort duurt, en dan meteen de eerste vraag met antwoordknoppen. De begroeting staat er direct; alleen de vraag krijgt typ-puntjes. Geen lijst met taken vooraf: uitleg komt pas bij de vraag waar hij nodig is.
- **Geen persoonsgegevens vooraf.** Naam en contact vraagt ze pas aan het eind, als je al weet waar je ja tegen zegt.
- **Weinig gebabbel.** Eén bericht per beurt. Haar reactie opent de volgende vraag ("Fijn! Je kunt op 3 dagen. …") en staat er alleen als hij iets toevoegt. Geen "Genoteerd." na elk antwoord.
- **Ritme.** Ze typt kort (een halve seconde), zodat het als antwoord leest en nooit als wachten. Bij "minder beweging" en na *Wijzig* staat alles meteen in beeld.
- **Antwoorden zijn knoppen.** Korte keuzes zijn knoppen die meteen antwoorden. Meer kiezen gaat met vinkjes en *Verder*. Vrije tekst is er alleen voor naam, contact en opmerking.
- **Geen beloftes.** Ze zegt nooit dat je ergens ingedeeld bent. Het rooster volgt later, en dat zegt ze ook.

## Waarom geen chatbot

We hebben gekozen voor een begeleid gesprek met knoppen in plaats van een chatbot met vrije tekst:

- **Geen misverstanden.** Vrije tekst ("na de kerst kan ik wel") moet een taalmodel omzetten naar momenten in de agenda, en dat gaat soms mis. Bij knoppen weet je zeker wat er in de Sheet komt.
- **Geen API-sleutel, kosten of persoonsgegevens naar een extern model** op een openbare pagina.
- **Toegankelijk en snel op de telefoon.** Knoppen werken met toetsenbord en schermlezer: het gesprek is een `log` die nieuwe berichten voorleest.

Een chatbot kan later alsnog als extra ingang, bijvoorbeeld via WhatsApp voor vragen. Hij zou dezelfde antwoorden invullen (`Answers` in `signupFlow.ts`).

## Diensten

Bestellingen worden vóór twaalf uur bezorgd. Er is dus één ochtenddienst per dag:

| Taak | Tijd |
| --- | --- |
| Inpakken (Aalsmeer) | 6:30–12:00 |
| Autokoerier | 9:00–12:00 |
| Oliebollenbar | per evenement, uit het tabblad Agenda |

De fietskoerier doet niet meer mee. De taak bestaat nog in de code (`VolunteerRole`), omdat aanmeldingen van vorig jaar hem hebben. Aanmelden, bezetting en totalen gebruiken alleen `ACTIVE_ROLES`. De agenda biedt hem ook niet meer aan als hij er nog in staat.

Heeft een dag toch meer dan één dienst in de Agenda (bijvoorbeeld de bar 's middags en 's avonds), dan vraagt Oma per dag wanneer je kunt. Daarbij staat alles eerst uit en klik je aan wanneer je kunt (zie hieronder). Dagen met één moment krijgen die vraag niet.

## Het gesprek

1. **Hoi! Oma Coby hier, nou ja, mijn digitale versie. Weet je al wat je wilt doen, of wanneer je kunt?**
   - *Ik weet wat ik wil doen*: welke taak? Bij bezorgen volgt de rijbewijsvraag, dan vraag 3, daarna per taak de dagen. Oma vraagt daarna niet meer of je er nog een krap moment bij kunt doen.
   - *Ik weet wanneer ik kan*: welke dagen? Wanneer, alleen op dagen met meer diensten. Wat wil je op die dagen doen? Hier kan ook "maakt niet uit". Bij bezorgen volgt de rijbewijsvraag, dan vraag 3.
   - *Zet me maar in waar het nodig is*: welke dagen? Wanneer, alleen op dagen met meer diensten. Alle taken staan aan en je haalt weg wat niet past. Bij bezorgen volgt de rijbewijsvraag.
2. **Rijbewijs én auto** (alleen bij bezorgen). We hebben zelf geen auto's, dus je hebt allebei nodig. Keuze uit *Ja, rijbewijs én auto* of *Nee, niet allebei*. Bij "nee" valt bezorgen af. Was dat je enige taak, dan noemt Oma de pop-up (de Oliebollenbar) en het inpakken, en kies je opnieuw.
3. **Je hebt gekozen voor inpakken. Als het bij een andere taak drukker is, mag ik je daar dan ook neerzetten?** Direct na de taakkeuze, met de gekozen taak erin, zodat duidelijk is waar "ergens anders" tegenover staat. Na "zet me maar in" en als je al alle taken koos ("maakt niet uit") slaan we deze vraag over: dan geldt hij als ja.
4. **Je kunt op 3 dagen. Op hoeveel daarvan wil je helpen?** Oma telt voor je, dus je hoeft je dagen niet zelf na te tellen. Keuze uit 1, 2 of 3 dagen (en 5 bij meer dan 5 dagen), of *Alle 3*. Het zijn echte aantallen, zodat het rooster je nooit vaker inplant. Bij één dag vraagt Oma dit niet.
5. **Zal ik je de dag ervoor herinneren?** Via WhatsApp, via mail of het hoeft niet.
6. **Hoe heet je, en hoe kan ik je bereiken?** Voor- en achternaam, telefoon (verplicht bij WhatsApp) of mail (verplicht bij mail), woonplaats. Het adres vragen we alleen aan bezorgers.
7. **Klopt dit zo?** Een samenvatting, een opmerking, toestemming en dan versturen.

Een rode stip betekent "nog weinig mensen". Die stip staat alleen bij de uitzonderingen: als bijna alles krap is, zegt een stip overal niets.

## Wat er in de Sheet komt

Het tabblad blijft *Formulierreacties 1*. De bestaande kolommen worden gevuld zoals bij het Google Formulier, zodat de tellingen, de agenda en de bezetting blijven werken. Bij "dag" en "maakt niet uit" zijn dat alle momenten van de gekozen taken op de gekozen dagen en dagdelen.

Er komen vijf kolommen bij. Apps Script zet ze achteraan zodra ze voor het eerst een waarde krijgen:

| Kolom | Waarden |
| --- | --- |
| Hoe aangemeld | Taak in gedachten / Dag in gedachten / Maakt niet uit |
| Mag ingedeeld worden waar nodig | Ja / Nee |
| Maximaal aantal dagen | 1 dag, 2 dagen, … |
| Rijbewijs | Rijbewijs en auto / Rijbewijs, geen auto (alleen bezorgers) |
| Herinnering 24 uur van tevoren | WhatsApp / Mail / Nee |

Een zesde kolom, **Actief**, komt erbij zodra beheer voor het eerst een aanmelding uitzet (Vrijwilligers → naam →
*Aanmelding uitzetten*, bijvoorbeeld bij een dubbele aanmelding; Raquel, 7 december): `nee` is uitgezet, leeg of `ja`
doet mee. De rij blijft staan en is in het platform onder *Uitgezet* weer aan te zetten.

In de demo-modus komt alles in de lokale demo-opslag terecht. Op *Vrijwilligers* zie je de antwoorden als labels per persoon.

## Mails na een aanmelding

Sinds 27 november gaan er na elke aanmelding twee mails uit (`sendVolunteerMails_` in `apps-script/Code.gs`):

- **Bevestiging aan de vrijwilliger**, in platte tekst en in de stem van Oma: de gekozen taken en dagen met tijden, de
  overige antwoorden en "Iets veranderd? Antwoord gewoon op deze mail". Het antwoordadres is planning@, dus een wijziging
  komt daar binnen. Hetzelfde adres krijgt hooguit 3 bevestigingen per uur, zodat niemand het formulier kan gebruiken
  om iemands inbox vol te laten lopen. Het bedankscherm noemt de mail alleen als hij echt verstuurd is.
- **Melding aan planning@** met alles uit de aanmelding, ook de opmerking. Antwoorden gaat naar de vrijwilliger. Een
  ander adres kies je met de instelling `vrijwilligers_melding_naar` in het tabblad Instellingen.

Een mislukte mail maakt de aanmelding nooit ongedaan: die staat dan al in de Sheet.

**Afzender.** Beide mails gaan vanaf planning@ (instelling `vrijwilligers_afzender`), als dat adres in Gmail van het
account achter het script onder Instellingen → Accounts → "Verzenden als" staat. Staat het daar niet, dan gaan ze vanaf
dat account zelf, met planning@ als antwoordadres; in Apps Script → Uitvoeringen staat dan een waarschuwing. Voor dit
alles heeft het script toestemming voor Gmail nodig (GmailApp); die vraagt Google bij de eerstvolgende implementatie. Zelf wijzigen via een persoonlijke link komt in
een volgende stap.

## Getoetst aan planningstools

We hebben de flow naast gangbare rooster- en vrijwilligerstools gelegd (Shiftbase, Planday, en de best practices van vrijwilligersplanners zoals VolunteerMatrix):

- **Beschikbaarheid als vaste keuzes**, niet als vrije tekst. Dat doen we al: dagen en diensten zijn knoppen.
- **Voorkeur los van bevoegdheid.** Wat je wilt doen (taak) is iets anders dan wat je mag doen (rijbewijs). Daarom staat het rijbewijs als aparte vraag.
- **Een maximum per persoon**, zodat de planner niemand overvraagt. Dat is het aantal dagen.
- **Laat zien waar het krap is.** Tools tonen "nog 2 plekken". Wij tonen een stip, omdat de aantallen nu nog beschikbaarheid zijn en geen indeling. Met een rooster kan dit "nog 2 plekken" worden.
- **Herinneren en afmelden.** Planners raden een herinnering 2–3 dagen vooraf aan, plus een op de dag zelf, met een link om af te zeggen of te ruilen. Wij doen de dag ervoor. De afmeldlink staat hieronder.
- **Open diensten.** Shiftbase en Planday laten medewerkers lege diensten zelf oppakken en onderling ruilen. Dat is de volgende stap na het eerste rooster.

## Nog te bouwen voor een slim rooster

Deze onderdelen volgen de gewoonte van roosterplanners voor vrijwilligers: beschikbaarheid ophalen, slim indelen, bevestigen, herinneren en ruilen.

1. **Behoefte per moment uit de bestellingen.** Het aantal mensen per moment staat nu in de agenda (`nodig`). Dat kan worden afgeleid uit de bestellingen per leverdatum: zoveel oliebollen is zoveel inpakkers, zoveel routes is zoveel bezorgers. De cijfers van vorige jaren geven de verhouding.
2. **Indelen.** Een voorstel per moment: eerst wie alleen daar kan, dan wie "inzetbaar waar nodig" is, en nooit meer dan iemands maximum. Beheer zet het rooster daarna vast. Dit hoort op een tabblad *Rooster* (moment, taak, vrijwilliger, status).
3. **Bevestigen en herinneren.** Een bericht zodra het rooster vaststaat, en 24 uur van tevoren een herinnering via het gekozen kanaal. Dat kan via een tijdgestuurde trigger in Apps Script of via n8n (zie `N8N_SETUP.md`).
4. **Afmelden en ruilen.** Een persoonlijke link om af te zeggen. Het vrijgekomen moment gaat dan als vraag naar wie "inzetbaar waar nodig" is en die dag kan.
5. **Bezetting live.** De krappe momenten tellen nu op basis van beschikbaarheid. Zodra er een rooster is, moeten ze tellen op basis van ingedeelde mensen.
