# Planning feedback 7 december 2026

Bron: WhatsApp-groep (Mark, Raquel), 7 december. Gebouwd vanaf de live versie (Caesars repo, stand van PR #70).

## 1. Link om declaraties in te dienen (vraag van een vrijwilliger via Mark)

**Stand:** het bestaat al. Link: https://cschoorl.github.io/Oma-Coby-s-platform/#/kosten
De vrijwilliger logt in met naam en de bezorgerscode, maakt per bon een foto, vult het IBAN in (wordt onthouden)
en dient in. Beheer keurt goed en betaalt uit onder Kosten.

**Wat we bouwen:**
- Inpakkers krijgen Kosten indienen ook in hun menu (de achterkant staat het al toe, alleen het menu niet).
- Facturen als pdf kunnen meesturen, niet alleen een foto. Dit raakt het Apps Script.

**Nu al te doen (geen bouwwerk):** Mark kan de link en de bezorgerscode delen.

## 2. #ERROR! bij een telefoonnummer met +31

**Oorzaak:** de Sheet leest "+31 6 …" als een rekensom. Daardoor staat er #ERROR! in plaats van het nummer.

**Wat we bouwen:** het platform zet alles wat mensen typen als gewone tekst in de Sheet, dus ook nummers met +.
Raakt het Apps Script (opnieuw plaatsen nodig). Het kapotte nummer bij de pop-up van Emmi Mulder zetten we daarna
één keer goed.

**Tot die tijd:** nummers schrijven als 06 42662727.

## 3. Contactpersoon en telefoon bij extra pop-upvoorraad die bezorgd wordt (Mark)

**Stand:** kan al, met het blok Contact bij aflevering bij de bestelling. Maar bij het aanmaken van pop-upvoorraad
kun je nog niet kiezen voor bezorgen, dus je moet het achteraf invullen.

**Wat we bouwen:** bij + Pop-upvoorraad direct kunnen kiezen voor bezorgen, met adres, contactpersoon en telefoon.

## 4. Bezorger kiezen in Routes zet diegene ook in het Rooster (Raquel)

**Stand:** wie je in Routes aan een adres koppelt, komt niet in het Rooster. Je krijgt alleen de melding
"staat niet op het rooster".

**Wat we bouwen:** kies je in Routes iemand die die dag (ochtend/middag) nog niet op het rooster staat, dan zet het
platform diegene er zelf op, in de juiste dienst. Je ziet een korte melding dat dit is gebeurd.

## 5. Zien of iemand is ingelicht en de route-app heeft gehad (Raquel)

**Stand:** het Rooster heeft al het toetertje (ingelicht) en het vlaggetje (definitief, met route). Maar de knop
Stuur via WhatsApp in Routes legt niets vast, en in Routes zie je de tekens niet.

**Wat we bouwen:**
- In Routes per bezorger het teken: nog niet ingelicht, ingelicht of route gestuurd.
- Stuur je de route via WhatsApp in Routes, dan staat diegene daarna op route gestuurd (vlaggetje), ook in het Rooster.

## 6. In het Rooster op Bestellingen klikken en zien welke het zijn (Raquel)

**Wat we bouwen:** klik je bij een dag op het getal Bestellingen, dan zie je de lijst: naam, aantal oliebollen,
bezorgen of afhalen, tijd en bezorger, met een link naar de bestelling.

## Volgorde

1. Punt 2 (foutmelding, raakt echte bestellingen), daarna 6, 4 en 5 (de planners werken er nu mee).
2. Punt 3 en punt 1 (inpakkers in het menu, pdf-facturen).
3. Alles in één pakket naar Caesar. Punt 2 en de pdf-facturen werken pas als het Apps Script opnieuw is geplaatst.
