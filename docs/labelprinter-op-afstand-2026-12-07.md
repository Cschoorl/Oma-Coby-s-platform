# Labels printen op afstand: wat kan er? (7 december 2026)

**De vraag.** Kan een inpakker op het inpakformulier op een knop drukken, waarna het doos-label uit de DYMO LabelWriter 450 komt die met een USB-kabel aan een laptop in de loods hangt? De laptop heeft internet; welk type het wordt (Windows of Mac) is nog niet bekend.

**Kort antwoord.** Ja, dat kan. Er is geen kant-en-klaar internetprotocol dat een USB-labelprinter rechtstreeks bereikt, maar er zijn twee bewezen manieren om het via de laptop te doen: met DYMO's eigen printdienst op de laptop (gratis, zelf bouwen) of met een cloud-printdienst als PrintNode (kopen, een paar euro per maand). Wat nu al in het dashboard zit, werkt alleen als het dashboard open staat op de laptop waar de printer aan hangt.

## Wat er nu al is

- Na *Afronden* opent bij een order het paneel *Labels printen*: aantal dozen per soort, een voorbeeld, de knop *Print N labels*. Die opent het printvenster van de browser met één label per pagina (rol DYMO 99014, 54 × 101 mm). Boven de lijst staat *Labels (N)* voor alle labels van een leverdag in routevolgorde.
- Het vinkje *Op dit apparaat meteen printen na Afronden* onthoudt per apparaat dat het printvenster direct opengaat.
- Dit gaat via het gewone printvenster. Er is geen DYMO-software gebruikt, en het is nog nooit op een echte DYMO getest, alleen als PDF.
- Gevolg: wie op zijn telefoon afrondt, krijgt het printvenster op zijn telefoon. Er komt dan niets uit de printer in de loods.
- De branch `feat/printstation` bevat niets eigen meer (hij is gelijk aan de hoofdbranch van een paar dagen terug). Het idee moet dus nog gebouwd worden.

## Bestaat er een protocol voor?

Niet rechtstreeks. De LabelWriter 450 heeft alleen USB en kan niets met internet. Google Cloud Print is in 2020 gestopt. AirPrint en IPP werken alleen binnen één netwerk, en de 450 spreekt ze niet.

Wat wél standaard is: een klein programma op de laptop dat de printopdrachten aanneemt en naar de printer stuurt. Daar zijn twee smaken van:

**1. DYMO's eigen printdienst** (zit in DYMO Connect for Desktop, gratis). Die luistert op de laptop zelf (`https://127.0.0.1:41951`). Een webpagina die in de browser op die laptop open staat, kan er labels naartoe sturen zonder printvenster. Zo werken ook online ledenadministraties en voorraadsystemen die DYMO-labels printen vanuit de browser.
- Werkt op Windows 10 en hoger en op macOS 14 en hoger; DYMO Connect 1.6 ondersteunt de 450-serie nog gewoon.
- Gebruik Chrome of Edge. Firefox en Safari lopen vast op het certificaat van de dienst.
- Niet op een Chromebook, iPad of tablet. Volgens meerdere installatiegidsen werkt de 450 ook niet goed op Windows-laptops met een ARM-processor (Snapdragon, zoals een Surface Pro X of "Copilot+ pc").

**2. Een cloud-printdienst, bijvoorbeeld PrintNode.** Een programma op de laptop houdt contact met PrintNode; het dashboard stuurt het label als PDF naar PrintNode's internet-API, en de laptop print het. Werkt op Windows, macOS, Linux en een Raspberry Pi; DYMO wordt ondersteund (alleen PDF, geen "ruwe" printtaal).
- Eerste maand gratis en onbeperkt. Daarna is het gratis abonnement 50 prints per maand (te weinig: één drukke dag zijn al meer dozen) en kost het kleinste betaalde abonnement $9 (€7,20) per maand voor 5.000 prints. Opzeggen na het seizoen kan.
- Loopt als dienst op de achtergrond, dus er hoeft geen tabblad open te staan. Meldt terug of het gelukt is.

## Drie routes

### Route 1: printen op de laptop zelf (nu al mogelijk)

Het dashboard staat open op de loods-laptop; wie daar afrondt, krijgt het label. Met het vinkje *meteen printen na Afronden* scheelt dat één klik. Het printvenster zelf kun je overslaan door Chrome te starten met `--kiosk-printing`: dan print hij direct op de standaardprinter. Dat is een onofficiële optie die soms kuren heeft, maar het kost niets om te proberen.

- Kosten: niets. Bouwen: niets. Instellen: een uurtje aan de inpaktafel, met de echte printer.
- Voorwaarde: de inpakkers vinken af op die laptop, of één persoon aan de tafel doet dat voor iedereen.
- Dit is ook de eerste test voor alle andere routes: pas aan de echte printer zien we of de driver het formaat 99014 goed oppakt.

### Route 2: printwachtrij + een pagina "Printstation" (aanbevolen als de knop vanaf telefoons moet werken)

- Een inpakker drukt op zijn telefoon op *Print labels*. Het dashboard zet de opdracht in de Google Sheet, via de bestaande koppeling (zoals afvinken nu ook gaat).
- Op de loods-laptop staat in Chrome een tabblad open met een nieuwe pagina *Printstation*. Het dashboard vraagt nu al elke 3 seconden "is er iets nieuws?", dus die pagina ziet de opdracht binnen een paar seconden en print het label. De pagina laat zien: *Printstation online · laatste label 14:02*, wat er gedaan is, wat mislukte, en een knop *opnieuw*.
- Het printen zelf kan op twee manieren:
  - **Snel:** via het printvenster met `--kiosk-printing`, met het label zoals het nu is. Zo'n halve dag werk (wachtrij in de Sheet, klein stukje Apps Script, de pagina).
  - **Netjes:** via DYMO's eigen dienst, zonder printvenster. Het huidige label (HTML) gaat niet 1-op-1 mee: we zetten het als afbeelding op een DYMO-label van 54 × 101 mm. Ongeveer een dag extra, inclusief testen met de echte printer.
- Kosten: niets. Op de laptop: DYMO Connect for Desktop (gratis), Chrome of Edge, het tabblad open, slaapstand uit.
- De Apps Script krijgt een klein stukje erbij (een tabblad *Printwachtrij* met "wacht / gedaan / mislukt"). Dat lever ik als bestand aan.

### Route 3: PrintNode (kopen in plaats van bouwen)

- Het PrintNode-programma op de laptop; het dashboard stuurt het label als PDF naar PrintNode. De sleutel van PrintNode hoort in de Apps Script, niet in de browser.
- Bouwen: het label als PDF kunnen maken (het is nu HTML) en de aanroep in de Apps Script. Ongeveer een dag.
- Kosten: eerste maand gratis, daarna $9 per maand; na het seizoen opzeggen.
- Voordeel: robuust, niets dat open moet blijven staan, terugmelding per label. Nadeel: een extra partij en een abonnement.

**Afgeraden:** DYMO's dienst op de laptop via een tunnel (Cloudflare Tunnel, Tailscale) op internet zetten. Het kan technisch, maar het zet een printer open op internet en het instelwerk hangt van de laptop af.

## Advies

1. **Eerst Route 1 proberen** zodra laptop en printer er zijn: DYMO Connect installeren, rol 99014 instellen, één order afronden, printen. Dan weten we of het label klopt. Nooit op een echte DYMO getest.
2. **Beslis wie op de knop drukt.** Eén laptop aan de inpaktafel: Route 1 is genoeg. Inpakkers op hun telefoon: Route 2 bouwen, eerst de snelle variant. Doet die kuren, dan de nette variant of Route 3.
3. **Laptop:** Windows 10/11 met Intel- of AMD-processor, of een Mac met macOS 14 of nieuwer. Geen Chromebook, iPad of Windows-op-ARM.

## Open vragen

- Welke laptop komt er in de loods (Windows of Mac, en geen ARM)?
- Drukken de inpakkers op hun telefoon, of op die laptop?
- Is de rol inderdaad DYMO 99014 (54 × 101 mm)? Een andere rol is één regel in `src/config.ts`.

## Bronnen

- [DYMO Connect Framework (JavaScript)](https://github.com/dymosoftware/dymo-connect-framework) en [DYMO downloads (Connect for Desktop 1.6, systeemeisen)](https://www.dymo.co.uk/support?cfid=user-guide)
- [Controle-adres van de DYMO-dienst en certificaatproblemen](https://sites.google.com/site/stickitdocs/documentation/resolve-framework-error)
- [LabelWriter 450 op ARM-laptops](https://printersupport.io/printers/dymo-labelwriter-450)
- [PrintNode prijzen](https://www.printnode.com/en/pricing), [PrintNode en DYMO](https://www.printnode.com/en/docs/remote-printing-to-a-dymo-printer), [ruwe printtaal (niet voor DYMO)](https://www.printnode.com/en/docs/what-is-raw-printing)
- [Chrome `--kiosk-printing`, niet officieel ondersteund](https://groups.google.com/a/chromium.org/g/chromium-bugs/c/BW_OjJSj4qk)
