# Posterlab: konstnärlig riktning

**Namn:** Heritage = `gallery` (The Gallery). Minimalist = `scandinavian` (The Scandinavian). Royal = `royal`. Jag har behållt de låsta namnen, eftersom URL:er, FAQ och annonser använder dem.

**Position mot Frame Your Pets:** de har 49 stilar, från Classic Oil till Bathroom Break. Vi vinner inte på antal. Vi vinner på att tre stilar är genomarbetade och att alla går att ha i ett vardagsrum.

## Reglerna som gäller alla tre

| Detalj | Rätt | AI-slop |
|---|---|---|
| **Ögon** | En ljusreflex per öga, samma sida, liten. Irisfärg från fotot. Övre ögonlocket skuggar irisen | Stora blanka ögon, flera reflexer, mänskligt uttryck |
| **Ljus** | En ljuskälla, uppe till vänster. En sida av ansiktet är mörkare | Jämnt ljus överallt, glöd runt konturen |
| **Skärpa** | Ögon och nos skarpast. Öron och bröst lösare | Varje hårstrå lika skarpt |
| **Penselspår** | Följer pälsens riktning. Tätt vid ögonen, brett på bröstet | Samma textur på päls, tyg och bakgrund |
| **Teckning** | Bläs, fläckar, grått på nosen, hängande öra: exakt som fotot | "Snyggare" och symmetrisk version av rasen |
| **Färg** | En dämpad palett. Svärtan är varm brun | Orange mot turkos, hög mättnad |
| **Beskärning** | Huvud och bröst, ögonen ungefär 40 % uppifrån, luft över öronen | Mitt i bild, avklippta öron |

Grått på nosen är det viktigaste enskilda testet. Tar modellen bort det känner ägaren inte igen sin hund.

## The Gallery (Heritage)

- **Känsla:** ett porträtt som kunde ha hängt i huset när ni flyttade in.
- **Bakgrund:** rå umbra till mörk oliv, molnig, ljusast bakom den mörka sidan av ansiktet. Inget rum, inget landskap.
- **Penselstruktur:** oljekänsla med synliga drag i bakgrund och bröst. Ingen sprucken fernissa.
- **Hund:** tre kvarts vinkel, stängd mun om fotot tillåter det.
- **Katt:** rakare mot kameran. Morrhåren är få, tunna och ljusa. Pupillerna som på fotot.

```text
Head-and-chest portrait of the exact animal in the reference photo, in a traditional oil-painting style. Preserve its markings, asymmetries, eye color, ear position, coat length and any gray on the muzzle. One soft light source from upper left; the far side of the face falls into warm shadow. One small catchlight per eye. Sharpest detail at the eyes and nose, looser brushwork toward ears and chest, strokes following the direction of the fur. Plain raw-umber to dark-olive background with subtle tonal variation. Muted natural palette. Animal anatomy and expression unchanged. No clothing, text, border, frame, halo, or cracked varnish.
```

## The Scandinavian (Minimalist)

- **Känsla:** lugn, ljus och sparsam. Så lite som möjligt utom ansiktet.
- **Bakgrund:** en varm benvit (#F2EBDD), helt slät. Minst 45 % av ytan är tom.
- **Penselstruktur:** matt gouache. Tre till fem tonsteg i pälsen, mjuk kant mot bakgrunden nedtill.
- **Hund:** profil eller tre kvarts fungerar bäst.
- **Katt:** hela silhuetten av öronen måste synas.
- **Vit päls:** måla skuggsidan i varm grå, annars försvinner djuret i bakgrunden.

```text
Restrained matte gouache portrait of the exact animal in the reference photo, head and upper chest, placed slightly below center. Preserve its markings, asymmetries, eye color, ear position and any gray on the muzzle. Flat warm off-white background (#F2EBDD), at least 45 percent of the image left empty. Soft north-window light. Simplify the coat into a few tonal shapes while keeping eyes, nose and markings precise. One small catchlight per eye. Chest edge dissolves softly into the background. White or cream fur gets warm gray shadow so it separates from the ground. Muted earth tones. No outline, splatter, text, botanical elements, border, or frame.
```

## The Royal

- **Känsla:** skämtet är att porträttet tar sig själv på fullt allvar.
- **Dräkt:** en marinblå eller vinröd uniformsrock, hög krage, återhållsam guldbrodyr, högst två medaljer. **Ingen krona, ingen hermelin, ingen spira.** Kronan gör det till en maskeradbild.
- **Kropp:** huvudet sitter på djurets egen hals och bröst. Inga mänskliga axlar, inga händer.
- **Bakgrund:** mörk ateljéton med en antydan till draperi på ena sidan.
- **Hund:** rakt uttryck, blicken strax förbi betraktaren.
- **Katt:** lägre krage så att kinderna syns. Lätt sänkt blick om fotot har den.

```text
Formal state portrait of the exact animal in the reference photo, in a traditional oil-painting style. Preserve its markings, asymmetries, eye color, ear position and any gray on the muzzle. It wears a well-tailored navy or burgundy military coat with a high collar, restrained antique-gold embroidery and at most two medals. The coat fits the animal's own neck and chest; no human shoulders, arms or hands. Serious, dignified, unexaggerated expression taken from the photo. One light source from upper left, one small catchlight per eye. Dark studio background with a hint of drapery. Face is brighter and more detailed than the costume. No crown, ermine, scepter, text, legible insignia, border, or frame.
```

Prompterna är startpunkter. De är inte testkörda.

## Godkänt eller inte: sex frågor

Kör 30 testfoton per stil. En bild som får ett enda nej räknas som underkänd. Släpp stilen vid minst 26 av 30.

1. Skulle ägaren känna igen djuret bland tio av samma ras?
2. Finns alla fläckar och allt grått kvar?
3. En reflex per öga, på samma sida?
4. Går det att peka på var ljuset kommer ifrån?
5. Rätt antal öron, morrhår åt rätt håll, ingen hud mellan päls och tyg?
6. Skulle du hänga den i vardagsrummet om det inte var din hund?

## Startsidans sex före/efter

Fyra hundar och två katter. Valet utgår från vilka pälsar som är svåra och vanliga, inte från uppmätt data. Alla foton ska vara riktiga mobilbilder med tillåtelse från ägaren.

| # | Djur | Före-bilden | Stil och ram | Vad den bevisar |
|---|---|---|---|---|
| 1 | Äldre golden retriever, grå nos | Soffan, kvällsljus | Gallery, Black | Vi behåller åldern i ansiktet |
| 2 | Svart labrador | Köksgolv, dagsljus | Scandinavian, Oak | Svart päls blir inte en klump |
| 3 | Fransk bulldog | Baksätet i bilen | Royal, Black | Platt nos och rolig, men värdig |
| 4 | Lockig doodle eller blandras | Bakgården, stökig bakgrund | Gallery, Oak | Vi klarar lockar och en rörig bild |
| 5 | Tabby, korthår | Fönsterbräda | Royal, Black | Katter bär uniform bättre än hundar |
| 6 | Svartvit katt (tuxedo) | På sängen, snett uppifrån | Scandinavian, Oak | Exakt teckning, fläck för fläck |

Kör varje foto genom samma två försök som kunden får. Visa resultatet, inte det bästa av femtio.
