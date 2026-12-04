# Apps Script: wat er nog gaat veranderen na de planningscall

Stand op 2 december 2026. Dit is het overzicht voor Caesar: welke wensen uit de call met de planners (1 december)
een wijziging in `apps-script/Code.gs` vragen. Zie *Stand 3 december* voor wat er inmiddels in het script zit. De rest is een
voorstel; de volgorde volgt de data uit de call.

## Stand 3 december

Punt 2 (vroege levering als eerste stop) en punt 5 (mail aan wie is ingepland, als platte tekst en met de status
in de kolom `opmerking`) zitten nu in `apps-script/Code.gs` op deze branch: `computeRoute` kent `first` per stop, en
er is een nieuwe actie `notifyPlanned` met de hulpfunctie `rosterNoticeText_`. Nog niet getest in de Sheet en nog
niet geplaatst. De rest hieronder is nog een voorstel.

## Wat al zonder het script is gebouwd

Deze onderdelen zitten alleen in het dashboard. Ze werken met het script dat nu in de Sheet staat en vragen geen
nieuwe versie:

| Onderdeel | Waar |
|---|---|
| Specials herkennen (vaste vroege tijd, groot, ver weg, binnenstad) en apart zetten, met eigen bezorger en aparte ritten | Routes, Zakelijk |
| Een stop uit een rit halen met het kruisje; "Nog in te plannen" bovenaan | Routes |
| Hooguit 3 stops en 750 oliebollen per rit (Raquel, 4 december) | Routes, automatisch indelen, Rooster |
| Vroege levering (vóór 10:00) is een special met een eigen rit; komt een stop na de gevraagde tijd, dan schuift het vertrek vanzelf naar voren | Routes |
| Bevestigen staat direct op het scherm; het scherm wacht niet meer op het script | Zakelijk |
| Bezetting uit de bestellingen: bezorgers en inpakkers nodig, aangemeld, tekort | Rooster |
| Automatisch voorstel voor het rooster, met de reden per naam | Rooster |
| Statussen ingelicht en definitief, met een teken per naam; voorlopig in de kolom `opmerking` van het tabblad Rooster | Rooster |
| Bericht "je staat ingepland" en de definitieve briefing, per persoon, voor WhatsApp of mail | Rooster |

## Wat het script nodig heeft

### 1. Label Specials met de hand (vóór wo 9 dec)

Nu herkent het dashboard een special aan vier kenmerken (vaste vroege tijd, groot, ver weg, binnenstad). De planners willen het label zelf kunnen zetten en weghalen
bij het goedkeuren (bijvoorbeeld een vroege levering die toch apart moet, of een adres dat onterecht apart staat).

- **Tabblad `Dashboard_Orders`:** twee kolommen erbij, `special` (`ja`, `nee` of leeg = het platform beslist) en
  `special_reden` (vrije tekst).
- **Nieuwe actie `setSpecial`** (beheer): `{ orderId, special, reason }`, schrijft die twee kolommen en geeft de nieuwe
  versie terug.
- **`buildFullState_`:** de twee velden meesturen in `meta`.
- **Omvang:** klein, ongeveer 30 regels. Geen invloed op bestaande acties.

### 2. Route: vroege levering als eerste stop van een gewone rit (vóór ma 14 dec)

De vraag uit de call "houdt Google Maps rekening met vóór 10:00?" is beantwoord: nee. `computeRoute` zet
`setOptimizeWaypoints(true)` op alle stops, dus Google kiest de kortste volgorde en kent de gevraagde tijd niet. Het
dashboard lost dat nu op door een vroege levering een eigen rit te geven en het vertrek te vervroegen. Wat nog niet
kan, is wat Raquel in de call beschreef: de bezorger begint met de vroege levering en rijdt daarna door naar andere
adressen. Dat scheelt een bezorger per vroege levering en kan alleen in het script.

- **`computeRoute`:** per stop een veld `first` (boolean) accepteren. Stops met `first` gaan in de opgegeven volgorde
  vooraan; alleen de overige stops laat het script door Google sorteren. Dat zijn twee aanvragen bij Google: loods →
  vroege stops, en laatste vroege stop → rest → eindpunt.
- **Omvang:** middel, ongeveer 40 regels in één functie. Routes zonder `first` blijven precies zoals nu.

### 3. Een stop uit een rit halen als de bezorger in de bestellijst staat (vóór ma 14 dec)

Staat er een naam in de kolom Bezorger van de bestellijst zelf, dan wint die van een lege keuze in het dashboard. Het
kruisje staat er bij zulke stops daarom niet.

- **`assignCourier` / `assignCouriers`:** een expliciete waarde "niemand" opslaan (bijvoorbeeld `-`), en die bij het
  lezen laten winnen van de kolom in de bestellijst. Het script gebruikt de bezorger ook om te bepalen wat een
  bezorger op zijn eigen pagina ziet; die plek moet de waarde dan ook als "niemand" lezen.
- **Omvang:** klein. Eerst nagaan of de kolom Bezorger in de bestellijst nog wordt gebruikt; zo niet, dan vervalt dit.

### 4. Twee statussen per dienst: ingelicht en definitief, in eigen kolommen (als er tijd is)

Het dashboard houdt de status nu bij in de kolom `opmerking`, als `[ingelicht 2-12 whatsapp]` en
`[definitief 21-12]` achter de opmerking van de planner (`src/features/rooster/status.ts`). Dat werkt met het script
van nu. De tekst staat ook in de dagelijkse roostermail aan de planner, achter de opmerking; storend is dat niet, maar
eigen kolommen zijn netter en nodig voor punt 5:

- **Tabblad `Rooster`:** kolommen `ingelicht_op`, `ingelicht_via` (`mail` of `whatsapp`) en `definitief_op`.
- **`readRoster_`** stuurt ze mee; **`saveShift`** laat ze staan als iemand alleen de tijd wijzigt en wist ze als de
  dag of de taak verandert.
- **Nieuwe actie `markShifts`** (beheer): `{ ids, status }` met `ingelicht`, `definitief` of `leeg`.
- **Omvang:** middel, ongeveer 50 regels. In het dashboard verandert dan alleen `status.ts`; wat er in `opmerking`
  staat, zet het script bij de eerste keer lezen over naar de kolommen.

### 5. Eerste mail zodra iemand is ingepland (vóór ma 21 dec)

Nu opent de knop *Mail* per persoon het mailprogramma van de planner met het bericht ingevuld. In één klik iedereen
mailen vanaf planning@ kan alleen het script:

- **Nieuwe actie `notifyPlanned`** (beheer): stuurt een mail aan iedereen met een dienst zonder `ingelicht_op`, en vult
  die kolom daarna. Wie de mail al had, krijgt hem niet opnieuw. Hangt dus af van punt 4.
- **De mail:** zelfde opbouw als de bevestigingsmail van de aanmelding (`sendMailFrom_`, huisstijl, de dansende oudjes
  uit `public/mail`), zonder route: "je staat op het rooster op deze dag, de route en de tijd krijg je de avond ervoor".
- **Let op de mailquota** van het account: een gewoon Google-account mag 100 ontvangers per dag, een Workspace-account
  1.500.
- **Omvang:** groot, ongeveer 120 regels met de mailopmaak en een voorbeeld in `docs/`.

### 6. Vrijwilliger ziet zijn eigen ingeplande dagen (vóór ma 21 dec)

- **`volunteerSignup`** (openbaar, met de wijzigcode uit de bevestigingsmail): ook de diensten van die persoon uit het
  tabblad `Rooster` teruggeven: dag, taak, tijden, locatie en status. Geen wachtwoord per persoon.
- **Omvang:** klein in het script, ongeveer 20 regels; de pagina *Aanmelden* krijgt een blok "Jouw rooster". De link
  staat in de mail van punt 5.

### 7. Bevestigen sneller maken (als er tijd is)

In de call duurde bevestigen ongeveer zes seconden. Het dashboard wacht daar nu niet meer op, maar het script doet
meer dan nodig:

- `findRow_` leest het hele tabblad en roept dan `findOrCreate_` aan, dat het nog een keer leest.
- `syncWall_` leest na elke bevestiging Instellingen, Zakelijke dagen, alle aanvragen en de hele wall of fame, ook als
  het vakje wall of fame niet is aangevinkt.
- Daarna bouwt het eerstvolgende verzoek de hele stand opnieuw op.

Voorstel: het tabblad één keer lezen, `syncWall_` alleen draaien als de aanvraag op de muur mag of stond, en de logo's
via de dagelijkse taak laten zoeken in plaats van direct. Omvang: middel; raakt de wall of fame, dus apart testen.

### 8. Kleine aanvullingen in de stand

- **`rooster_app_bericht`** uit Instellingen meesturen, zodat de briefing in het dashboard dezelfde eigen tekst
  gebruikt als de dagelijkse mail.
- **`km_vergoeding`** staat al in Instellingen; alleen het tarief bij Mark navragen en invullen. Geen codewijziging.

## Wat niet meer nodig lijkt

- **Een AI-koppeling voor de bezetting en het routevoorstel.** Beide rekent het dashboard nu met vaste regels uit, met
  de reden erbij, en ook het voorstel voor het hele rooster ("wie weinig dagen kan, gaat voor") is zo gebouwd. In het
  script zit bovendien al een Claude-koppeling (voor het uitlezen van bonnetjes, eigenschap `ANTHROPIC_API_KEY`); een
  tweede aanbieder is daarvoor niet nodig. Dit is een keuze voor Max en Caesar.
- **Automatisch WhatsApp versturen.** Bewust niet; de briefing staat klaar en de planner verstuurt zelf.

## Geen code, wel handwerk in de Sheet

- De testgegevens van de demo in de call opruimen: de testbestelling, het routevoorstel, de declaratie van € 90 en wat
  er in het rooster is versleept.
- Nalopen dat een bevestigde bestelling in de goede Sheet terechtkomt (in de call ging er één naar de oude).

## Volgorde van plaatsen

Elke wijziging hierboven staat los van de andere, behalve 5 (heeft 4 nodig) en 6 (de link staat in de mail van 5).
Voorstel: 1 en 3 samen in één versie vóór 9 december, 2 vóór 14 december, 4, 5 en 6 vóór 21 december, 7 als er tijd
is. Na elke nieuwe versie: het hele bestand plakken en een nieuwe versie van de web-app implementeren, zoals altijd.
