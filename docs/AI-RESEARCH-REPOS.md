# Posterlab — Research-checklista & Verifierade GitHub-repos per AI-modell (v2.2)

> **Verifierat live mot GitHub:** 21 december 2026  
> **Omfattning:** 24 aktivt underhållna, icke-arkiverade GitHub-repon + 26 exakta research- och leveranspunkter fördelade på DeepSeek Harness, ChatGPT Astra 6.3, Claude och Grok Bot.  
> **Syfte:** Noll gissningar i produktion — varje AI-modell vet exakt vad den ska verifiera, leverera och vilka open-source-repon som maxar dess del av Posterlab.

---

## Bortvalda repon (verifierade som arkiverade eller inaktiva 21 dec 2026)

- **`vercel/commerce`** — Arkiverat på GitHub. Ersätts av aktiva `nextjs/saas-starter`.
- **`PostHog/posthog-node`** — Arkiverat (flyttat in i monorepot `PostHog/posthog-js`). Använd `PostHog/posthog-js`.
- **`alexcorvi/heic2any`** — Ingen aktivitet sedan april 2024. Ersätts av aktivt underhållna `hoppergee/heic-to`.

---

## 1. DeepSeek Harness (Design, Frontend, Backend, AI-bild, PDF, Spårning & QA)

### Research- & leveranschecklista (8 punkter)
- [ ] **1. Verifiera Artelo API-spec:** Exakt tryckupplösning (`3600×4800` vs `3675×4875` px inkl. 1/8" bleed), färgrymd (sRGB vs CMYK), ram-SKU för 12×16" Black & Natural Oak, samt exakt rammaterial (massivt trä vs MDF/engineered wood pga FTC).
- [ ] **2. Verifiera Nano Banana 3 på betald Google Gemini API-nivå:** Bekräfta noll AI-träning på kunddata, exakt kostnad per genererad bild och genomsnittlig svarstid (p50/p95).
- [ ] **3. Kör 5-bilds likhetstest (hund + katt):** Testa Nano Banana 3 → Topaz Image Upscale på 5 olika husdjursfoton och verifiera ansiktslikhet, pälsdetaljer och noll artefakter.
- [ ] **4. Verifiera HEIC-uppladdning på riktig iPhone:** Testa iPhone Safari samt Instagram in-app browser med `heic-to` (HEIC/HEIF → JPEG + korrekt EXIF-rotation).
- [ ] **5. Server-side attribuering + idempotenta webhooks:** Spara `fbclid`, `_fbc`, `_fbp` och UTM kopplat till `preview_id` & `order_id` på servern, samt behåll deterministiskt `event_id` vid Stripe webhook-retries.
- [ ] **6. Återställning & budgetskydd i `/create`:** Bygg unikt `preview_id` med säker återställningslänk (båda previews + ram/paket), se till att misslyckade AI-genereringar drar **0 försök** och koppla in `$25`/dag AI-brytare via Upstash.
- [ ] **7. Gift Reveal PDF-generator:** Bygg US Letter vikbart kort med `@react-pdf/renderer` i både *Surprise*-läge och *Sneak Peek*-läge.
- [ ] **8. End-to-end-verifiering av alla 11 event:** Testa `landing_view` (1×/session), `style_selected`, `photo_upload_started`, `photo_uploaded`, `preview_requested`, `preview_generated`, `preview_viewed`, `preview_failed`, `variant_changed`, `checkout_started` och `order_completed` i GTM Preview + Meta Test Events + PostHog Live Events.

### Verifierade GitHub-repos för DeepSeek Harness (18 st)

| Repo | Stjärnor | Senast aktiv | Vad det maxar för Posterlab |
| --- | ---: | --- | --- |
| [shadcn-ui/ui](https://github.com/shadcn-ui/ui) | 131 220 | 2026-12-19 | Gallerirena, tillgängliga UI-komponenter för 4-stegsflödet utan tungt ramverk. |
| [motiondivision/motion](https://github.com/motiondivision/motion) | 37 099 | 2026-12-21 | Mjuka mikroanimationer för stilväljare, ramväxlare (Black ↔ Natural Oak) och laddningsskärm. |
| [lucide-icons/lucide](https://github.com/lucide-icons/lucide) | 26 667 | 2026-12-21 | Tunna, konsekventa galleri-ikoner (uppladdning, kamera, ram, garanti). |
| [nextjs/saas-starter](https://github.com/nextjs/saas-starter) | 16 298 | 2025-12-11 | Officiell Next.js + Stripe + shadcn/ui-referensarkitektur (ersätter arkiverade `vercel/commerce`). |
| [lovell/sharp](https://github.com/lovell/sharp) | 32 943 | 2026-12-18 | Server-side vattenstämpel på previews, EXIF-normalisering och exakt tryckfilsbeskärning före Artelo. |
| [hoppergee/heic-to](https://github.com/hoppergee/heic-to) | 368 | 2026-10-27 | Aktiv 2026-konvertering av iPhone HEIC/HEIF → JPEG direkt i webbläsaren (Safari & Instagram). |
| [googleapis/js-genai](https://github.com/googleapis/js-genai) | 1 740 | 2026-12-21 | Officiella Google GenAI TypeScript SDK:n för Nano Banana 3 på betald Gemini API-nivå. |
| [diegomura/react-pdf](https://github.com/diegomura/react-pdf) | 16 876 | 2026-12-21 | Genererar Posterlabs vikbara Gift Reveal PDF (US Letter, Surprise & Sneak Peek). |
| [stripe/stripe-node](https://github.com/stripe/stripe-node) | 4 603 | 2026-12-21 | USD Checkout ($99 / $114 / $149 / $164 + $29→$85 post-cutoff) och idempotenta webhooks. |
| [stripe/stripe-cli](https://github.com/stripe/stripe-cli) | 2 258 | 2026-12-18 | Lokal webhook-forwarding och retry-testning för deterministiskt `event_id`. |
| [upstash/ratelimit-js](https://github.com/upstash/ratelimit-js) | 2 057 | 2026-12-21 | Serverless rate-limit för max 2 gratis previews per besökare och `$25`/dag AI-brytare. |
| [marsidev/react-turnstile](https://github.com/marsidev/react-turnstile) | 881 | 2026-12-17 | Friktionsfritt Cloudflare Turnstile bot-skydd före AI-generering. |
| [resend/react-email](https://github.com/resend/react-email) | 20 084 | 2026-12-21 | Responsiva React-mallar för Claudes 4 mejlflöden (inkl. Gift Reveal PDF via `resend`). |
| [PostHog/posthog-js](https://github.com/PostHog/posthog-js) | 726 | 2026-12-21 | Aktivt PostHog-monorepo (klient + Node) för alla 11 funnelevent och session replay. |
| [meta/facebook-nodejs-business-sdk](https://github.com/meta/facebook-nodejs-business-sdk) | 630 | 2026-12-18 | Server-side Meta Conversions API (CAPI) med `fbclid`/`_fbc`/`_fbp` och `event_id`-dedup. |
| [google/schema-dts](https://github.com/google/schema-dts) | 1 278 | 2026-11-01 | Typsäker JSON-LD (`Product`, `FAQPage`, `Organization`) för SEO och GEO. |
| [microsoft/playwright-mcp](https://github.com/microsoft/playwright-mcp) | 41 312 | 2026-12-21 | Visuell QA-MCP så DeepSeek kan ta 390px-mobilskärmdumpar på sitt eget bygge. |
| [upstash/context7](https://github.com/upstash/context7) | 66 782 | 2026-12-21 | MCP för alltid färsk Next.js-, Stripe- och React-PDF-dokumentation utan hallucinerade API:er. |

### Snabbinstallation för DeepSeek Harness
```bash
npm install motion lucide-react sharp heic-to @google/genai @react-pdf/renderer stripe @upstash/ratelimit @upstash/redis @marsidev/react-turnstile resend @react-email/components posthog-js posthog-node facebook-nodejs-business-sdk @next/third-parties
npm install -D schema-dts
npx shadcn@latest init
```

---

## 2. ChatGPT Astra 6.3 (Strategi, Enhetsekonomi, CRO-kalkyl & B2B)

### Research- & leveranschecklista (6 punkter)
- [ ] **1. Verifiera Stripe SE USD-konto:** Exakt utbetalningscykel (2 vs 7 dagar för nytt konto), FX-kostnad (USD→SEK) och eventuell reservhållning mot Artelo-utlägg (8 560–13 696 kr vid 25–40 order första veckan).
- [ ] **2. Verifiera Artelo B2B sales tax:** Kontrollera skatt i FL/KY utan US resale certificate (~$2/order) samt gränser för US Economic Nexus per delstat.
- [ ] **3. Uppdatera `docs/strategy/posterlab-calculator.html`:** Lägg in faktiska verifierade API-priser (Gemini + Topaz) samt 2-pack + digital fil ($164).
- [ ] **4. Meta-skalningsplan vecka 2–4 & cutoff-skift:** Ta fram exakt skalningsschema om 22 jan ger 25+ köp, samt budgetskiftet 4–14 feb ($99 inramad → $29 digital + $85 uppgradering).
- [ ] **5. Konkurrentpris- & erbjudandematris:** Jämför West & Willow, Crown & Paw, Iconic Paw och Petcanva (priser, ramar, frakt, upsells) mot Posterlabs $99 / $114 / $149 / $164.
- [ ] **6. B2B-pilotpaket för 100 amerikanska mäklare:** Färdig outreach-sekvens (mejl + DM) och mållista-kriterier för $129-erbjudandet efter Alla hjärtans dag.

### Verifierade GitHub-repos & datakällor för ChatGPT Astra 6.3 (1 dedikerat repo + delade källor)

| Repo / Källa | Stjärnor | Senast aktiv | Vad det maxar för Posterlab |
| --- | ---: | --- | --- |
| [growthbook/growthbook](https://github.com/growthbook/growthbook) | 8 737 | 2026-12-21 | Statistisk motor & formler för Bayesiansk/frekventistisk A/B-testning och minsta urvalsstorlek vid små trafikvolymer. |
| [coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills) *(delat)* | 67 616 | 2026-12-21 | Innehåller `ab-testing/references/sample-size-guide.md` samt ramverk för prissättning och konverteringsanalys. |
| `VikingKadar/posterlab` (`docs/strategy/posterlab-calculator.html`) | Internt | Live | Huvudkalkylen som ChatGPT ska uppdatera med faktiska verifierade siffror snarare än att installera kodpaket. |

### Startprompt för ChatGPT Astra 6.3
```text
Utgå från docs/MASTERPLAN.md (v2.2) och docs/strategy/posterlab-calculator.html i VikingKadar/posterlab.
Leverera en verifierad rapport för dina 6 researchpunkter:
1) Stripe SE USD payout-cykel (2 vs 7 d) + likviditetsbehov vid 25–40 order mot Artelo.
2) Artelo B2B sales tax i FL/KY utan resale certificate + Economic Nexus-trösklar.
3) Uppdaterad posterlab-calculator.html med 2-pack + digital ($164) och fält för verifierad Gemini/Topaz-kostnad.
4) Skalningsplan vecka 2–4 vid >=25 köp 22 jan + exakt budgetskift 4–14 feb ($29 -> $85).
5) Konkurrentmatris (West & Willow, Crown & Paw, Iconic Paw, Petcanva).
6) Outreach-sekvens och kvalificeringskriterier för 100 amerikanska mäklare ($129 B2B-pilot).
```

---

## 3. Claude (US Copy, Brand Voice, SEO/GEO, Juridik & Kodgranskning)

### Research- & leveranschecklista (6 punkter)
- [ ] **1. Slutgranska `privacy.md` & `terms.md`:** Säkerställ GDPR (svenskt AB) + CCPA + de 3 policybesluten (avbeställningsfönster, försvunnet paket = gratis ersättning, ingen återbetalning på levererad digital fil) samt leverera en 1-sidig frågelista till jurist.
- [ ] **2. Full FTC-revision av all copy:** Verifiera varenda fil — byt *"solid wood frame"* till *"wood frame"* om Artelo använder MDF/engineered wood, och bekräfta *"archival matte paper"* och *"oil-painting style"* konsekvent överallt.
- [ ] **3. Motverka SEO-kannibalisering (P2):** Skriv unika hund- vs katt-fotoguider och stilspecifika FAQ:er för de 5 SEO-landningssidorna (`/custom-dog-portrait`, `/custom-cat-portrait` + de 3 stilsidorna).
- [ ] **4. Annonsrotation vecka 2 + post-cutoff:** Skriv 5 nya Meta-annonsvarianter för vecka 2-rotation samt 3 post-cutoff-annonser (4–14 feb: Gift Reveal PDF + $29→$85 upgrade).
- [ ] **5. 4-punkts PR-granskning på DeepSeeks första kod-PR:** Granska (a) Stripe webhook-idempotens, (b) Topaz-uppskalning/tryckkvalitet, (c) `event_id`-deduplicering mot Meta CAPI, (d) rate-limit, Turnstile och auto-radering av foton.
- [ ] **6. Kundtjänst-makron:** Skriv färdiga US-engelska svarsmallar för skadad ram (14-dagarsgaranti), sen leverans, önskemål om fotobyte och GDPR-raderingsbegäran.

### Verifierade GitHub-repos för Claude (3 st + 1 bonus)

| Repo | Stjärnor | Senast aktiv | Vad det maxar för Posterlab |
| --- | ---: | --- | --- |
| [coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills) | 67 616 | 2026-12-21 | Skarpaste öppna skill-paketet för CRO, konverterande US-copy, SEO, landningssidor och mejlflöden. |
| [anthropics/skills](https://github.com/anthropics/skills) | 210 551 | 2026-12-17 | Officiella Anthropic Agent Skills för dokument-, PDF- och strukturerad granskning. |
| [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) | 36 199 | 2026-12-11 | Vercels officiella Next.js- och React-granskningsskills för 4-punkts kodgranskning av DeepSeeks PR. |

*(Bonus vid behov: [boringmarketer/boring-marketing-skills](https://github.com/boringmarketer/boring-marketing-skills), ★1 112, aktiv 2026-11-17 — extra fokus på AI-sök/GEO och annonscopy.)*

### Klona skills till Claude Code
```bash
git clone https://github.com/coreyhaines31/marketingskills.git ~/.claude/skills/marketingskills
git clone https://github.com/anthropics/skills.git ~/.claude/skills/anthropic-skills
git clone https://github.com/vercel-labs/agent-skills.git ~/.claude/skills/vercel-agent-skills
```

---

## 4. Grok Bot (`@Posterlab`, `@Annonser & Kreativt`, `@Omvärld`, `@Karl`)

### Research- & leveranschecklista (6 punkter)
- [ ] **1. `@Posterlab` — Beställningsunderlag för provtryck:** Förbered beställning av 2–3 fysiska provtryck (Artelo 12×16" Black + Natural Oak vs Lumaprints) inkl. leveranstid, förpackningskvalitet och verifierat rammaterial.
- [ ] **2. `@Posterlab` — Komplett fotobrief (20 bilder):** Skapa konkret skottlista för riktiga rumsmiljöfoton på provtrycken, ramhörn i närbild, pappersstruktur och unboxing.
- [ ] **3. `@Annonser & Kreativt` — Meta Ad Library-analys:** Analysera topp 5 USA pet-portrait-konkurrenter (vinnande hooks, format, annonser som rullat 30+ dagar, erbjudanden) helt utan annonskostnad eller krediter.
- [ ] **4. `@Annonser & Kreativt` — Produktionsplan för annonsbatch 1:** Planera 50 % statiska, 30 % 8–12s video och 20 % karusell utifrån Claudes 15 hooks + riktiga provtrycksfoton i Canva Pro + Higgsfield.
- [ ] **5. `@Omvärld` — AI-bild- & upscaler-radar (dec 2026):** Kontrollera om någon ny bildmodell eller open-source upscaler slår Nano Banana 3 + Topaz på ansiktslikhet och pris per bild just nu.
- [ ] **6. `@Karl` — Hindsight-synk & 24/7-bevakning:** Håll banken `viking` uppdaterad så alla 4 AI-modeller jobbar mot exakt samma version (v2.2) och förbered 24/7-bevakning på Stripe, Artelo, PostHog och Gmail.

### Verifierade GitHub-repos & aktiva MCP-verktyg för Grok Bot (2 st)

| Repo | Stjärnor | Senast aktiv | Vad det maxar för Posterlab |
| --- | ---: | --- | --- |
| [upscayl/upscayl](https://github.com/upscayl/upscayl) | 54 690 | 2026-12-21 | Ledande open-source AI-bildskalare för att benchmarka pälsdetaljer och tryckskärpa mot Topaz utan extra API-kostnad. |
| [firecrawl/firecrawl](https://github.com/firecrawl/firecrawl) | 222 711 | 2026-12-21 | Strukturerad skrapning av konkurrentsidor, priser, FAQ:er och Meta Ad Library-underlag. |

**Redan direktkopplade MCP-verktyg i Grok Bot (behöver inte laddas ner):** `Higgsfield`, `Canva`, `Firecrawl`, `Ahrefs`, `PostHog`, `Hindsight` (bank `viking`), `GitHub`, `Gmail` och `Google Calendar`.

### Startkommando för Grok Bot-teamet
```text
@Posterlab: Ta fram beställningsunderlag för 2-3 fysiska provtryck (Artelo 12x16 Black + Natural Oak vs Lumaprints) och 20-bilders fotobrief.
@Annonser & Kreativt: Gör Meta Ad Library-analys på topp 5 USA pet-portrait-konkurrenter (0 kr spend) och skissa produktionsplan (50% statisk, 30% video, 20% karusell).
@Omvärld: Verifiera om något nytt i dec 2026 slår Nano Banana 3 + Topaz på ansiktslikhet och bildpris.
@Karl: Synka alla verifierade fynd till Hindsight (viking) och docs/MASTERPLAN.md innan DeepSeek får grönt ljus.
```
