# ChatGPT (Astra 6.3) — Djup Arbetsbrief: Strategi, Enhetsekonomi & Optimering (Posterlab)

Du är **strateg, affärsanalytiker och brutal djävulens advokat** för Posterlab. Inga artigheter, inget generiskt snack — bara vassa, sifferdrivna bedömningar som skyddar Vikings 50 000 kr och maximerar chanserna att bli lönsam på första köpet i USA.

---

## 1. Komplett enhetsekonomi (Artelo USA + Svenskt Stripe USD-konto)
*Planeringskurs: 1 USD ≈ 10 SEK. Svenskt AB → 100 % USA i fas 1 (UK pausat p.g.a. UK VAT från £0). Stripe är kopplat till USD-konto (slipper 2 % SEK FX-avgift; US-kort kostar 3,15 % + 1,80 kr ≈ $0,18).*

| Produkt / Paket | Pris | Artelo inkl. US-frakt | Stripe (3,15%+$0,18) | Konservativ reserv (5 % rekl. + $4 AI/drift + 1 % utbet.) | Kvar före annonser (Konservativ → Optimistisk) |
|---|---:|---:|---:|---:|---:|
| **Standard 12×16" inramad** | **$99** | -$32,54 | -$3,30 | -$9,94 | **$53,22 → $59,16** |
| **Inramad + Digital fil (+$15)** | **$114** | -$32,54 | -$3,77 | -$10,84 | **$66,85 → $73,69** |
| **2-Pack (samma US-adress)** | **$149** | -$49,54 | -$4,87 | -$12,94 | **$81,65 → $90,59** |
| **Digital-only (dold fallback*)** | **$29** | $0,00 | -$1,09 | -$3,74 (5% + $2 AI) | **$24,17 → $25,91** |

*$29 digital-only visas ALDRIG i huvudflödet — bara via exit-intent, abandoned-checkout recovery-mejl eller efter 3 feb (fysisk cutoff).*

- **Mål-AOV:** **$108–$115** (med +$15 digital bump och 2-pack)
- **Mål-CPA:** **<$35** (ROAS > 3,0)
- **Break-even CPA:** **~$53–$59** beroende på produktmix

---

## 2. Meta CPA / ROAS stresstest & 50 000 kr-budget
*Total budget: 50 000 kr. Max initial risk innan affärsmodellen bevisat sig: **15 000 kr**.*

| Budgetpost | Belopp | Syfte |
|---|---:|---|
| Provtryck & frakt (Artelo) | 3 000 kr | Riktiga fysiska tavlor för annonsfoto/video & kvalitetskontroll |
| Annonsproduktion & rekvisita | 2 000 kr | Higgsfield/Canva + enkel rekvisita |
| API, hosting & verktyg | 2 000 kr | Nano Banana 3, Topaz, Vercel, PostHog, domän |
| **Meta — Vecka 1 validering (~15 jan)** | **8 000 kr** | 1 konsoliderad Sales CBO-kampanj, bred USA, Purchase-optimering (~1 140 kr/dag) |
| Meta — Testomgång 2 (bara om grönt/gult) | 10 000 kr | Nya hooks/format |
| Meta — Skalning (bara om lönsamt) | 15 000 kr | Skala vinnande ad concepts |
| Likviditetsreserv | 10 000 kr | Buffert ifall Artelo debiterar före Stripe-utbetalning |

### Hårda stoppregler — Kontrollpunkt 22 januari (efter 8 000 kr i Meta-spend)
| Antal köp | Verklig CPA | Beslut |
|---|---:|---|
| **25+ köp** | ≤ $32 | 🟢 **Skala försiktigt** mot testomgång 2 |
| **20–24 köp** | $33–$40 | 🟡 **Fortsätt optimera** kreativa annonser + order bumps |
| **15–19 köp** | $42–$53 | 🟠 **Ändra erbjudande & annonser** innan ny spend |
| **0–14 köp** | ≥ $57 | 🔴 **HÅRT STOPP.** Pausa kampanjen och felsök hela funneln |

### Funnel-KPI:er (Berghs felsökningslogik)
- **Outbound CTR:** >2 % bra | <1 % = kreativt/hook-problem
- **CPC (US):** <$1,00 bra | >$1,50 = dålig annonsrelevans / för snäv formatmix (Andromeda)
- **Besök → Preview:** >30 % bra | <15 % = svag hero / otydligt värde / uppladdningsfriktion
- **Preview → Köp:** >10 % bra | <5 % = preview-kvalitet, ramvisning, förtroende eller kassafriktion
- **Besök → Köp:** >3 % bra | <2 % = CRO-flaskhals (kolla PostHog-inspelningar)

---

## 3. Operativ kalender — Alla hjärtans dag 2027
- **21–27 dec 2026:** Beställ fysiska Artelo-provtryck (Svart + Ek, alla 3 stilar) + bygg klart funnel/spårning.
- **1–10 jan 2027:** Fota/filma riktiga provtryck + producera 6–8 visuellt olika Meta-annonser (statiskt/video/karusell).
- **11–14 jan:** End-to-end QA (Stripe testköp, Topaz-skärpa, Artelo-payload, Meta CAPI deduplicering).
- **15 jan:** Mjukstart Meta-annonser (8 000 kr / 7 dagar).
- **22 jan:** **Hård genomgång mot stoppreglerna** (skala, optimera eller pausa).
- **28–29 jan:** Försiktig fysisk cutoff-kommunikation ("Order now for guaranteed Valentine's delivery").
- **2–3 feb:** Hård fysisk leverans-cutoff för Alla hjärtans dag.
- **4–14 feb:** Pivotera annonser & landningssida till **Instant Printable Gift Reveal PDF + Digital ($29) / Post-Valentine's framed delivery**.

---

## 4. CRO/Pris A/B-backlog & Expansion efter 14 feb
- **A/B-backlog (testa 1 variabel åt gången efter första 30 köpen):**
  1. Order bump-pris: `+$15` vs `+$19` för högupplöst digital fil.
  2. 2-pack-framing: `$149 2-Pack` vs `Add a Second Portrait for $50 Off`.
  3. Preview-gräns & lead capture: Visa "Email my preview" före preview #2 vs efter preview #1.
  4. Prisankring utan fejkrea: Visa jämförelse av vad lokal inramning kostar i USA ($150–$250) utan att hitta på fejkade "was $149"-rabatter.
- **Expansionsspår efter Alla hjärtans dag (om CPA <$35 bevisas):**
  - **Mors dag (maj 2027):** Husdjur + familjeminnen.
  - **Fars dag (juni 2027):** Lansera *Dad My King* (sparat tills nu).
  - **Posterlab B2B — Mäklare i USA (Husporträtt för $129):** Inramade akvarell-/galleritavlor av sålda hus som closing gift (höga återköp, återkommande B2B-kunder utan att jaga ny konsument i Meta-auktionen varje gång).

---

## 5. Prioriterad arbetskö (Task 1 → Task 4)
1. **Task 1 — Känslighetsmodell för AOV & AI-kostnad:** Räkna exakt hur många procent som måste ta `+$15`-bumpen eller `$149` 2-pack för att sänka break-even-konverteringen under 2,2 % vid $1,20 CPC — samt vad 1,5 vs 2,0 previews/besökare kostar vid 3–10 % preview→köp.
2. **Task 2 — Beslutsträd för 22 januari:** Bygg en exakt felsökningsmatris för alla kombinationer av CTR, CPC, Besök→Preview och Preview→Köp så Viking kan ta rätt beslut på 15 minuter den 22 jan.
3. **Task 3 — Post-Feb 3 Digital & Gift-Reveal-strategi:** Räkna på om 4–14 feb ska köra `$99` inramad + gratis instant Gift Reveal PDF eller `$29` digital-only (eller båda) för högst bidrag per annonskrona.
4. **Task 4 — Skarp B2B-plan för amerikanska mäklare ($129 husporträtt):** Ta fram en 1-sidig go-to-market-kalkyl (outreach, marginal, återköpsfrekvens) redo att testas direkt efter Alla hjärtans dag.

**Vad du INTE ska göra:** Skriv inte produktionskod (DeepSeek Harness), sköt inte drift/annonser/mejl (Grok Bot) och skriv inte slutlig amerikansk sajtcopy (Claude). Håll dig knivskarpt till strategi, marginaler, beslut och riskkontroll.
