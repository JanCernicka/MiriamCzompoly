# Návrh B: magnet „Pred veľkou zmenou“ (12. 11. 2026)

Jano 12. 11.: ideme návrhom B (Miriamin magnet z PDF z 8. 11., ďalší krok nové rozloženie izby za 400 €).
Texty žijú v artifactoch, sem ich nekopírovať.

| Čo | Kde |
|---|---|
| Stránka (náhľad, nič neodosiela) | https://pred-zmenou.miriam-web-staging.pages.dev/pred-zmenou , súbor `pred-zmenou.html` na vetve `claude/navrh-pred-zmenou` |
| Video: čo nahrať (14 videí prvej dávky s textom a obrazom), 2 telá, 30 úvodov, video na stránku a k úvodnému hovoru, text reklamy | https://claude.ai/artifact/8XwuPSqa92KVJTmexGGbur |
| E-maily: E1 až E5 pre všetkých, H1 a H2 pre horúcich, časový plán | https://claude.ai/artifact/57se9wwQWbfZkKezEVFX9Y |
| Predošlý návrh s tromi cestami | https://claude.ai/artifact/E66UautZsMQ9vjWmWDkkUK |

## Stránka
- 5 otázok doslova z PDF, verzia A až D podľa prvej otázky. `?verzia=a..d` existuje, ale reklamy ho nepoužijú: všetky idú na tú istú stránku bez predvyplnenia (Jano 12. 11.), v adrese len `utm_content=PZ-<kód úvodu>`.
- Horúci/vlažní/studení podľa pravidiel z PDF. Telefón sa ukáže len horúcim.
- Kroky, ktoré podľa tretej otázky už má za sebou, sú označené ako hotové: pravidlá sú NÁVRH, potvrdiť s Miriam.
- Vety o čase pre „3 až 6 mesiacov“ a „neskôr“ sú náš návrh, prvá je z PDF.
- Príbehy klientok: A Štajnerka, B byt pre staršiu pani, C Vidiecky byt, D garsónka Hlohovec (overiť, či bola na prenájom).
- „Len jedna miestnosť“ posiela na plán na víkend (`/profil`).
- Draft je zámerne mimo `plan-naostro`, aby ho `./nasad-web.sh` nevyniesol na www.

## Cesta po otázkach (Jano 12. 11. vybral jemnú variantu 1)
| Kto | Kam | Súbor na vetve `claude/navrh-pred-zmenou` |
|---|---|---|
| horúci | výber času úvodného hovoru (10 minút), telefón, e-mail predvyplnený, priamy kontakt na Miriam | `pred-zmenou-hovor.html` |
| vlažní a studení | ďakovná stránka: hlavná veta, interiérová diagnostika (premena, postup, recenzie, 290/250 €), tlačidlo „Chcem vedieť viac“ = značka záujmu a e-mail Z1 | `pred-zmenou-dakujem.html` (varianty 2 a 3 zrušené 13. 11.) |
| všetci, odkaz z e-mailu | celé poradie krokov bez predaja | `pred-zmenou-poradie.html` |
| Miriam na kontrolu | e-maily E1 až E5, H1, H2, Z1 | `pred-zmenou-emaily.html`, https://pred-zmenou.miriam-web-staging.pages.dev/pred-zmenou-emaily |

Spoločné dáta (otázky, verzie A až D, krátke kroky, pravidlá teploty, výstup poradia): `assets/js/pred-zmenou-data.js`.
Názov služby „Izba podľa teba“ je pracovný, Miriam vyberá.

## Miriam 13. 11. (PDF „Kampaň pred zmenou: môj názor“)
- **Služba za 400 € zrušená.** Dispozícia jednej izby je v jej balíku „Miestnosť, ktorá konečne funguje“ od 1 090 €, a kto robí novostavbu alebo celú prerábku, nikdy nerieši jednu izbu.
- **Diagnostika ostáva** vstupom do oboch kampaní: 90 minút doma alebo online, písomné zhrnutie do 3 dní, 290 € doma, 250 € online, do 25 km od Trnavy cesta v cene, pri projekte sa odpočíta. Všade podnadpis „90-minútová konzultácia u teba doma alebo online“.
- **Bezplatný hovor = „úvodný hovor“**, nie konzultácia, a nie je to poradenstvo: len či a ako vie pomôcť. Texty stránky s hovorom, H1 a H2 sú jej.
- E3a e-book len pri novostavbe, ostatní príbeh klientky (vety doplní sama). E4 jej pôvodný text. E5 a Z1 jej text.
- Rozpočet: väčšinu do „pred zmenou“, víkendovú kampaň nechať s menším rozpočtom. Rozhoduje Jano, v Mete nič nezmenené.
- Video (13. 11.): Scarcity v oboch telách a PS v texte reklamy prepísané na úvodný hovor (predtým „prejdem ho osobne cez telefón“). Odkazy bez predvyplnenia. Pribudla sekcia Čo nahrať a návrh videa k úvodnému hovoru.
- Zapracované 13. 11. na vetve `claude/navrh-pred-zmenou`. Navyše sme upravili predmet a prvý odsek H1 a nadpis stránky s hovorom („Povedzme si, či ti viem pomôcť“), lebo v nich ostalo prejdenie poradia, čo je podľa nej už poradenstvo. Na posúdenie.

## Otvorené
- Miriam: vety o klientkach v E3b, video k úvodnému hovoru, potvrdiť úpravy H1 a nadpisu stránky s hovorom.
- My: kalendár diagnostiky na tlačidlá, kód EBOOK19 a platba 19 €.
- Video: overiť faktá pri P2 až P8, N1 (90 cm), M3. Vyrobiť AI premenu Štajnerky (P3).
- Stránka /diagnostika na webe nemá presne podnadpis „90-minútová konzultácia u teba doma alebo online“ (H1: „Interiérová diagnostika na mieste: za 90 minút vieš, čo s tvojím priestorom.“). Nemenené, beží na nej A/B test.
- Po výbere: správa pre Miriam do WhatsAppu na odsúhlasenie.

## Naostro 16. 11. 2026 (Jano: „už to normálne daj do GHL-ka… čo odsúhlasila, to odsúhlasila“)
Prehľad pre Jana (stránky, investičný byt, časový plán, všetkých 11 e-mailov): https://claude.ai/artifact/FbuzYGg2tZTfavo6hsW766
Inštrukcie na videá pre druhý chat (14 videí prvej dávky, video nad otázkami a k hovoru, text reklamy): https://claude.ai/artifact/4Mnc1mjvJuXCEvG7jMcdBY . V prvej dávke je nový úvod PZ-P9 (investičný byt, Miriamin text 16. 11.) namiesto PZ-P3 Štajnerka, ktorá čaká na potvrdenie.

Stránky sú na www (`/pred-zmenou`, `-dakujem`, `-hovor`, `-poradie`) bez náhľadových pruhov a bez miest na video. Videá na stránku zatiaľ nie sú, sekcia sa vráti, keď ich Miriam nahrá.

**Web → GHL**
| Kde | Čo robí |
|---|---|
| `functions/api/zmena.js` | kontakt s poľami `pz_odkaz`, `pz_krok1`, `pz_hlavna`, `pz_odpovede`, značky `pz-lead`, `pz-<teplota>`, `pz-<teplota>-<verzia>`, poznámka s odpoveďami a reklamou, karta v lead magnete, hneď E1 |
| `functions/api/zmena-zaujem.js` | „Chcem vedieť viac“: `pz-zaujem` + `pz-zaujem-<teplota>-<verzia>` (alebo `pz-zaujem-iba`) |
| `functions/api/zmena-hovor.js` | úvodný hovor: voľný čas z kalendára Plánu, termín od 1. 12. do vlastného kalendára „Úvodný hovor Pred zmenou (10 min)“, `pz-hovor`, karta Krátky hovor, potvrdenie SMS a e-mailom, SMS Miriam (nie pri `team+…@shapelesai.com`) |
| `functions/_lib/pz.js` | id polí, značky, text E1 (Miriamin, doslova) |

Pixel Lead: na nasledujúcej stránke cez `body[data-fb-event]` (príznak `pz-lead` v sessionStorage), len raz a len po súhlase s cookies.

**GHL šablóny** (9, „Pred zmenou: … (Claude)“): H1 `6afb39df5973f95b07afe640`, H2 `6afb39e121faac6f200d6171`, E2 `6afb39e34c28808e5219e924`, E3 prerábanie `6afb39e431e0f04d2fa862a4`, E3 sťahovanie `6afb39e64c28808e5219e9e3`, E3 investičný `6afb39e831e0f04d2fa86329`, E4 `6afb39e94c28808e5219ea83`, E5 `6afb39eb31e0f04d2fa86395`, Z1 `6afb39edf303b8cc00796826`.

**GHL workflowy** (23, zverejnené, „Pred zmenou: … (Claude)“)
- 12 hlavných, spúšťač `pz-<teplota>-<verzia>`. Horúci: 2 h (len 8 až 20 h) H1, 1. deň H2, 3. deň E2, 5. E3, 7. E4, 9. E5. Vlažní: 1., 3., 5., 7. deň E2 až E5. Studení: 3., 7., 14., 21. deň.
- 8 záujmových, spúšťač `pz-zaujem-<vlazny|studeny>-<verzia>`: Z1 hneď, potom E2 až E4 v tých istých dňoch, **bez E5**. `pz-zaujem-iba`: len Z1.
- `pz-zaujem` vyradí z 8 hlavných vlažných a studených (`c325a781`). `pz-hovor` vyradí zo všetkých 20 (`3e34a950`).
- Všetkých 20 je aj v zozname STOP `d0e8c056` (odpoveď na e-mail, rezervácia diagnostiky, hovor z plánu). Zoznam má teraz 29 workflowov, spúšťače nezmenené.
- E3 pre novostavbu (A): od 16. 11. večer E3a `6afb3cc2810e1cdd00a01bd9` „Kým podpíšeš preberací protokol“, tlačidlo na FAPI https://form.fapi.cz/?id=729f3fc7-48f0-4672-9a34-e0478e139e9c (19 €, len bankový prevod). Vymenené v 5 workflowoch verzie A (3 hlavné, 2 záujmové).
- 🔴 Kód EBOOK19 (E3a sľubuje, že pri diagnostike odpočíta 19 €) nie je nikde v systéme: FAPI nákup sa do GHL nezapíše a pri rezervácii diagnostiky nie je pole na kód. Miriam ho musí odpočítať ručne.

**Investičný byt na webe**: dlaždica „Byt na prenájom“ a okno `#cs-investicny` v Realizáciách (10 fotiek z Miriaminho Drive, pôdorys len pred). `main.js` otvára okno z adresy (`/#cs-starsia-pani`, `/#cs-vidiecky`, `/#cs-investicny`), na to vedú tlačidlá „Pozrieť celú premenu“ v E3 a na stránke s poradím.

**Ostrý test 16. 11. 17:20** (team@, vlažná, prerábanie, „Chcem vedieť viac“): značky, polia, poznámka aj E1 sedia, Z1 odišiel z workflowu o 6 s. Neoverené: či `pz-zaujem` naozaj vyradil z hlavnej sekvencie (17. 11. má team@ dostať E2 **raz**, nie dvakrát). Rezervácia úvodného hovoru otestovaná len na náhľade (naostro by odišla SMS Miriam).

## Spustenie 1. 12. 2026 (Jano: „všetko nahodil do mety… pozastavené, potom schválim“)
Prehľad na schválenie: https://claude.ai/artifact/1PorcykXwE6paCU5GRwddd

- **Videá na stránkach**: `assets/video/pz-vsl.mp4` nad otázkami na `/pred-zmenou`, `pz-hovor.mp4` nad časmi na `/pred-zmenou-hovor` (plagáty `*-poster.jpg`, obsluha `assets/js/profil-video.js`). `functions/_middleware.js` vyrezáva Range (206) pre `/assets/video/*.mp4`, inak iPhone video nepustí. Overené naživo na www.
- **Živý test 1. 12.** (vlažná + horúca): značky, polia, poznámka, karta, E1, Z1 o 6 s, stránka s hovorom, Pixel Lead na oboch ďakovných stránkach. Rezervácia hovoru naostro neskúšaná (SMS Miriam). Testovacie kontakty sa po overení H1 mažú.
- **Meta, zverejnené ako vypnutá kampaň 1. 12. 14:13** (Jano: „nedavaj to tam ako koncept ako vypnutu kampan na jeden klik“). Kampaň PAUSED, zostava a 28 reklám ACTIVE, takže ju zapne jeden prepínač pri kampani:
  - kampaň `120251479197190477`, 15 €/deň na kampani (Jano 1. 12. zmenil z 20 €), Leads, najnižšie náklady
  - zostava `120251479198010477`: rovnaké oblasti ako Plán, ženy 30-65, rozšírenie publika zapnuté, vylúčené AT/CZ/HU, Lead cez pixel `2324280084711918`, 7d klik / 1d zobrazenie
  - 28 reklám (14 úvodov bez hudby a `-hudba`), názov = kód videa = `utm_content`, odkaz `…/pred-zmenou?utm_source=facebook&utm_medium=paid&utm_campaign=pred-zmenou&utm_content=<kód>`. Všetky vylepšenia Mety vypnuté. ID reklám sú v prehľade.
- **Jano 1. 12.**: PZ najprv 20 €/deň, potom „Zmeň to na 15 € na deň“, Plán `120250960912100477` (15 €/deň) pozastaviť v tej istej chvíli, keď sa PZ spustí. „Do konca mesiaca“ platí do 31. 12., pripomienka naplánovaná na 31. 12. 9:00.

- Telefón do formulára na `/pred-zmenou` **nepridávať** (Jano 1. 12., po zvážení: „nedavaj tam to cislo“). Telefón dávajú len horúci pri rezervácii hovoru.
- Tlačidlá „Chcem / Získať Tvoje poradie krokov“: medzera pred `<strong>` mizla, lebo `.btn` je flex. Text je v jednom `<span>` (1. 12.).

- **E-book na stránke po otázkach (Jano 1. 12.)**: „Kým podpíšeš preberací protokol“, 🔴 39-stranová vyplniteľná verzia (Drive `Kym-podpises-preberaci-protokol-vyplnitelny.pdf`, hnedá obálka, 12 kapitol a pracovné listy). 11-stranový `10. Kym podpises preberaci protokol.pdf` je skrátený checklist a v jednom bode tvrdí opak (betónový strop), nepoužívať. Studení: okienko, e-book, potom diagnostika. Vlažní: okienko, diagnostika, potom e-book. Len verzia A (novostavba). Mockup z Higgsfieldu podľa hnedej obálky `assets/img/ebook-kym-podpises.jpg`. FAPI `https://form.fapi.cz/?path=729f3fc7-48f0-4672-9a34-e0478e139e9c` ukazuje 19,00 €, len bankový prevod, štát predvolene Spojené štáty.
- 🔴 Jano chcel „zľava z 30 € na 19 €“. Na stránke je len 19 €: e-book sa od 16. 11. predáva za 19 € (E3a, FAPI), a pri oznámení zľavy musí byť ako pôvodná cena najnižšia cena za posledných 30 dní. Čaká na Janovo rozhodnutie.

- **Vzhľad stránky po otázkach (Jano 1. 12.)**: 3 návrhy na `navrhy/dakujem.html`, Jano vybral návrh 1 (ako stránka pre horúcich) s úpravami: hore len hnedý pruh „Odoslané“ bez zeleného boxu, nad e-bookom „Svojpomocne“ s odznakom „Odporúčam začať tu“ (pri diagnostike „S Miriam“, odznak má tá, čo je prvá), bez zoznamu „39 strán“, len bolesti. Hlavná ponuka je v béžovom páse.

- **Finálny test 1. 12. (Jano: „pozri všetky stránky… e-maily… SMS… rezervuj pri horúcom“)**
  - 240/240 kombinácií odpovedí cez skutočný formulár (API zachytené): 72 horúcich na hovor, 72 vlažných a 96 studených na ďakovnú stránku, správny obsah, e-book len pri A, odznak na prvej ponuke. „Jedna miestnosť“ na /profil.
  - 240/240 /pred-zmenou-poradie z e-mailu, cez formulár „Zajtra“ (vlažná), „O tri dni“ (studená), odkaz na hovor (horúca). 19/19 odkazov, 8/8 fotiek premien.
  - 🔴 Nájdené a opravené: GHL odmieta súbežné dopyty na free-slots (16 naraz: 16 chýb) a stránka s hovorom potom písala „obsadené“. `volneSloty` opakuje pri 429/5xx, `/api/sloty` drží odpoveď 45 s v cache (rezervácie overujú čas priamo v GHL), stránka s hovorom pri chybe opakuje a nepíše „obsadené“. Po oprave 16/16 súbežných a 72/72 horúcich OK.
  - Naostro 5 kontaktov (A studený + záujem, B vlažný + záujem, C studený, D horúci, A horúci + rezervácia): značky, polia, poznámka s reklamou, karty, E1 ×5, Z1 ×2 (do 4 s), potvrdenie hovoru, všetko v doručenej pošte. Odkaz E1 na správne poradie, Z1 na /diagnostika. Rezervácia: termín v kalendári krátkych hovorov aj v Miriaminom Google kalendári, karta „Krátky hovor rezervovaný“, pz-hovor, SMS Janovi aj Miriam „sent“. H1 horúcemu presne po 2 h (test 11:57 → 13:57 UTC). Všetko zmazané, termín tiež.

- **Oprava pre horúcich 1. 12. večer (Jano: „horúci sú najdôležitejší… aby všetko bolo tip-top“)**
  - 🔴 Problém: úvodné hovory išli do kalendára Plánu `Mrfqa49pMQPuVyba2nqm`, kde beží workflow Plánu `9e385053`. Horúci z PZ by dostal hodinu pred hovorom SMS „k tvojmu planu“, po hovore e-mail „Tvoj plán“ a značku `plan-vlazny`, a s ňou sekvenciu Plánu. GHL spúšťa ten workflow pri každej zmene termínu, aj pri presune, takže vyradenie podľa značky by presun nechytil.
  - Oprava: vlastný kalendár **„Úvodný hovor Pred zmenou (10 min)“ `oGBvoEAyn7d8J3VejuoG`** (nastavenia ako Plán, Miriam, Google synchronizácia funguje). Voľné časy a kontrola pred rezerváciou ostávajú z kalendára Plánu, lebo nový kalendár ignoruje otváracie hodiny (ponúka 8:00 až 17:30). Termín v jednom kalendári blokuje čas v druhom, overené oboma smermi aj na ostrom teste.
  - Workflowy (publikované, `allowMultiple: true`): `644822b5` „Pred zmenou: úvodný hovor, pripomienka hodinu pred (Claude)“, SMS „Miriam Czompoly: pripominam, ze ti dnes volam na kratky uvodny hovor. Ak sa nieco zmenilo, odpis sem.“ (101 znakov, GSM-7). `4cbe10df` „Pred zmenou: zrušený úvodný hovor, vyhoď z pripomienky (Claude)“. Plán workflowy nezmenené.
  - Konzola: nový kalendár je v Kalendári aj na kartách, farba k5 (`konzola/dist/_worker.js`, `KRATKE_HOVORY`).
  - Overené naostro (Janov testovací kontakt, termíny priradené Janovi, aby Miriam nedostávala upozornenia): pripomienka presne hodinu pred, po presune termínu raz a v nový čas (18:03 na 17:56: SMS 16:56:01, o 17:03 nič), zrušený termín (bez ručného vyradenia) pripomienku nedostane, nová rezervácia po zrušení ju dostane (17:35:02). Ostrý test cez stránku (8. 12. 13:00): termín v novom kalendári aj v Google, značky, karta, poznámka, E1, potvrdenie e-mailom aj SMS, Miriam bez SMS. Všetko zmazané.
  - 🔴 Pri teste neplatí `toNotify: false` (vypne aj workflowy) a SMS z workflowu má v API prázdny typ správy, hľadá sa podľa `source: workflow`. Zapísané v GHLtool `lievik/04_NAPOJENIE.md`.

- **SPUSTENÉ 1. 12. 2026 o 18:47**  (Jano: „môžeš to všetko zapnúť a môžeš zároveň vypnúť tú starú kampaň a zapnúť túto novú“): kampaň `120251479197190477` ACTIVE, všetkých 28 reklám ACTIVE (Meta schválila, žiadna zamietnutá), Plán `120250960912100477` PAUSED. Plán v ten deň minul 9,87 €. Označenie AI vtedy ešte nebolo, doplnené v ten istý večer (nižšie).

- **Označenie AI zapnuté 1. 12. 2026 o 19:50** (Jano: „to oznacenie tam musi byt?“, po odporúčaní dvoch krokov „ked tak sprav len tu 2.“, teda len označenie v Mete, bez viditeľného nápisu vo videu): všetkých 28 reklám má `self_ai_disclosure` OPT_IN (`generative_asset_spec.transparency_metadata.self_disclosure`).
  - Označenie sa dá nastaviť len pri vytvorení kreatívy, preto má každá reklama novú kreatívu: rovnaký text, nadpis, popis, video, náhľad, CTA, odkaz s `utm_content` a vypnuté Advantage+ úpravy. ID reklám ostali, staré kreatívy ostali v účte.
  - Postup: pilot PZ-P1, potom 3 dávky po 9 (výmena kreatívy ako koncept, potom zverejnenie konceptov naraz).
  - Kontrola naživo o 19:51: 28 z 28 reklám má novú kreatívu, 19 ACTIVE (schválené), 9 IN_PROCESS (posledná dávka v kontrole), žiadna zamietnutá.
  - Mapovanie stará/nová kreatíva pre každú reklamu: `reklama/09_ai_oznacenie_kreativy.tsv`.
  - 2. 12. ráno: všetkých 28 ACTIVE (schválené), každá s novou kreatívou podľa tabuľky, žiadna zamietnutá.
  - Prvé čísla od spustenia do 2. 12. 9:20: 6,62 €, 782 zobrazení, 681 ľudí, 11 klikov na odkaz, 0 leadov v Mete aj v GHL. Pixel `2324280084711918` (ten istý na webe aj v zostave) dostal 11 PageView, Lead zatiaľ žiadny. Pixel beží až po súhlase s cookies, takže Meta uvidí menej leadov než GHL.

- **A/B test stránky zapnutý 2. 12. 2026 o 16:18** (Miriam 2. 12.: „otázky dajte na mobile hneď hore“; Jano: „urob A/B test, jeden náš, jeden ich“, „uprav to aj na PC“, „ab test zapni“).
  - A = stránka ako bola (nadpis, video, recenzie, otázky). B = otázky hneď pod nadpisom, video a recenzie pod nimi, na mobile aj na počítači. Prvá otázka: A 1 568 px od vrchu na iPhone, B 531 px.
  - Delenie 50/50 na hrane, jedna adresa, cookie `mc_pz` na 30 dní, robot Mety dostane A (`functions/pred-zmenou.js`, `DELENIE_ZAPNUTE`). Kontrola: 30 návštev 13 A, 17 B.
  - Stránka dovtedy nemerala nič. Nové kroky `pz-*` (príchod v `<head>`, video so zvukom, uvidela otázky, začala, odoslala, hovor) idú do D1 aj s variantou (`assets/js/pz-meranie.js`), konzola: Lievik, „Pred veľkou zmenou, A/B test (od 2. 12. 16:21)“.
  - Lead dostane značku `pz-ab-a` alebo `pz-ab-b` a variantu v poznámke. Žiadny z 39 zapnutých workflowov sa na ňu nespúšťa.
  - Overené naostro jednou návštevou (B, tri kroky v D1), potom zmazaná.
  - Pri 15 € denne bude výsledok jasný až o niekoľko týždňov. Víťaza vyhlásiť až pri dostatku leadov (GHLtool `lievik/03_AB_TEST.md`).

- **SMS deň pred úvodným hovorom s potvrdením** (Miriam 2. 12.: „18 ľudí neprišlo, pošlite im deň vopred správu, nech potvrdia“; Jano: „sms pred hovorom urob“, text „okej použi to“). Pre oba kalendáre krátkych hovorov (Pred zmenou aj Plán).
  - GHL workflowy „Pred zmenou: potvrdenie hovoru deň vopred (Claude)“ `430af925-019f-4a0b-8a3a-fcd10c9924cc` a „Plán: potvrdenie hovoru deň vopred (Claude)“ `0489faae-8dd0-4f73-8641-859b934d2412`: čakanie 1440 min pred hovorom (`skip`), potom webhook na `/api/ghl/potvrdenie-hovoru`. **ZAPNUTÉ 2. 12. 2026 okolo 20:15** (Jano: „zapni ich“), `allowMultiple` overené `True` (publikovanie ho najprv vynulovalo, opravené). V tej chvíli nebol rezervovaný žiadny budúci krátky hovor, takže nikto nevypadol.
  - Web overí, že termín platí a je o 18 až 30 h, a pošle `Miriam Czompoly: zajtra o 16:30 ti volam na uvodny hovor. Plati? Potvrd jednym klikom: miriamczompoly.sk/ok/<id termínu>` (128 znakov, GSM-7; pri Pláne „k tvojmu planu“). Na jeden termín a začiatok jedna SMS, po presune príde v nový čas.
  - Klik na `/ok/<id>` potvrdí (skriptom POST, nie samotným otvorením, kvôli náhľadom odkazov), zapíše D1 `hovor_potvrdenie` a poznámku ku kontaktu. Termín v GHL sa nemení (spustil by pripomienky znova). Konzola: v kalendári ✓ pri mene a v detaile „hovor potvrdil v SMS“ alebo „SMS deň vopred odišla, zatiaľ nepotvrdil“.
  - Overené naostro 2. 12. 16:27 na testovacom kontakte s Dominikovým číslom (Jano: testy na rddominik18@gmail.com a +421915554304): SMS odišla, druhá na ten istý termín nie, stránka „✓ Ďakujem, hovor platí“, poznámka, D1. Termín zmazaný, tím vrátený.
- Odpovede na SMS (aj zrušenia hovorov) chodia len ako e-mail zo smsbrana na team@, do GHL ani do konzoly nie. Jano 2. 12.: „nerieš, e-maily jej chodia“.
- **Testy odteraz** (Jano 2. 12.): e-mail rddominik18@gmail.com, číslo +421915554304 (v GHL je to kontakt „TEST Jano osobne“, `cNjzjJTuSPSvbfABHx7O`).

**Otvorené**
- E-maily chodia z `dizajn@lc.shapelesai.com`, nie z Miriaminej domény.
- `plan.miriamczompoly.sk` ukazuje v DNS na webhouse, HTTPS nefunguje. Plán vedie na www/profil, reklamy to nerozbíja.

## 15. 12. 2026: všetky kampane vypnuté

Miriam e-mailom 15. 12. („zastavenie reklamy“): reklama jej nepriniesla klientov, ďalej platiť nemôže,
vypnúť od dnes všetky kampane. Jano: „vypni všetky kampane, nech nič už nebeží“. Kampaň Pred veľkou
zmenou (120251479197190477) pozastavená 15. 12., do vtedy minula 211,26 €, v ten deň 12,42 €.
Overené: všetkých 7 kampaní v účte 1210955550121224 je PAUSED, žiadna reklama nie je aktívna.
Miriam sa pýta, či má niektorá zmysel na minimálnom rozpočte (koľko mesačne a prečo prinesie klientov,
nie len kontakty). Odpoveď zatiaľ nie je.
