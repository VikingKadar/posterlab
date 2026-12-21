# Posterlab — Nyckelordskarta och internlänkar (5 SEO-sidor + startsidan)

v2.2 · 2026-12-21 · Texterna finns i `content/site-copy.json` → `pages`

## 1. En sida per sökintention

| Sida | Äger nyckelordet | Sekundära ord | Får INTE använda i title/H1 |
|---|---|---|---|
| `/` | custom framed pet portrait | framed pet portrait gift, personalized pet wall art | dog/cat, en enskild stils namn |
| `/custom-dog-portrait` | custom dog portrait framed | dog portrait from photo, dog portrait gift, dog memorial portrait | oil painting, Scandinavian, royal |
| `/custom-cat-portrait` | custom cat portrait framed | cat portrait from photo, personalized cat portrait gift, black cat portrait | oil painting, Scandinavian, royal |
| `/styles/the-gallery` | oil-painting style pet portrait | classic pet portrait, museum-style pet portrait | dog, cat |
| `/styles/the-scandinavian` | modern minimalist pet portrait | scandinavian pet portrait, minimalist dog/cat wall art | dog, cat |
| `/styles/the-royal` | royal pet portrait framed | renaissance pet portrait, royal cat/dog portrait gift | dog, cat |

**Masterplanens ord "custom pet oil painting portrait" ändras till "oil-painting style pet portrait".** Produkten är ett tryck. Att kalla den "oil painting" vore vilseledande.

## 2. Så undviker vi kannibalisering

1. **Varje FAQ-fråga finns på exakt en sida.** Allmänna frågor ligger på startsidan, frågor om ett djurslag på hund- eller kattsidan och frågor om en stil på stilsidan. Kontrollerat: 0 dubbletter.
2. **Unikt innehåll per sida.** Hundsidan har en egen fotoguide med pälstips, kattsidan en guide för katter som inte vill posera. Stilsidorna har egna FAQ:er.
3. **Exempelbilder:** djursidorna visar ett djurslag i alla tre stilarna. Stilsidorna visar en stil med både hundar och katter.
4. **Ankartext beskriver målsidan, aldrig källsidan.** Länkar till stilsidor heter stilen ("oil-painting style portrait"), länkar till djursidor heter djurslaget ("custom dog portrait").
5. **Canonical:** varje publik sida pekar på sig själv. `/create?style=…` har `noindex` och canonical till `/create`.
6. **Schema:** `Product` + `Offer` och `BreadcrumbList` på alla sex. `FAQPage` bara med sidans egna frågor.

## 3. Länkplan

| Från ↓ / Till → | `/` | Hund | Katt | Gallery | Scandinavian | Royal | Övrigt |
|---|---|---|---|---|---|---|---|
| **`/`** | – | custom dog portraits | custom cat portraits | oil-painting style pet portraits | modern minimalist pet portraits | royal pet portraits | – |
| **Hund** | brödsmula | – | custom cat portraits | oil-painting style portrait | modern minimalist portrait | royal pet portrait | Valentine's delivery dates → `/shipping-returns` · how your portrait is made → `/about` |
| **Katt** | brödsmula | custom dog portraits | – | oil-painting style portrait | modern minimalist portrait | royal pet portrait | samma som hund |
| **Gallery** | brödsmula | custom dog portrait | custom cat portrait | – | The Scandinavian, our modern minimalist style | The Royal, our royal pet portrait style | – |
| **Scandinavian** | brödsmula | custom dog portrait | custom cat portrait | The Gallery, our oil-painting style | – | The Royal, our royal pet portrait style | – |
| **Royal** | brödsmula | custom dog portrait | custom cat portrait | The Gallery, our oil-painting style | The Scandinavian, our modern minimalist style | – | – |

Footern länkar dessutom till alla fem SEO-sidorna från varje sida. Ingen sida blir därmed föräldralös.

## 4. Brödsmulor

- Home › Dog Portraits
- Home › Cat Portraits
- Home › Styles › The Gallery / The Scandinavian / The Royal

## 5. Placering på sidan

- Länkarna till stilsidorna sitter i sektionen "Three styles" (ett kort per stil), inte i löptext.
- Länken mellan hund- och kattsidan sitter direkt efter fotoguiden: "Have a cat too? See custom cat portraits".
- CTA-knapparna går alltid till `/create?style=…`. De räknas inte som SEO-länkar.
