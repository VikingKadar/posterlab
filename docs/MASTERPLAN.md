# Posterlab — Komplett Masterplan (A–Ö) före byggstart

> **Version:** v2.2 (v2.1 + ChatGPT-korrigeringar P0/P1/P2, låst 21 dec 2026)  
> **Datum:** 21 december 2026  
> **Syfte:** Komplett, heltäckande beslut- och ritningsdokument för målgrupper, stilar, plattformsval (Webflow vs Next.js), verktygsstack, sajtarkitektur, sid-för-sid-wireframes, loggaplacering, bildproduktion, CRO, SEO/GEO och Google Tag Manager (GTM) — innan DeepSeek Harness skriver en enda rad kod.

---

## v2.2 Pre-Build Locks (P0/P1/P2) — låsta 21 dec 2026

Dessa krav går före allt annat i detta dokument vid konflikt.

1. **P0 Server-side attribuering:** Spara first-touch + last-touch (`fbclid`, `_fbc`, `_fbp`, `gclid`, alla `utm_*`) server-side, kopplat till `preview_id` och `order_id` — inte bara `sessionStorage`. `event_id` ska vara deterministiskt (t.ex. härlett från Stripe `checkout.session.id` + eventnamn) så samma värde återanvänds vid webhook-retries. 100 % registrerade betalningar ≠ 100 % korrekt attribuering.
2. **P0 Återställning i `/create`:** Varje session får ett unikt `preview_id` med säker (signerad, ej gissningsbar) återställnings-URL. Båda genererade previews, vald ram och paket sparas och återställs efter omladdning, tappad Instagram-webbläsare och avbruten Stripe Checkout (inom 24–72h lagringsfönstret). Misslyckade AI-genereringar drar ALDRIG av från kvoten på 2 previews.
3. **P0 Uppdelade preview-event:** `preview_requested` (generering startad), `preview_generated` (server-side, bild klar), `preview_viewed` (klient, faktiskt renderad för kunden) och `preview_failed` (timeout/fel). `landing_view` skickas en gång per relevant session; upprepningsbara event som `variant_changed` skickas vid varje ändring.
4. **P1 Tvåpack MVP:** Samma motiv, samma ram, samma US-adress = **$149** (**$164** med `+$15` digital fil). Flerdjurs-/flerramskonfigurator skjuts till Fas 2.
5. **P2 SEO-hygien:** Uttrycklig `noindex` på `/create` (även utan query-parametrar). De 5 SEO-landningssidorna (`/styles/*`, `/custom-dog-portrait`, `/custom-cat-portrait`) får unika hund- resp. kattfotoguider, stilspecifika FAQ:er och internlänkning mellan djurslag och stilar. Inget antagande om omedelbar indexering eller $0 CPA.

### Verifieringsflaggor från Claude (öppna före launch)
- GDPR gäller svenskt AB även för US-kunder — `privacy.md` är GDPR-först; juristgranskning krävs före launch (även `terms.md`).
- "Never used for AI training" kräver betald Google Gemini API-nivå (raden visas bara om det stämmer).
- Tryckfilsupplösning 12×16": `3600×4800 px` vs `3675×4875 px` (1/8" utfall) — fastställs mot Artelos krav vid provtrycksbeställning.
- MVP: 1 husdjur per porträtt — bekräftas.
- 3 policydefaults bekräftas: avbeställningsfönster, ersättning vid försvunnet paket, ingen återbetalning på levererade digitala filer.
- Antagna FTC-formuleringar: "archival matte paper" (inte "museum-grade") och "oil-painting style" (inte "oil painting").

---

## 1. Målgruppsval & Positionering (Husdjur vs Människor vs B2B Mäklare)

Att sälja "allt till alla" från dag 1 är det snabbaste sättet att bränna en testbudget på 8 000 kr. Meta-pixeln tappar optimeringssignal, landningssidan blir otydlig och kundtjänsten drunknar i reklamationer. Nedan är den ärliga jämförelsen mellan de tre möjliga spåren.

### Jämförelse: Husdjur vs Människor/Män/Par vs B2B Mäklare

| Dimension | Fas 1: Husdjur (Hund & Katt) | Fas 2A: Människor (Pappa/Män/Par) | Fas 2B: B2B Amerikanska Mäklare (Husporträtt) |
|---|---|---|---|
| **Känslomässig köpimpuls** | Extremt hög. Partner köper åt hund-/kattägare ("She loves the dog more than me"). | Hög vid Fars dag / bröllop, men känsligare för smak och personlig fåfänga. | Hög för mäklare som ger inflyttningspresent, men långsammare säljcykel (outreach). |
| **Likeness-risk / Uncanny Valley** | **Låg–medel.** Hjärnan förlåter små konstnärliga penseldrag på päls och öron så länge färg, teckning och uttryck stämmer. | **Mycket hög.** Människohjärnan upptäcker 1 mm fel i ögon, tänder eller käklinje direkt → hög drop-off och missnöje. | **Låg.** Arkitektur/hus har tydliga linjer och noll ansiktsigenkännings-stress. |
| **Reklamations- & returrisk** | **Låg** (inräknat 5 % reserv). Kunden godkänner sin live-preview före betalning. | **Hög** (ofta 2–3× högre support och "kan ni fixa näsan?"-mejl). | **Låg**, men kräver ofta 15–20 min manuell handpåläggning per order. |
| **Pris, AOV & Marginal** | $99 standard · $114 (+digital) · $149 (2-pack). Mål-AOV **$107,75**, snittbidrag **$59,47**. | Liknande ($99–$149), men högre AI-omgenereringskostnad och supporttid. | **$129** inramad 12×16". Artelo $32,54 → bidrag **$80,48** före tid / **$70,48** efter 20 min arbete. |
| **Konkurrens i USA** | Hård, men många kör billig "cartoon/royal"-estetik (Crown & Paw) eller långsam manuell korrektur (3–5 dagar). | Extremt hård och prispressad på Etsy; svårt att differentiera med enbart AI. | Mindre digitaliserad. Konkurrenter (t.ex. Designed By Hartman) tar $149–$199 + frakt. |
| **Alla hjärtans dag-fit (14 feb)** | **10/10.** Perfekt gåva med humor + värme ("Their favorite face, framed for Valentine's"). | **6/10.** Parporträtt riskerar att kännas "AI-genererade" eller cheesy som romantisk gåva. | **2/10.** Säsongsoberoende; bäst att testa efter Alla hjärtans dag (vår/sommar). |

### Tydlig Dom & Fasad Roadmap

1. **Fas 1 (15 jan – 14 feb 2027): 100 % Husdjur (Hund & Katt) — USA som enda marknad.**
   - **Primär köpare:** Partner (man eller kvinna, 25–48 år, USA) som letar efter en personlig, minnesvärd Alla hjärtans dag-present till sin sambo/fru/man som älskar sin hund eller katt.
   - **Sekundär köpare:** Hund-/kattägare som köper till sig själv eller som minnestavla (Pet Memorial — stor året-runt-efterfrågan i USA).
   - **Varför INTE människor dag 1:** Mänskliga ansikten i AI-porträtt triggar uncanny valley, dubblar AI-genereringskostnaden per betalande kund, ökar reklamationerna och splittrar Meta-kontots konverteringsdata mellan två helt olika målgrupper.
2. **Fas 2A (Maj–Juni 2027): Människor — Fars dag (`Dad My King`) & Par.**
   - Lanseras **först efter** att husdjursflödet visat bevisad, lönsam CPA. Byggs som egen kollektion (`/custom-dad-portrait`) på samma motor utan att smutsa ner husdjurs-hemsidan.
3. **Fas 2B (Efter 14 feb / Vår 2027): B2B Amerikanska Mäklare (Closing Gifts — House Portraits).**
   - Separat landningssida (`/realtors`) och outbound-pilot: 100 kvalificerade mäklare → mål 10 positiva svar → 5 betalande mäklare ($250 total säljbudget inkl. tid, CAC $50). Affären drivs av återköp (vid 5 order per mäklare = $302 ackumulerat bidrag efter CAC; vid 10 order = $655).

---

## 2. Stilar, Produkter & Katalogarkitektur (Husdjur + Människor-roadmap)

Enligt Hick's Law sjunker mobilkonverteringen för varje val som läggs till innan kunden ser sitt eget resultat. Därför lanserar vi med **exakt 3 kurerade husdjursstilar**, **1 storlek** och **2 ramfärger**.

### De 3 lanseringsstilarna för husdjur (Fas 1)

| Stil-ID & Namn | Visuell känsla & Komposition | Ljus & Färgpalett | Målgrupp & Hemmiljö | Förval via UTM/Annons |
|---|---|---|---|---|
| `gallery` — **The Gallery** | Tidlöst, handmålat oljeporträtt i klassisk museikänsla. Synlig subtil penselstruktur, djupt fokus på ögon och päls, mjukt mörktonad bakgrund som lyfter fram djuret. | Varmt sidoljus (Chiaroscuro-inspirerat), djup umbra/charcoal/mörk oliv i bakgrunden, naturliga pälsfärger. | Alla hund- & kattägare som vill ha "riktig konst" snarare än en skämtpresent. Passar 80 % av amerikanska hem. | `?style=gallery` (Standardval om inget anges) |
| `scandinavian` — **The Scandinavian** | Modern, avskalad galleriillustration / mjuk gouache-akvarell med generös negativ yta (luft runt motivet). Rent, varmt, arkitektoniskt och ljust. | Mjukt nordiskt dagsljus, varm benvit/linne-bakgrund (`#F5F1EA`), dämpade jordtoner och rena linjer. | Designintresserade köpare, ljusa/moderna hem, kvinnliga köpare 25–42 år, West & Willow-segmentet. | `?style=scandinavian` |
| `royal` — **The Royal** | Klassiskt kungligt renässansporträtt — hunden/katten i adlig/kunglig dräkt men med **hög konstnärlig verkshöjd** (inte billigt klippt-och-klistrat-foto). | Dramatiskt galleriljus, djup burgundy, mörk marinblå, antikguld och varm sammetston. | Humor + värme i samma gåva. Starkast scroll-stopper i Meta-flödet och idealisk för "She loves the dog more than me"-annonser. | `?style=royal` |

### Produktspecifikation, Ramar & Prissättning (Låst v2.1)

- **Format (låst till 1 storlek i Fas 1):** `12×16"` (ca 30×40 cm) inramad väggkonst, färdig att hänga upp direkt ur kartongen.
- **Ramar (exakt 2 val):**
  1. **Black** (*förvald / default*) — täcker största efterfrågan i USA, maximal kontrast mot alla 3 stilarna.
  2. **Natural Oak** (*andraval*) — varm skandinavisk träkänsla, särskilt stark på *The Scandinavian* och *The Gallery*.
  - **OBS! Obligatorisk FTC-kontroll före live:** Verifiera Artelos exakta materialspecifikation för 12×16" Black och Natural Oak innan frasen *"solid wood frame"* publiceras (Claudes `site-copy.json` använder den frasen idag). Om ramen är fanerad MDF eller träkomposit MÅSTE texten ändras till *"wood frame"* eller *"engineered wood frame"* enligt amerikansk FTC-praxis.
- **Prisstege (USD, Stripe USD-konto):**
  - **Standard (`12×16"` inramad, fri US-frakt):** **$99** (Artelo-kostnad **$32,54** inkl. frakt).
  - **Order Bump i kassan:** **+$15** högupplöst digital fil (utskriftsklar + mobilbakgrund) → totalt **$114**.
  - **Tvåpack (2× `12×16"` inramad, samma motiv, samma ram, samma US-adress; $164 med digital fil):** **$149** (**Save $49** jämfört med 2×$99 = $198; andra tavlan kostar $50 extra; Artelo 2-pack-kostnad **$49,54**).
  - **Digital-only ($29):** **Helt dold ur huvudflödet före fysisk leverans-cutoff (2–3 feb).** Visas endast som räddningsplanka via exit-intent när kunden är på väg att lämna, eller som huvudspår **4–14 feb** kombinerat med **Digital-to-Physical Upgrade ($29 direkt Gift Reveal + $85 för fysisk inramad tavla levererad efter Alla hjärtans dag = $114 totalt)**.

### Katalogarkitektur för Fas 2 (Människor & B2B utan att skada Husdjurs-CRO)

För att skala utan att bygga om sajten bygger vi katalogen kring en konfigurerbar `collection`-struktur i Next.js (`/content/collections/`):
- `/styles/the-gallery`, `/styles/the-scandinavian`, `/styles/the-royal` → Husdjur (Fas 1).
- `/collections/humans` (lanseras maj/juni 2027, dold ur huvudmenyn i Fas 1): *Dad My King* (Fars dag), *The Couple Gallery* (bröllop/årsdag), *Nordic Minimal Portrait*.
- `/collections/real-estate` (lanseras mars 2027, separat outreach-URL): *Architectural Watercolor* & *Classic Ink & Wash* ($129 inramad 12×16").

Varje kollektion har egna prompt-mallar, egna exempelbilder och egen Meta-kampanj — men delar samma kassa, Stripe-integration, Artelo-API och spårningsmotor.

---

## 3. Plattformsval (Webflow vs Next.js vs Shopify) & Komplett Verktygsstack

### Direkt jämförelse: Webflow vs Next.js (Vercel) vs Shopify

| Kriterium | **Next.js på Vercel (REKOMMENDERAT)** | **Webflow** | **Shopify** |
|---|---|---|---|
| **Interaktiv AI-preview & HEIC-uppladdning** | **Inbyggt 100 %.** Egen React-klient + API Routes/Server Actions, live ramväxlare, vattenstämpel, rate-limit (max 2 previews) och Stripe-webhooks i samma kodbas. | **Klarar det INTE.** Webflow är en statisk/CMS-sidbyggare. Du måste ändå bygga hela AI-flödet i en separat Next.js-app och länka/iframe:a → två sajter, sämre laddtid och bruten spårning. | **Kräver dyr custom app** eller extern app-server + tung Liquid-kod som segar ner mobilen. |
| **Laddtid & Core Web Vitals (Mobil 4G)** | **Bäst i klassen (LCP < 1,5 s).** SSG/ISR på alla landningssidor + `next/image` (AVIF/WebP). | Bra på statiska sidor, men blir långsam så fort externa scripts/iframes för AI-app läggs till. | Medel–långsam (tunga tema-scripts + tredjepartsappar). |
| **SEO, Google Ranking & GEO** | **100 % teknisk kontroll.** SSR/SSG, automatisk `sitemap.xml`, dynamisk JSON-LD (`Product`, `FAQPage`, `Organization`), rena URL:er utan skräp. | Bra teknisk SEO för redaktionella sidor, men splittrad domän/subdomän om appen bor på `app.posterlab.com`. | Begränsad URL-struktur (`/products/`, `/pages/`) och svårare att finjustera JSON-LD/Core Web Vitals. |
| **Kassa & Enhetsekonomi** | **Stripe Checkout / Elements** (Apple Pay, Google Pay, Link, USD-konto, enkel order bump + 2-pack). 0 kr/mån plattformsavgift. | Webflow Ecommerce är svagt för custom print-on-demand och kostar $29–$74+/mån. | $39/mån + appar ($50–$150/mån) + extra transaktionsavgifter om man inte använder Shopify Payments. |
| **Arbetsflöde med AI-teamet (DeepSeek + Claude)** | **Extremt snabbt.** Hela sajten är kod & JSON i GitHub (`VikingKadar/posterlab`). DeepSeek bygger, Claude granskar PR, Vercel deployar preview-länk automatiskt. | **Långsamt.** DeepSeek kan inte redigera Webflow Designer direkt via Git/PR; allt blir manuellt klickande. | Medel (CLI finns, men sämre än ren Next.js + TypeScript). |

### Tydligt svar på Webflow-frågan
**Kör 100 % Next.js på Vercel — skippa Webflow helt.**  
Det enda hypotetiska skälet att någonsin använda Webflow vore om ni hade en icke-teknisk redaktion som dagligen publicerade bloggartiklar utan kod. Med DeepSeek Harness + Claude + JSON/MDX i GitHub skapar ni nya SEO-sidor och landningssidor snabbare, billigare och med bättre Google-prestanda direkt i Next.js.

### Komplett Verktygsstack & Månadskostnad före första order

| Lager | Verktyg | Syfte & Roll | Est. fast kostnad före lansering |
|---|---|---|---|
| **Ramverk & Hosting** | **Next.js (App Router) + Vercel Hobby/Pro** | Landningssidor (SSG), 4-stegs AI-funnel, API-routes, automatiska PR-previews. | $0 (Hobby) / $20/mån (Pro vid live-trafik) |
| **Databas & Rate-limit** | **Upstash Redis + Supabase (eller Neon Postgres)** | Hårt tak på max 2 gratis previews per besökare/IP/fingerprint, orderstatus, jobbkön, temporär lagring (auto-delete 24–72h). | $0/mån (Free tier täcker lanseringsfasen) |
| **Bot- & Kostnadsskydd** | **Cloudflare Turnstile** | Osynlig bot-kontroll före AI-generering så bottar inte bränner AI-krediter. | $0/mån |
| **AI-Bildgenerering & Upscaling** | **Vald bildmodell-API (verifiera exakt styckpris) + Topaz Labs API (eller motsvarande 300 DPI upscaler)** | Genererar förhandsvisning (vattenstämplad/lågupplöst) och skalar upp först **efter betalning** till 300 DPI tryckfil för 12×16" (3600×4800 px). | Rörlig kostnad (budgetreserv **$4/order** inkl. gratis previews) |
| **Betalning** | **Stripe (USD-konto)** | Kort, Apple Pay, Google Pay, Link, order bump, 2-pack, webhooks (`checkout.session.completed`). | $0/mån (~2,9 % + $0,30 + FX/utbetalning) |
| **Tryck & US-leverans** | **Artelo (Print-on-Demand API)** | Tryck + inramning i USA, 12×16" Black & Natural Oak, tracking-webhooks. | $0/mån (**$32,54** per 1-pack / **$49,54** per 2-pack) |
| **Transaktionsmejl & PDF** | **Resend + React-PDF / Playwright PDF** | Orderbekräftelse, Gift Reveal PDF (direkt nedladdning + mejl), leveransspårning, 4-mejlsflöde. | $0/mån (upp till 3 000 mejl/mån) |
| **Spårning & Analys** | **Google Tag Manager (Web) + Meta Pixel & Server CAPI + PostHog + GA4** | Full 8-event-funnel, 100 % orderattribuering med `event_id`-dedup, sessionsinspelning/heatmaps i PostHog. | $0/mån (Free tiers räcker långt över 100k events/mån) |
| **Annonser & Kreativ** | **Meta Ads Manager + Higgsfield + Canva** | Produktion av 5 annonskoncept × 3 hooks (15 varianter) + 15-sek videoannonser. | Annonsbudget: 8 000 kr testvecka 1 |
| **Kod, Samarbete & Minne** | **GitHub (`VikingKadar/posterlab`) + Hindsight MCP (`viking`)** | Versionshantering, PR-granskning och delat minne mellan Grok Bot, DeepSeek, Claude och ChatGPT. | $0/mån |

**Total fast verktygskostnad före live-trafik:** **$0–$20/mån** (ca 0–220 kr/mån). Noll pengar kastas bort på dyra SaaS-plattformar innan affären är bevisad.

---

## 4. Sajtarkitektur, Sitemap & Detaljerad Wireframe (Home Page + Alla Andra Sidor)

### Komplett Sitemap (13 URL:er — 100 % fokuserad, noll dödvikt)

| URL | Typ | Syfte | Indexeras i Google? |
|---|---|---|---|
| `/` | Home Page | Huvudlandningssida, varumärkesförtroende, snabb väg in i `/create`. | **JA** |
| `/create` | Interaktiv 4-stegs App | Stil → Uppladdning → Live Preview & Ram → Kassa (Stripe). | **Nej** (uttrycklig `noindex` även utan parametrar) |
| `/styles/the-gallery` | Stil- & Annonslandningssida | Dedikerad sida för *The Gallery* (olja) + förvald stil till `/create?style=gallery`. | **JA** |
| `/styles/the-scandinavian` | Stil- & Annonslandningssida | Dedikerad sida för *The Scandinavian* + förvald stil till `/create?style=scandinavian`. | **JA** |
| `/styles/the-royal` | Stil- & Annonslandningssida | Dedikerad sida för *The Royal* + förvald stil till `/create?style=royal`. | **JA** |
| `/custom-dog-portrait` | SEO-landningssida | Riktad mot amerikanska sökningar på *"custom dog portrait framed"*. | **JA** |
| `/custom-cat-portrait` | SEO-landningssida | Riktad mot amerikanska sökningar på *"custom cat portrait framed"*. | **JA** |
| `/checkout/success` | Tack- & Gift Reveal-sida | Orderbekräftelse, direkt knapp till **Gift Reveal PDF**, spårningsinfo. | **Nej** (`noindex`) |
| `/track` | Order-spårning | Kunden anger ordernummer + mejl och ser live-status från Artelo. | **Nej** (`noindex`) |
| `/about` | Om oss (E-E-A-T) | Svensk designstudio + amerikanskt galleritryck & inramning (Artelo US). | **JA** |
| `/shipping-returns` | Frakt, Cutoff & Garanti | Tydliga USA-leveranstider, 14 dagars skadeersättning, ingen retur på kundanpassad konst om ej skadad/feltryckt. | **JA** |
| `/privacy` | Integritetspolicy | Hur kundens foto hanteras + **auto-radering inom 24–72h**, cookies, US privacy. | **JA** |
| `/terms` | Köpvillkor | Villkor, äganderätt till bild, AB-uppgifter, reklamationsgång. | **JA** |

---

### Home Page (`/`) — Sektion-för-sektion Wireframe (Mobil 390px först + Desktop)

#### 0. Announcement Bar (Valfri smal list, 32px, mörk `#1C1C1C` med vit text)
- Text: *"Valentine's Day Delivery: Order by {{ORDER_BY_DATE}} · Free US Shipping · Framed 12×16" for $99"*
- Visas endast med verifierat, riktigt datum från Artelo.

#### 1. Header / Navbar (Höjd: 56px mobil / 64px desktop, sticky, bakgrund `#FAF9F6`, 1px nederkant `#E8E4DC`)
- **Vänster:** `POSTERLAB` wordmark-logga (klickbar till `/`).
- **Mitten (endast desktop):** 3 diskreta textlänkar: *Styles* · *How It Works* · *FAQ*. (Ingen hamburger-röra eller 10 länkar på mobil!)
- **Höger:** 1 kompakt högkontrast-knapp: **"Preview Free"** (`#1C1C1C` med vit text, länkar till `/create`).

#### 2. Hero — Above the Fold (Måste rymmas i 1 mobilsvep på 390×844px)
- **Eyebrow:** *"Valentine's Day Gift · Printed & Framed in the USA"*
- **H1 (Editorial Serif, 32–36px mobil / 52px desktop):** *"Their favorite face, framed for Valentine's."*
- **Subhead (16px, max 2 rader):** *"Upload one photo of their dog or cat. See your framed portrait in 20 seconds — free before you pay."*
- **Prisankare synligt direkt ovanför vecket:** *"Framed 12×16" · **$99** · Free US shipping"* (eliminerar prischock i steg 4).
- **Primär CTA (full bredd på mobil, 52px hög, tumvänlig):** **"Preview Your Pet Free →"**
- **Hero-bild:** 1 knivskarpt fysiskt foto av en inramad `12×16"` Black-ram i varmt hemmaljus med en diskret rund infälld "Original photo"-miniatyr i nedre vänstra hörnet (omedelbar Före → Efter-förståelse på 0,5 sekunder).
- **3 Trust-punkter direkt under CTA (kompakt rad):** *Free instant preview* · *Framed in the USA* · *Includes Gift Reveal PDF*.

#### 3. Sektion 2 — Före → Efter-galleri (3 riktiga exempel)
- **Rubrik:** *"From phone snapshot to gallery wall."*
- **Layout:** Horisontell svepbar karusell på mobil / 3 kolumner på desktop.
- **Innehåll:** 3 kort — (1) Golden Retriever i *The Gallery* (Black frame), (2) Katt i *The Scandinavian* (Natural Oak), (3) Hund i *The Royal* (Black frame). Varje kort visar litet mobilfoto → färdig inramad tavla i rumsmiljö.

#### 4. Sektion 3 — Så funkar det (3 steg)
- **Rubrik:** *"Three steps. Twenty seconds to preview."*
- **Steg 01:** *Pick a style & upload a photo* (iPhone HEIC stöds direkt, inga konton behövs).
- **Steg 02:** *See it framed before you pay* (växla mellan Black & Natural Oak, 2 gratis previews ingår).
- **Steg 03:** *Printed, framed & shipped in the USA* (anländer färdig att hänga + direkt Gift Reveal PDF i mejlen).

#### 5. Sektion 4 — De 3 Stilarna (Direkt ingång till `/create`)
- **Rubrik:** *"Three gallery-grade styles. One unmistakable face."*
- **Layout:** 3 stora, luftiga stilkort (*The Gallery*, *The Scandinavian*, *The Royal*). Varje kort innehåller: stilbild i ram, 1 mening om känslan, och knapp **"Preview in [Style Name] →"** som öppnar `/create?style=gallery|scandinavian|royal` med stilen förvald.

#### 6. Sektion 5 — Riktig Tryck- & Ramkvalitet (Bevis utan fejkrecensioner)
- **Rubrik:** *"Made to look like art, not a novelty print."*
- **Layout:** 2-kolumns grid (staplad på mobil) med närbilder från våra **riktiga Artelo-provtryck**:
  - Närbild 1: Ramhörn i **Black** vs **Natural Oak** (synlig ytfinish och skarp fog).
  - Närbild 2: Pappersstruktur & detaljskärpa (museum-grade matt konstpapper, akrylglas/plexi som tål frakt, färdig upphängning på baksidan).
  - 4 faktapunkter: *12×16" museum-grade matte paper* · *Black or Natural Oak frame* · *Printed & framed in the USA* · *Arrives ready to hang*.

#### 7. Sektion 6 — Presentgaranti, Gift Reveal PDF & Integritet
- **Rubrik:** *"Gifting made stress-free."*
- **3 block:**
  1. **Instant Gift Reveal PDF:** Beställer du nära Alla hjärtans dag får du direkt en snygg utskrivbar/delbar PDF-gåvokort med en förhandsvisning av tavlan.
  2. **14-Day Damage & Print Guarantee:** Kommer tavlan fram skadad eller med tryckfel skickar vi en ny helt gratis — skicka bara ett foto inom 14 dagar.
  3. **Your Photo Stays Private:** Uppladdade foton används bara för ditt porträtt och raderas automatiskt inom 24–72 timmar (används aldrig för AI-träning).

#### 8. Sektion 7 — GEO-Optimerad FAQ (8 frågor från `content/faq-schema.json`)
- Accordion-lista med korta, rakt-på-sak-svar (40–60 ord) för både mänskliga köpare och AI-sökmotorer (ChatGPT/Perplexity/Google AI Overviews). Avslutas med en ren botten-CTA: **"See your pet framed in 20 seconds — $99, free preview →"**.

#### 9. Footer
- **Vänster:** `POSTERLAB` wordmark + kort rad: *"Designed in Sweden · Printed & Framed in the USA."* + AB-namn + supportmejl.
- **Höger:** Länkar i 2 prydliga kolumner: *Styles* (The Gallery, The Scandinavian, The Royal, Dog Portraits, Cat Portraits) och *Help & Legal* (Track Order, About Us, Shipping & Returns, Privacy Policy, Terms of Service).

---

### Wireframe för Övriga Sidor

1. **`/create` (4-stegs mobil-först-funnel — hjärtat i hela affären):**
   - **Topplist (kompakt, 48px):** `POSTERLAB`-logga (vänster) + diskret stegindikator `1 · 2 · 3 · 4` (höger). Ingen distraherande meny!
   - **Steg 1 — Stilval** *(hoppas över automatiskt med ett "Change style"-val högst upp om kunden kom via `?style=...`)*. 3 kort med visuell förhandsvisning.
   - **Steg 2 — Foto-uppladdning:** Stor tumvänlig dropzone ("Choose photo from camera roll"), fullt iPhone **HEIC-stöd** i bakgrunden, tydlig miniguide med 2 bockar + 1 kryss (*Good light, face visible, no heavy shadows*), integritetsrad (*"Auto-deleted in 24–72h"*), och synligt prisankare (*"Free preview · Framed 12×16" is $99 if you love it"*).
   - **Steg 3 — Laddningsskärm (10–20 sek) → Live Preview & Ramväxlare:**
     - Under laddning: Mjuk progress-indikator + roterande kvalitetsfakta (*"Painting fine fur details..."*, *"Matching lighting & expression..."*, *"Framing in 12×16" gallery matte..."*).
     - När bilden är klar: Stor, skarp **vattenstämplad preview i inramad väggvy** (default: **Black**). Direkt under bilden i tumzonen: två runda färgknappar (**Black** / **Natural Oak**) som byter ram på 0 ms utan omladdning.
     - Diskret länk: *"Try another photo (1 free preview left)"* — max 2 previews per besökare.
     - Fast botten-CTA i tumzonen: **"Order Framed 12×16" — $99"** (med *Free US Shipping*).
   - **Steg 4 — Kassa & Order Bumps (Före/i Stripe Checkout):**
     - **Val 1 (förvalt):** Single Framed 12×16" — **$99**.
     - **Val 2 (tydlig uppgradering):** **2-Pack Framed 12×16" — $149** (*Save $49 · Great for keeping one or gifting a second*).
     - **Checkbox Order Bump:** `[ ] Add High-Res Digital File (+$15 → $114)` (*Instant download for phone lock screen & sharing*).
     - **Express Checkout högst upp:** Apple Pay / Google Pay / Stripe Link + standard kortbetalning.
     - *OBS:* **$29 digital-only visas INTE här** före cutoff (endast vid exit-intent eller 4–14 feb).
2. **`/styles/[slug]` & `/custom-dog-portrait` / `/custom-cat-portrait`:**
   - Identisk högkonverterande struktur som Home Page men med skräddarsydd H1, 3 exempelbilder i exakt den stilen/djurslaget, och CTA som går rakt in i `/create?style=...`.
3. **`/checkout/success`:**
   - Bekräftelsenummer + miniatyr av kundens färdiga porträtt + stor primär knapp **"Download Your Gift Reveal PDF"** + förväntad tidslinje (*Printed in 2–3 business days → Shipped with tracking → Arrives in {{DELIVERY_WINDOW}}*).
4. **`/track`:** Enkelt formulär (Order ID + E-post) → visar live-status (*Order received → Upscaling to 300 DPI → Printing & Framing at US Studio → Shipped + Tracking Link*).
5. **`/about`, `/shipping-returns`, `/privacy`, `/terms`:** Rena, lättlästa textsidor med tydlig amerikansk konsumentton, svensk designstudio-identitet och noll överdrivna löften (FTC-säkrade).

---

## 5. Visuell Identitet, Exakt Loggaplacering & Komplett Bildlista

### Visuell Identitet (Galleri, inte leksaksbutik)

- **Färgpalett:**
  - Bakgrund (Canvas / Paper): **`#FAF9F6`** (varm galleri-offwhite)
  - Sekundär yta (Kort / Ramsektion): **`#F2EFE9`**
  - Primär text & CTA-knapp: **`#1C1C1C`** (djup charcoal/svart — högsta läsbarhet och premiumkänsla)
  - Sekundär brödtext: **`#5A5651`**
  - Linjer & avdelare: **`#E6E1D8`**
  - Subtil varumärkesaccent (eyebrow, badge, rabattmarkering): **`#6B2D38`** (djup galleriburgundy — passar både konstgalleri och Alla hjärtans dag utan att bli skrikigt rosa).
- **Typografi:**
  - **Rubriker (H1–H3):** Editorial Serif (t.ex. *Instrument Serif*, *Cormorant Garamond* eller *Playfair Display*, laddad via `next/font/google` för 0 layout shift).
  - **UI, brödtext, priser & knappar:** Ren geometrisk/neo-grotesque sans-serif (*Inter* eller *DM Sans*, `tabular-nums` på alla priser).

### Loggan & Exakt Placering (6 fasta platser)

- **Utformning:** Ren, tidlös typografisk wordmark — **`POSTERLAB`** i stram serif eller sofistikerad grotesque med +0,12em letter-spacing, svart (`#1C1C1C`) på `#FAF9F6`. Ingen gullig tass-ikon eller hjärta i loggan (så varumärket tål både husdjur, människor och B2B mäklare i Fas 2!).
- **Monogram (Favicon/Avatar):** Ett rent **`P`** i samma serif-typsnitt, `#FAF9F6` på `#1C1C1C`-kvadrat.
- **Exakta placeringar:**
  1. **Navbar (Desktop):** Vänsterjusterad, 20–22px höjd, minsta frizon 16px runt om.
  2. **Navbar (Mobil 390px):** Vänsterjusterad, 18px höjd, bredvid en enda kompakt "Preview Free"-knapp till höger (aldrig centrerad ovanför en meny som äter höjd ovanför vecket).
  3. **Favicon & Social Avatar:** `32×32px` favicon + `180×180px` Apple Touch Icon + `1080×1080px` Instagram/Meta-profilbild (P-monogram).
  4. **Footer:** Vänsterställd ovanför *"Designed in Sweden · Printed & Framed in the USA"*.
  5. **Gift Reveal PDF & Transaktionsmejl:** Diskret centrerad högst upp i mejlhuvudet och smått längst ner på Gift Reveal-kortet (aldrig över själva porträttet).
  6. **Meta-annonser (Video & Bild):** Endast diskret i nedre hörnet eller på slutkortet (sekund 12–15) — **aldrig** som stor banner i sekund 0–2 (då ser annonsen ut som reklam och folk scrollar förbi).

### Komplett Bildlista före lansering (20 bilder — 0 fake AI-UGC!)

Alla produktfoton på själva tavlan i hemmet ska komma från **riktiga Artelo-provtryck** (beställs direkt innan lansering). Inga AI-genererade "glada kunder som håller en tavla" (bryter förtroende och FTC-regler).

| # | Bild / Filnamn | Antal | Hur den produceras | Var den används |
|---|---|---|---|---|
| 1 | **Hero Före → Efter (Inramad 12×16" Black i hemmiljö + litet mobilfoto)** | 1 | Riktigt foto på fysiskt Artelo-provtryck på vägg/hylla i dagsljus + originalfoto i liten infälld ruta. | Home Page Hero (4:5 mobil, 16:10 desktop) |
| 2 | **Före → Efter Stil-exempel (Hundar: 3 stilar × före & efter)** | 6 (3 par) | Riktiga hundfoton körda genom våra 3 skarpa produktionspromptar (*Gallery*, *Scandinavian*, *Royal*), presenterade i Black/Oak-ram. | Home Page galleri, `/styles/*`, `/custom-dog-portrait` |
| 3 | **Före → Efter Stil-exempel (Katter: 3 stilar × före & efter)** | 6 (3 par) | Riktiga kattfoton körda genom samma 3 produktionspromptar. | Home Page galleri, `/styles/*`, `/custom-cat-portrait` |
| 4 | **Närbild Ramhörn: Black vs Natural Oak** | 2 | Makrofoto med iPhone 15 Pro i mjukt fönsterljus på de 2 fysiska Artelo-provtrycken. | Home Page Kvalitetssektion & `/create` |
| 5 | **Närbild Pappersstruktur & Tryckdetalj** | 1 | Snedställt närbildsfoto på det matta galleripappret som visar penseldetalj och noll glans. | Home Page Kvalitetssektion & `/about` |
| 6 | **Unboxing / Leveransförpackning + Baksida med upphängning** | 1 | Foto på hur Artelo-tavlan anländer skyddad + redo att hängas direkt. | `/shipping-returns` & Kvalitetssektion |
| 7 | **Gift Reveal PDF Mockup** | 1 | Riktig skärmdump/foto på utskriven Gift Reveal PDF vikt i kuvert. | Home Page Presentgaranti & `/checkout/success` |
| 8 | **Foto-guide i uppladdaren ("Good vs Bad Photo")** | 2 | Enkla, tydliga exempel: 1 bra bild (dagsljus, ansikte framifrån) vs 1 dålig (suddig, mörk, klippta öron). | `/create` Steg 2 (minskar misslyckade AI-previews drastiskt!) |

**Totalt:** **20 konkreta bilder** (varav 5 fysiska foton tas med din iPhone 15 Pro så fort de 2 Artelo-provtrycken landat).

---

## 6. CRO-Plan (Conversion Rate Optimization — Berghs-nivå)

### Ekonomiska Målsiffror & Huvud-KPI:er (Låsta v2.1)

| KPI | Låst Mål | Kommentar & Matematik |
|---|---|---|
| **Huvud-KPI #1: Bidrag per klick** | **≥ $0,75 – $1,00+ efter annonser** | Viktigare än enbart CVR eller enbart AOV — mäter faktisk vinst per betald besökare. |
| **Internt CVR-mål (Besök → Köp)** | **≥ 4,0 %** (vid $1,20 CPC) | Vid 90 % klick→besök kostar ett faktiskt besök $1,33. Break-even är 2,24 % (vid $59,47 bidrag). 3,81 % ger $35 CPA; 4,44 % ger $30 CPA. |
| **Mål-CPA** | **$30 – $35** (Hårt tak: $45) | Varje **$1 lägre CPA = ca 1 000 kr** extra vinst per 100 order. Annonskreativt + preview-konvertering slår små kassa-tweaks med hästlängder. |
| **Mål-AOV & Produktmix** | **$107,75** (25 % bump + 10 % 2-pack) | Ger **$59,47** i snittbidrag. Kräver minst 9,7 % digital bump ELLER 4,7 % 2-pack för att komma under 2,2 % break-even CVR per klick. |
| **AI-Preview-kostnad** | **≤ $3,00/betald order** (del av $4 reserv) | Mät 3 tal separat: (1) kostnad/färdig preview, (2) köpandel på preview #2, (3) total AI-kostnad / betalda order. |

### 5-Stegs Funnel-Benchmarks (För daglig övervakning i PostHog)

| Funnelsteg | Event | Målkonvertering (relativt `landing_view`) | Om vi ligger under målet → Första åtgärd |
|---|---|---|---|
| **1. Besök** | `landing_view` | 100 % | Om klick→besök < 85 %: kolla laddtid (LCP) & mobilprestanda. |
| **2. Foto uppladdat** | `photo_uploaded` | **≥ 25 %** | Förtydliga Hero Före→Efter, gör "Preview Free" större i tumzonen, säkerställ HEIC-konvertering utan fel. |
| **3. Preview skapad** | `preview_generated` | **≥ 20 %** (≥ 80 % av uppladdningar) | Korta väntetiden, förbättra laddskärmens mikrokopy, kolla API-fel/Turnstile. |
| **4. Kassa startad** | `checkout_started` | **≥ 6 %** (≥ 30 % av previews) | Kontrollera bildkvalitet/likhet på stilarna, gör ramväxlaren snabbare, lyft fram leveransgaranti + Gift Reveal PDF. |
| **5. Köp klart** | `order_completed` | **≥ 4 %** (≥ 65 % av kassastarter) | Aktivera Stripe Express (Apple Pay/Google Pay), kolla dolda frakt-/skattöverraskningar, korta kassasteget. |

### 8 Låsta CRO-Regler i Bygget
1. **$99 synligt före uppladdning** — noll prischock efter 20 sekunders väntan (filtrerar bort gratisletare som annars bränner AI-budget).
2. **Förvald stil från annonsen** — klickar kunden på en *The Royal*-annons ska `/create?style=royal` hoppa rakt till uppladdningen (1 steg kortare).
3. **Max 2 gratis previews per besökare** — skapar beslutsfokus och håller AI-budgeten inom $4-reserven.
4. **Laddskärm som bygger värde (10–20 sek)** — aldrig en tom spinner; visa stegvis vad som händer + kvalitetsfakta.
5. **Instant ramväxlare (0 ms)** — att klicka mellan *Black* och *Natural Oak* skapar ägarskapskänsla ("IKEA-effekten").
6. **Prioriteringsordning på optimering (efter störst dollar-effekt):** (1) Annonskreativt & CPA → (2) Preview → Köp-konvertering → (3) Tvåpack ($149 · Save $49) → (4) Digital bump (+$15).
7. **Inga meningslösa mikro-A/B-tester på 30 order** — ett 3 %→4 % A/B-test kräver ~5 300 besökare per variant för statistisk signifikans. I testfasen gör vi bara stora, tydliga förbättringar baserade på funnel-flaskhalsar och PostHog-sessionsinspelningar.
8. **Likviditets- & 22 jan-disciplin:** Hårt beslut efter 8 000 kr i spend (26 köp återbetalar hela initiala 15 000 kr). **Kontrollera Stripes faktiska utbetalningscykel före skalning**, eftersom 25–40 order vecka 1 kräver 8 560–13 696 kr i Artelo-utlägg (bufferten är 10 000 kr).

---

## 7. SEO, Google Ranking & GEO (AI-Sök) Plan

### Realistisk Tidplan (Ingen önskedröm)
- **Jan–Feb 2027 (Alla hjärtans dag):** **Meta Ads bär 95 %+ av trafiken.** En ny domän rankar inte topp 3 på amerikanska köpord på 3 veckor.
- **Mars–Juni 2027 (Mors dag, Fars dag, Memorial):** Genom att bygga teknisk SEO + GEO 100 % rätt från dag 1 kan de publika sidorna börja indexeras och bygga auktoritet inför Q2–Q4 2027 (indexering och ranking är aldrig garanterade eller omedelbara, och SEO kostar tid/innehåll — inte $0 CPA).

### Nyckelordskarta & URL-Mappning (USA — Hög köpintention)

| Målsida | Primärt nyckelord (US) | Sekundära långsvans-ord | Sökintention |
|---|---|---|---|
| `/` | `custom framed pet portrait` | `framed pet portrait gift`, `personalized pet wall art` | Kommersiell / Köp |
| `/custom-dog-portrait` | `custom dog portrait framed` | `custom dog oil painting from photo`, `dog portrait gift` | Kommersiell / Köp |
| `/custom-cat-portrait` | `custom cat portrait framed` | `personalized cat portrait gift`, `cat oil painting from photo` | Kommersiell / Köp |
| `/styles/the-gallery` | `custom pet oil painting portrait` | `classic pet portrait painting`, `museum pet portrait` | Stil / Köp |
| `/styles/the-scandinavian` | `modern minimalist pet portrait` | `scandinavian pet portrait framed`, `modern dog wall art` | Stil / Köp |
| `/styles/the-royal` | `royal pet portrait framed` | `renaissance dog portrait`, `royal cat portrait gift` | Stil / Köp |

### Teknisk SEO-Checklista för Next.js (Krav till DeepSeek)
- **Rendering:** Alla publika landningssidor (`/`, `/styles/*`, `/custom-*-portrait`, `/about`, `/shipping-returns`, `/privacy`, `/terms`) byggs som statisk SSG/SSR — aldrig client-only text.
- **Metadata:** Unik `<title>` (≤ 60 tecken, primärt nyckelord först) och `<meta description>` (≤ 155 tecken med pris + US print) via Next.js `generateMetadata`.
- **Canonical, Sitemap & Robots:** Självrefererande canonical på varje publik sida, automatisk `/sitemap.xml` och `/robots.txt` (exkludera `/checkout/success`, `/track` och `/api/*`).
- **Core Web Vitals-mål (Mobil):** `LCP < 1,8 s`, `CLS < 0,05`, `INP < 150 ms`. Hero-bild använder `priority` i `next/image`, typsnitt via `next/font`.
- **Indexering Dag 1:** Verifiera domänen i **Google Search Console** + **Bing Webmaster Tools** (viktigt för ChatGPT Search!) och skicka in `sitemap.xml` samma dag sajten går live.

### Schema Markup (JSON-LD) & GEO (AI-Sökmotorer)
- **4 strukturerade scheman:**
  1. `Organization` (på `/` och `/about`): Namn, logga, kontaktmejl, ursprung (svensk designstudio, US fulfillment).
  2. `Product` + `Offer` (på `/`, `/styles/*`, `/custom-*-portrait`): Pris `99.00 USD`, `InStock`, `shippingDetails` (Free US shipping). **OBS:** Lägg ALDRIG in `AggregateRating` förrän ni har riktiga, verifierade kundomdömen (FTC + Google-straff annars).
  3. `FAQPage` (direkt från `content/faq-schema.json`): 8 skarpa, faktabaserade frågor och svar.
  4. `BreadcrumbList` på alla undersidor.
- **GEO-regler (för ChatGPT, Perplexity & Google AI Overviews):**
  - Direkta, citerbara svar på 40–60 ord i varje FAQ (exakta mått `12×16"`, pris `$99`, leveransland `USA`, raderingstid `24–72h`).
  - Tydlig E-E-A-T på `/about`: Vem står bakom Posterlab, hur porträtten skapas, var de trycks och ramas in (USA), och äkta foton på produkten.

---

## 8. Google Tag Manager (GTM), Spårning & Attribuering

### Arkitektur: Hybridspårning (Klient via GTM + Server-Side för 100 % Orderdata)

Enbart webbläsar-pixlar tappar 15–30 % av alla köp på iOS (Safari ITP, adblockers, utloggade användare). Därför kör vi **både**:
1. **Google Tag Manager (Web Container)** laddad i Next.js (`next/script` med `strategy="afterInteractive"`) — sköter **GA4**, **Meta Pixel (klient)** och framtida Google/TikTok-taggar utan att behöva ändra kod varje gång.
2. **Server-Side Meta CAPI + PostHog Server Events** direkt från Next.js API Routes & Stripe Webhook (`checkout.session.completed`) — garanterar att **100 % av betalda order** och `preview_generated` registreras, även om kunden stänger fliken efter Apple Pay.
3. **Exakt deduplicering:** Samma `event_id` (UUID v4) skickas från klientens `dataLayer` (till Meta Pixel) OCH från servern (till Meta CAPI). Meta slår ihop dem automatiskt utan dubbelräkning.

### Exakt `dataLayer.push()`-Spec för alla 8 Event

Vid sidladdning sparas `utm_*`, `fbclid`, `_fbc`, `_fbp` och `gclid` som first-touch + last-touch server-side kopplat till `preview_id` och `order_id` (se v2.2 P0), och skickas med i Stripe `metadata` vid checkout.

| # | `event`-namn i `dataLayer` | När det triggas | Obligatoriska parametrar | Mappas till Meta | Mappas till GA4 / PostHog |
|---|---|---|---|---|---|
| 1 | `landing_view` | Landningssida laddas | `page_path`, `style_prefill`, `utm_*`, `event_id` | `PageView` + `ViewContent` | `page_view` / `landing_view` |
| 2 | `style_selected` | Kunden väljer stil | `style_id` (`gallery`/`scandinavian`/`royal`), `event_id` | Custom `StyleSelected` | `style_selected` |
| 3 | `photo_upload_started` | Kunden öppnar filväljaren | `style_id`, `event_id` | — (endast PostHog/GA4) | `photo_upload_started` |
| 4 | `photo_uploaded` | Foto uppladdat & validerat | `style_id`, `file_type` (heic/jpg/png), `event_id` | Custom `PhotoUploaded` | `photo_uploaded` |
| 5 | `preview_generated` | AI-preview visas på skärm | `style_id`, `preview_number` (`1`/`2`), `generation_ms`, `event_id` | Custom `PreviewGenerated` (Klient + CAPI) | `preview_generated` |
| 6 | `variant_changed` | Ram eller paket ändras | `frame_color` (`black`/`natural_oak`), `pack_type` (`single`/`two_pack`), `digital_bump` (bool) | — | `variant_changed` |
| 7 | `checkout_started` | Kunden klickar "Order" / Stripe öppnas | `value`, `currency` (`USD`), `style_id`, `frame_color`, `pack_type`, `digital_bump`, `event_id` | `InitiateCheckout` (Klient + CAPI) | `begin_checkout` / `checkout_started` |
| 8 | `order_completed` | Stripe betald (`/checkout/success` + Webhook) | `order_id`, `value`, `currency` (`USD`), `style_id`, `frame_color`, `pack_type`, `digital_bump`, `event_id` | `Purchase` (**Klient + Server CAPI, samma `event_id`**) | `purchase` / `order_completed` |

### Exakt GTM-Uppsättning (Taggar, Triggers & Variabler)

- **Variabler (Data Layer Variables — DLV):**
  - `dlv.event_id`, `dlv.style_id`, `dlv.frame_color`, `dlv.pack_type`, `dlv.digital_bump`, `dlv.value`, `dlv.currency`, `dlv.order_id`, `dlv.preview_number`.
- **Triggers (Custom Events):**
  - En Custom Event-trigger per `event`-namn ovan (`CE - landing_view`, `CE - preview_generated`, `CE - checkout_started`, `CE - order_completed` osv.).
- **Taggar:**
  1. `GA4 - Configuration` (All Pages)
  2. `GA4 - Funnel Events` (triggas på de 8 Custom Events)
  3. `Meta Pixel - Base Code` (All Pages)
  4. `Meta Pixel - ViewContent / PreviewGenerated / InitiateCheckout / Purchase` (med `eventID: {{dlv.event_id}}`)
  5. *(PostHog laddas direkt via `posthog-js` i Next.js + `posthog-node` på servern för sessionsinspelning & 100 % tillförlitlighet).*
- **Consent & Privacy:**
  - **Google Consent Mode v2** implementeras som standard-API i `<head>` före GTM (US-besökare har default `granted` med tydlig *"Your Privacy Choices / Do Not Sell or Share"* opt-out-länk i footern för Kalifornien/CCPA; om EU/UK-trafik slås på senare kopplas banner enkelt på samma consent-hook).

### 15-Minuters Spårnings-QA (Obligatorisk före 1 kr i annonsspend)
1. Öppna **GTM Preview / Tag Assistant** och klicka igenom hela flödet (`/` → `/create` → testköp i Stripe Test Mode) — verifiera att alla 8 `dataLayer`-event skjuts exakt 1 gång.
2. Öppna **Meta Events Manager → Test Events** — bekräfta att `InitiateCheckout` och `Purchase` kommer in både som **Browser** och **Server** med grön **"Deduplicated"**-status på samma `event_id`.
3. Öppna **PostHog Live Events** — bekräfta att `order_completed` har rätt `value`, `style_id`, `frame_color` och `utm_campaign`.
4. Verifiera att en blockerad webbläsare (adblocker påslagen) ändå skickar `Purchase` via Stripe Webhook → Meta CAPI + PostHog Server.

---

## 9. Slutlig Beslutslista (5 snabba JA/NEJ innan DeepSeek får grönt ljus)

Bekräfta dessa 5 punkter så har vi en 100 % låst ritning och kan starta DeepSeek Harness direkt utan omarbete:

1. **Målgruppsordning:** **100 % Husdjur (Hund & Katt)** i Fas 1 (jan–feb, Alla hjärtans dag), och sparar **Människor (Fars dag juni 2027)** + **B2B Mäklare** till Fas 2? *(Rekommenderat: **JA**)*
2. **Plattform:** **100 % Next.js på Vercel** — vi skippar Webflow helt? *(Rekommenderat: **JA**)*
3. **Spårning:** **Google Tag Manager (Web) + Server-Side Meta CAPI + PostHog** med 8-event `dataLayer` och `event_id`-deduplicering? *(Rekommenderat: **JA**)*
4. **Design & Logga:** Tidlös galleri-wordmark (**`POSTERLAB`** utan tass-ikon) + palett `#FAF9F6` / `#1C1C1C` / `#6B2D38`, Black som förvald ram, och riktiga foton på 2 Artelo-provtryck (0 fake AI-UGC)? *(Rekommenderat: **JA**)*
5. **Startskott för kod:** Mergar vi **PR #1** och **PR #2** till `main` (eller låter DeepSeek utgå direkt från `chore/ai-agents-skills-briefs`) och ger DeepSeek grönt ljus att bygga hela mobilflödet + GTM/dataLayer nu? *(Rekommenderat: **JA**)*
