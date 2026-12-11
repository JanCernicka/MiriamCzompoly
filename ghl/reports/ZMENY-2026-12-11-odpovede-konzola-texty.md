# Zmeny 11. 12. 2026: automatika sa zastaví po odpovedi, konzola, texty o hovore

Podľa Miriaminej správy z 9. a 10. 12. Návrh s dôvodmi a číslami bol pre Jana ako artifact
(„Úpravy po Miriaminej spätnej väzbe“, https://claude.ai/artifact/5Pn1wwQ7u9dFc5Tuez7hx5).
Jano 11. 12.: „sprav tak ako hovoris“, teda všetky odporúčania.

## Zastavenie automatiky po odpovedi

- **Príčina:** GHL spúšťač `customer_replied` sa pri Miriam nespustí. Odpovede e-mailom chodia
  ako preposlané (`meta.forwarded`), SMS cez bránu ShapelesAI SMS. Workflow `d0e8c056` s týmto
  spúšťačom má navyše `allowMultiple: false`. Prvý raz videné 8. 11. (ZMENY-2026-11-07), 10. 12.
  dve ďalšie zákazníčky (e-mail aj SMS).
- **Teraz:** worker `miriam-odpovede` (meranie/odpovede/, cron `*/2 * * * *`) volá
  `POST /api/ghl/odpovede?kluc=…` (functions/api/ghl/odpovede.js, tajomstvo `ODPOVEDE_KLUC` na webe,
  `KLUC` na workeri). Endpoint nájde nové prichádzajúce SMS, e-maily, Messenger, Instagram a hovory
  (nie chat na webe) a dá značky `odpisal` (natrvalo) a `zastav-sekvencie`.
- GHL workflow **„Odpísal: zastaviť všetky sekvencie (Claude)“** `ea1f5a5d-fbc6-4eb7-8846-62e59a857bbf`:
  spúšťač značka `zastav-sekvencie`, vyradí z 30 sekvencií Plán aj Pred zmenou, značku zoberie
  (opakovaný vstup zapnutý). Pripomienky a potvrdenia hovoru v zozname nie sú.
- D1 `miriam-lievik`: `odpovede_spracovane` (každá správa raz), `odpovede_stav` (od kedy hľadať).
- Spätne: 15 kontaktov, ktoré od 1. 11. odpísali a mali sekvenčné značky, dostalo značky ručne.
- Overené: testovací kontakt (workflow dobehne do 10 s, aj druhý raz), endpoint na skutočných
  odpovediach od 9. 12. (e-mail aj Instagram), cron beží od 12:58 UTC.

## Plán po hovore

Workflow `9e385053` („Plán: hovor k plánu, pripomienka a plán po hovore“): posledný krok už nie je
značka `plan-vlazny`, ale webhook na `/api/ghl/po-hovore`, ktorý ju dá len tomu, kto nemá
`odpisal`. Dôvod: zákazníčka dvakrát napísala „ruším“ a o dva dni po termíne jej prišlo 5 e-mailov.

## Konzola

- Pás nad rozhovorom: najbližší termín s tlačidlom **Zrušiť termín** (červený, keď posledná správa
  od zákazníka obsahuje zrušiť, ruším, nestihnem, neprídem, presunúť), stav automatiky a tlačidlá
  **Vyradiť z automatiky** a **Odhlásiť zo všetkého** (dnd).
- Prílohy správ (fotky ako náhľad, iné súbory ako odkaz).
- Tú istú správu tomu istému človeku tým istým kanálom do 10 minút druhýkrát nepošle.
- Pri výpadku spojenia čítanie skúsi znova, odoslanie si najprv overí, či správa odišla.
- Kontrola oslovenia pred odoslaním, rozpísaný text patrí človeku, ktorému sa písal.
- Testy: server 18 kontrol s podvrhnutým GHL, stránka 17 kontrol v prehliadači. Naostro nasadené.
  Heslo konzoly nemáme, ostrý klik robí až Miriam.

## Termíny, texty, mená

- 🔴 `/contacts/{id}/appointments` ukazuje `status: "booked"` aj pri zrušenom termíne (overené na
  testovacom termíne). SMS deň vopred (potvrdenie-hovoru.js) a konzola preto berú stav z detailu
  `/calendars/events/appointments/{id}`.
- Kalendár krátkeho hovoru už bol nastavený od 2 hodín vopred. Stránky teraz ukazujú 3 najbližšie
  dni namiesto 5 (sloty.js, pred-zmenou-hovor.html, profil-rezervacia.js). Diagnostika ostáva 5.
- Nové texty (Miriamina veta „Za 10 minút mi povieš, s čím potrebuješ pomôcť…“): SMS a e-mail po
  rezervácii (Pred zmenou aj Plán), SMS deň vopred („ti volam na 10 minut“), pripomienka hodinu pred
  v oboch workflowoch: „Miriam Czompoly: o hodinu ti volam. Za 10 minut mi povies, s cim potrebujes
  pomoct, a ja ti navrhnem, ako dalej. Ak sa nieco zmenilo, odpis sem.“ (144 znakov).
- Formuláre ukladajú do krstného mena len prvé slovo, zvyšok do priezviska (`rozdelMeno`). Miriam
  v kalendári, na karte a v SMS vidí celé meno. 10 existujúcich kontaktov opravených.

## Kontakty z Miriaminej správy

- Žiadosť o vyradenie z adresára: kontakt zmazaný (GDPR), predtým overený e-mail.
- Zdravotné dôvody a „prepáčte omyl“: vyradené zo sekvencií.

## Otvorené

- Screenshot chybového okna z Miriaminho počítača (Jano ho nepreposlal).
- SMS o januárovej diagnostike z 2. 12. odišla inej zákazníčke, správnej neodišla. Miriam ju má
  poslať znova z rozhovoru správnej zákazníčky.
