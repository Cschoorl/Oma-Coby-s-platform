# Rooster: wie staat wanneer

De pagina **Rooster** (`#/rooster`, alleen beheer) is het rooster van de vrijwilligers. De pagina **Vrijwilligers**
laat zien wie *kan*; het rooster legt vast wie er *staat*, met de definitieve tijden. De oude pagina Agenda
("waar is nog plek") is hierin opgegaan; een oude link naar `#/agenda` komt op het rooster uit.

## Het scherm

- **Bovenaan de stand:** open plekken deze week, hoeveel diensten er zijn ingepland en hoeveel aanmelders nog
  nergens staan.
- **De week als agenda:** één kolom per dag, met de diensten in de volgorde van de klok:
  Inpakken 7:00–9:30, Bezorgen ochtend 9:00–12:30, Bezorgen middag 12:30–15:00 en op evenementdagen de Bar met de
  naam en tijd van het evenement. Zaterdag 19 en zondag 20 december hebben alleen een kolom omdat er dan een evenement
  is. Per dienst staat wie er is ingepland en *ingepland/nodig* (bijvoorbeeld `2/3`, met ✓ als de dienst vol is).
- **Plannen op een dag:** klik een dag. Links de diensten, rechts wie zich voor die dag heeft opgegeven.
  - **Nodig:** met − en + stel je per dienst in hoeveel mensen er nodig zijn. `0` kan: dan is er niemand nodig.
    *Zet 3 op alle dagen* neemt het aantal over voor dezelfde dienst op alle dagen (niet voor de bar: elk evenement
    is anders).
  - **Inplannen:** sleep een naam naar een dienst, of klik op de knop met de dienst bij die naam (`+ Inpakken`).
    Knoppen in de taakkleur zijn diensten waarvoor iemand zich heeft opgegeven. Wie *inzetbaar waar nodig* is,
    krijgt ook de andere diensten van die dag aangeboden (bezorgen alleen met een eigen auto).
  - **Iemand anders:** zoek op naam om iemand in te plannen die zich niet voor die dag heeft opgegeven, of typ een
    naam die niet bij de aanmeldingen staat.
  - **Verplaatsen:** sleep een ingeplande naam naar een andere dienst, of in de week naar een andere dag. Naar
    dezelfde dienst op een andere dag blijven de tijden staan; een andere dienst krijgt zijn eigen tijden.
  - **Tijden wijzigen:** klik op de tijd achter een naam. Daar kan ook een opmerking bij.
  - **Weghalen:** het kruisje, of sleep de naam terug naar de lijst rechts.
- **Klik op een naam** voor het paneel met contactgegevens, de ingeplande diensten en alle dagen waarop iemand kan.

Slepen werkt met de muis. Op een telefoon of tablet plan je met de knoppen.

## Terug te zien op Vrijwilligers

De pagina Vrijwilligers blijft de beschikbaarheid; het rooster staat er als ✓ doorheen:

- een blokje met ✓ is een dienst waarop iemand is ingepland (met de tijd uit het rooster), ook als die zich er niet
  voor had opgegeven;
- onder de naam staat op hoeveel dagen iemand is ingepland;
- een klik op een naam toont *Ingepland* (de diensten uit het rooster) en *Kan op* (alle opgegeven dagen);
- in het dagpaneel staat een ✓ achter wie die dag op die dienst staat.

De bezetting is daar rustig gehouden: het aantal, en een ✓ als er genoeg mensen kunnen. Geen rood en geen
uitroeptekens: vroeg in het seizoen is bijna elke dag krap, en een alarm op elke dag zegt niets. De fietskoerier
is er niet meer: alleen de taken van dit seizoen (`ACTIVE_ROLES`) tellen, ook bij antwoorden uit een ouder formulier.

## Opmerkingen bij een dienst

Onder een ingeplande naam staat in het klein wat de planner wil weten. Het zijn opmerkingen, geen blokkades:

- niet opgegeven voor deze dienst;
- staat niet bij de aanmeldingen;
- staat ook op een andere dienst die in tijd overlapt (inpakken tot 9:30 en bezorgen vanaf 9:00 overlappen);
- staat op meer dagen dan het eigen maximum;
- heeft geen eigen auto (bij bezorgen).

In de week staat bij zo'n naam een `~`.

## Waar het staat

| Wat | Waar |
|---|---|
| Ingeplande diensten | tabblad `Rooster` van de Sheet (`state.roster`), zie `apps-script/README.md` |
| Hoeveel mensen nodig | kolom `nodig` van het tabblad `Agenda` (`state.agenda`); leeg = standaard uit `STAFFING_TARGETS` |
| Dagen, diensten en tijden | `SEASON_WORKDAYS`, `SHIFT_TIMES` en `BAR_EVENTS` in `src/config.ts` |
| Beschikbaarheid | de aanmeldingen (`Formulierreacties 1`), alleen gelezen via `canDo` in `src/features/rooster/roster.ts` |

| Bestand | Wat erin zit |
|---|---|
| `src/features/rooster/roster.ts` | dagen, weken, diensten per dag, wie kan, de opmerkingen bij een dienst |
| `src/features/rooster/RoosterPage.tsx` | de pagina, de week en het slepen |
| `src/features/rooster/DayPlanner.tsx` | plannen op één dag: diensten, nodig, beschikbaar |
| `apps-script/Code.gs` | `saveShift`, `saveShifts`, `removeShift`, `removeShifts`, `setNeeded`, `readRoster_` |

Verandert de vorm van de aanmeldingen, dan is `canDo` de enige plek in het rooster die mee moet.

## Dagelijkse mail aan de planner

Elke ochtend krijgt de planner een mail met wie er de volgende dag op het rooster staat: telefoonnummer, diensten,
een klaargezet bericht en een knop die WhatsApp opent met dat bericht ingevuld. De planner verstuurt zelf. Ontvanger,
afzender, het aantal dagen vooraf en de tekst van het bericht stel je in het tabblad Instellingen in; zie
`apps-script/README.md` (*Dagelijkse roostermail aan de planner*) en het voorbeeld in `docs/mail-rooster.html`.

## Bezetting uit de bestellingen

Het rooster rekent per dag uit hoeveel bezorgers en inpakkers de bestellingen van dat moment vragen
(`src/features/rooster/demand.ts`). Bezorgers met dezelfde regels als de routeplanner: een rit haalt hooguit drie stops,
ook in Amsterdam, en hooguit 750 oliebollen (afgestemd met Raquel op 4 december), en elke special (ook een levering
vóór 10:00) krijgt een eigen bezorger. Inpakkers: twee op een dag met bestellingen, drie op 21 tot en met 24 december
(`PLANNING.packers`; opgegeven door Raquel op 2 december). De dagen waarop Mark topdrukte verwacht (17, 18, 23, 24, 30
en 31 december) hebben bij de dag het label *Topdrukte verwacht*. Bestellingen komen er
alleen bij, dus deze getallen gaan alleen omhoog.

- **Nodig** volgt vanzelf de bestellingen, tot de planner voor die dienst zelf een getal kiest. Zonder bestellingen
  staat er de standaard.
- **In de week** staat bij een dienst "~ bestellingen vragen 6" zodra dat meer is dan de planner zelf instelde.
- **Op de dag** staat bovenaan in één oogopslag: bestellingen, specials, en bezorgers en inpakkers (ingepland / nodig,
  met wie zich aanmeldde of het tekort). Bij bezorgen en inpakken staat waar het
  getal *nodig* vandaan komt ("7 nodig volgens de bestellingen") en hoeveel mensen zich aanmeldden. Kies je zelf een
  ander getal, dan staat dat erbij, met *Zet terug op 7* om weer de bestellingen te volgen.
- **Bovenaan de pagina** telt *Te weinig aangemeld* de dagen waarop minder mensen zich aanmeldden dan de bestellingen
  vragen, zodat je gericht kunt werven.

## Voorstel uit de bestellingen

*Deel deze dag in* (bij de gekozen dag) deelt voor die dag mensen in op bezorgen en inpakken; *Deel alle dagen met
bestellingen in* (onder de week) doet dat voor alle komende dagen
(`src/features/rooster/autoRoster.ts`). De regels, in de volgorde waarin ze tellen:

1. Alleen diensten waar de bestellingen om vragen. De bar heeft geen bestellingen; die plan je met de hand.
2. Een dienst krijgt zo veel mensen als de bestellingen van nu vragen. Wie er al staat, blijft staan.
3. Alleen mensen die zich voor die dienst hebben aangemeld. Is dat te weinig, dan mensen die zich voor die dag
   aanmeldden en "zet me in waar het nodig is" aanvinkten (bezorgen alleen met een eigen auto).
4. Wie de minste dagen kan, gaat voor; bij gelijke stand wie het minst is ingepland.
5. Niemand staat twee keer op een dag, en niemand vaker dan die zelf wil.
6. De dienst met de minste keus wordt eerst gevuld, zodat een krappe dag zijn enige kandidaat niet kwijtraakt.

Bij elke naam staat de reden ("kan alleen deze dag"). Met het kruisje laat je iemand weg; er wordt niets opgeslagen
tot je het voorstel overneemt. Bij het overnemen komt ook het getal *nodig* van die diensten op wat de bestellingen
vragen. Waar na het voorstel nog mensen ontbreken, staat "! 2 tekort".

## Inlichten en briefing

Twee momenten, zoals afgesproken in de call van 1 december:

- **Ingelicht** (megafoon): iemand weet dat die is ingepland. Onder de week staat één regel met hoeveel
  vrijwilligers zijn ingepland en nog niet ingelicht; *Laat zien en stuur bericht* opent de lijst, één regel per
  persoon met al hun nieuwe dagen. Het bericht
  (`noticeText` in `src/features/rooster/briefing.ts`) noemt de dagen en de taak, zonder route. *WhatsApp* of *Mail*
  opent het bericht ingevuld en zet die persoon op ingelicht; wie al ingelicht was, staat niet meer in de lijst. Zo
  krijgen bij elke nieuwe ronde alleen de nieuwe mensen bericht.
- **Definitief** (vlaggetje): de briefing van de avond ervoor is de deur uit. Onderaan de dag kies je welk bericht de
  knoppen openen: *Je staat ingepland* of *Definitieve briefing* (`briefingText`): de diensten met tijden en het adres
  van de bakkerij, voor inpakkers het aantal bestellingen, voor bezorgers de link naar hun stops en de route in Google
  Maps zodra die is berekend. Iemand die maar één dag kan en zeker komt, zet je met *Zet op definitief* al eerder vast.

Versturen doet de planner zelf; het platform appt of mailt niemand. De status staat in de kolom `opmerking` van het
tabblad Rooster, als `[ingelicht 2-12 whatsapp]` en `[definitief 21-12]` achter de eigen opmerking
(`src/features/rooster/status.ts`). Zo werkt het met het script van nu en zien alle planners hetzelfde. Verplaats je
iemand naar een andere dag of taak, dan vervalt de status. Haal de tekst tussen de haken niet met de hand weg, tenzij
je de status wilt wissen.

## Routes volgt het rooster

Wie op het rooster staat voor bezorgen, is op de pagina Routes de bezorger van die dag: het voorstel verdeelt de
bezorgingen alleen over hen, met de tijden van hun dienst, en bij het kiezen staan zij bovenaan onder *Op het rooster*.
Rijdt er iemand die niet op het rooster staat, dan meldt de rit dat. Staat er voor een dag nog niemand op bezorgen,
dan gebruikt Routes wie zich voor die dag aanmeldde, zoals voorheen.

## Nog niet

- In één klik een mail aan alle nieuwe mensen vanaf planning@: dat vraagt het Apps Script
  (zie `docs/apps-script-wijzigingen-planning.md`). Nu opent *Mail* per persoon je eigen mailprogramma.
- De vrijwilliger die zelf zijn ingeplande dagen ziet: ook het script.
- Slepen op een aanraakscherm.
