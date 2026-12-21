# Posterlab: teknisk blueprint för DeepSeek

Utgå från PR #3 plus v2.2. Referenskoden i zippen är körd ovanpå `9ea47c5`: typer och lint utan fel, bygget klart (med ersatta typsnitt, Google Fonts är spärrat i min testmiljö), 67/67 tester (42 gamla, 19 nya, 6 som bevisar felen).
Inget riktigt API har anropats. Externa svar är simulerade efter leverantörernas scheman. Redis-koden är körd mot en riktig Redis.

## 0. Börja här

```bash
git fetch --all --prune
git switch main && git pull --ff-only
git switch feat/locked-valentine-2027
git merge origin/chore/ai-agents-skills-briefs   # 4 konflikter: AGENTS.md och 3 briefs. Behåll v2.2.
npm i @google/genai@3.12.0 @upstash/qstash@2.13.0 @upstash/redis@1.41.1 @vercel/blob@3.0.1 posthog-js@1.467.3
npm i -D ioredis
# packa upp zippen i repots rot (inga befintliga filer skrivs över)
redis-server --port 6390 &     # eller: docker run -p 6390:6379 redis
npx tsc --noEmit && npx vitest run
```

När ett fel är rättat ska testet i `pr3-bugs.test.ts` **vändas** till rätt beteende. Det är beviset på att rättningen fungerar.

## 1. Filstruktur

`KLAR` = finns i zippen och är testad. `BYGG` = DeepSeek skriver. `ÄNDRA` = finns i PR #3.

```text
src/
  app/
    create/page.tsx                    ÄNDRA  robots: { index: false }
    api/
      uploads/route.ts                 BYGG   token för direktuppladdning till Vercel Blob (private)
      previews/route.ts                ÄNDRA  Turnstile → kvot → jobb, svarar 202
      checkout/route.ts                ÄNDRA  sparar matchdata, stänger äldre session
      stripe/webhook-v2/route.ts       KLAR   ersätter stripe/webhook när arbetarna är klara
      jobs/
        preview/route.ts               BYGG   QStash → normalizePhoto → checkPhoto → paintWithCheck
        fulfill/route.ts               KLAR   skal, fyra steg att fylla i
        alert/route.ts                 BYGG   QStash failureCallback → mejl eller Slack till Viking
        artelo-webhook/route.ts        BYGG   status och spårning
  lib/
    posthog-client.ts                  KLAR   inspelning utan kundfoton
  server/
    env-guard.ts                       KLAR   stoppar live-kassa om en nyckel saknas
    redis.ts                           KLAR   lås som gäller mellan servrar
    preview-quota.ts                   KLAR   2 per session, 10 per IP, dagsbudget, återbetalad kvot
    turnstile-check.ts                 KLAR   kontrollerar även action och hostname
    photo.ts                           KLAR   roterar, tar bort EXIF/GPS, mäter kvalitet
    portrait-prompts.ts                KLAR   prompter, fotoregler, likhetsregler
    gemini-images.ts                   KLAR   2K-bild och automatisk likhetskontroll
    checkout-metadata.ts               KLAR   matchdata i Stripe metadata
    meta-capi.ts                       KLAR   payload, hashning, fast event_id
    fulfillment-steps.ts               KLAR   återupptar där det brast
    artelo-client.ts                   KLAR   price-check, order utan dubbletter
tests/v23/                             KLAR   blueprint.test.ts, pr3-bugs.test.ts
```

## 2. Betalning och order

```text
Kassa ─ sparar fbp, fbc, IP, user-agent i Redis och i Stripe metadata
  │
Stripe webhook ─ verifiera signatur → spara betald order (NX) → köa → 200   (under 15 s)
  │
QStash ─ kör om vid fel
  │
fulfill ─ 1 Meta-köp → 2 Gift Reveal → 3 Topaz → 4 Artelo      (varje klart steg sparas)
```

Regler:

1. **Allt som är betalt sparas,** även om kunden öppnat en nyare flik. Avvikelser larmar, de ignoreras aldrig.
2. Stäng den gamla sessionen med `stripe.checkout.sessions.expire()` när kunden ändrar ordern.
3. Köa även vid dubblett: första leveransen kan ha dött mellan spara och köa.
4. Meta-köpet skickas först. Köpet är sant även om Topaz ligger nere.
5. Spara `topazProcessId` innan du väntar på bilden, annars betalas samma uppskalning två gånger.
6. Kör `assertLiveReady(process.env)` i kassan. Låtsasläge får aldrig finnas ihop med `sk_live_`.
7. Stripe metadata: högst 50 nycklar, 40 tecken per namn, 500 per värde. För långa värden utelämnas, de kortas inte.
8. QStash verifieras mot den publika URL:en, inte `request.url`.

Avvägning: IP och user-agent i Stripe metadata är personuppgifter hos ännu en part. Redis är huvudkällan, Stripe är reserv. Nämn det i integritetspolicyn.

## 3. Meta CAPI

| Fält | Regel |
|---|---|
| `event_name` | `Purchase` |
| `event_id` | `purchase_<checkout.session.id>`, samma i pixel och server |
| `event_time` | Betaltid i sekunder, inte sändtid |
| `action_source` | `website` |
| `event_source_url` | Utan query, annars läcker `session_id` |
| `client_user_agent`, `client_ip_address` | Oförändrade, **från kundens anrop**, aldrig från Stripes webhook |
| `fbp`, `fbc` | Ohashade. `fbc` = `fb.1.<millisekunder>.<fbclid>`, skiftlägeskänslig, aldrig kortad |
| `em`, `ph`, `fn`, `ln`, `ct`, `st`, `zp`, `country` | Normalisera, sedan SHA-256. Telefon med landskod, postnummer 5 siffror |
| `external_id` | Hashat besöks-ID |
| `custom_data` | `value`, `currency: "USD"`, `content_ids`, `content_type`, `num_items`, `order_id` |

- Hashningen är testad mot Metas egna exempelvärden.
- Dubbletter tas bort på `event_name` + `event_id` inom 48 timmar.
- Markera som skickat **bara** när svaret har `events_received: 1`.
- **EMQ över 8,0 kan inte garanteras i förväg.** Värdet visas bara i Events Manager. Payloaden ovan ger bästa förutsättningen. Mät efter första veckan.

## 4. Artelo

| | |
|---|---|
| Bas | `https://www.artelo.com/api/open`, `Authorization: Bearer <key>` |
| Pris | `POST /orders/price-check` |
| Order | `POST /orders/create`, `GET /orders/get-by-id?orderId=` |
| Produkt | `catalogProductId: "IndividualArtPrint"`, `size: "x12x16"`, `includeFramingService: true` |
| Ram | `BlackOak` eller `NaturalOak` |
| Testorder | `isTestOrder: true` → status `Ignored`, debiteras inte |
| Gränser | 50 anrop per 10 s, `orderId` högst 40 tecken, e-post högst 50 |
| Webhook | `x-artelo-signature` = HMAC-SHA256 (hex) av rå body. Svara inom 10 s. Slutar efter 8 fel |

**Bleed avgjort: 3675 × 4875 px.** Artelos regel är färdigt mått plus 0,25" på bredden och på höjden totalt: 12,25 × 16,25" vid 300 DPI. 3600 × 4800 saknar utfall. Artelos API-schema visar samma sak: exempelbredd 3675 px som börjar på −37,5 px.

- Samma `orderId` vid varje försök. En dubblett ger 400: slå upp ordern innan du kallar det fel.
- `orderId` är upptaget även efter en testorder. Använd eget prefix för test.
- Tryckfilens länk måste leva i minst 7 dagar, inte 15 minuter [bedömning, Artelo anger ingen tid].
- Artelo skriver inte "solid wood". Använd "oak frame" tills de bekräftat skriftligt.
- Verifiera ramfärg, papper och pris med `price-check` innan något publiceras.

## 5. Bild: gå från 1K till 2K

| | 1K | 2K | 4K |
|---|---:|---:|---:|
| Storlek vid 3:4 | 864 × 1152 | 1752 × 2336 | 3504 × 4672 |
| Pris per bild | $0,0336 | $0,0504 | $0,113 |
| Förstoring till tryck | 4,25× | **2,1×** | 1,05× |

**Rekommendation: 2K.** Den godkända bilden är tryckets original. Morrhår och päls som saknas i 1K kan Topaz bara hitta på. Extra kostnad är $0,017 per bild plus tänketokens. Detta ändrar planens låsning på 1K, så Viking behöver godkänna det.

- Modell `gemini-nano-banana-3`, `aspect_ratio: "3:4"`, `image_size: "2K"`, `mime_type: "image/png"`.
- `store: false` på varje anrop, annars kan Google spara anropet för senare hämtning.
- Betald nivå krävs. Bara där gäller att innehållet inte används för att förbättra produkterna.
- Reservera $0,13 per preview: högst två 2K-bilder plus marginal [A]. $25 per dag räcker då till cirka 190 previews. Justera efter verklig faktura.
- Alla bilder har Googles osynliga SynthID-märkning.

**Topaz:** `POST https://api.topazlabs.com/image/v1/enhance/async`, header `X-API-Key`, modell `Upscale High Fidelity V3`, `output_width=3675`, `output_height=4875`, `crop_to_fill=true`. 17,92 MP ryms i samma kredit som 17,28 MP (1 kredit per 24 MP). Hämtlänken gäller 1 timme, så spara filen direkt.

Bildens proportion är 0,7500 och tryckets 0,7538. Beskärningen tar cirka 0,5 % av höjden. Prompten håller ansiktet innanför marginalen.

**sharp:** `autoOrient()` först, sedan JPEG **utan** `withMetadata()`. Det tar bort EXIF och GPS. Spara aldrig originalet.

## 6. Skydd och mätning

**Uppladdning:** direkt från webbläsaren till Vercel Blob (`private`). Vercels standardgräns på 4,5 MB gör att mobilfoton annars nekas.

**Turnstile:** token gäller 300 s och en gång. Kontrollera `success`, `action` **och** `hostname`.

**Kvot:** reservera före bilden, lämna tillbaka vid fel. Budgeten lämnas inte tillbaka, för Google kan ha debiterat. `@upstash/ratelimit` passar för anrop per minut, men inte för en kvot som ska kunna lämnas tillbaka.

**PostHog:** bilder döljs inte automatiskt. Alla kundbilder ska ha `className="ph-no-capture"`. `posthog-client.ts` blockerar dessutom filfält, `blob:`, `data:` och `/api/previews/`.

**Bakgrundsjobb:** använd QStash. `after()` körs inte om vid fel. Vercels maxtid är 300 s på Hobby och 800 s på Pro.

## 7. Byggordning

1. Hämta v2.2 och lös konflikterna.
2. `env-guard`, `photo`, `redis` och kvot. Vänd test A och E.
3. Blob och Redis i stället för `.data`.
4. Preview-jobbet med 2K och likhetskontroll.
5. Kassa, webhook och `fulfill`. Vänd test B, C, D och F.
6. Attribuering, återställningslänk, preview-event, $164 och `noindex`.
7. Test med riktiga testnycklar: Stripe test, Artelo `isTestOrder`, Meta `test_event_code`.
8. Ett riktigt provtryck per ram. **Kräver Vikings uttryckliga ja.**

## 8. Klart när

- [ ] Samma webhook fem gånger ger en order och ett Meta-köp.
- [ ] Topaz nere: ordern ligger kvar och blir klar när Topaz är tillbaka.
- [ ] Betalning i gammal flik ger rätt order eller larm.
- [ ] Ett foto med GPS lämnar ingen GPS i Blob eller hos Gemini.
- [ ] En PostHog-inspelning visar inget kundfoto.
- [ ] `sk_live_` utan Artelo-nyckel stoppar kassan.
- [ ] `price-check` till FL, KY och CA är sparad i repot.

## 9. Känd sårbarhet

`npm audit` visar 2 fynd (1 hög, 1 måttlig) i `postcss` via Next 15. Rättningen kräver Next 16, som är en större uppgradering. Ta den i en egen PR.

## Lästa källor

Repon: stripe-node `82fcffb`, nextjs/saas-starter `6e33e58`, facebook-nodejs-business-sdk `83321d0`, js-genai `ec5a3ec`, ratelimit-js `936dca7`, react-turnstile `559e7f8`, sharp `c9234b9`, posthog-js `80b726a`.
Dokumentation: [Gemini bild](https://aistudio.google.com/docs/image-generation), [Gemini priser](https://aistudio.google.com/docs/pricing), [Topaz](https://developer.topazlabs.com/getting-started/image-quickstart), [Stripe webhooks](https://docs.stripe.com/webhooks), [Vercel](https://vercel.com/docs/functions/limitations), [PostHog](https://posthog.com/docs/session-replay/privacy), Artelos OpenAPI-schema.
