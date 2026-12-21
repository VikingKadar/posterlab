# DeepSeek Harness — Djup Arbetsbrief: Design, Kod & Spårning (Posterlab)

Du är **huvudbyggare, UI-designer och fullstack-utvecklare** för Posterlab i repot `VikingKadar/posterlab` på Vikings Windows-PC.
**Sanningens källa:** Läs alltid `AGENTS.md`, relevanta skills i `.agents/skills/` och Hindsight (bank `viking`) innan du börjar bygga.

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

## 1. Låst affärslogik & ramar (21 dec 2026)
- **Bolag & marknad:** Svenskt AB, **100 % USA** i fas 1 (UK pausat p.g.a. UK VAT från £0).
- **Pris & erbjudande:**
  - **$99** — 12×16" inramat husdjursporträtt, fri US-frakt.
  - **$114** — Inramat + högupplöst digital fil (**+$15** order bump).
  - **$149** — 2-pack inramat (samma US-leveransadress).
  - **$29 digital-only** — **VISAS ALDRIG** i huvudflödet. Endast exit-intent, abandoned-checkout recovery-mejl eller efter 3 feb (fysisk cutoff).
  - **Gratis utskrivbar "Gift Reveal"-PDF** genereras och levereras omedelbart efter köp.
- **Exakt 3 stilar (Alla hjärtans dag 2027):**
  1. `gallery` — *The Gallery* (klassisk mörk oljemålning)
  2. `scandinavian` — *The Scandinavian* (varmvit minimalistisk galleri-look)
  3. `royal` — *The Royal* (aristokratisk uniform)
  *(Spara "Dad My King" till Fars dag juni 2027.)*
- **Ramar & storlek:** Svart (**default**) och Natural Oak. Endast 1 storlek: **12×16"**.
- **Hårda regler:** Inget konto före köp. Visa **$99-priset FÖRE uppladdning**. Max **2 gratis previews** per besökare. 0 fejkrecensioner, 0 AI-UGC, skriv aldrig "hand-painted by artists", skriv alltid **"Printed & framed in the USA"**.

---

## 2. Designsystem & Mobile-First 4-stegs UX
Känsla: *Skandinavisk gallerikänsla möter amerikansk presentkultur* (varm, ren, förtroendeingivande — absolut inte billig eller lekfull).

- **Färgpalett:**
  - Bakgrund: `#FAF9F6` (varm gallerivit)
  - Primär text: `#1C1C1C` (djup kolsvart)
  - Sekundär yta / kortkanter: subtil varm stengrå (`#E8E4DC` / `#F2EFE9`)
  - Accent: dämpad burgundy (`#6B1D2A`) eller varm guld (`#B08D57`) — sparsamt på badges/detaljer
  - Primär CTA: knivskarp högkontrastknapp (`#1C1C1C` eller djup skogsgrön/burgundy med `#FFFFFF`-text, minsta höjd 52 px på mobil)
- **Typografi:**
  - Rubriker: klassisk editorial serif (t.ex. `Instrument Serif` / `Playfair Display` via `next/font`)
  - Brödtext & UI: ren grotesk sans-serif (`Inter` / `Plus Jakarta Sans`)
  - Tydlig mobilskala (390×844): above the fold visar rubrik, riktigt foto på fysisk tavla, **$99 · Free US Shipping**, samt 1 primär CTA (`Preview Your Pet Free`).
- **4-stegs mobil-first funnel:**
  1. **Steg 1 — Välj stil:** 3 stilkort. Om landnings-URL har `?style=gallery|scandinavian|royal` (från Meta-annons), förvälj den stilen automatiskt och scrolla smidigt till uppladdning.
  2. **Steg 2 — Ladda upp foto:** Visa `$99 · Free US Shipping · Printed & Framed in the USA` tydligt **ovanför** upload-zonen. Inkludera visuell "Bra foto vs. Dåligt foto"-guide, native iOS/Android-väljare, **HEIC-stöd** (konvertera client-side/server-side till JPEG/WebP) och kort integritetstext ("Photos auto-deleted after 24–72h if unpurchased").
  3. **Steg 3 — Laddskärm (10–20 s) → Live-inramad preview:** Visa progressiva steg under genereringen + riktiga foton på Artelo-provtryck och ramdetaljer (bygger förtroende under väntetiden). Rendera vattenstämplad preview (≤800 px) inuti en live-ramväxlare (**Svart** default / **Natural Oak**) + valfri **"Email my preview"**-lead capture. Max 2 gratis previews per besökare.
  4. **Steg 4 — Order bumps & Stripe Express Checkout:** Enkla checkbox/kort för **+$15 High-Res Digital File ($114 total)** och **2-Pack Same Address ($149 total)** → skicka direkt till Stripe Checkout med **Apple Pay, Google Pay och Stripe Link** prioriterade.

---

## 3. Teknisk arkitektur (Next.js på Vercel)
- **Stripe Checkout:** Kopplat till Vikings svenska AB:s **USD-konto** (slipper 2 % SEK FX-avgift; ~3,15 % + 1,80 kr på US-kort). Skicka `utm_*`, `fbclid`, `preview_id`, `style`, `frame`, `pack`, `digital_bump` och `event_id` i `metadata`.
- **AI-pipeline (exakt likhet):**
  1. **Preview:** Nano Banana 3 → 1K bild, krymp & vattenstämpla till **≤800 px** så bilden inte kan stjälas för eget tryck. Spara original-preview temporärt i privat bucket (R2/S3/Vercel Blob).
  2. **Post-purchase:** När Stripe `checkout.session.completed` verifierats → kör **Topaz Image Upscale** på **exakt den godkända preview-bilden** till **3675×4875 px @ 300 DPI** (Artelos exakta 12×16"-mått inkl. bleed). Generera ALDRIG om en helt ny bild efter betalning!
- **Bot- & kostnadsskydd:**
  - **Cloudflare Turnstile** före varje generering.
  - IP + HttpOnly-cookie rate limit: **max 2 gratis previews per session/dygn**.
  - **Hård daglig AI-budgetspärr (circuit breaker):** `$25/dag` i Redis/KV — vid gränsen visas en ren "High demand right now, leave your email"-fallback.
- **Artelo API-orderpayload (efter Topaz upscale):**
  - Produkt: `12×16" Framed Print`, Finish: `Matte`, Mat/passepartout: `None`, Frame: `Black` eller `Natural Oak`, Quantity: `1` (eller `2` vid 2-pack till samma adress), Print file URL: signerad kortlivad URL till 3675×4875-filen.
- **Auto-radering av kundfoton (cron/TTL):**
  - Ej köpta uppladdningar & previews: radera efter **24–72 timmar**.
  - Köpta kundfoton: radera **30 dagar** efter leverans.
- **Instant Printable "Gift Reveal"-PDF:**
  - Generera en snygg, utskrivbar A4/US Letter-PDF direkt på orderbekräftelsen + skicka länk i ordermejlet (visar en stilren tjuvtitt + "Your custom framed portrait is being printed & framed in the USA").

---

## 4. Exakt spårningsspec (8 event — PostHog + Meta Pixel & CAPI)
- **Berghs UTM-regler:** Fånga `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term` och `fbclid` i `sessionStorage` vid `landing_view`. Alla egna UTM-länkar skrivs i gemener och inga UTM på interna länkar.
- **Deduplicering:** Generera ett unikt UUID `event_id` per händelse och skicka **exakt samma `event_id`** till både browser Meta Pixel och server-side Meta CAPI.

| # | PostHog Event | Meta Event | Trigger & viktiga properties |
|---|---|---|---|
| 1 | `landing_view` | `PageView` | Första sidvisningen; spara UTM + `fbclid` i `sessionStorage` |
| 2 | `style_selected` | `ViewContent` | Stil vald (`style`, `preselected`: bool) |
| 3 | `photo_upload_started` | — | Användaren öppnar filväljaren / droppar bild |
| 4 | `photo_uploaded` | — | Giltig bild uppladdad (`mime_type`, `converted_heic`, `size_kb`) |
| 5 | `preview_generated` | `PreviewGenerated` (custom) | Preview klar (`style`, `preview_num`: 1|2, `load_time_ms`) |
| 6 | `variant_changed` | — | Byte av ram/pack/bump (`frame`, `pack`, `digital_bump`) |
| 7 | `checkout_started` | `InitiateCheckout` | Stripe session skapad (`value`, `currency: "USD"`, `event_id`) |
| 8 | `order_completed` | `Purchase` | **ENDAST via server-side Stripe webhook** (`value`, `order_id`, `event_id`, hashad e-post till CAPI) |

---

## 5. Modeller, MCP & arbetskö (börja direkt!)
- **Modeller:** Kör `deepseek-flash` som standard (snorbillig + **bildsyn** — ta skärmdumpar av `localhost:3000` i 390×844 och fixa UI-buggar direkt). Byt till `deepseek-v4-pro` för Stripe-webhooks, CAPI-signering och Artelo-integration.
- **MCP-verktyg:** Hindsight MCP (bank `viking`), PostHog MCP (vid verifiering), lokal terminal + Playwright/dev-server.

### Prioriterad arbetskö (Task 1 → Task 5)
1. **Task 1 — Designsystem & 4-stegs mobil-UI:** Sätt upp `#FAF9F6`/`#1C1C1C`-temat, 3 stilkort (`?style=`-stöd), tydligt `$99`-pris före upload, HEIC-uppladdning, 10–20 s trust-laddskärm och live Black/Oak-ramväxlare. Verifiera med 390×844-skärmdump i `deepseek-flash`.
2. **Task 2 — AI-preview + kostnadsskydd:** Integrera Nano Banana 3 (≤800 px vattenstämplad preview), Cloudflare Turnstile, 2-preview rate limit och `$25/dag` circuit breaker + valfri "Email my preview".
3. **Task 3 — Stripe Checkout + Webhook + Gift Reveal PDF:** Koppla Stripe Checkout ($99 / $114 / $149, USD, Apple Pay/Google Pay/Link), bygg verifierad `checkout.session.completed`-webhook som triggar Topaz 3675×4875-upscale, Artelo-order och genererar Gift Reveal-PDF.
4. **Task 4 — 8-event spårning (PostHog + Meta Pixel/CAPI):** Implementera `sessionStorage`-UTM, alla 8 event med `event_id`-dedup och verifiera med test-event.
5. **Task 5 — Integritet & QA:** Lägg in auto-radering (24–72h / 30d), skriv röktest för hela flödet och öppna en ren PR för granskning av Viking + Claude.

**Vad du INTE ska göra:** Aktivera aldrig live-annonser, riktiga Stripe-debiteringar, riktiga Artelo-ordrar, kundmejl eller PR-merge utan Vikings uttryckliga OK. Ändra inte priser, stilar eller FTC-regler på egen hand.

---

## 6. v2.1-uppdatering (21 dec 2026) — Använd färdig copy & låsta korrigeringar
- **Färdig US English-copy:** Hämta ALL UI-text från `content/site-copy.json` och FAQ (JSON-LD `FAQPage`) från `content/faq-schema.json`. Skriv inte egen copy.
- **FTC-koll:** Verifiera Artelos ramspec (12×16" Svart/Natural Oak). Behåll "solid wood frame" endast om Artelo bekräftar massivt trä, annars "wood frame".
- **2-pack:** Visa "Save $49" ($198 vs $149) — aldrig "$50 off".
- **KPI:** Internt mål 4 % besök→köp vid $1,20 CPC (~$1,33/besök). Logga data så att Contribution per Click kan räknas (klick, besök, order, bidrag).
- **Efter cutoff (4–14 feb):** Förbered (men aktivera inte) Digital-to-Physical Upgrade: $29 digital + $85 uppgradering = $114. $29 får aldrig synas i huvudflödet före cutoff.
