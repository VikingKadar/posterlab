# Posterlab: frågor till jurist

**Från:** {{COMPANY_LEGAL_NAME}} (svenskt AB) · **Bifogat:** `privacy.md`, `terms.md`, `shipping-returns.md` (utkast)

**Kort om oss:** Vi säljer inramade husdjursporträtt (12×16", $99) enbart till konsumenter i USA. Kunden laddar upp ett foto, och bildgenererings-AI (Google) skapar en förhandsvisning. Vid köp skalas bilden upp (Topaz Labs) och trycks och ramas in i USA (Artelo). Vi använder Stripe, Vercel, Resend, PostHog (med sessionsinspelning), GA4 och Meta Pixel/CAPI. Lansering 15 januari 2027.

## Frågor

1. **GDPR för amerikanska kunder.** Vi utgår från att GDPR gäller all vår behandling, eftersom bolaget är etablerat i Sverige (art. 3.1). Stämmer det? Vad krävs i så fall minst: registerförteckning (art. 30), biträdesavtal (art. 28) och överföringsgrund per amerikansk leverantör (DPF eller SCC)?
2. **Cookies och pixlar för besökare i USA.** Krävs samtycke enligt LEK/ePrivacy, eller räcker berättigat intresse med möjlighet att avböja? Vi planerar "granted" som standard för USA.
3. **Meta Pixel.** Räcker Metas Controller Addendum och vår text i policyn för gemensamt personuppgiftsansvar (Fashion ID)?
4. **Påminnelsemejl efter förhandsvisning.** Hur ska kryssrutan för samtycke vid uppladdning formuleras för att hålla både enligt GDPR och CAN-SPAM?
5. **Amerikanska delstatslagar.** CCPA gäller först över vissa trösklar, som vi inte når. Bör vi ändå ha länken "Your Privacy Choices" och respektera GPC från start? Finns delstater utan intäktströskel som vi måste ta hänsyn till?
6. **Lagval och tvister.** Svensk lag eller amerikansk? Skiljeklausul ja eller nej? Vad gäller i praktiken för amerikanska konsumenter oavsett vad vi skriver (Rome I art. 6)?
7. **Ansvarsbegränsning.** Håller "högst det belopp kunden betalt" mot amerikanska konsumenter?
8. **Leveranslöften.** Vi skriver "2–3 business days" för tryck och ett sista beställningsdatum för Alla hjärtans dag. Räcker vår rutin för förseningsbesked enligt FTC:s Mail Order Rule (ny leveranstid och erbjudande om full återbetalning)?
9. **Rättigheter till AI-genererade porträtt.** Kan vi ge kunden en licens för "personal, non-commercial use" utan att ta ställning till vem som äger bilden?
10. **EU:s AI-förordning.** Omfattas vi av transparenskraven för AI-genererade bilder? Räcker formuleringen "made digitally, not painted by hand" på About-sidan?
11. **Ursprungspåstående.** Håller "Designed in Sweden · Printed & framed in the USA" som kvalificerat påstående enligt FTC, när tryck och inramning sker hos en partner i USA?
12. **Bokföring.** Är "7 years for accounting records, as Swedish bookkeeping law requires" rätt formulerat för orderdata?

## Tre policyval: vilket alternativ rekommenderar ni?

| Policy | Vårt förslag | Alternativ |
|---|---|---|
| **A. Avbeställning** | Full återbetalning fram till att ordern skickas till tryckeriet. Vi håller inne ordern {{HOLD_HOURS}} timmar efter köp | 1 timme · 24 timmar · ingen avbeställning alls (tillverkas på beställning) |
| **B. Försvunnet paket** | Ny tavla utan kostnad om spårningen stått still i {{LOST_PACKAGE_DAYS}} arbetsdagar. Kostnad för oss: cirka $32,54 per ny tavla | Återbetalning i stället för ny tavla · ersättning först när fraktbolaget bekräftat förlusten |
| **C. Digital fil** | Ingen återbetalning efter leverans, om inte filen är felaktig | Återbetalning inom 7 dagar om filen inte har laddats ner (kräver att vi spårar nedladdningar) |

**Vad vi behöver tillbaka:** svar på 1–12, val av A–C och färdig text för lagval och tvister (avsnitt 11 i `terms.md`), helst före {{DEADLINE}}.
