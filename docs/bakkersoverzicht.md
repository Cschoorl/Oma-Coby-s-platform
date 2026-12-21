# Bakkersoverzicht

Vraag van Mark (21 december 2026): de bakker belt vaak voor een prognose, voor morgen of al voor over een week. Hij
wil weten hoeveel beslag hij moet inkopen, hoeveel dozen er nodig zijn en hoeveel bestellingen om 8:00 al weg
moeten, want dat bepaalt hoe laat hij begint met bakken. Er kan altijd nog een grote zakelijke order bij komen. Het
vaste moment waarop het definitieve aantal vastligt, blijft: doorgeven op de pagina Bakkerij.

## Wat de bakker ziet

Een link zonder inloggen: `#/bakker?k=<code>`. Per leverdag vanaf vandaag (alleen dagen waarop iets staat):

| Blok | Wat | Waar het vandaan komt |
|---|---|---|
| Met, zonder, totaal | alle bestellingen van die dag, pop-upvoorraad inbegrepen | hetzelfde getal als op Bakkerij (`bakeCounts`) |
| Bestellingen en dozen | aantal bestellingen; dozen = volle dozen van 50 per soort plus één voor de rest | `boxCount` in `src/utils/boxes.ts` |
| Moet vroeg weg | bezorgingen met een vaste tijd vóór 10:00, per tijd ("vóór 9:00: 2 bestellingen, 300 oliebollen") | `isEarly` en `orderWindow` (Routes) |
| Nog niet zeker | zakelijke aanvragen met status *nieuw*: telt niet mee in het totaal | tabblad Zakelijke aanvragen |
| Vastgezet | het laatst doorgegeven aantal op Bakkerij, met het verschil sindsdien per soort | tabblad van de doorgegeven aantallen |

Geen namen, adressen, bedragen of opmerkingen: het script stuurt alleen de telvelden (`bakerView` in `Code.gs`).
De pagina ververst elke minuut en vraagt het script eerst of er iets veranderd is.

## Link maken en delen

Beheer › Bakkerij › **Overzicht voor de bakker** › **Toon de link**. De eerste keer maakt het script de code aan
(script-eigenschap `CODE_BAKKER`). Daar staan ook **Stuur via WhatsApp** (naar `bakkerij_whatsapp` uit
Instellingen, als die is ingevuld), **Kopieer link** en **Bekijk zoals de bakker**.

Is de link bij de verkeerde persoon beland: **Nieuwe link maken**. De oude werkt dan meteen niet meer; stuur de
bakker de nieuwe.

## Vastzetten

Het overzicht verandert niets aan het doorgeven. Spreek met de bakker een vaste tijd af (voorstel: de dag ervoor om
14:00). Op dat moment geeft beheer op Bakkerij het aantal door; de bakker ziet het dan als *Vastgezet*, en ziet
meteen als er daarna nog iets bij komt of af gaat.

## Live zetten

Nieuw in `Code.gs`: de acties `bakerLink` (beheer) en `bakerView` (openbaar met de code). Plak het script en zet
een nieuwe versie aan (`docs/wall-of-fame-plaatsen.md`, stap 1 tot en met 5). Zonder nieuwe versie geeft
**Toon de link** "Onbekende actie: bakerLink".
