> **v2.3 Council Lock (22 Dec 2026):** Artelo MattePoster (195 gsm) is verified Archival: No. All customer-facing occurrences of archival have been stripped from content/, docs/copy/, and templates/ and replaced with matte gallery paper.

# Posterlab — FTC-koll av alla påståenden i copyn

v2.2 · 2026-12-21 · Gäller filerna i `content/` och `docs/copy/`

## 1. "Solid wood" — alla 7 ställen

Artelos sida om inramning anger eken som "Natural Standard Oak" och "Natural Premium Oak", men säger inte om ramen är massivt trä, faner eller MDF. **Allt nedan står kvar tills Artelo har bekräftat skriftligt.**

| # | Fil:rad | Text i dag |
|---|---|---|
| 1 | `content/faq-schema.json:26` | "…set in a solid wood frame in Black or Natural Oak." |
| 2 | `content/site-copy.json:127` | "Solid wood frame in Black or Natural Oak" (kvalitetssektionen) |
| 3 | `content/site-copy.json:255` | "Solid wood frame, ready to hang." (laddskärmen) |
| 4 | `content/pages/about.md:22` | "…a solid wood frame in Black or Natural Oak…" |
| 5 | `docs/copy/meta-ads.md:34` | Hook 2C: "The face they wake up to, in a solid wood frame." |
| 6 | `docs/copy/meta-ads.md:37` | Koncept 2: "…framed in solid wood and shipped free…" |
| 7 | `docs/copy/gift-reveal-and-emails.md:57` | Mejl B1: "12×16" solid wood frame" |

**Om Artelo svarar MDF, faner eller "engineered wood"**, byt på alla 7 ställen:

| Från | Till |
|---|---|
| solid wood frame in Black or Natural Oak | Black or Natural Oak frame |
| Solid wood frame, ready to hang. | Black or Natural Oak frame, ready to hang. |
| framed in solid wood | framed in Black or Natural Oak |
| in a solid wood frame | in a gallery-style frame |
| 12×16" solid wood frame | 12×16" gallery frame |

Om det är faner på MDF: skriv inte heller "oak frame" som materialpåstående. "Natural Oak" fungerar bara som namn på en färg. Lägg till "oak finish" på produktsidan om det behövs.

**Mejl till Artelo** (skicka nu):

> Hi Artelo team, we're launching framed 12×16" prints in your Black and Natural Oak standard frames. For accurate product claims, could you confirm in writing: (1) Are these frames solid wood, wood veneer over MDF, or another engineered material? (2) Is the paper archival, and what is its exact name? (3) Is a hanging nail included, or only the sawtooth hanger? (4) The exact pixel size you need for a 12×16" framed print, with or without bleed. Thank you!

## 2. Konsekvens — klart

| Formulering | Status |
|---|---|
| **"archival matte paper"** | Samma formulering på alla 7 ställen. "Museum-grade" används ingenstans. Gäller bara om Artelo bekräftar (fråga 2 i mejlet ovan) |
| **"oil-painting style"** | Samma formulering överallt (13 ställen). "Oil-painting look" har bytts ut, och "oil painting" används aldrig om produkten |

## 3. Övriga påståenden som kräver belägg

| Påstående | Belägg som krävs | Status |
|---|---|---|
| Printed & framed in the USA | Alla order tillverkas hos Artelo i USA, ingen reservlösning utomlands | ✅ Artelo anger tillverkning i egen regi i USA. Gäller bara så länge Artelo är enda tryckeri |
| Ready to hang | Upphängning ingår | ⚠️ Sågtandsupphängning ingår, spiken är tillval. Texten håller |
| About 20 seconds | Uppladdning + generering under ~20 s i 9 fall av 10 (p90) | ⏳ Mät i staging |
| We print exactly this image | Topaz skalar upp den godkända förhandsvisningen, ingen ny generering | ⏳ Punkt 2 i `docs/review/pr-checklist.md` |
| Save $49 (2-Pack) | 2 × $99 = $198, minus $149 = $49 | ✅ Riktig besparing, inget påhittat ordinarie pris |
| Deleted within 24–72 hours | Raderingsjobbet körs | ⏳ Skriv "within 72 hours" när 72 h är beslutat |
| Never used to train AI | Googles villkor för den API-nivå vi betalar för | ⏳ Villkorad rad, visas inte förrän det är verifierat |
| Order by {{ORDER_BY_DATE}} | Rimlig grund i Artelos och fraktbolagens tider (FTC:s Mail Order Rule) | ⏳ Datumet sätts från riktiga leveranstider |
| 14-Day Damage Guarantee | Beslutad i MASTERPLAN v2.1 | ✅ |

## 4. Det som inte får finnas (kontrollerat i alla filer)

Inga recensioner eller kundcitat, ingen AI-UGC, inget "hand-painted", "by artists" eller "illustrators", inget okvalificerat "Made in USA", inga påhittade ordinarie priser, inga nedräkningsklockor, inget "many customers" eller "best-selling".
