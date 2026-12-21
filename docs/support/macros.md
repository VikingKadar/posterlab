# Posterlab — Kundtjänstmakron (US English)

v2.2 · 2026-12-21 · Svarstexterna är på engelska, interna anteckningar på svenska.
Fyll alltid i `{{…}}` med riktiga uppgifter. Signera med ditt förnamn, aldrig "The Team".

---

## 1 · Skadad ram eller tryck

**Gör först:** kontrollera att det är inom 14 dagar från leverans. Kontrollera att kunden skickat en bild på skadan. Lägg en ny beställning hos Artelo med **samma tryckfil**, och anmäl skadan till Artelo.

### 1a · Kunden har skickat en bild

**Subject:** We're sending you a new portrait

> Hi {{FIRST_NAME}},
>
> I'm sorry your portrait arrived damaged. That's not how it should come out of the box.
>
> Thanks for the photo. We're sending a new one at no cost, and there's no need to send the damaged one back. It goes into production today, and you'll get a tracking link as soon as it ships. It should arrive {{DELIVERY_WINDOW_DATES}}.
>
> If anything else looks off, just reply here.
>
> {{AGENT_NAME}}
> Posterlab

### 1b · Bild saknas

**Subject:** Re: your portrait — one quick photo, please

> Hi {{FIRST_NAME}},
>
> I'm sorry it arrived damaged. Could you reply with a photo of the damage, and of the box if that's damaged too? As soon as we have it, we'll send a replacement at no cost.
>
> {{AGENT_NAME}}
> Posterlab

---

## 2 · Försenad leverans

**Gör först:** kolla om tavlan **har skickats**.
- **Har skickats men fraktbolaget är sent:** använd 2a.
- **Har inte skickats inom den tid vi lovat:** använd 2b. Det krävs enligt FTC:s Mail Order Rule. Skicka det innan den utlovade tiden har gått ut.

### 2a · Skickad, fraktbolaget är sent

**Subject:** Your portrait is on its way — here's where it is

> Hi {{FIRST_NAME}},
>
> Thanks for checking in. Your portrait shipped on {{SHIP_DATE}}, and the latest tracking update shows {{TRACKING_STATUS}}. Here's the link: {{TRACKING_URL}}
>
> Carriers are running a little behind, and the new estimate is {{CARRIER_ETA}}. I'm keeping an eye on it and will write to you if it hasn't moved by {{FOLLOW_UP_DATE}}.
>
> {{AGENT_NAME}}
> Posterlab

### 2b · Inte skickad i tid (förseningsbesked enligt FTC)

**Subject:** Your portrait is delayed — new ship date and your options

> Hi {{FIRST_NAME}},
>
> I'm sorry: your portrait won't ship by {{ORIGINAL_SHIP_DATE}} as we promised. {{REASON}}
>
> Our new ship date is **{{NEW_SHIP_DATE}}**. You can choose:
>
> 1. **Keep your order.** We'll ship it by {{NEW_SHIP_DATE}} and send you tracking.
> 2. **Cancel for a full refund.** Reply "cancel" and we'll refund {{TOTAL}} to your original payment method right away.
>
> If we don't hear from you, we'll keep your order and ship it by {{NEW_SHIP_DATE}}.
>
> {{AGENT_NAME}}
> Posterlab

**Intern regel:** meningen "If we don't hear from you…" gäller bara om det nya datumet ligger högst 30 dagar efter det ursprungliga. Ligger det längre fram, eller kan vi inte ange något datum, måste kunden aktivt säga ja. Annars avbokas ordern och vi betalar tillbaka. Byt då ut sista stycket mot: "Please reply by {{ORIGINAL_SHIP_DATE}} to keep your order. If we don't hear from you by then, we'll cancel it and refund you in full."

---

## 3 · Byta foto före tryck

**Gör först:** kolla om ordern redan har skickats till Artelo.

### 3a · Inte skickad till Artelo ännu

**Intern regel:** pausa ordern. Nollställ kundens förhandsvisningar för just den här ordern. Inget får tryckas förrän kunden har **godkänt den nya förhandsvisningen**.

**Subject:** Yes, we can switch the photo

> Hi {{FIRST_NAME}},
>
> Good timing. Your portrait hasn't gone to print yet, so we can switch the photo.
>
> Upload the new one here: {{NEW_PREVIEW_LINK}}. You'll see a new preview in the same style and frame. Once you approve it, that's the one we print. Your order is on hold until then.
>
> {{AGENT_NAME}}
> Posterlab

### 3b · Redan i tryck

**Subject:** Re: changing your photo

> Hi {{FIRST_NAME}},
>
> I'm sorry. Your portrait is already being printed and framed, so we can't change the photo on this order. It's the one you approved in your preview.
>
> If you'd like a second portrait with the new photo, you can make it here: {{SITE_URL}}/create
>
> {{AGENT_NAME}}
> Posterlab

---

## 4 · Försvunnet paket

**Gör först:** kontrollera spårningen. Policyn för ersättning är inte bestämd än (policy B i `docs/legal/jurist-fragor.md`). Använd 4c först när den är beslutad.

### 4a · Spårningen har stått still i mindre än {{LOST_PACKAGE_DAYS}} arbetsdagar

**Subject:** We're tracking down your package

> Hi {{FIRST_NAME}},
>
> Thanks for letting us know. Your package's last tracking update was {{LAST_SCAN}} on {{LAST_SCAN_DATE}}. Packages sometimes pause for a few days, so we've asked the carrier to look into it.
>
> I'll write to you by {{FOLLOW_UP_DATE}} with an update, whether or not it moves.
>
> {{AGENT_NAME}}
> Posterlab

### 4b · Spårningen säger "levererad" men kunden har inte fått något

**Subject:** Let's find your portrait

> Hi {{FIRST_NAME}},
>
> Sorry, that's stressful. Tracking shows it was delivered on {{DELIVERY_DATE}} to {{SHIP_CITY}}, {{SHIP_STATE}}. Could you check with neighbors, your building's mailroom or any side doors? Packages sometimes turn up within a day or two.
>
> If it hasn't shown up by {{FOLLOW_UP_DATE}}, reply here and we'll take it from there.
>
> {{AGENT_NAME}}
> Posterlab

### 4c · Bekräftat försvunnet (först när policy B är beslutad)

**Subject:** We're sending a new portrait

> Hi {{FIRST_NAME}},
>
> The carrier couldn't locate your package, so we're sending a new portrait at no cost. It goes into production today, and you'll get a new tracking link when it ships. It should arrive {{DELIVERY_WINDOW_DATES}}.
>
> Sorry for the wait, and thanks for your patience.
>
> {{AGENT_NAME}}
> Posterlab

---

## 5 · Begäran om radering (GDPR)

**Gör först:** registrera datum och vad kunden begär, och spara inget mer än så. Svara inom **en månad**. Bekräfta identiteten genom att kunden svarar från samma mejladress eller anger sitt ordernummer.

### 5a · Bekräftelse och identitetskontroll

**Subject:** We received your deletion request

> Hi {{FIRST_NAME|there}},
>
> We've received your request to delete your personal data. To make sure it's really you, please reply from the email address you used with Posterlab, or send us your order number.
>
> Once we've confirmed, we'll complete the deletion within one month and let you know when it's done.
>
> {{AGENT_NAME}}
> Posterlab

### 5b · Klart

**Subject:** Your data has been deleted

> Hi {{FIRST_NAME|there}},
>
> Done. We've deleted your photos and previews, removed you from our email list and deleted the analytics data linked to you.
>
> One exception: Swedish bookkeeping law requires us to keep basic order records, such as order number, amount and date, for seven years. We use them only for accounting.
>
> {{IF_ORDER_IN_PRODUCTION}} Your order is still being made, so we'll delete the photo used for it as soon as it has shipped.
>
> {{AGENT_NAME}}
> Posterlab

**Intern checklista för radering**

- [ ] Original, förhandsvisningar och tryckfiler i lagringen
- [ ] Rader i databasen (Supabase/Upstash) kopplade till kunden
- [ ] Kontakt i Resend
- [ ] Person och sessionsinspelningar i PostHog
- [ ] Radering av användare i GA4 (via user deletion, om id finns)
- [ ] Stripe: ta bort kundobjektet. Betalningsposter sparas för bokföringen
- [ ] Artelo: be dem radera tryckfil och adress när ordern är levererad
- [ ] Meta: händelser som redan skickats går inte att ta tillbaka. Notera det i ärendet
