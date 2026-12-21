# Posterlab: designsystem

Tokens ligger i `app/globals.css` (Tailwind v4). Skärmarna finns på canvasen "Posterlab design direction".

**Idén:** sidan är en vägg. Porträttet är det enda som får synas. Allt annat är papper, svart text och tunna linjer.

## Färg

| Token | Hex | Används till | Kontrast mot paper |
|---|---|---|---|
| paper | #FAF9F6 | Sidbakgrund | |
| linen | #F2EFE9 | Varannan sektion | |
| wall | #DDD6CA | Bara bakom ramar | |
| rule | #C9C1B4 | Kanter | |
| ink | #1C1C1C | Text och köpknapp | 16,2:1 |
| umber | #5A5651 | Sekundär text | 6,9:1 |
| burgundy | #6B2D38 | Laddningslinje, hover, presentkort | 9,7:1 |
| error | #A3341F | Fel | 6,5:1 |
| success | #2F5D46 | Bekräftelse | 7,2:1 |

Köpknappen är alltid ink. Burgundy är aldrig en knapp, för då börjar sidan se ut som en rea.

## Typografi

`Newsreader` (400, 500, 400 italic) och `Instrument_Sans` (400, 500, 600) via `next/font/google`.

| Roll | 390 px | Desktop | Typsnitt |
|---|---|---|---|
| H1 | 36/38 | 64/64 | Newsreader 400 |
| H2 | 28/31 | 40/43 | Newsreader 400 |
| Pris | 28 | 28 | Newsreader 500 |
| Brödtext | 16/24 | 18/28 | Instrument Sans 400 |
| Knapp | 17 | 17 | Instrument Sans 600 |
| Liten text | 14/21 | 14/21 | Instrument Sans 400 |

Inget under 14 px utom bildtexten på originalfotot (11 px). Logotypen är det enda med spärrade versaler.

## Ramförhandsvisningen

- Väggen är en plan yta i `wall`, med golvlist och en smal golvremsa. Ingen soffa, ingen växt, ingen AI-genererad lägenhet.
- Tavlans hela bredd är 256 px på mobil. Ramen är 5,5 % av den. Artelos premiumprofil i ek är 1,8 cm bred, så proportionen är nära verkligheten. **Mät provtrycket och justera.**
- Ljuset kommer uppifrån. Skuggan faller rakt ned, i brunt och inte grått.
- Byt ram genom att byta CSS, aldrig genom att ladda en ny bild. Lägg `transition: background-color 150ms`.
- Black är förvald. När stilen är The Scandinavian får Natural Oak vara förvald.
- Lägg inte på glasreflex. Visa den i stället på riktiga foton av provtrycket.
- Vattenstämpeln: liten "POSTERLAB" i 12 % opacitet, upprepad diagonalt men aldrig över ögonen.

## Trust-blocket

En tabell med fyra rader och tunna linjer, inga ikoner, inga sköldar, inga stjärnor. Rubrik: **We're new. So see it first.** Texten finns i `site-copy.json` → `trust`.

Direkt under: tre egna foton av provtrycket (ramhörn, baksida med hängare, kartong) och en osminkad mobilvideo på 10 sekunder där tavlan lyfts ur kartongen.

## Så känns $99 som ett kap

1. Visa priset bredvid en inramad tavla på vägg, aldrig bredvid en fil eller en mockup på vitt.
2. Säg allt som ingår i en rad: `framed, 12×16", free US shipping`.
3. Låt 2-packet göra jobbet: `The second is $50.` Det säger mer än "Save $49", eftersom kunden slipper räkna.
4. Visa $99 före uppladdningen och samma $99 i kassan.
5. Jämför inte med inramningsbutiker eller konkurrenter i copyn förrän det finns prisuppgifter för samma storlek.

## Förbjudet i UI

Emoji, stjärnor, "Most popular" utan data, nedräkningar, popup vid första besök, rundade kort med skugga, gradienter, ikoner i cirklar, bildkarusell som rullar själv.
