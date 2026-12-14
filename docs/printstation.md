# Printstation: labels vanaf de telefoon naar de DYMO in de loods

Inpakkers werken op hun telefoon. De DYMO LabelWriter 450 hangt met USB aan één laptop in de loods. Het
printstation brengt die twee bij elkaar: wat een inpakker op zijn telefoon afrondt of naar de DYMO stuurt,
rolt op die laptop uit de printer. Het onderzoek dat hieraan voorafging staat in
[labelprinter-op-afstand-2026-12-07.md](labelprinter-op-afstand-2026-12-07.md) (dit is "Route 2").

## Zo werkt het

1. Een inpakker drukt op zijn telefoon op **Afronden**. Daarna gaat het labelpaneel open; er wordt nog
   niets geprint. Pas met **Naar de DYMO** zet het dashboard een printopdracht in de Google Sheet (tabblad
   *Printopdrachten*), met het aantal dozen MET en ZONDER, en staat er *2 labels gaan naar de DYMO…*. Met
   **Opnieuw naar de DYMO** stuur je ze nog eens, ook met een ander aantal dozen. **Labels (N)** boven de
   lijst stuurt alle labels van de leverdag, in routevolgorde, één opdracht per order.
2. Op de laptop in de loods staat de pagina **Printstation** (`#/printstation`) open en aan. Die ziet de
   opdracht bij de volgende verversing (het dashboard vraagt elke 3 seconden of er iets nieuw is), neemt
   hem (zodat een tweede laptop hem nooit ook print) en print alle wachtende labels in één keer.
3. De telefoon ziet daarna *✓ 2 labels geprint op de DYMO om 14:02*. Lukte het printen niet, dan staat er
   *! Printen mislukte op het printstation* met de reden, en kun je opnieuw sturen of toch op de telefoon
   printen.
4. Het printstation zegt elke minuut dat het aan staat. Op Inpakken staat daarom naast *Printstation*
   een badge **✓ aan** of **~ uit**. Staat het uit en stuur je toch, dan zegt het paneel *in de wachtrij;
   ze komen eruit zodra het aan staat*. Zet iemand het station aan, dan print het alles wat in het laatste
   half uur is aangevraagd; oudere opdrachten blijven liggen onder *Blijven liggen* en print je met één
   klik, zodat er niet onverwacht een stapel oude labels uitrolt.
5. Is de laptop zelf het printstation, dan printen de knoppen op Inpakken op die laptop direct, zonder
   wachtrij (badge *✓ dit apparaat*).

Zonder het nieuwe Apps Script (zie onder) kent het dashboard geen wachtrij en gedraagt alles zich als
voorheen: printen via het printvenster van het apparaat zelf.

### Een nieuwe versie van het platform

Een pagina die open blijft staan (de telefoon aan de inpaktafel, het printstation) draaide vroeger door op
de versie waarmee hij geopend was. Na een aanpassing printte zo'n telefoon dus nog op de oude manier, tot
iemand ververste. Nu kijkt elke ingelogde pagina elke minuut of er een nieuwere versie is en laadt die
vanzelf op een rustig moment: er wordt niets opgeslagen, er staat geen half getypte tekst, er is 15 seconden
niet getikt en er is de laatste minuut geen label naar de printer gegaan. Staat er wel getypte tekst, dan
komt er een regel met de knop *Nu verversen*. De openbare formulieren (bestellen, aanmelden) verversen niet
uit zichzelf.

Een label dat binnenkomt terwijl het printstation net aan het printen is, komt er direct daarna uit. Eerder
bleef het in de wachtrij liggen tot de volgende aanvraag.

## De laptop klaarzetten

De pagina Printstation laat de stappen zien, voor Windows en voor Mac. In het kort:

1. DYMO Connect for Desktop installeren (gratis, dymo.com) en de DYMO met USB aansluiten. De 450-serie
   wordt nog ondersteund op Windows 10 en hoger en macOS 14 en hoger. Geen Chromebook, iPad of
   Windows-laptop met ARM-processor (Snapdragon, "Copilot+ pc"): daar werkt de 450 niet goed.
2. Het papier op **99014 Shipping** zetten (54 × 101 mm). Verder niets instellen: het dashboard maakt elke
   pagina zelf staand (54 × 101) met het label een kwartslag gedraaid, zodat de rol er goed uitkomt zonder
   dat iemand "liggend" hoeft te kiezen. Dat is op 12 november 2026 op een echte LabelWriter 450 getest.
3. Het **startbestand** downloaden (Windows: `Printstation Oma Coby.bat`; Mac: één regel voor Terminal
   die een start-icoon op het bureaublad maakt). Dat bestand maakt de DYMO de standaardprinter en opent de
   pagina in een eigen Chrome-venster met `--kiosk-printing`: dan print Chrome zonder printvenster.
4. Inloggen als inpakker en op **Testlabel** drukken.
5. Laptop aan de stroom, klep open, venster in beeld. In een tabblad op de achtergrond of met de klep
   dicht ververst de pagina niet en print het dus niet. De pagina vraagt het scherm aan te houden
   (wake lock), maar de slaapstand van de laptop moet zelf uit.

Zonder startbestand kan het ook: **Zet dit apparaat aan als printstation**. Dan opent bij elk label het
printvenster van de browser; kies daar de DYMO. Handig om te testen, niet voor een hele inpakdag.

## Wat er in de Sheet en het script bij komt

- Tabblad **Printopdrachten**: `id`, `order_id`, `met_dozen`, `zonder_dozen`, `aangevraagd_door`,
  `aangevraagd_op`, `geprint_op`, `geprint_door`, `fout`. Leeg `geprint_op` = wacht; `fout` gevuld =
  mislukt op het station. Het script maakt het tabblad zelf aan.
- Script-eigenschap `PRINTSTATION`: wie het station aan heeft, welk apparaat en de laatste hartslag.
  Persoonsgegevens wissen (anonimiseren) maakt ook die leeg.
- Acties (inpakker en beheer): `requestLabels` (één order of `items` voor meerdere), `claimPrintJobs`,
  `setPrintError`, `stationHeartbeat`, `stationOff`. Zie `apps-script/README.md`.
- Het dashboard krijgt `printJobs` (de laatste 60 opdrachten) en `printStation` in de state.

**Live zetten:** de wijziging zit in `apps-script/Code.gs`. Caesar of Max plakt dat bestand in het script
van de Sheet en maakt een nieuwe versie van de implementatie (zie `apps-script/README.md`). Tot die tijd
werkt het dashboard gewoon door, zonder wachtrij.

## Waar het zit

| Bestand | Wat erin zit |
| --- | --- |
| `src/features/packing/PrintStationPage.tsx` | De pagina: aan/uit, hartslag, wachtrij printen, mislukt, geprint, testlabel |
| `src/features/packing/StationSetup.tsx` | De stappen en de startbestanden voor Windows en Mac |
| `src/lib/useAutoUpdate.ts` | Zoekt een nieuwere versie van het platform en ververst op een rustig moment |
| `src/features/packing/station.ts` | Gedeeld: status van een opdracht, "is dit apparaat het station", "staat het station aan" |
| `src/features/packing/LabelPanel.tsx`, `PackingPage.tsx` | Knoppen en statusregels op Inpakken |
| `src/types/dashboard.ts` | `PrintJob`, `PrintRequest`, `PrintStation` |
| `src/data/backend.ts`, `src/lib/patches.ts` | De aanroepen naar het script en de demo-modus; wat de telefoon meteen laat zien |
| `apps-script/Code.gs` | Tabblad Printopdrachten en de acties |

## Wat getest is, en wat nog niet

Getest op 7 december 2026 in **demo-modus** (zonder Sheet) in de browser, met één tabblad als
printstation en een tweede op telefoonbreedte. `window.print` was daarbij vervangen door een stukje
testcode dat telt wat er geprint zou zijn:

- Afronden en *Naar de DYMO* op de telefoon → het station print 2 labels binnen een paar seconden → de telefoon ziet *geprint om …*.
- Printen mislukt op het station → de telefoon ziet de fout → *Opnieuw* op het station maakt het weer goed.
- *Labels (8)* van een leverdag → 4 opdrachten, in één keer geprint als 8 labels in routevolgorde.
- Station uit → badge *~ uit*, labels *in de wachtrij* → station aan → ze worden alsnog geprint.
- Bouw (`npm run build`) zonder fouten.
- De printuitvoer zelf, zoals de printknop hem maakt, door headless Chrome als PDF laten maken: twee pagina's
  van precies 54 × 101 mm (153,1 × 286,1 pt), het label gedraaid en op ware grootte, niets afgesneden. Dat is
  dezelfde controle die op 12 november klopte met de echte print.

**Wel al op een echte DYMO getest (12 november 2026, op een Mac met DYMO Connect):** het label zelf. Daar
bleek dat een liggende pagina half uit de printer komt (de rol gaat met de korte kant eerst) en dat Chrome
het label verkleinde. Sindsdien is elke pagina staand met het label gedraaid, zonder `overflow: hidden` op het
gedraaide deel, en houdt het label 6,5 mm vrij aan het linkeruiteinde (de printer kan de eerste 5,4 mm daar
niet bereiken) en 4 tot 4,5 mm aan de andere randen. Die aanpassing was op 26 november in een stash blijven
hangen en zit nu in deze branch. Papier in de driver: "99014 Shipping" (`w154h286.2` op de Mac).

Nog niet getest, omdat laptop en printer er nog niet zijn:

- **Deze versie op de echte DYMO**: het testlabel en daarna één order, om te zien dat het label nog steeds
  recht en op maat uit de printer komt.
- **Het startbestand** op een echte Windows-laptop en op een Mac: vindt het Chrome of Edge, wordt de DYMO
  de standaardprinter, print Chrome echt zonder venster? `--kiosk-printing` is een onofficiële optie van
  Chrome die soms kuren heeft; lukt het niet, dan is de volgende stap printen via DYMO's eigen printdienst
  (de "nette variant" uit het onderzoek).
- **Tegen de echte Google Sheet**: het tabblad wordt aangemaakt, de acties en de hartslag. In de Sheet
  kan de hartslag elke minuut de versie ophogen; alle open dashboards halen dan de stand opnieuw op.
  Dat is bewust zo (zo zien telefoons binnen 3 seconden of het station aan staat); valt het op, dan kan
  de hartslag minder vaak.
- Twee printstations tegelijk (zou goed moeten gaan: wie het eerst neemt, print).
