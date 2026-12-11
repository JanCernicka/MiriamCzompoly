/* Konzola Miriam Czompoly (projekt konzola-miriamczompoly).
 * Zdroj: šablóna Prezentacia/konzola/_worker.js (posledná zmena 24. 8. 2026, konzola
 * nasadená 26. 8.) + karta Lievik z konzola/worker-doplnok.js. Od 26. 9. 2026 je zdroj
 * TU, v repe klienta. Nasadenie: konzola/nasad.sh. Tajomstvá (GHL_API_KEY,
 * GHL_LOCATION_ID, DEMO_TAG, KONZOLA_HESLO, PIPELINE_ID, STAT_HESLO, KALENDAR_ID,
 * KALENDARE_NAVIAC) sú v Cloudflare. Od 4. 10. 2026 vlastný sub-account Miriam, DEMO_TAG=*.
 */
/**
 * Konzola pre klienta. Cloudflare Pages worker.
 *
 * Klient cez ňu robí s GHL a do GHL samotného nikdy nevojde. Tri taby:
 * Konverzácie, Príležitosti, Prehľad.
 *
 *   POST /api/konverzacie   zoznam rozhovorov
 *   POST /api/sprava        správy jedného rozhovoru
 *   POST /api/odpovedz      odoslanie odpovede (tú istú správu do 10 minút druhýkrát nepošle)
 *   POST /api/zrus-termin   zrušenie termínu (pás „Hovor: …“ nad rozhovorom)
 *   POST /api/vyrad         vyradenie z automatiky alebo odhlásenie zo všetkého
 *   POST /api/prilezitosti  pipeline, stage a karty
 *   POST /api/presun        presun karty do iného stage
 *   POST /api/prehlad       čísla do prvého tabu
 *
 * 🔴 PIT nesmie byť v stránke, mal by ho ktokoľvek. Je v premennej prostredia
 *    (GHL_API_KEY) a volá sa odtiaľto, zo servera. To isté GHL_LOCATION_ID:
 *    keby chodilo z prehliadača, stačí ho v konzole prepísať a klient číta
 *    cudzí sub-account.
 *
 * 🔴 DEMO_TAG je izolácia demo konzol na zdieľanom sub-accounte. Kým ich na
 *    jednom účte visí viac, každá vidí VÝHRADNE kontakty so svojím tagom.
 *    Bez toho by si prospekt otvoril konverzácie a prečítal si, čo písal iný
 *    prospekt, aj s jeho číslom. Podrobne v KONZOLA-KLIENTA.md.
 *
 * 🔴 Prázdny alebo nenastavený DEMO_TAG znamená NIČ, nie VŠETKO. Keby
 *    znamenal všetko, zabudnutá premenná by potichu otvorila celý účet.
 *    Predvolený stav je zamknuté a API vráti zrozumiteľnú chybu.
 *
 * 🔴 &tags= na /conversations/search GHL TICHO IGNORUJE. Vráti 200 a rovnaký
 *    počet ako bez neho (overené 21.08.2026: 8, 8, 8 aj pre neexistujúci tag).
 *    Preto sa filtruje TU, na poli `tags`, ktoré je v každej konverzácii.
 */

const GHL = "https://services.leadconnectorhq.com";
const CAS_ZONA = "Europe/Bratislava";

/* Koľko sa ťahá z GHL na jedno načítanie. Demo aj bežný klient sa doň zmestia
   a ušetrí to stránkovanie. Keď to raz prestane stačiť, prejaví sa to ako
   chýbajúce staršie rozhovory, nie ako chyba, tak to sem píšem nahlas. */
const STROP = 100;

function json(o, s = 200) {
  return new Response(JSON.stringify(o), {
    status: s, headers: { "Content-Type": "application/json" },
  });
}

function hlavicky(env, version = "2021-07-28") {
  return {
    Authorization: `Bearer ${env.GHL_API_KEY}`,
    Version: version,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
}

async function ghl(env, cesta, moznosti = {}) {
  const r = await fetch(GHL + cesta, {
    ...moznosti,
    headers: { ...hlavicky(env, moznosti.version), ...(moznosti.headers || {}) },
  });
  const t = await r.text();
  let d = null;
  try { d = JSON.parse(t); } catch { d = t; }
  return { ok: r.ok, kod: r.status, d };
}

/* Kontakty jedným volaním namiesto jedného volania na človeka (8. 10. 2026).
   🔴 GHL dovolí 100 volaní za 10 sekúnd. Kalendár a príležitosti predtým brali
   kontakty po jednom (35 a 30 volaní) a pri rýchlom preklikávaní GHL vracalo 429.
   Vyhľadávanie podľa id vracia adresu v `address`, nie v `address1` ako GET na
   kontakt, preto sa to tu zjednotí. Overené 8. 10. 2026 na účte Miriam. */
async function kontaktyNaraz(env, ids) {
  const zoznam = [...new Set((ids || []).filter(Boolean))];
  const out = {};
  for (let i = 0; i < zoznam.length; i += 100) {
    const r = await ghl(env, "/contacts/search", { method: "POST", body: JSON.stringify({
      locationId: env.GHL_LOCATION_ID, pageLimit: 100,
      filters: [{ field: "id", operator: "eq", value: zoznam.slice(i, i + 100) }] }) });
    if (!r.ok) continue;
    for (const c of ((r.d || {}).contacts || [])) {
      if (c && c.id) out[c.id] = { ...c, address1: c.address1 || c.address || "" };
    }
  }
  return out;
}

/* Kedy chce začať a rozpočet z lievika „Plán od Miriam“ (Jano 4. 11.: „aby pri každom bol vidieť
   rozpočet“, 5. 11.: „okrem rozpočtu aj kedy chcú začať, v konverzáciách, príležitostiach aj v kalendári“).
   Pole plan_odpovede je súhrn 6 odpovedí oddelený „ · “ v poradí PLAN_OTAZKY: kedy je 5., rozpočet 6.
   Kto prišiel inou cestou, pole nemá a nič sa neukáže. */
const POLE_PLAN_ODPOVEDE = "9O2Gvt0FaNwkO8X1dolm";
function planKontaktu(c) {
  const v = String((((c || {}).customFields || []).find((f) => f.id === POLE_PLAN_ODPOVEDE) || {}).value || "");
  const casti = v.split(" · ").map((x) => x.trim()).filter(Boolean);
  return casti.length === PLAN_OTAZKY.length ? { kedy: casti[4], rozpocet: casti[5] } : { kedy: "", rozpocet: "" };
}

/* ── zámok ────────────────────────────────────────────────────────────── */

function heslomOk(env, telo) {
  const ma = String((telo && telo.heslo) || "");
  const treba = String(env.KONZOLA_HESLO || "");
  return treba.length > 0 && ma === treba;
}

/* Tag, ktorým je táto konzola oddelená od ostatných na tom istom účte.
   Vracia null, keď nie je nastavený, a to znamená zamknuté. */
function demoTag(env) {
  const t = String(env.DEMO_TAG || "").trim().toLowerCase();
  return t.length ? t : null;
}

/* 🔴 `tag === "*"` prepustí VŠETKO (vlastný sub-account klienta, ako DKP). Kontroluje
   sa tu, na jednom mieste, aby sa na to nedalo zabudnúť v niektorom z volaní. */
function maTag(tagy, tag) {
  if (tag === "*") return true;
  return (tagy || []).some((x) => String(x).trim().toLowerCase() === tag);
}

/* ── konverzácie ──────────────────────────────────────────────────────── */

/* Nevybavené a hľadanie (8. 10. 2026, podľa konzoly DKP).
   `filter: "nevybavene"` = len neprečítané (GHL `status=unread`), inak všetky.
   `hladaj` = časť mena, číslo alebo e-mail (GHL `query`, od dvoch znakov). Hľadá vo
   VŠETKÝCH konverzáciách, nielen v posledných sto (8. 10. ich bolo 117).
   🔴 Číslo s medzerami GHL nenájde, preto sa z neho nechajú len číslice a plus. */
function upravHladanie(q) {
  const s = String(q || "").replace(/\s+/g, " ").trim().slice(0, 60);
  return /^[\d\s+()\/.-]+$/.test(s) ? s.replace(/[^\d+]/g, "") : s;
}

async function konverzacie(env, telo = {}) {
  const tag = demoTag(env);
  const hladaj = upravHladanie(telo.hladaj);
  const nevybavene = telo.filter === "nevybavene" && hladaj.length < 2;
  let q = `/conversations/search?locationId=${env.GHL_LOCATION_ID}&limit=${STROP}`;
  if (nevybavene) q += "&status=unread";
  if (hladaj.length >= 2) q += `&query=${encodeURIComponent(hladaj)}`;
  const [r, n] = await Promise.all([
    ghl(env, q),
    ghl(env, `/conversations/search?locationId=${env.GHL_LOCATION_ID}&limit=${STROP}&status=unread`),
  ]);
  if (!r.ok) return json({ ok: false, error: "GHL nedalo konverzácie", kod: r.kod }, 502);

  const moje = ((r.d || {}).conversations || []).filter((k) => maTag(k.tags, tag));
  // rozpočet pri každom (jedno volanie na najviac 100 kontaktov); keď zlyhá, zoznam ide aj bez neho
  let kontakty = {};
  try { kontakty = await kontaktyNaraz(env, moje.map((k) => k.contactId)); } catch (e) { kontakty = {}; }
  // 🔴 Zoznam z konverzácií s tagom konzoly, nie `total` celého účtu (demo konzola by ho prezradila).
  //    Stránka z neho ráta počet na záložke a vynechá práve vybavené, kým ich GHL nedobehne.
  const nevybaveni = n.ok
    ? ((n.d || {}).conversations || []).filter((k) => maTag(k.tags, tag) && (k.unreadCount || 0) > 0)
        .map((k) => ({ contactId: k.contactId, kedy: k.lastMessageDate || k.dateUpdated || "" }))
    : [];

  return json({
    ok: true,
    filter: nevybavene ? "nevybavene" : "vsetky",
    hladaj, nevybaveni,
    konverzacie: moje
      .filter((k) => !nevybavene || (k.unreadCount || 0) > 0)
      .map((k) => ({
        contactId: k.contactId,
        meno: k.fullName || k.contactName || k.companyName || "Bez mena",
        firma: k.companyName || "",
        tel: k.phone || "",
        email: k.email || "",
        // Náhľad bez citácie predošlého e-mailu a bez CSS zo starých pokazených e-mailov.
        posledna: bezCss(String(k.lastMessageBody || "").replace(HLAVICKA_CITACIE, "").replace(HLAVICKA_NAHLAD, "")),
        kedy: k.lastMessageDate || k.dateUpdated || "",
        smer: k.lastMessageDirection || "",
        neprecitane: k.unreadCount || 0,
        ...planKontaktu(kontakty[k.contactId]),
      })).sort((a, b) => String(b.kedy).localeCompare(String(a.kedy))),
  });
}

/* Vybavené (8. 10. 2026, podľa konzoly DKP): rozhovor sa v GHL označí ako prečítaný
   a zmizne z nevybavených. Samotné otvorenie ho neoznačí, aby nezmizol skôr,
   než ho niekto vybaví. */
async function oznacVybavene(env, cid) {
  const h = await ghl(env, `/conversations/search?locationId=${env.GHL_LOCATION_ID}&contactId=${cid}`);
  if (!h.ok) return { ok: false, error: "GHL nedalo konverzácie" };
  for (const { id } of ((h.d || {}).conversations || [])) {
    const g = await ghl(env, `/conversations/${id}`);
    if (!g.ok) return { ok: false, error: "GHL nedalo konverzáciu" };
    if (((g.d || {}).unreadCount || 0) === 0) continue;
    const p = await ghl(env, `/conversations/${id}`, { method: "PUT",
      body: JSON.stringify({ locationId: env.GHL_LOCATION_ID, unreadCount: 0 }) });
    if (!p.ok) return { ok: false, error: "GHL zmenu neprijalo" };
    // 🔴 200 nie je dôkaz, prečítaj späť.
    const s = await ghl(env, `/conversations/${id}`);
    if (!s.ok || ((s.d || {}).unreadCount || 0) !== 0) {
      return { ok: false, error: "GHL stále hlási neprečítané" };
    }
  }
  return { ok: true, neprecitane: 0, teraz: new Date().toISOString() };
}

async function vybavene(env, telo) {
  const tag = demoTag(env);
  const cid = String(telo.contactId || "");
  if (!/^[A-Za-z0-9_-]{10,40}$/.test(cid)) return json({ ok: false, error: "chýba kontakt" }, 400);
  // 🔴 To isté overenie ako pri čítaní, contactId chodí z prehliadača.
  const k = await ghl(env, `/contacts/${cid}`);
  if (!k.ok) return json({ ok: false, error: "kontakt sa nenašiel" }, 404);
  if (!maTag(((k.d || {}).contact || {}).tags, tag)) {
    return json({ ok: false, error: "tento rozhovor sem nepatrí" }, 403);
  }
  const v = await oznacVybavene(env, cid);
  return json(v, v.ok ? 200 : 502);
}

/* Čo z konverzácie je správa a čo len udalosť.

   🔴 Rozhoduje sa podľa `messageType`, teda podľa REŤAZCA, nie podľa čísla
   v `type`. Čísla, ktoré GHL naozaj vracia, sa nezhodujú s tým, čo je po
   internete: v tomto účte je 28 príležitosť, 29 živý chat a 31 termín,
   pričom verejné zoznamy tvrdia niečo iné. Reťazec je čitateľný a nemení sa.

   🔴 Do konverzácie padajú aj systémové záznamy. Keby sa vykreslili ako
   správy, klientovi by sa v chate zjavilo „Opportunity created" a nevedel by,
   čo to je. Idú von ako `druh: "udalost"`, čiže tenký riadok, nie bublina. */
const KANALY = {
  TYPE_SMS: "sms",
  TYPE_CUSTOM_SMS: "sms",
  TYPE_CAMPAIGN_SMS: "sms",
  TYPE_SMS_REVIEW_REQUEST: "sms",
  TYPE_EMAIL: "email",
  TYPE_CUSTOM_EMAIL: "email",
  TYPE_CAMPAIGN_EMAIL: "email",
  TYPE_LIVE_CHAT: "chat",
  TYPE_WEBCHAT: "chat",
  TYPE_FACEBOOK: "fb",
  TYPE_CAMPAIGN_FACEBOOK: "fb",
  TYPE_INSTAGRAM: "ig",
  TYPE_WHATSAPP: "whatsapp",
  TYPE_GMB: "gmb",
  TYPE_CAMPAIGN_GMB: "gmb",
  TYPE_REVIEW: "recenzia",
};
const NAZVY_KANALOV = {
  sms: "SMS", email: "E-mail", chat: "Chat na webe", fb: "Messenger",
  ig: "Instagram", whatsapp: "WhatsApp", gmb: "Google", recenzia: "Recenzia",
};
/* Kam sa cez `POST /conversations/messages` naozaj dá odpísať. Recenzia
   a Google sa odtiaľto poslať nedajú, tie ostávajú len na čítanie. */
const POSIELATELNE = {
  sms: "SMS", email: "Email", chat: "Live_Chat",
  fb: "FB", ig: "IG", whatsapp: "WhatsApp",
};
const UDALOSTI = {
  TYPE_ACTIVITY_INVOICE: "Faktúra",
  TYPE_ACTIVITY_PAYMENT: "Platba",
  TYPE_ACTIVITY_OPPORTUNITY: "Zákazka",
  TYPE_ACTIVITY_APPOINTMENT: "Termín",
  TYPE_ACTIVITY_CONTACT: "Kontakt",
  TYPE_LIVE_CHAT_INFO_MESSAGE: "Chat",
  TYPE_CALL: "Hovor",
};

/* Čísla kanálov, ktoré GHL dáva v `messageTypes` na konverzácii. Sú to tie
   isté hodnoty ako v `type`, len zoskupené, takže z nich vieme povedať, čo
   ten rozhovor naozaj obsahuje. Čo tu nie je, konzola neponúkne. */
const CISLA_KANALOV = { 2: "sms", 3: "email", 29: "chat", 30: "chat",
                        11: "fb", 18: "ig", 19: "whatsapp", 15: "gmb" };

/* 🔴 V tele e-mailu GHL vracia aj pätičku s odhlasovacím odkazom a v ňom
   podpísaný token na pár riadkov. V chate to je stena náhodných znakov, ktorá
   s rozhovorom nesúvisí a zaberie viac miesta než samotná správa. Preto sa
   odreže. Kontroluje sa aj slovenská verzia, lebo naše šablóny sú po slovensky. */
function ocistiEmail(text) {
  let t = String(text || "");
  const rezy = [
    /If you no longer wish to receive these emails[\s\S]*$/i,
    /Ak (si )?už nechcete dostávať[\s\S]*$/i,
    /Odhlásiť sa[\s\S]*$/i,
    /\[https?:\/\/[^\]]*unsubscribe[^\]]*\][\s\S]*$/i,
  ];
  for (const r of rezy) t = t.replace(r, "");
  return t.trim();
}

/* 🔴 E-MAILOVÉ VLÁKNO JE V GHL JEDEN ZÁZNAM (Gabriela, 7. 11. 2026).
   Keď človek odpíše na náš e-mail, GHL nepridá novú správu. Pridá id odpovede
   do `meta.email.messageIds` existujúceho záznamu, `direction` prepne na
   inbound, ale `body` nechá z PRVÉHO e-mailu vlákna, teda z nášho. Konzola tak
   ukázala náš starý e-mail ako jej odpoveď a jej text („Ďakujem, perfektne!“)
   nebol nikde, len v náhľade v zozname. Preto sa každý e-mail vlákna číta
   zvlášť cez /conversations/messages/email/{id} a z odpovede ostane len to,
   čo napísala, bez citácie nášho e-mailu. */
const STROP_EMAILOV = 16;   // koľko e-mailov z vlákien najviac dočítať (limit volaní workera)

function htmlNaText(h) {
  return String(h || "")
    .replace(/<(head|style|script|title)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, "&")
    .replace(/[ \t ]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

/* Citácia predošlého e-mailu: Gmail (gmail_quote), Apple Mail a Outlook
   (blockquote, divRplyFwdMsg), a pre istotu aj textová hlavička „Dňa … napísal(a):“. */
const HLAVICKA_CITACIE = /(^|\n)[ \t>]*(Dňa|Dne|On|Am|Le|El|W dniu)\s[^\n]{3,250}?(napísal|napísala|napsal|napsala|wrote|schrieb|a écrit|escribió|napisał)[\s\S]*$/i;
// Náhľad v zozname je skrátený, „napísal(a):“ v ňom často už nie je. Stačí riadok „Dňa … 2026“.
const HLAVICKA_NAHLAD = /(^|\n)[ \t>]*(Dňa|Dne|On|Am|Le|El)\s[^\n]{0,40}\d{4}[\s\S]*$/i;
function bezCitacie(html) {
  let h = String(html || "");
  const znacky = [/<div[^>]*class="[^"]*gmail_quote/i, /<blockquote/i, /<div[^>]*id="(divRplyFwdMsg|appendonsend)"/i,
                  /<hr[^>]*id="stopSpelling"/i, /-{2,}\s*(Original Message|Pôvodná správa|Pôvodní zpráva)/i];
  for (const r of znacky) { const i = h.search(r); if (i >= 0) h = h.slice(0, i); }
  let t = htmlNaText(h).replace(HLAVICKA_CITACIE, "");
  t = t.replace(/(\n>[^\n]*)+\s*$/, "");   // riadky citácie s „>“ na konci
  return t.trim();
}

/* Starý pokazený e-mail (pred 7. 11. 2026) má na začiatku textu blok CSS. Pri
   čítaní rozhovoru je to len šum, preto sa odsekom, ktoré sú CSS, nedá miesto. */
function bezCss(text) {
  const odseky = String(text || "").split(/\n\s*\n/);
  while (odseky.length > 1 && /[{}]/.test(odseky[0]) && /;|!important/.test(odseky[0])) odseky.shift();
  return odseky.join("\n\n").trim();
}

function bezRe(p) { return String(p || "").replace(/^\s*((re|odp|aw|fw|fwd|vs)\s*:\s*)+/i, "").trim(); }

function prelozStav(m) {
  // 🔴 Naplánovaná správa má `scheduled` aj potom, čo ju brána odošle.
  //    Overené 21.08.2026: odišla o 08:00 a o 45 minút mala stále scheduled.
  //    Preto sa nikdy nepíše „nedoručené", to by klienta vyplašilo zbytočne.
  const s = String(m.status || "").toLowerCase();
  if (s === "delivered") return "doručené";
  if (s === "sent") return "odoslané";
  if (s === "scheduled" || s === "pending") return "odosiela sa";
  if (s === "failed" || s === "undelivered") return "neodišlo";
  return "";
}

/* GHL píše tieto hlášky po anglicky. V slovenskej konzole nemá klient čítať
   „Opportunity updated" a hádať, čo to znamená. Čo nepoznáme, ide von len ako
   názov udalosti, radšej stroho než po anglicky. */
const HLASKY = {
  "opportunity created": "Zákazka vytvorená",
  "opportunity updated": "Zákazka upravená",
  "opportunity status updated": "Zákazka zmenila stav",
  "your chat has ended": "Chat ukončený",
  "new invoice sent": "Faktúra odoslaná",
  "payment received": "Platba prijatá",
};
function popisUdalosti(typ, telo) {
  const t = String(telo || "").trim().toLowerCase();
  return HLASKY[t] || UDALOSTI[typ];
}

/* Prílohy správy (11. 12. 2026). Miriam 10. 12.: „v konzole sa asi fotky nezobrazia“. GHL dáva
   `attachments` ako zoznam adries (fotky z Instagramu, MMS, prílohy e-mailov), niekedy ako objekty
   s `url`. Adresy nemajú príponu, preto stránka skúsi obrázok a keď to nie je obrázok, ukáže odkaz. */
function prilohyZ(a) {
  return (Array.isArray(a) ? a : [])
    .map((x) => typeof x === "string" ? x : (x && (x.url || x.link || x.href)) || "")
    .filter((u) => /^https:\/\//i.test(u)).slice(0, 12);
}

/* Budúce termíny kontaktu (aj tie, čo začali pred hodinou), bez zrušených. Na pás „Hovor: …“
   s tlačidlom Zrušiť termín. Miriam 9. 12.: keď kontakt zruší hovor cez SMS, musí sa zrušiť aj
   termín, inak mu príde pripomienka. Pripomienky zastaví workflow „zrušený hovor“ sám. */
async function buduceTerminy(env, cid) {
  const r = await ghl(env, `/contacts/${cid}/appointments`);
  if (!r.ok) return [];
  const od = Date.now() - 3600000;
  const buduce = (((r.d || {}).events) || [])
    .map((e) => ({ id: e.id, zaciatok: e.startTime, nazov: e.title || "", kalendar: e.calendarId || "" }))
    .filter((e) => msZo(e.zaciatok) >= od)
    .sort((a, b) => msZo(a.zaciatok) - msZo(b.zaciatok)).slice(0, 3);
  // 🔴 Zoznam ukazuje `status: "booked"` aj pri zrušenom termíne (overené 11. 12. 2026). Stav je len v detaile.
  const detaily = await Promise.all(buduce.map((e) =>
    ghl(env, `/calendars/events/appointments/${e.id}`, { version: "2021-04-15" }).catch(() => ({ ok: false }))));
  return buduce.filter((e, i) => {
    const d = detaily[i].ok ? ((detaily[i].d || {}).appointment || {}) : {};
    return detaily[i].ok && !["cancelled", "canceled", "invalid", "noshow"].includes(String(d.appointmentStatus || "").toLowerCase());
  });
}

/* POST /api/zrus-termin {contactId, terminId}: zruší termín v GHL. Termín musí patriť tomuto
   kontaktu a kontakt musí patriť konzole. Stav sa číta späť, 200 nie je dôkaz. */
async function zrusTermin(env, telo) {
  const cid = String(telo.contactId || ""), tid = String(telo.terminId || "");
  if (!cid || !tid) return json({ ok: false, error: "chýba kontakt alebo termín" }, 400);
  const k = await ghl(env, `/contacts/${cid}`);
  if (!k.ok || !maTag(((k.d || {}).contact || {}).tags, demoTag(env))) return json({ ok: false, error: "kontakt sem nepatrí" }, 403);
  const a = await ghl(env, `/calendars/events/appointments/${tid}`, { version: "2021-04-15" });
  const e = a.ok ? (((a.d || {}).appointment) || ((a.d || {}).event) || a.d || {}) : {};
  if (!a.ok || e.contactId !== cid) return json({ ok: false, error: "termín k tomuto kontaktu nepatrí" }, 403);
  const p = await ghl(env, `/calendars/events/appointments/${tid}`, { method: "PUT", version: "2021-04-15",
    body: JSON.stringify({ appointmentStatus: "cancelled" }) });
  if (!p.ok) return json({ ok: false, error: "GHL zrušenie neprijalo", detail: p.d }, 502);
  const z = await ghl(env, `/calendars/events/appointments/${tid}`, { version: "2021-04-15" });
  const st = String((((z.d || {}).appointment) || ((z.d || {}).event) || z.d || {}).appointmentStatus || "").toLowerCase();
  if (st !== "cancelled") return json({ ok: false, error: "GHL termín stále vedie ako platný" }, 502);
  await ghl(env, `/contacts/${cid}/notes`, { method: "POST",
    body: JSON.stringify({ body: `Termín ${kratkyTermin(msZo(e.startTime))} zrušený v konzole (${terazText()}).` }) }).catch(() => {});
  return json({ ok: true });
}

/* POST /api/vyrad {contactId, ako}: Miriam 9. 12.: „ja ju asi neviem vyradiť niekde tu“.
     ako = "automatika"  značky odpisal + zastav-sekvencie, GHL workflow „Odpísal: zastaviť všetky
                         sekvencie (Claude)“ ho vyradí zo všetkých sekvencií, osobne sa písať dá ďalej
     ako = "vsetko"      to isté a navyše zákaz všetkých kanálov (dnd), GHL mu potom nič nepošle */
async function vyrad(env, telo) {
  const cid = String(telo.contactId || ""), ako = String(telo.ako || "");
  if (!cid || !["automatika", "vsetko"].includes(ako)) return json({ ok: false, error: "chýba kontakt alebo spôsob" }, 400);
  const k = await ghl(env, `/contacts/${cid}`);
  if (!k.ok || !maTag(((k.d || {}).contact || {}).tags, demoTag(env))) return json({ ok: false, error: "kontakt sem nepatrí" }, 403);
  const t = await ghl(env, `/contacts/${cid}/tags`, { method: "POST", body: JSON.stringify({ tags: ["odpisal", "zastav-sekvencie"] }) });
  if (!t.ok) return json({ ok: false, error: "GHL značky neprijalo" }, 502);
  if (ako === "vsetko") {
    const d = await ghl(env, `/contacts/${cid}`, { method: "PUT", body: JSON.stringify({ dnd: true }) });
    if (!d.ok) return json({ ok: false, error: "GHL zákaz kanálov neprijalo" }, 502);
  }
  const s = await ghl(env, `/contacts/${cid}`);
  const c = (s.d || {}).contact || {};
  const ok = (c.tags || []).map((x) => String(x).toLowerCase()).includes("odpisal") && (ako !== "vsetko" || c.dnd === true);
  if (!ok) return json({ ok: false, error: "GHL zmenu neuložilo" }, 502);
  await ghl(env, `/contacts/${cid}/notes`, { method: "POST", body: JSON.stringify({ body:
    (ako === "vsetko" ? "Odhlásený zo všetkého v konzole" : "Vyradený z automatiky v konzole") + ` (${terazText()}).` }) }).catch(() => {});
  return json({ ok: true, automatika: ako === "vsetko" ? "odhlaseny" : "zastavena" });
}

/* Rovnaký text tomu istému človeku tým istým kanálom za posledných 10 minút? (11. 12. 2026)
   9. 12. odišla jedna odpoveď trikrát: prehliadač stratil spojenie, konzola ukázala chybu,
   Miriam to skúsila znova, ale GHL správu zakaždým poslal. */
const bezHtml = (x) => String(x || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim().toLowerCase();
async function uzOdoslane(env, cid, kanal, text) {
  const h = await ghl(env, `/conversations/search?locationId=${env.GHL_LOCATION_ID}&contactId=${cid}`);
  const konv = ((h.d || {}).conversations || [])[0];
  if (!konv) return false;
  const m = await ghl(env, `/conversations/${konv.id}/messages?limit=15`, { version: "2021-04-15" });
  const hladam = bezHtml(text).slice(0, 300), od = Date.now() - 10 * 60000;
  const druh = kanal === "Email" ? "email" : "sms";
  return ((((m.d || {}).messages) || {}).messages || []).some((s) =>
    s.direction === "outbound" && KANALY[s.messageType] === druh && Date.parse(s.dateAdded || "") >= od &&
    bezHtml(s.body).slice(0, 300) === hladam);
}

async function sprava(env, telo) {
  const tag = demoTag(env);
  const cid = String(telo.contactId || "");
  if (!cid) return json({ ok: false, error: "chýba kontakt" }, 400);

  // 🔴 Overiť tag ZNOVA. Zoznam sa dá obísť, contactId chodí z prehliadača.
  const k = await ghl(env, `/contacts/${cid}`);
  if (!k.ok) return json({ ok: false, error: "kontakt sa nenašiel" }, 404);
  if (!maTag((k.d.contact || {}).tags, tag)) {
    return json({ ok: false, error: "tento rozhovor sem nepatrí" }, 403);
  }

  const h = await ghl(env, `/conversations/search?locationId=${env.GHL_LOCATION_ID}&contactId=${cid}`);
  const konv = ((h.d || {}).conversations || [])[0];
  if (!konv) return json({ ok: true, meno: "", spravy: [] });

  const [m, f, pl] = await Promise.all([
    ghl(env, `/conversations/${konv.id}/messages?limit=${STROP}`, { version: "2021-04-15" }),
    formulare(env, cid),
    planOtazky(env, cid).catch(() => []),
  ]);
  const zoznam = ((m.d || {}).messages || {}).messages || [];

  // Vlákna s odpoveďou: e-maily sa dočítajú zvlášť, od najnovších, najviac STROP_EMAILOV.
  const naDocitanie = [];
  for (const s of zoznam) {
    const ids = (((s.meta || {}).email || {}).messageIds || []);
    if (KANALY[s.messageType] === "email" && (ids.length > 1 || s.direction === "inbound")) {
      if (naDocitanie.length + ids.length > STROP_EMAILOV) break;
      naDocitanie.push(...ids);
    }
  }
  const emaily = {};
  await Promise.all(naDocitanie.map(async (id) => {
    const r = await ghl(env, `/conversations/messages/email/${id}`, { version: "2021-04-15" });
    const e = r.ok ? ((r.d || {}).emailMessage || r.d) : null;
    if (e && e.id) emaily[id] = e;
  }));

  const von = [];
  for (const s of zoznam.slice().reverse()) {
    const kanal = KANALY[s.messageType];
    const ids = (((s.meta || {}).email || {}).messageIds || []);
    if (kanal === "email" && ids.length && ids.every((id) => emaily[id])) {
      const predmetVlakna = bezRe(((s.meta || {}).email || {}).subject || "");
      ids.forEach((id, i) => {
        const e = emaily[id], prichadza = e.direction === "inbound";
        const text = prichadza ? bezCitacie(e.body)
          : ocistiEmail(bezCss(i === 0 ? s.body : htmlNaText(e.body)));
        const prilohy = prilohyZ(e.attachments).concat(i === 0 ? prilohyZ(s.attachments) : []);
        if (!text && !prilohy.length) return;
        von.push({
          druh: "sprava", kanal, smer: e.direction || s.direction, text, prilohy,
          // Pri odpovedi nie celý predmet, len jedna veta, na čo odpovedá (Jano 7. 11.).
          predmet: prichadza ? "" : (bezRe(e.subject) || predmetVlakna),
          odpovedNa: prichadza && (i > 0 || /^\s*(re|odp|aw)\s*:/i.test(e.subject || "")) ? predmetVlakna : "",
          emailId: id, kedy: e.dateAdded || s.dateAdded, stav: prichadza ? "" : prelozStav(e.status ? e : s),
        });
      });
      continue;
    }
    if (kanal) {
      const text = kanal === "email"
        ? ocistiEmail(bezCss(s.body))
        : String(s.body || "").trim();
      const predmet = ((s.meta || {}).email || {}).subject || "";
      const prilohy = prilohyZ(s.attachments);
      if (!text && !predmet && !prilohy.length) continue;
      von.push({
        druh: "sprava", kanal, smer: s.direction, text, prilohy,
        predmet,
        // Na odpoveď do toho istého vlákna treba id E-MAILOVEJ správy,
        // nie id záznamu v konverzácii. Sú to dve rôzne id.
        emailId: (((s.meta || {}).email || {}).messageIds || [])[0] || "",
        kedy: s.dateAdded, stav: prelozStav(s),
      });
    } else if (UDALOSTI[s.messageType]) {
      von.push({ druh: "udalost", kedy: s.dateAdded,
                 text: popisUdalosti(s.messageType, s.body) });
    }
  }
  for (const x of f) von.push(x);
  for (const x of pl) von.push(x);
  von.sort((a, b) => String(a.kedy).localeCompare(String(b.kedy)));

  const c = k.d.contact || {};
  const tagy = (c.tags || []).map((t) => String(t).toLowerCase());
  return json({
    ok: true,
    meno: `${c.firstName || ""} ${c.lastName || ""}`.trim() || c.companyName || "Bez mena",
    tel: c.phone || "", email: c.email || "",
    terminy: await buduceTerminy(env, cid).catch(() => []),
    automatika: c.dnd ? "odhlaseny" : tagy.includes("odpisal") ? "zastavena" : "bezi",
    ...planKontaktu(c),
    kanaly: dostupneKanaly(c, konv, von),
    neprecitane: konv.unreadCount || 0,
    spravy: von,
  });
}

/* Ktoré kanály má konzola pri tomto človeku vôbec ponúknuť.

   Je to to isté pravidlo ako v GHL: čo pri kontakte nemáme, to sa ani
   nezobrazí. Bez čísla nie je SMS, bez e-mailu nie je e-mail, a do Messengeru
   alebo na Instagram sa dá odpísať len tam, kde už nejaká správa prišla,
   lebo bez existujúceho vlákna nie je komu.

   🔴 `messageTypes` na konverzácii je zoznam čísel, nie reťazcov, a nie je
   úplný, keď je vlákno staré. Preto sa berie aj z toho, čo v rozhovore naozaj
   leží. */
function dostupneKanaly(kontakt, konv, spravy) {
  const su = new Set();
  if (String(kontakt.phone || "").trim()) su.add("sms");
  if (String(kontakt.email || "").trim()) su.add("email");
  for (const n of (konv.messageTypes || [])) {
    const k = CISLA_KANALOV[n];
    if (k) su.add(k);
  }
  for (const s of spravy) if (s.druh === "sprava") su.add(s.kanal);

  const dnd = !!kontakt.dnd;
  return [...su].map((k) => ({
    kod: k,
    nazov: NAZVY_KANALOV[k] || k,
    // Recenzia a Google sa odtiaľto poslať nedajú, ostávajú na čítanie.
    posielatelne: !dnd && !!POSIELATELNE[k],
  }));
}

/* Vyplnené formuláre patria do rozhovoru rovnako ako správy. Klient chce
   vidieť, čo mu človek napísal do formulára, nie to hľadať inde.

   🔴 `contactId` v query GHL TICHO IGNORUJE. Vráti 200 a všetky odoslania
   lokácie. Overené 21.08.2026. Filtruje sa preto tu. */
async function formulare(env, contactId) {
  const r = await ghl(env, `/forms/submissions?locationId=${env.GHL_LOCATION_ID}&limit=${STROP}`);
  if (!r.ok) return [];
  return ((r.d || {}).submissions || [])
    .filter((s) => s.contactId === contactId)
    .map((s) => {
      const iné = s.others || {};
      const polia = Object.entries(iné)
        .filter(([k, v]) => typeof v !== "object" && v !== null && v !== ""
          && !TECHNICKE.has(k))
        .map(([k, v]) => ({ nazov: nazovPola(k), hodnota: String(v) }));
      return { druh: "formular", nazov: s.name || "Formulár",
               kedy: s.createdAt || s.dateAdded || "", polia };
    });
}

/* Otázky z lievika „Plán od Miriam“ (/profil, 3. 11. 2026). Nie sú to formuláre GHL: web ich
   zapíše do poznámky kontaktu („Test na /profil, skupina: …“), preto ich formulare() nevidí a Jano
   v rozhovore nevidel, čo človek vyplnil. Jedna poznámka = jedno odoslanie.
   🔴 Poradie odpovedí v riadku „Odpovede:“ je poradie otázok v assets/js/profil-data.js (OTAZKY).
   Keď sa tam otázka pridá alebo presunie, treba zmeniť aj PLAN_OTAZKY, inak sa ukáže jeden riadok. */
const PLAN_OTAZKY = ["Miestnosť", "Čo jej prekáža najviac", "Čo chce ponechať", "Ako sa tam chce cítiť",
  "Kedy chce začať", "Rozpočet"];
const PLAN_SKUPINY = { horuci: "horúca, ponúknutý hovor k plánu", vlazny: "vlažná, plán išiel e-mailom",
  ostatni: "studená, plán išiel e-mailom",
  // od 5. 11. píše /api/profil do poznámky slovný názov („skupina: studená“), staršie poznámky majú kód
  "horúca": "horúca, ponúknutý hovor k plánu", "vlažná": "vlažná, plán išiel e-mailom", "studená": "studená, plán išiel e-mailom" };
async function planOtazky(env, cid) {
  const n = await ghl(env, `/contacts/${cid}/notes`);
  if (!n.ok) return [];
  return planZPoznamok(((n.d || {}).notes) || []);
}
const JE_PLAN = (x) => /^Test na \/profil/.test(String((x || {}).body || ""));
function planZPoznamok(poznamky) {
  return poznamky
    .filter(JE_PLAN)
    .map((x) => {
      const t = String(x.body || "");
      const riadok = (zac) => (t.split("\n").find((r) => r.startsWith(zac)) || "").slice(zac.length).trim();
      const polia = [];
      const sk = ((t.match(/skupina: ([^.\n]+)/) || [])[1] || "").trim();
      if (sk) polia.push({ nazov: "Skupina", hodnota: PLAN_SKUPINY[sk] || sk });
      const odp = riadok("Odpovede:").split(" · ").filter(Boolean);
      if (odp.length === PLAN_OTAZKY.length) odp.forEach((h, i) => polia.push({ nazov: PLAN_OTAZKY[i], hodnota: h }));
      else if (odp.length) polia.push({ nazov: "Odpovede", hodnota: odp.join(" · ") });
      const reklama = (t.match(/Reklama: ([^\s(]+)/) || [])[1];
      const zdroj = ((t.match(/Zdroj: ([^\n]+)/) || [])[1] || "").replace(/\.$/, "");
      polia.push({ nazov: "Odkiaľ prišla", hodnota: reklama ? `reklama ${reklama}` : zdroj || "nevedno" });
      const plan = riadok("Plán:");
      if (plan) polia.push({ nazov: "Plán", hodnota: plan });
      return { druh: "formular", nazov: "Otázky Plán od Miriam", kedy: x.dateAdded || "", polia };
    });
}

/* Detail karty v Príležitostiach (7. 11. 2026, Jano: „hocikde na kartičku kliknem, tak sa otvorí,
   a tam budú detaily všetky, všetko, čo o ňom viem“). Jedno volanie na všetko o kontakte:
   údaje, čo vyplnil (otázky plánu aj formuláre GHL), termíny a poznámky.
   🔴 Tag sa overuje ZNOVA, contactId chodí z prehliadača (rovnako ako /api/sprava). */
async function karta(env, telo) {
  const tag = demoTag(env);
  const cid = String(telo.contactId || "");
  if (!cid) return json({ ok: false, error: "chýba kontakt" }, 400);
  const k = await ghl(env, `/contacts/${cid}`);
  if (!k.ok) return json({ ok: false, error: "kontakt sa nenašiel" }, 404);
  const c = k.d.contact || {};
  if (!maTag(c.tags, tag)) return json({ ok: false, error: "táto karta sem nepatrí" }, 403);

  const [f, n, a, kal] = await Promise.all([
    formulare(env, cid).catch(() => []),
    ghl(env, `/contacts/${cid}/notes`),
    ghl(env, `/contacts/${cid}/appointments`),
    ghl(env, `/calendars/?locationId=${env.GHL_LOCATION_ID}`, { version: "2021-04-15" }),
  ]);
  const poznamky = ((n.d || {}).notes) || [];
  const vyplnene = [...planZPoznamok(poznamky), ...f]
    .sort((x, y) => String(y.kedy).localeCompare(String(x.kedy)));

  const nazvyKal = {};
  for (const x of (((kal.d || {}).calendars) || [])) nazvyKal[x.id] = x.name || "";
  const teraz = Date.now();
  const terminy = (((a.d || {}).events) || [])
    .map((e) => {
      const ms = msZo(e.startTime);
      const stav = String(e.appointmentStatus || e.appoinmentStatus || e.status || "").toLowerCase();
      return Number.isFinite(ms) ? { ms, kedy: kratkyTermin(ms), co: nazvyKal[e.calendarId] || e.title || "Termín",
        zruseny: stav === "cancelled", neprisiel: stav === "noshow", minuly: ms < teraz - 3 * 3600e3 } : null;
    })
    .filter(Boolean)
    .sort((x, y) => (x.minuly - y.minuly) || (x.minuly ? y.ms - x.ms : x.ms - y.ms));

  // Ostatné poznámky bez riadkov s odpoveďami a odkazom, tie sú už vyššie v odpovediach.
  const ine = poznamky.filter((x) => !JE_PLAN(x))
    .map((x) => ({ kedy: x.dateAdded || "", text: String(x.body || "").split("\n")
      .filter((r) => !/^(Odpovede|Plán):/.test(r.trim())).join("\n").trim().slice(0, 700) }))
    .filter((x) => x.text)
    .sort((x, y) => String(y.kedy).localeCompare(String(x.kedy)))
    .slice(0, 8);

  return json({
    ok: true,
    meno: `${c.firstName || ""} ${c.lastName || ""}`.trim() || c.companyName || "Bez mena",
    email: c.email || "", tel: c.phone || "",
    adresa: [c.address1, [c.postalCode, c.city].filter(Boolean).join(" ")].filter(Boolean).join(", "),
    vytvoreny: c.dateAdded || "", zdroj: c.source || "",
    ...planKontaktu(c),
    vyplnene, terminy, poznamky: ine,
  });
}

/* 🔴 `others` nesie okrem vyplnených polí aj technickú omáčku: submissionId,
   signatureHash, orderId, časovú zónu a IP adresu odosielateľa. Klientovi to
   v rozhovore nepatrí, je to preňho šum a IP je navyše osobný údaj, ktorý na
   nič nepotrebuje. Ide von len to, čo človek naozaj vyplnil. */
const TECHNICKE = new Set([
  "formId", "location_id", "submissionId", "signatureHash", "ip", "orderId",
  "Timezone", "timezone", "fbp", "fbc", "eventData", "contactSessionIds",
  "page", "url_params", "referrer", "adSource", "version", "domain",
]);
const NAZVY_POLI = {
  full_name: "Meno", name: "Meno", first_name: "Meno", last_name: "Priezvisko",
  email: "E-mail", phone: "Telefón", payment: "Platba",
  paymentStatus: "Stav platby", message: "Správa", company: "Firma",
};
function nazovPola(k) {
  if (NAZVY_POLI[k]) return NAZVY_POLI[k];
  const t = String(k).replace(/[_-]+/g, " ").trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

async function odpovedz(env, telo) {
  const tag = demoTag(env);
  const cid = String(telo.contactId || "");
  const text = String(telo.text || "").trim();
  const kanal = POSIELATELNE[String(telo.kanal || "sms")];
  if (!cid || !text) return json({ ok: false, error: "chýba kontakt alebo text" }, 400);

  // 🔴 To isté overenie ako pri čítaní, a musí byť aj tu. Filtrovať zoznam
  //    nestačí, id kontaktu chodí z prehliadača a dá sa podvrhnúť. Bez tohto
  //    by prospekt na prezentácii napísal SMS komukoľvek v účte.
  const k = await ghl(env, `/contacts/${cid}`);
  if (!k.ok) return json({ ok: false, error: "kontakt sa nenašiel" }, 404);
  const c = k.d.contact || {};
  if (!maTag(c.tags, tag)) {
    return json({ ok: false, error: "tomuto kontaktu sa odtiaľto písať nedá" }, 403);
  }
  if (!kanal) {
    return json({ ok: false, error: "na tento kanál sa odpisovať nedá" }, 400);
  }
  if (kanal === "SMS" && !c.phone) {
    return json({ ok: false, error: "kontakt nemá telefónne číslo" }, 400);
  }
  if (kanal === "Email" && !c.email) {
    return json({ ok: false, error: "kontakt nemá e-mail" }, 400);
  }
  if (c.dnd) return json({ ok: false, error: "kontakt má zakázanú komunikáciu" }, 400);

  // 🔴 Merge polia sa v správach cez API NEROZBAĽUJÚ. {{contact.name}} by
  //    odišlo doslova, tak sa text posiela taký, aký ho klient napísal, a UI
  //    mu žiadne merge polia neponúka.
  let telo2;
  if (kanal === "Email") {
    const predmet = String(telo.predmet || "").trim() || "Odpoveď";
    telo2 = {
      type: "Email", contactId: cid, subject: predmet,
      html: `<p>${text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\n/g, "<br>")}</p>`,
    };
    // Odpoveď do toho istého vlákna. Bez toho založí GHL nový e-mail
    // a človeku to v schránke nespadne pod pôvodnú konverzáciu.
    const odpovedNa = String(telo.odpovedNa || "").trim();
    if (odpovedNa) telo2.replyMessageId = odpovedNa;
  } else {
    telo2 = { type: kanal, contactId: cid, message: text };
  }

  if (await uzOdoslane(env, cid, kanal, text).catch(() => false)) {
    return json({ ok: true, uzOdoslane: true });
  }
  const r = await ghl(env, "/conversations/messages",
                      { method: "POST", body: JSON.stringify(telo2) });
  if (!r.ok) {
    return json({ ok: false, error: "GHL správu neprijalo", detail: r.d }, 502);
  }
  return json({ ok: true, messageId: (r.d || {}).messageId || null });
}

/* ── príležitosti ─────────────────────────────────────────────────────── */

/* Ktorú pipeline konzola ukazuje.

   🔴 Nie prvú v poradí. Každý GHL účet má z výroby anglickú „Marketing
   Pipeline" so stĺpcami New Lead, Contacted, Qualified. Keby sa brala prvá,
   klient by v slovenskej konzole videl anglický board a v ňom nula zákaziek,
   lebo tie skutočné sedia v jeho vlastnej pipeline.

   Poradie: premenná PIPELINE_ID, a keď nie je, tá pipeline, v ktorej naozaj
   ležia jeho príležitosti. Až keď nie je ani jedna, prvá v zozname. */
function vyberPipeline(pipeliny, prilezitosti, env) {
  const zPremennej = String(env.PIPELINE_ID || "").trim();
  if (zPremennej) {
    const p = pipeliny.find((x) => x.id === zPremennej);
    if (p) return { pipeline: p, podla: "premenná" };
  }
  const pocty = {};
  for (const x of prilezitosti) pocty[x.pipelineId] = (pocty[x.pipelineId] || 0) + 1;
  const najviac = Object.entries(pocty).sort((a, b) => b[1] - a[1])[0];
  if (najviac) {
    const p = pipeliny.find((x) => x.id === najviac[0]);
    if (p) return { pipeline: p, podla: "kde sú zákazky" };
  }
  return { pipeline: pipeliny[0], podla: "prvá v poradí" };
}

/* Názov štádia na porovnávanie: bez textu v zátvorke, malými písmenami.
   „Diagnostika zaplatená (249 €)" aj po premenovaní na „Diagnostika zaplatená" je ten istý
   kľúč, takže pravidlá a popisy sa pri zmene ceny v názve štádia nerozbijú. */
function kluc(nazov) {
  return String(nazov || "").replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
}

/* ── pravidlá presunu karty (8. 10. 2026, podľa konzoly DKP) ──
   Jan: „pri miestach s hodnotami treba zadať hodnotu, napr. zaplatil konzultáciu treba
   zadať sumu čo zaplatil, alebo projekt tiež zadať sumu".
     hodnota      true: treba zadať sumu, zapíše sa na kartu (monetaryValue) aj do poznámky
     otazka       popis poľa na sumu v okienku
     predvyplnit  true: okienko ponúkne sumu, ktorá je na karte (pri diagnostike cena z rezervácie)
     dovod        true: treba napísať dôvod, ide do poznámky kontaktu
     rucne        false: ručne sa tam nedá, v okienku je sivé s vetou z `preco`
     stav         stav karty po presune: won, lost, inak open
   Štádium, ktoré tu nie je, sa vybrať dá a karta je po presune otvorená.
   Premenná PRAVIDLA_PRESUNU (JSON v rovnakom tvare, kľúč = názov štádia) ich celé nahradí.
   🔴 Pravidlá platia TU, na serveri. Okienko ich len ukazuje. */
const PRAVIDLA_PREDVOLENE = {
  "diagnostika zaplatená": { hodnota: true, predvyplnit: true, otazka: "Koľko zaplatil za diagnostiku (v eurách)" },
  "projekt vyhraný": { hodnota: true, stav: "won", otazka: "Za koľko je projekt (v eurách)" },
  "realizácia": { hodnota: true, predvyplnit: true, stav: "won", otazka: "Za koľko je projekt (v eurách)" },
  "recenzia / referral": { stav: "won" },
  "projekt prehraný": { dovod: true, stav: "lost" },
};
const STAVY_KARTY = ["open", "won", "lost"];
const BEZ_PRAVIDLA = { rucne: true, preco: "", hodnota: false, dovod: false, stav: "open", otazka: "", predvyplnit: false };

function pravidlaPresunu(env) {
  let p = null;
  try { p = JSON.parse(env.PRAVIDLA_PRESUNU || "null"); } catch { p = null; }
  if (!p || typeof p !== "object" || Array.isArray(p) || !Object.keys(p).length) p = PRAVIDLA_PREDVOLENE;
  const out = {};
  for (const [nazov, r] of Object.entries(p)) {
    const x = r && typeof r === "object" ? r : {};
    out[kluc(nazov)] = {
      rucne: x.rucne !== false,
      preco: String(x.preco || "").trim(),
      hodnota: x.hodnota === true,
      dovod: x.dovod === true,
      stav: STAVY_KARTY.includes(x.stav) ? x.stav : "open",
      otazka: String(x.otazka || "").trim(),
      predvyplnit: x.predvyplnit === true,
    };
  }
  return out;
}

function pravidloStadia(pravidla, nazov) {
  return pravidla[kluc(nazov)] || BEZ_PRAVIDLA;
}

/* Suma tak, ako ju napíše človek: „290", „3 900", „3900,50", „3.900,50", „3 900 €".
   🔴 „3.900" bez čiarky sa ODMIETNE: je to 3 900 alebo 3,9? Nehádame. Rovnaká funkcia je v stránke. */
function hodnotaEur(x) {
  let n;
  if (typeof x === "number") n = x;
  else {
    let s = String(x == null ? "" : x).replace(/[\s  ]/g, "").replace(/(€|eur)$/i, "");
    if (s.includes(",") && s.includes(".")) s = s.replace(/\./g, "").replace(",", ".");
    else if (s.includes(",")) s = s.replace(",", ".");
    if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
    n = Number(s);
  }
  if (!Number.isFinite(n) || n <= 0 || n > 1e7) return null;
  return Math.round(n * 100) / 100;
}

/* „3 900,00 €" bez Intl.NumberFormat, rovnako všade. */
function eurText(n) {
  return Number(n).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " €";
}

/* „8. 10. 2026 o 19:45" v čase Miriam, do poznámky na kontakte. */
function terazText() {
  const c = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: CAS_ZONA,
    day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit",
    hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return `${Number(c.day)}. ${Number(c.month)}. ${c.year} o ${c.hour}:${c.minute}`;
}

/* 🔴 GHL vráti najviac 100 kariet na jedno volanie. Stránkuje sa cez `startAfter`
   a `startAfterId`, najviac STRANY_KARIET strán. Keď sa nenačíta všetko, konzola to napíše. */
const STRANY_KARIET = 10;
async function vsetkyKarty(env) {
  let karty = [], dalej = "", spolu = null;
  for (let i = 0; i < STRANY_KARIET; i++) {
    const o = await ghl(env,
      `/opportunities/search?location_id=${env.GHL_LOCATION_ID}&limit=${STROP}${dalej}`);
    if (!o.ok) return i ? { ok: true, karty, spolu, neuplne: true } : { ok: false };
    const strana = (o.d || {}).opportunities || [];
    const m = (o.d || {}).meta || {};
    karty = karty.concat(strana);
    if (Number.isFinite(m.total)) spolu = m.total;
    if (strana.length < STROP || !m.startAfterId || (spolu !== null && karty.length >= spolu)) break;
    dalej = `&startAfter=${encodeURIComponent(m.startAfter)}&startAfterId=${encodeURIComponent(m.startAfterId)}`;
  }
  return { ok: true, karty, spolu, neuplne: spolu !== null && karty.length < spolu };
}

/* „pi 9. 10. o 16:30" v čase Miriam. */
const SKRATKY_DNI = { Sun: "ne", Mon: "po", Tue: "ut", Wed: "st", Thu: "št", Fri: "pi", Sat: "so" };
function kratkyTermin(ms) {
  const c = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: CAS_ZONA, weekday: "short",
    day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return `${SKRATKY_DNI[c.weekday] || ""} ${Number(c.day)}. ${Number(c.month)}. o ${c.hour}:${c.minute}`;
}

/* GHL vracia čas termínu raz ako ISO, raz ako „2026-10-09 16:30:00" v miestnom čase. */
function msZo(x) {
  const s = String(x || "");
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(s)) return Date.parse(isoCas(s.slice(0, 10), s.slice(11, 16)));
  return Date.parse(s);
}

/* Čo je na karte okrem mena (8. 10. 2026, podľa konzoly DKP, kde sú na karte polia
   z dotazníka). U Miriam: najbližší termín (alebo posledný, keď ďalší nie je), adresa
   a odkiaľ karta prišla. Termíny z tých istých kalendárov ako záložka Kalendár, jedno
   volanie na kalendár, nie na kartu. Adresy pre najviac 100 naposledy zmenených kariet
   jedným volaním (kontaktyNaraz). */
const STROP_KONTAKTOV_KARIET = 100;
async function detailKariet(env, karty) {
  const teraz = Date.now();
  const kedy = (x) => Date.parse(x.lastStageChangeAt || x.updatedAt || "") || 0;
  const cids = [...new Set(karty.slice().sort((a, b) => kedy(b) - kedy(a))
    .map((x) => (x.contact || {}).id).filter(Boolean))].slice(0, STROP_KONTAKTOV_KARIET);
  const ids = kalendare(env);
  const q = `locationId=${env.GHL_LOCATION_ID}&startTime=${teraz - 30 * 864e5}&endTime=${teraz + 90 * 864e5}`;
  const [zoznamKal, udalosti, kontakty] = await Promise.all([
    ghl(env, `/calendars/?locationId=${env.GHL_LOCATION_ID}`, { version: "2021-04-15" }),
    Promise.all(ids.map((id) => ghl(env, `/calendars/events?${q}&calendarId=${id}`, { version: "2021-04-15" }))),
    kontaktyNaraz(env, cids),
  ]);
  const nazvyKal = {};
  for (const k of (((zoznamKal.d || {}).calendars) || [])) nazvyKal[k.id] = k.name || "";
  const terminy = {};
  for (const u of udalosti) {
    for (const e of (((u.d || {}).events) || [])) {
      if (!e.contactId || String(e.appointmentStatus || "") === "cancelled") continue;
      const ms = msZo(e.startTime);
      if (!Number.isFinite(ms)) continue;
      const t = terminy[e.contactId] = terminy[e.contactId] || {};
      const z = { ms, co: nazvyKal[e.calendarId] || e.title || "Termín" };
      // termín, ktorý začal pred menej ako 3 hodinami, ešte beží, berie sa ako ďalší
      if (ms >= teraz - 3 * 3600e3) { if (!t.dalsi || ms < t.dalsi.ms) t.dalsi = z; }
      else if (!t.posledny || ms > t.posledny.ms) t.posledny = z;
    }
  }
  const out = {};
  cids.forEach((cid) => {
    const c = kontakty[cid] || {};
    out[cid] = { adresa: [c.address1, c.city].filter(Boolean).join(", "), ...planKontaktu(c) };
  });
  for (const [cid, t] of Object.entries(terminy)) {
    out[cid] = out[cid] || {};
    out[cid].termin = t.dalsi ? { nazov: "Termín", ...t.dalsi } : t.posledny ? { nazov: "Bol termín", ...t.posledny } : null;
  }
  return out;
}

function poliaKarty(x, d) {
  const polia = [];
  if (d && d.termin) polia.push({ nazov: d.termin.nazov, hodnota: `${kratkyTermin(d.termin.ms)}, ${d.termin.co}` });
  if (d && d.adresa && !/^online$/i.test(d.adresa)) polia.push({ nazov: "Adresa", hodnota: d.adresa });
  if (x.source) polia.push({ nazov: "Zdroj", hodnota: x.source });
  // skupina z lievika Plán od Miriam (značka kontaktu), 3. 11. 2026
  const tagy = ((x.contact || {}).tags || []).map((t) => String(t).toLowerCase());
  const plan = ["plan-horuci", "plan-vlazny", "plan-ostatni"].find((t) => tagy.includes(t));
  // 5. 11. 2026, Jano: „ostatná premenuj na studená“ (značka v GHL ostáva plan-ostatni, spúšťa sekvenciu)
  if (plan) polia.push({ nazov: "Plán", hodnota: { "plan-horuci": "horúca", "plan-vlazny": "vlažná", "plan-ostatni": "studená" }[plan] });
  if (d && d.kedy) polia.push({ nazov: "Začať", hodnota: d.kedy });
  if (d && d.rozpocet) polia.push({ nazov: "Rozpočet", hodnota: d.rozpocet });
  return polia;
}

async function prilezitosti(env) {
  const tag = demoTag(env);
  const [p, o] = await Promise.all([
    ghl(env, `/opportunities/pipelines?locationId=${env.GHL_LOCATION_ID}`),
    vsetkyKarty(env),
  ]);
  if (!p.ok) return json({ ok: false, error: "GHL nedalo pipeline" }, 502);
  if (!o.ok) return json({ ok: false, error: "GHL nedalo príležitosti" }, 502);

  // 🔴 Tu sa filtruje na tagoch VNORENÉHO kontaktu, ktoré /opportunities/search
  //    vracia rovno v odpovedi. Preto na to netreba ďalšie volanie na kontakt.
  const tagovane = o.karty.filter((x) => maTag((x.contact || {}).tags, tag));

  const pipeliny = (p.d || {}).pipelines || [];
  if (!pipeliny.length) return json({ ok: false, error: "v účte nie je žiadna pipeline" }, 404);
  const { pipeline, podla } = vyberPipeline(pipeliny, tagovane, env);
  const moje = tagovane.filter((x) => x.pipelineId === pipeline.id);

  // Polia na karte sú bonus: keď zlyhajú, karty sa ukážu aj bez nich.
  let detail = {};
  try { detail = await detailKariet(env, moje); } catch (e) { detail = {}; }
  const pravidla = pravidlaPresunu(env);

  return json({
    ok: true,
    pipeline: pipeline.name,
    vybrana_podla: podla,
    neuplne: !!o.neuplne, spolu: o.spolu,
    stage: (pipeline.stages || []).map((s) => {
      const r = pravidloStadia(pravidla, s.name);
      return { id: s.id, nazov: s.name, kluc: kluc(s.name), rucne: r.rucne, preco: r.preco,
               hodnota: r.hodnota, dovod: r.dovod, otazka: r.otazka, predvyplnit: r.predvyplnit, stav: r.stav };
    }),
    karty: moje.map((x) => ({
      id: x.id, stageId: x.pipelineStageId,
      // kvôli tlačidlu Rozhovor na karte
      contactId: (x.contact || {}).id || "",
      nazov: x.name || (x.contact || {}).name || "Bez názvu",
      firma: (x.contact || {}).companyName || "",
      tel: (x.contact || {}).phone || "",
      hodnota: x.monetaryValue || 0,
      stav: x.status || "open",
      zdroj: x.source || "",
      zmena: x.lastStageChangeAt || x.updatedAt || "",
      polia: poliaKarty(x, detail[(x.contact || {}).id]),
    })),
  });
}

async function presun(env, telo) {
  const tag = demoTag(env);
  const id = String(telo.id || "");
  const stageId = String(telo.stageId || "");
  if (!id || !stageId) return json({ ok: false, error: "chýba karta alebo štádium" }, 400);

  const [o, pl] = await Promise.all([
    ghl(env, `/opportunities/${id}`),
    ghl(env, `/opportunities/pipelines?locationId=${env.GHL_LOCATION_ID}`),
  ]);
  if (!o.ok) return json({ ok: false, error: "príležitosť sa nenašla" }, 404);
  const p = (o.d || {}).opportunity || {};
  if (!maTag((p.contact || {}).tags, tag)) {
    return json({ ok: false, error: "táto karta sem nepatrí" }, 403);
  }
  if (!pl.ok) return json({ ok: false, error: "GHL nedalo pipeline" }, 502);
  const stadia = ((((pl.d || {}).pipelines || []).find((x) => x.id === p.pipelineId)) || {}).stages || [];
  const ciel = stadia.find((s) => s.id === stageId);
  if (!ciel) return json({ ok: false, error: "také štádium v pipeline tejto karty nie je" }, 400);
  if (p.pipelineStageId === stageId) return json({ ok: false, error: "karta už v tomto štádiu je" }, 409);

  const pravidlo = pravidloStadia(pravidlaPresunu(env), ciel.name);
  if (!pravidlo.rucne) {
    return json({ ok: false, error: pravidlo.preco || `Do „${ciel.name}" sa karta presúva sama.` }, 403);
  }
  let hodnota = null;
  if (pravidlo.hodnota) {
    hodnota = hodnotaEur(telo.hodnota);
    if (hodnota === null) {
      return json({ ok: false, error: "Zadajte sumu v eurách, napríklad 290 alebo 3 900,50." }, 400);
    }
  }
  const dovod = pravidlo.dovod ? String(telo.dovod || "").replace(/\s+/g, " ").trim().slice(0, 500) : "";
  if (pravidlo.dovod && dovod.length < 3) {
    return json({ ok: false, error: "Napíšte, prečo zákazník nekúpi." }, 400);
  }
  // Voliteľná veta do poznámky, napríklad z kalendára „Neprišiel na termín pi 9. 10. o 16:30".
  const veta = String(telo.poznamka || "").replace(/\s+/g, " ").trim().slice(0, 300);

  const plan = {
    zo: (stadia.find((s) => s.id === p.pipelineStageId) || {}).name || "",
    do: ciel.name, stav: pravidlo.stav, hodnota, dovod, poznamka: veta,
  };
  if (telo.skusobne === true) return json({ ok: true, skusobne: true, plan });

  // 🔴 PUT chce pipelineId AJ pipelineStageId. Stav ide v tom istom PUTe: karta vrátená
  //    z Projekt prehraný do otvoreného štádia je zase otvorená.
  const zmena = { pipelineId: p.pipelineId, pipelineStageId: stageId, status: pravidlo.stav };
  if (hodnota !== null) zmena.monetaryValue = hodnota;
  const r = await ghl(env, `/opportunities/${id}`, { method: "PUT", body: JSON.stringify(zmena) });
  if (!r.ok) return json({ ok: false, error: "presun sa neuložil", detail: r.d }, 502);

  // 🔴 200 nie je dôkaz, prečítaj späť. Keď `status` v tele PUTu neprejde,
  //    skúsi sa samostatný endpoint na stav.
  const nacitaj = async () => ((await ghl(env, `/opportunities/${id}`)).d || {}).opportunity || {};
  let spat = await nacitaj();
  if (spat.pipelineStageId === stageId && spat.status !== pravidlo.stav) {
    await ghl(env, `/opportunities/${id}/status`, {
      method: "PUT", body: JSON.stringify({ status: pravidlo.stav }),
    });
    spat = await nacitaj();
  }
  if (spat.pipelineStageId !== stageId) {
    return json({ ok: false, error: "presun sa neuložil", stageId: spat.pipelineStageId || "" });
  }
  const overene = spat.status === pravidlo.stav
    && (hodnota === null || Number(spat.monetaryValue) === hodnota);

  // Suma sa na karte prepíše bez stopy (projekt prepíše sumu za diagnostiku) a dôvod
  // na karte nemá kam ísť, preto oboje aj do poznámky kontaktu, s dátumom.
  let poznamka = null;
  const cid = (p.contact || {}).id;
  const casti = [hodnota !== null ? eurText(hodnota) : "", dovod, veta].filter(Boolean);
  if (cid && casti.length) {
    const text = `${ciel.name}: ${casti.join(". ")}\nZapísané v konzole ${terazText()}.`;
    poznamka = (await ghl(env, `/contacts/${cid}/notes`, {
      method: "POST", body: JSON.stringify({ body: text }),
    })).ok;
  }

  const znacka = await oznacPresunom(env, p, ciel.name);
  return json({ ok: true, stageId: spat.pipelineStageId, stav: spat.status || "",
                hodnota: spat.monetaryValue ?? null, overene, poznamka, znacka });
}

/* Presun karty môže spustiť sekvenciu značkou (ako v konzole DKP).
   🔴 GHL trigger `pipeline_stage_updated` sa pri presune cez API NESPUSTÍ (overené na DKP),
   preto by sa sekvencia spúšťala značkou. Mapa `ZNACKY_PRE_STAGE` (JSON {"názov štádia":
   "znacka"}) je zatiaľ PRÁZDNA: u Miriam 8. 10. 2026 nie je zapnutý ani jeden workflow,
   ktorý by mal presun karty niečo poslať. Bez mapy presun nepošle nič. */
async function oznacPresunom(env, prilezitost, nazov) {
  let mapa;
  try { mapa = JSON.parse(env.ZNACKY_PRE_STAGE || "{}"); } catch { return null; }
  if (!mapa || typeof mapa !== "object" || !Object.keys(mapa).length) return null;
  const cid = (prilezitost.contact || {}).id;
  if (!cid) return null;
  const k = Object.keys(mapa).find((x) => kluc(x) === kluc(nazov));
  if (!k) return null;
  const znacka = String(mapa[k] || "").trim().toLowerCase();
  if (!znacka) return null;
  await ghl(env, `/contacts/${cid}/tags`, { method: "POST", body: JSON.stringify({ tags: [znacka] }) });
  // 🔴 Aj tu platí, že 200 nie je dôkaz.
  const kontakt = await ghl(env, `/contacts/${cid}`);
  const tagy = ((kontakt.d || {}).contact || {}).tags || [];
  return tagy.map((x) => String(x).toLowerCase()).includes(znacka) ? znacka : null;
}

/* ── prehľad ──────────────────────────────────────────────────────────── */

/* Štyri čísla, ktoré klient chápe bez vysvetľovania. Žiadne grafy. */
async function prehlad(env) {
  const tag = demoTag(env);
  const teraz = Date.now();
  const tyzden = teraz - 7 * 86400 * 1000;

  const [o, k] = await Promise.all([
    ghl(env, `/opportunities/search?location_id=${env.GHL_LOCATION_ID}&limit=${STROP}`),
    ghl(env, `/conversations/search?locationId=${env.GHL_LOCATION_ID}&limit=${STROP}`),
  ]);
  if (!o.ok) return json({ ok: false, error: "GHL nedalo príležitosti" }, 502);

  const moje = ((o.d || {}).opportunities || [])
    .filter((x) => maTag((x.contact || {}).tags, tag));

  const novych = moje.filter((x) => new Date(x.createdAt || 0).getTime() >= tyzden).length;
  const vyhrate = moje.filter((x) => x.status === "won");
  const trzba = vyhrate.reduce((s, x) => s + (Number(x.monetaryValue) || 0), 0);
  const otvorene = moje.filter((x) => x.status === "open").length;

  const zdroje = {};
  for (const x of moje) {
    const z = (x.source || "").trim() || "neuvedený";
    zdroje[z] = (zdroje[z] || 0) + 1;
  }

  const rozhovory = ((k.d || {}).conversations || []).filter((x) => maTag(x.tags, tag));
  const caka = rozhovory.filter((x) => (x.unreadCount || 0) > 0).length;

  return json({
    ok: true,
    novych, otvorene, trzba, caka,
    zdroje: Object.entries(zdroje).sort((a, b) => b[1] - a[1]).slice(0, 6)
      .map(([nazov, pocet]) => ({ nazov, pocet })),
  });
}

/* ── smerovanie ───────────────────────────────────────────────────────── */

/* ── karta Lievik (GHLtool lievik/06_KONZOLA.md) ────────────────────────── */
/* 🔴 KEDY SA MENIL WEB. Čas je UTC a je to čas NASADENIA. Najnovšia verzia HORE.
 *    KTO PREROBÍ WEB ALEBO ZAPNE A/B TEST, PRIDÁ SEM RIADOK a do prepínača v index.html
 *    voľbu v:<id>. Riadok s ab: true má čas, keď test začal doručovať ľuďom z reklamy. */
const VERZIE = [
  /* 🔴 RESET 3. 11. 2026 o 09:09 UTC (10:09 miestneho), pred spustením kampane „Plán od Miriam“.
     Všetkých 3702 riadkov spred resetu (diagnostika od 26. 9., 3 rezervácie) je v D1 v tabuľke
     udalosti_archiv, stĺpec archivovane = 1793696940000. Preto všetky tri pohľady začínajú až
     resetom; dátumy 26. 9. nižšie ostali v komentároch kvôli histórii. */
  /* Lievik „Pred veľkou zmenou“ (/pred-zmenou), A/B test usporiadania stránky (2. 12. 2026).
     🔴 `od` = okamih, keď delenie 50/50 začalo doručovať (DELENIE_ZAPNUTE vo functions/pred-zmenou.js).
     Pred ním dostal každý A, takže skoršie čísla by A nafúkli. Zberač vráti kroky po variantoch (cast=pz). */
  /* delenie 50/50 zapnuté 2. 12. 2026, nasadené okolo 15:21 UTC (2. 12. 16:21 miestneho) */
  { id: "pred-zmenou", nazov: "Pred veľkou zmenou, A/B test (od 2. 12. 16:21)", od: Date.UTC(2026, 11, 2, 15, 21), cast: "pz" },
  /* Lievik „Plán od Miriam“ (/profil). Ten istý čas je ako PLAN_OD v zberači (meranie/zberac).
     `cast` = zberač vráti kroky plánu. */
  { id: "plan", nazov: "Plán od Miriam (od 3. 11. 10:09)", od: Date.UTC(2026, 10, 3, 9, 9), cast: "plan" },
  /* A/B delenie 50/50 zapnuté 26. 9. 2026, nasadené 14:29:39 UTC (16:29 miestneho) */
  { id: "diagnostika-ab", nazov: "diagnostika, A/B test (od 3. 11. 10:09)",
    od: Date.UTC(2026, 10, 3, 9, 9), ab: true },
  /* meranie išlo naostro 26. 9. 2026 o 15:28 miestneho času (13:28:38 UTC) */
  { id: "diagnostika", nazov: "diagnostika s meraním (od 3. 11. 10:09)",
    od: Date.UTC(2026, 10, 3, 9, 9) },
];

const ZBERAC = "https://miriam-lievik.pages.dev";
const AB_WORKER = "https://www.miriamczompoly.sk";

async function abTest(env, telo) {
  if (!env.STAT_HESLO) return json({ ok: false, error: "meranie lievika nie je nastavené" }, 501);
  const v = VERZIE.find((x) => x.id === telo.verzia && x.ab) || VERZIE.find((x) => x.ab);
  const dni = Math.min(90, Math.max(1, parseInt(telo.dni || 7, 10) || 7));
  const otazka = v ? `od=${v.od}` : `dni=${dni}`;
  const r = await fetch(`${AB_WORKER}/api/vysledok?heslo=${encodeURIComponent(env.STAT_HESLO)}&${otazka}`);
  const t = await r.text();
  if (!r.ok) return json({ ok: false, error: `web vrátil ${r.status}` }, 502);
  let d; try { d = JSON.parse(t); } catch (e) { d = null; }
  if (!d) return json({ ok: false, error: "web nevrátil JSON" }, 502);
  return json(d);
}

async function lievik(env, telo) {
  if (!env.STAT_HESLO) return json({ ok: false, error: "meranie lievika nie je nastavené" }, 501);
  const v = VERZIE.find((x) => x.id === telo.verzia);
  const dni = Math.min(90, Math.max(1, parseInt(telo.dni || 7, 10) || 7));
  // 🔴 `od` prebíja `dni`; neznáme id padá na dni, nie na chybu
  const otazka = (v ? `od=${v.od}` : `dni=${dni}`) + (v && v.cast ? `&cast=${v.cast}` : "");
  const r = await fetch(`${ZBERAC}/prehlad?heslo=${encodeURIComponent(env.STAT_HESLO)}&${otazka}`);
  const t = await r.text();
  if (!r.ok) return json({ ok: false, error: `zberač vrátil ${r.status}` }, 502);
  let d; try { d = JSON.parse(t); } catch (e) { d = null; }
  if (!d) return json({ ok: false, error: "zberač nevrátil JSON" }, 502);
  d.verzie = VERZIE.map((x) => ({ id: x.id, nazov: x.nazov, ab: !!x.ab, cast: x.cast || null, od: new Date(x.od).toISOString() }));
  d.verzia = v ? v.id : null;
  return json(d);
}


/* ── kalendár ─────────────────────────────────────────────────────────── */

/* Prvá záložka (od 4. 10. 2026, podľa konzoly DKP): týždeň s rezerváciami
   zo VŠETKÝCH kalendárov Miriam a čas, ktorý si zavrela.

   🔴 ZATVORENÝ ČAS SA ZAPISUJE DO GHL ako blokácia POUŽÍVATEĽKY (Miriam), nie
      kalendára. Jej kalendáre nie sú typu „event", na kalendár GHL blokáciu
      odmietne („The calendar is not an event calendar", overené 4. 10. 2026).
      Blokácia používateľky platí pre všetky jej kalendáre naraz: web, bot aj
      uvítací hovor čítajú free-slots a zavretý čas v nich nie je.

   🔴 Blokácie NEVRACIA `GET /calendars/events`, len `GET /calendars/blocked-slots`
      (a len ten dá `id`, bez ktorého sa nedajú zrušiť).

   🔴 Kalendár diagnostiky nemá `openHours`, berie pracovný čas Miriam ako
      používateľky. Preto sa otváracie hodiny skladajú zo všetkých kalendárov
      a keď nemá žiadny, platí PRACOVNY_CAS (po až pi 9 až 17, overené proti
      free-slots 4. 10. 2026). */

const DNI_SK = ["nedeľa", "pondelok", "utorok", "streda", "štvrtok", "piatok", "sobota"];
const PRACOVNY_CAS = { 1: [["09:00", "17:00"]], 2: [["09:00", "17:00"]], 3: [["09:00", "17:00"]],
                       4: [["09:00", "17:00"]], 5: [["09:00", "17:00"]] };
const NAZOV_BLOKU = "Zatvorené v konzole";
// štádium, do ktorého ide karta po „Neprišiel" v okienku termínu (porovnáva sa cez kluc())
const NO_SHOW = "No-show";

/* Kalendáre: prvý je hlavný (z neho sa číta zavretý čas), ďalšie sa ukazujú
   a blokujú s ním. KALENDAR_ID a KALENDARE_NAVIAC (čiarkami). */
/* Kalendár „Hovor k plánu (10 min)“ z lievika Plán od Miriam (5. 11. 2026). V konzole chýbal, takže hovor,
   ktorý si horúca rezervuje, by Miriam v Kalendári nevidela. Ide vždy posledný (vlastná farba k4) a do
   otváracích hodín ani kroku mriežky sa nepočíta (má 10-minútové sloty, mriežka by bola 3× vyššia). */
const KALENDAR_HOVOR_PLAN = "Mrfqa49pMQPuVyba2nqm";
/* Kalendár „Úvodný hovor Pred zmenou (10 min)“ z lievika /pred-zmenou (1. 12. 2026). Úvodné hovory boli dovtedy
   v kalendári Plánu, teraz majú vlastný (inak by ich chytal workflow Plánu). Rovnako ako Plán ide na koniec,
   vlastná farba k5, do otváracích hodín ani kroku mriežky sa nepočíta. */
const KALENDAR_HOVOR_ZMENA = "oGBvoEAyn7d8J3VejuoG";
const KRATKE_HOVORY = [KALENDAR_HOVOR_PLAN, KALENDAR_HOVOR_ZMENA];
function kalendare(env) {
  const vsetky = [env.KALENDAR_ID, ...String(env.KALENDARE_NAVIAC || "").split(","), ...KRATKE_HOVORY]
    .map((x) => String(x || "").trim()).filter((x) => /^[A-Za-z0-9]{10,40}$/.test(x));
  return [...new Set(vsetky)];
}

/* Koho blokujeme: prvá vybraná osoba hlavného kalendára (Miriam). */
async function pouzivatel(env) {
  const ids = kalendare(env);
  if (!ids.length) return "";
  const r = await ghl(env, `/calendars/${ids[0]}`, { version: "2021-04-15" });
  const tim = (((r.d || {}).calendar || {}).teamMembers) || [];
  const m = tim.find((x) => x.selected) || tim[0] || {};
  return String(m.userId || "");
}

/* Posun zóny pre daný deň, „+02:00" alebo „+01:00". Pre KAŽDÝ deň zvlášť,
   cez zmenu času by inak polovica týždňa sadla o hodinu. */
function posunZony(datum) {
  const d = new Date(datum + "T12:00:00Z");
  const cast = new Intl.DateTimeFormat("en-GB", { timeZone: CAS_ZONA, timeZoneName: "longOffset" })
    .formatToParts(d).find((p) => p.type === "timeZoneName");
  return String((cast || {}).value || "GMT+00:00").replace("GMT", "") || "+00:00";
}
function isoCas(datum, hhmm) { return `${datum}T${hhmm}:00${posunZony(datum)}`; }
function plusDni(datum, n) {
  const d = new Date(datum + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/* Dátum a čas v Bratislave z ISO alebo z „2026-10-09 16:30:00" (GHL vracia oboje). */
function vZone(iso) {
  const s = String(iso || "");
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(s)) return { datum: s.slice(0, 10), cas: s.slice(11, 16) };
  const d = new Date(s);
  if (isNaN(d)) return { datum: "", cas: "" };
  const c = new Intl.DateTimeFormat("en-CA", { timeZone: CAS_ZONA, year: "numeric", month: "2-digit",
    day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(d)
    .reduce((o, p) => (o[p.type] = p.value, o), {});
  return { datum: `${c.year}-${c.month}-${c.day}`, cas: `${c.hour === "24" ? "00" : c.hour}:${c.minute}` };
}
function minutyZo(hhmm) { const [h, m] = String(hhmm || "0:0").split(":").map(Number); return (h || 0) * 60 + (m || 0); }
function hhmmZ(min) { return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`; }

async function kalendar(env, telo) {
  const ids = kalendare(env);
  if (!ids.length) return json({ ok: false, error: "konzola nemá nastavený kalendár" }, 500);
  const tag = demoTag(env);

  const od = /^\d{4}-\d{2}-\d{2}$/.test(String(telo.od || "")) ? telo.od : vZone(new Date().toISOString()).datum;
  const doDna = plusDni(od, 6);
  const zac = Date.parse(isoCas(od, "00:00")), kon = Date.parse(isoCas(doDna, "23:59"));
  const q = `locationId=${env.GHL_LOCATION_ID}&startTime=${zac}&endTime=${kon}`;

  const kaly = await Promise.all(ids.map(async (id, poradie) => {
    const [k, u] = await Promise.all([
      ghl(env, `/calendars/${id}`, { version: "2021-04-15" }),
      ghl(env, `/calendars/events?${q}&calendarId=${id}`, { version: "2021-04-15" }),
    ]);
    return { id, poradie, k, u, cal: (k.d || {}).calendar || {} };
  }));
  if (!kaly[0].k.ok) return json({ ok: false, error: "GHL nedalo kalendár" }, 502);
  const tim = kaly[0].cal.teamMembers || [];
  const kto = String((tim.find((x) => x.selected) || tim[0] || {}).userId || "");
  const bl = kto ? await ghl(env, `/calendars/blocked-slots?${q}&userId=${kto}`, { version: "2021-04-15" })
                 : { ok: true, d: {} };

  /* Otváracie hodiny: zjednotenie všetkých kalendárov. GHL počíta 0 = nedeľa.
     🔴 `openHours` MUSÍ byť pole, GHL ho vie vrátiť ako `{}`. */
  const hodiny = {};
  const preMriezku = kaly.filter((x) => !KRATKE_HOVORY.includes(x.id));
  for (const x of (preMriezku.length ? preMriezku : kaly)) {
    for (const o of (Array.isArray(x.cal.openHours) ? x.cal.openHours : [])) {
      for (const den of (o.daysOfTheWeek || [])) {
        for (const h of (o.hours || [])) {
          const usek = [hhmmZ((h.openHour || 0) * 60 + (h.openMinute || 0)), hhmmZ((h.closeHour || 0) * 60 + (h.closeMinute || 0))];
          hodiny[den] = hodiny[den] || [];
          if (!hodiny[den].some(([a, b]) => a === usek[0] && b === usek[1])) hodiny[den].push(usek);
        }
      }
    }
  }
  const zdroj = Object.keys(hodiny).length ? hodiny : PRACOVNY_CAS;
  const krok = Math.min(...(preMriezku.length ? preMriezku : kaly).map((x) => Number(x.cal.slotInterval) || Number(x.cal.slotDuration) || 30));

  // termíny zo všetkých kalendárov, mená ľudí z kontaktov
  const terminy = kaly.flatMap((x) => (((x.u.d || {}).events) || [])
    .filter((e) => String(e.appointmentStatus || "") !== "cancelled")
    .map((e) => ({ e, kal: x })));
  // Kontakty jedným volaním (kontaktyNaraz), týždeň ich má ďaleko menej ako 100.
  const idKontaktov = [...new Set(terminy.map((t) => t.e.contactId).filter(Boolean))].slice(0, 100);
  /* Karta k termínu (8. 10. 2026, okienko termínu ako v konzole DKP): v okienku je
     tlačidlo „Neprišiel", ktoré kartu presunie do štádia No-show. Preto treba vedieť,
     ktorá karta patrí k človeku a ktoré štádium je No-show. */
  const [kontakty, pl, op] = await Promise.all([
    kontaktyNaraz(env, idKontaktov),
    ghl(env, `/opportunities/pipelines?locationId=${env.GHL_LOCATION_ID}`),
    ghl(env, `/opportunities/search?location_id=${env.GHL_LOCATION_ID}&limit=${STROP}`),
  ]);
  const vsetkyKartyKal = ((op.d || {}).opportunities || []).filter((x) => maTag((x.contact || {}).tags, tag));
  const pipeliny = (pl.d || {}).pipelines || [];
  const pipeline = pipeliny.length ? vyberPipeline(pipeliny, vsetkyKartyKal, env).pipeline : null;
  const stadia = (pipeline && pipeline.stages) || [];
  const noShow = (stadia.find((s) => kluc(s.name) === kluc(NO_SHOW)) || {}).id || "";
  const kartaKontaktu = {};
  for (const x of vsetkyKartyKal) {
    const cid = (x.contact || {}).id;
    if (!cid || !pipeline || x.pipelineId !== pipeline.id) continue;
    // otvorená karta má prednosť pred uzavretou
    if (kartaKontaktu[cid] && kartaKontaktu[cid].stav === "open") continue;
    kartaKontaktu[cid] = { id: x.id, stageId: x.pipelineStageId, stav: x.status || "open",
      stage: (stadia.find((s) => s.id === x.pipelineStageId) || {}).name || "" };
  }
  const teraz = Date.now();

  const dni = [];
  for (let i = 0; i < 7; i++) {
    const datum = plusDni(od, i);
    const denCislo = new Date(datum + "T12:00:00Z").getUTCDay();
    const otvorene = (zdroj[denCislo] || []).map(([a, b]) => ({ od: a, do: b }));
    if (!otvorene.length) continue;   // zatvorený deň sa nezobrazuje
    dni.push({
      datum, den: DNI_SK[denCislo], otvorene,
      terminy: terminy.filter((t) => vZone(t.e.startTime).datum === datum).map((t) => {
        const c = kontakty[t.e.contactId];
        // 🔴 kontakt mimo tagu konzoly: termín vidno, kto to je a rozhovor nie
        const smie = !!c && maTag(c.tags, tag);
        const meno = smie ? ([c.firstName, c.lastName].filter(Boolean).join(" ") || c.name || c.phone || "Bez mena") : "Rezervované";
        const zaciatokMs = msZo(t.e.startTime);
        const karta = smie ? (kartaKontaktu[t.e.contactId] || null) : null;
        return { id: t.e.id, od: vZone(t.e.startTime).cas, do: vZone(t.e.endTime).cas, meno,
                 kratky: KRATKE_HOVORY.includes(t.kal.id), smsPotvrdenie: "",
                 co: t.kal.cal.name || "Termín", kal: t.kal.poradie, potvrdeny: t.e.appointmentStatus === "confirmed",
                 contactId: smie ? t.e.contactId : "",
                 zaciatok: Number.isFinite(zaciatokMs) ? new Date(zaciatokMs).toISOString() : "",
                 // adresa z termínu, staršie termíny ju nemajú, vtedy z kontaktu
                 adresa: smie ? (String(t.e.address || "").trim() || [c.address1, c.city].filter(Boolean).join(", ")) : "",
                 tel: smie ? (c.phone || "") : "",
                 ...(smie ? planKontaktu(c) : { kedy: "", rozpocet: "" }),
                 karta,
                 // neprišiel = karta je v No-show a termín už bol
                 neprisiel: !!(karta && noShow && karta.stageId === noShow && zaciatokMs < teraz) };
      }),
      zavrete: (((bl.d || {}).events) || []).filter((e) => vZone(e.startTime).datum === datum)
        .map((e) => ({ id: e.id, od: vZone(e.startTime).cas, do: vZone(e.endTime).cas,
                       nazov: e.title || "", zKonzoly: (e.title || "") === NAZOV_BLOKU })),
    });
  }

  /* Potvrdenie krátkeho hovoru zo SMS deň vopred (2. 12. 2026). Stav drží web v D1, termín v GHL sa nemení.
     „potvrdil“ = klikol na odkaz, „poslana“ = SMS odišla, zatiaľ neklikol. Po presune termínu (iný začiatok) nič. */
  const kratke = dni.flatMap((d) => d.terminy).filter((t) => t.kratky);
  if (kratke.length && env.STAT_HESLO) {
    try {
      const r = await fetch(`${AB_WORKER}/api/potvrdenia?heslo=${encodeURIComponent(env.STAT_HESLO)}&ids=${kratke.map((t) => t.id).join(",")}`);
      const p = ((await r.json().catch(() => ({}))).terminy) || {};
      for (const t of kratke) {
        const x = p[t.id];
        if (!x || (t.zaciatok && x.zaciatok !== Date.parse(t.zaciatok))) continue;
        t.smsPotvrdenie = x.potvrdene ? "potvrdil" : x.sms ? "poslana" : "";
      }
    } catch (e) { console.error("potvrdenia hovorov:", String(e)); }
  }

  const vsetky = dni.flatMap((d) => d.otvorene);
  return json({
    ok: true, od, krok, noShow,
    kalendare: kaly.map((x) => ({ poradie: x.poradie, nazov: x.cal.name || "Kalendár" })),
    zaciatok: vsetky.length ? hhmmZ(Math.min(...vsetky.map((h) => minutyZo(h.od)))) : "09:00",
    koniec: vsetky.length ? hhmmZ(Math.max(...vsetky.map((h) => minutyZo(h.do)))) : "17:00",
    dni,
  });
}

/* Zavrie čas: jedna blokácia Miriam ako používateľky, platí vo všetkých jej
   kalendároch. Jedno ťahanie = jedna blokácia, zruší sa jedným klikom. */
async function zavri(env, telo) {
  const datum = String(telo.datum || ""), odCas = String(telo.od || ""), doCas = String(telo.do || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datum) || !/^\d{2}:\d{2}$/.test(odCas)
      || !/^\d{2}:\d{2}$/.test(doCas) || minutyZo(doCas) <= minutyZo(odCas)) {
    return json({ ok: false, error: "zlý čas" }, 400);
  }
  const kto = await pouzivatel(env);
  if (!kto) return json({ ok: false, error: "kalendár nemá priradenú osobu" }, 500);
  const r = await ghl(env, "/calendars/events/block-slots", {
    method: "POST", version: "2021-04-15",
    body: JSON.stringify({ assignedUserId: kto, locationId: env.GHL_LOCATION_ID,
      startTime: isoCas(datum, odCas), endTime: isoCas(datum, doCas), title: NAZOV_BLOKU }),
  });
  if (!r.ok) return json({ ok: false, error: "GHL neuložilo zatvorenie", detail: r.d }, 502);
  return json({ ok: true, id: (r.d || {}).id || "" });
}

/* Otvorí čas späť: zmaže blokáciu. */
async function otvor(env, telo) {
  const id = String(telo.id || "");
  if (!/^[A-Za-z0-9_-]{10,40}$/.test(id)) return json({ ok: false, error: "zlé id" }, 400);
  /* 🔴 Otvoriť smie len čas zavretý v konzole. Blokácie z GHL alebo Google kalendára
        (napr. „Deň architektúry") sú Miriamine vlastné, tie sa tu nemažú.
     🔴 `GET /calendars/events/{id}` s PIT nejde (401 „not yet supported by the IAM
        Service", overené 5. 10. 2026), preto sa blokácia hľadá v zozname dňa. */
  const datum = String(telo.datum || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datum)) return json({ ok: false, error: "chýba dátum" }, 400);
  const kto = await pouzivatel(env);
  const zoznam = await ghl(env, `/calendars/blocked-slots?locationId=${env.GHL_LOCATION_ID}&userId=${kto}`
    + `&startTime=${Date.parse(isoCas(datum, "00:00"))}&endTime=${Date.parse(isoCas(datum, "23:59"))}`, { version: "2021-04-15" });
  if (!zoznam.ok) return json({ ok: false, error: "GHL nedalo zavretý čas" }, 502);
  const blok = (((zoznam.d || {}).events) || []).find((e) => e.id === id);
  if (!blok) return json({ ok: true, uzBolo: true });   // už je otvorené (druhý klik)
  if ((blok.title || "") !== NAZOV_BLOKU) {
    return json({ ok: false, error: "Tento čas nebol zavretý v konzole, otvorte ho tam, kde vznikol." }, 403);
  }
  const r = await ghl(env, `/calendars/events/${id}`, { method: "DELETE", version: "2021-04-15" });
  /* 🔴 Druhý klik (alebo dvojklik) maže už zmazanú blokáciu a GHL vráti 400
     „already been deleted" (overené 5. 10. 2026). Čas je otvorený, to je úspech. */
  if (!r.ok && /already been deleted/i.test(JSON.stringify(r.d || ""))) return json({ ok: true, uzBolo: true });
  if (!r.ok) return json({ ok: false, error: "GHL nezmazalo zatvorenie" }, 502);
  return json({ ok: true });
}

const CESTY = {
  "/api/konverzacie": (env, b) => konverzacie(env, b),
  "/api/vybavene": (env, b) => vybavene(env, b),
  "/api/sprava": (env, b) => sprava(env, b),
  "/api/karta": (env, b) => karta(env, b),
  "/api/odpovedz": (env, b) => odpovedz(env, b),
  "/api/prilezitosti": (env) => prilezitosti(env),
  "/api/presun": (env, b) => presun(env, b),
  "/api/prehlad": (env) => prehlad(env),
  "/api/lievik": (env, b) => lievik(env, b),
  "/api/ab": (env, b) => abTest(env, b),
  "/api/kalendar": (env, b) => kalendar(env, b),
  "/api/zavri": (env, b) => zavri(env, b),
  "/api/otvor": (env, b) => otvor(env, b),
  "/api/zrus-termin": (env, b) => zrusTermin(env, b),
  "/api/vyrad": (env, b) => vyrad(env, b),
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const fn = CESTY[url.pathname];
    if (!fn) return env.ASSETS.fetch(request);
    if (request.method !== "POST") return json({ ok: false, error: "len POST" }, 405);

    let telo = {};
    try { telo = await request.json(); } catch { telo = {}; }

    if (!env.GHL_API_KEY || !env.GHL_LOCATION_ID) {
      return json({ ok: false, error: "konzola nie je nastavená" }, 500);
    }
    if (!heslomOk(env, telo)) {
      return json({ ok: false, error: "nesedí heslo" }, 401);
    }
    // 🔴 Zámerne AŽ po hesle, aby chyba nastavenia nebola vidieť zvonku.
    if (!demoTag(env)) {
      return json({ ok: false, error: "konzola nemá nastavené, čo smie zobraziť" }, 500);
    }

    try {
      return await fn(env, telo);
    } catch (e) {
      return json({ ok: false, error: String(e && e.message || e) }, 500);
    }
  },
};
