# Posterlab: revision 22 dec 2026

Del 1 (lokalt läge) och del 3 (granskning av ChatGPT:s beslut).
Märkning: **[V]** = kontrollerat mot kod, dokumentation eller körning. **[R]** = rapporterat av DeepSeek från datorn. **[A]** = antagande. **[?]** = ej verifierat.

## Slutsats

1. **Merga inte PR #3 och slå inte på live-Stripe.** Sex fel är bevisade med körbara tester.
2. **DeepSeek byggde på gamla regler.** Dess lokala kopia har aldrig hämtat v2.2.
3. **Inga nycklar för Posterlab finns lokalt.** Allt externt har körts som låtsasanrop.
4. **ChatGPT:s räkning stämmer, men mixen är en gissning och budgeten går inte ihop:** 60 000 kr planerat mot 50 000 kr.
5. **22 jan-regeln har samma svaghet som A/B-testerna den underkänner:** för få köp för exakta gränser.

---

## Del 1: Lokalt läge

### 1.1 MCP och verktyg

| Var | Vad | Status |
|---|---|---|
| DeepSeek Harness, profil `~/.dsh/profiles/web` | `context7` 2 verktyg, `hindsight` 42, `playwright` 25 (69 totalt) | [R] |
| DeepSeek, session | Modell DeepSeek-V4.1-Flash. Byggsessionen kördes med Full access | [V] sett i appen |
| Claude Desktop, konfigfil | `Roblox_Studio` (`cmd /c …\Roblox\mcp.bat`). Inget mer lokalt | [R] |
| Claude Code, `.claude.json` | 0 egna MCP-servrar, 7 projektmappar varav 1 är den gamla Posterlab-kopian | [R] |
| Claude-kontot (moln) | 18 kopplingar har varit anslutna, bl.a. Hindsight, Drive, Notion, Shopify, Figma, Slack, Canva, PlentyLabs, Ahrefs | [R] historik, visar inte vad som är aktivt nu |
| git 2.51.0, node 26.15.1, npm 11.21.3, gh 2.101.0 | Installerade | [R] |
| `gh` | **Inte inloggad** | [R] |
| `vercel`, `stripe`, `pnpm` | **Finns inte** | [R] |

Aktiva plugins i DeepSeek är inte listade: det krävde full datoråtkomst, och jag nekade den frågan. Under inventeringen öppnade DeepSeek en sida med Playwright, vilket kan ha lämnat en ögonblicksbild på datorn. Platsen är okänd.

### 1.2 Nycklar (bara namn, inga värden)

- **Windows användar- och systemvariabler:** inga träffar för Posterlabs tjänster. [R]
- **Huvudrepot:** ingen `.env` eller `.env.local`, bara `.env.example`. [R]
- **Tomma i `.env.example`:** Gemini, Topaz, Stripe (2), Artelo, Upstash (2), Turnstile (2), PostHog, Meta (pixel och CAPI), `CRON_SECRET`. [R]
- **Enda `.env` med en ifylld nyckel:** `GEMINI_API_KEY` i peptidprojektets `.env`. Använd den inte här. Skapa en egen med egen kostnadsgräns.

### 1.3 Repon på datorn

| Mapp | Läge |
|---|---|
| `…\deepseek-harness\default-workspace\posterlab` | Gren `feat/locked-valentine-2027` på `9ea47c5`. Inget ocommittat, inget opushat, ingen stash. `.data` 0,68 MB, 10 filer [R] |
| `…\default-workspace\posterlab-pr1` | Extra arbetskopia på `0bae1c3`. Inget opushat [R] |
| `OneDrive\Bifogade filer\posterlab\posterlab` | **Gammal kopia** på `de9520b`, har en opushad commit. Bygg inte här [R] |

Huvudrepot ligger i OneDrive. Synken kan låsa filer i `.git`, `node_modules` och `.next`. Flytta till exempelvis `C:\dev\posterlab`.

### 1.4 Vad DeepSeek byggde

| Jämförelse | Resultat |
|---|---|
| Mot riktiga `main` (`d82dff1`) | 101 filer, +7 374 / −1 314. Går att merga rent [V] |
| Mot PR #2 (`834cd0e`, v2.2) | Konflikt i `AGENTS.md` och 3 filer i `docs/ai-briefs` [V] |
| Lokal kopia av PR #2 | Står på `1819f7b`, fem commits bakom [R]+[V] |
| Lokal `main` | Står på `6310b8a` "Initial commit", PR #1-mergen saknas [R]+[V] |
| Tester, typer, lint, bygge | 42/42 gröna, inga fel [V] |

Att testerna är gröna betyder att koden gör det DeepSeek tänkte, inte att den klarar riktiga köp.

### 1.5 Bevisade fel i PR #3

Alla sex återskapas av `tests/v23/pr3-bugs.test.ts`.

| | Fel | Följd |
|---|---|---|
| A | EXIF/GPS ligger kvar i kundens foto och skickas till Gemini | Kundens hemadress kan läcka |
| B | Saknad Artelo- eller Topaz-nyckel ger låtsasorder märkt `ordered` | **Kunden betalar, inget trycks** |
| C | Kunden ändrar ordern och betalar sedan i den gamla kassafliken | **Pengar dras, ingen order, inget larm** |
| D | Meta-köpet saknar `fbp`, `fbc`, IP och user-agent. Ett misslyckat anrop märks som skickat | Annonsoptimering på fel data, tappade köp |
| E | Två misslyckade AI-bilder låser kunden utan att hen sett något | Bryter v2.2 P0 |
| F | E-post över 50 tecken godtas, Artelo tillåter 50 | Betald order fastnar |

Funnet vid kodläsning, inte i körande test:

- Allt sparas i lokala `.data`, och låset gäller bara en process. Det fungerar inte på Vercel.
- `after(() => { void … })` väntar inte in jobbet, så previews kan avbrytas.
- Webhooken väntar på Topaz och Artelo i samma anrop.
- Appen tillåter 10 MB, Vercels standardgräns är 4,5 MB.
- `event_id` är slumpat, `fbc` skapas i sekunder i stället för millisekunder och `fbclid` kortas.
- Tryckfilens länk lever i 15 minuter, men Artelo hämtar bilden i efterhand.
- Papperet är `MattePoster`, medan texten säger "archival matte". Artelos arkivpapper heter `ArchivalMatteFineArt`.
- Saknas från v2.2: attribuering på servern, signerad återställningslänk, uppdelade preview-event, $164, `noindex` på `/create`, SEO-sidorna.

### 1.6 Saknas innan DeepSeek kan bygga utan att gissa

**DeepSeek kan göra:** `git fetch --all`, utgå från v2.2, lösa de fyra konflikterna, flytta repot från OneDrive, installera Vercel CLI och Stripe CLI.

**Bara du kan göra:**

1. `gh auth login`.
2. Skapa testnycklar: Stripe test, Gemini (betald nivå), Topaz, Artelo, Upstash Redis och QStash, Vercel Blob, Turnstile, PostHog, Meta pixel och CAPI-token med `test_event_code`.
3. Avgöra papper: `ArchivalMatteFineArt` eller ändrad text.
4. Avgöra budgeten (3.1).
5. Godkänna bytet från 1K till 2K-förhandsbild (blueprint, avsnitt 5).

---

## Del 3: Granskning av ChatGPT:s beslut

Jag har bara besluten som du citerade dem, inte hela ChatGPT-svaret. Kurs 10 kr per dollar [A].

### 3.1 Likviditet: rätt risk, men pengarna finns inte

| Post | kr |
|---|---:|
| Provtryck, produktion, verktyg | 7 000 |
| Annonser 8 + 10 + 15 | 33 000 |
| Buffert | 10 000 |
| Extra reserv | 10 000 |
| **Summa** | **60 000** |

Budgeten är 50 000. Med extra reserv räcker det till **23 000 kr annonser**, inte 33 000.

Stripes svenska standard är 7 kalenderdagar i början, första utbetalning brukar ta 7–14 dagar. Simulerat lägsta saldo med hela annonsplanen vid CPA $32:

| Första utbetalning | Lägsta saldo |
|---|---:|
| Dag 7 | cirka 26 000 kr |
| Dag 14 | cirka 5 300 kr |
| Dag 21 | cirka **−26 000 kr** |

**Bättre regel:** skala inte förrän första utbetalningen ligger på banken. Den regeln skyddar mer än 10 000 kr extra.
**Missat:** Stripe kan hålla inne pengar längre för nya konton. Sälj inte för fullt innan kontot är verifierat. Växlingsavgift för USD på ett svenskt konto är inte verifierad [?].

### 3.2 Målmixen: rätt räknat, obevisad

| Mix | AOV | Break-even CPA | Break-even ROAS |
|---|---:|---:|---:|
| ChatGPT 60/25/10/5 | $111,00 | $61,57 | 1,80 |
| Hälften så mycket merförsäljning | $105,00 | $57,40 | 1,83 |
| Alla köper $99 | $99,00 | $53,22 | 1,86 |

- 40 % merförsäljning är en gissning. Planera på $99 och se resten som bonus.
- ROAS 1,80 är nollresultat före fasta kostnader och skatt, inte ett mål.
- "26 köp återbetalar 15 000 kr" stämmer bara med ChatGPT:s mix. Med bara $99 krävs 29 köp.
- Beräkningen bygger på $32,54 och $49,54 från Artelo. Jag har inte kunnat bekräfta priserna [?]. Artelos prissvar har också fält för `usSalesTax` och `holidayFees`.

### 3.3 GrowthBook: rätt beslut, men samma fel finns i 22 jan-regeln

33 000 kr ger cirka 2 475 besök vid $1,33 per klick, alltså 1 237 per variant. Vid 4 % konvertering syns bara skillnader på cirka +63 %. Nej till A/B-test är rätt.

Men 8 000 kr ger bara cirka 600 besök, och köpen den 22 jan är lika osäkra:

| Utfall 22 jan | CPA du ser | Rimligt spann (95 %) |
|---|---:|---:|
| 25 köp | $32 | $22–49 |
| 15 köp | $53 | $32–95 |

Är verklig CPA $35, alltså lönsamt, är chansen att nå 25 köp bara cirka 35 %. Gränserna kan stoppa en fungerande annons.

**Bättre regel:**

- 0–9 köp: stoppa.
- 10–24 köp: åtgärda steget där flest faller bort och kör högst 8 000 kr till på samma nivå.
- 25 eller fler: skala, men först när första utbetalningen kommit.

Dessa gränser är mitt förslag, och de ändrar en låst regel. Du behöver godkänna dem. Kontrollera steget foto till preview tidigare än köp, där finns fler datapunkter.
**Missat:** cirka 24 köp i veckan är under de cirka 50 optimeringshändelser som Meta vill ha för att lämna inlärningsfasen. Överväg att optimera mot `InitiateCheckout` först. Det är en avvägning: fler signaler men sämre köpkvalitet.

### 3.4 Sales tax: "$0" är inte säkert

- Artelos hjälpsida säger att internationella företag är undantagna, men också att Artelo har nexus i **Florida och Kentucky** och kan debitera utan intyg. Sidan är från oktober 2024.
- **Gör så här:** kör `price-check` till en adress i FL, en i KY och en i CA. Läs `usSalesTax`.
- 75 %-varningen räcker inte om den bara räknar dollar. De flesta delstater ligger på $100 000, men omkring 15 jurisdiktioner har även **200 transaktioner**. Vid AOV $111 nås det efter cirka $22 000.
- **Larma per delstat vid $75 000 eller 150 order,** det som kommer först.
- Jag är inte skatterådgivare. Ta detta med en amerikansk sales tax-konsult innan volymen växer.

### 3.5 Frame Your Pets: stark på upplevelse, inte den största prispressen

Deras sajt den 21 dec: inramad canvas 16×24" $139, 24×36" $169, 49 stilar, 5 gratis previews per dag, cirka 30 sekunder, öppen med AI.

- $129 är deras 16×16". 12×16" säljer de inte. **Per yta är de billigare:** $0,36 mot dina $0,52 per kvadrattum.
- **Prishotet ligger under dig:** Sam & Jack inramat från $59,99 (har 12×16"), Perkie Prints från $75, Pet Creations från $79,99, Pet Pic Portraits från $91.
- Du vinner inte på pris, antal stilar eller antal previews. Du kan vinna på **likhet**, gåvan (Gift Reveal direkt) och färre men bättre val.
- **Missat:** de säger öppet att det är AI. Din text gör det inte tydligt. Skriv det öppet, det minskar klagomål och tvister.

### 3.6 Det som saknas helt

1. **Tvister.** En förlorad tvist kostar 200 kr, plus tavlan, plus intäkten. Ha tydligt företagsnamn på kontoutdraget och spara kundens godkännande av bilden.
2. **En mänsklig kontroll.** Granska de första 50 orderna för hand före tryck.
3. **Leveransrisk.** Artelos produktion anges till 1–4 arbetsdagar. Februariköer är okända. Fråga Artelo skriftligt om sista orderdag.
4. **Likhetsmätning.** Hela löftet är "det är verkligen din hund", men ingen mäter det. Se prompt- och testfilen.

## Källor

- Repo `VikingKadar/posterlab`: `main` d82dff1, PR #2 834cd0e, PR #3 9ea47c5
- DeepSeeks läsinventering 21 dec 23:49–00:01
- [Stripe webhooks](https://docs.stripe.com/webhooks), [Vercel-gränser](https://vercel.com/docs/functions/limitations), [Frame Your Pets](https://www.frameyourpets.com/), [Artelo API](https://www.artelo.com/api/open)
