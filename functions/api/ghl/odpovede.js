/**
 * POST /api/ghl/odpovede?kluc=…: keď kontakt odpíše, automatika sa zastaví.
 *
 * Volá ho každé 2 minúty worker `miriam-odpovede` (Cloudflare cron, meranie/odpovede/).
 * Nájde nové prichádzajúce SMS a e-maily a kontaktu dá značky:
 *   odpisal            ostane natrvalo (konzola, workflow po hovore)
 *   zastav-sekvencie   na ňu čaká GHL workflow „Odpísal: zastaviť všetky sekvencie (Claude)“,
 *                      ten vyradí zo všetkých sekvencií Plán aj Pred zmenou a značku zase zoberie,
 *                      aby zabral aj pri ďalšej odpovedi
 *
 * Miriam 9. 12.: „keď mi niekto odpíše, automatické e-maily sú potom krok vedľa“. Jano 11. 12.: urob to.
 *
 * 🔴 Prečo nie GHL spúšťač „zákazník odpísal“ (customer_replied): pri Miriam sa nespustí. Odpovede
 *    e-mailom chodia ako preposlané (meta.forwarded) a SMS cez našu bránu ShapelesAI SMS. Doložené
 *    8. 11. (odpoveď e-mailom, sekvencia išla ďalej) a 10. 12. (dve zákazníčky, SMS aj e-mail).
 *    Workflow d0e8c056 s týmto spúšťačom má navyše opakovaný vstup vypnutý.
 *
 * Nepočíta sa chat na webe (chatbot, typ 29) ani záznamy aktivít. Miriamin vlastný kontakt sa preskakuje.
 * Každá správa sa spracuje raz (D1 odpovede_spracovane). Keď značka zlyhá, správa sa nezapíše
 * a značka sa skúsi pri ďalšom behu znova.
 */
import { GHL, json, hlavicky, nastavene, MIRIAM_KONTAKT_ID } from "../../_lib/ghl.js";

const ZNACKY = ["odpisal", "zastav-sekvencie"];
const PRESAH = 3 * 60000;        // prekryv behov, správa sa aj tak spracuje len raz
const NAJVIAC = 15;              // konverzácií za jeden beh (limit podvolaní Pages Functions)
const PRVY_BEH = 15 * 60000;     // keď ešte nie je stav, pozri 15 minút dozadu

// Odpoveď je správa človeka v kanáli, kde odpisuje Miriam. Chat na webe nie (tam píše chatbot).
const TEXTY = new Set(["TYPE_SMS", "TYPE_EMAIL", "TYPE_CUSTOM_SMS", "TYPE_CUSTOM_EMAIL", "TYPE_FACEBOOK",
  "TYPE_INSTAGRAM", "TYPE_WHATSAPP", "TYPE_GMB", "TYPE_CALL"]);
const CISLA = new Set([1, 2, 3, 20]);   // hovor, SMS, e-mail, SMS cez bránu (overené 11. 12. na účte Miriam)
export const jeOdpoved = (m) => !!m && m.direction === "inbound" &&
  (TEXTY.has(String(m.messageType || "")) || CISLA.has(Number(m.type)));

export async function onRequestPost({ request, env }) {
  const kluc = new URL(request.url).searchParams.get("kluc");
  if (!env.ODPOVEDE_KLUC || kluc !== env.ODPOVEDE_KLUC) return json({ ok: false }, 401);
  if (!nastavene(env) || !env.DB) return json({ ok: false, error: "not_configured" }, 500);

  const teraz = Date.now();
  const st = await env.DB.prepare("SELECT hodnota FROM odpovede_stav WHERE kluc = 'od'").first();
  const od = st ? Number(st.hodnota) : teraz - PRVY_BEH;
  const H = hlavicky(env, "2021-04-15");

  // 🔴 Listuje sa, kým nie je za hranicou. Hromadný e-mail zo sekvencie zmení naraz desiatky
  //    rozhovorov (11. 12.: posledných 40 bolo z jedného dňa) a odpoveď by inak ostala za nimi.
  let vsetky = [], kurzor = null;
  for (let strana = 0; strana < 4; strana++) {
    const r = await fetch(`${GHL}/conversations/search?locationId=${env.GHL_LOCATION_ID}&limit=100&sort=desc&sortBy=last_message_date` +
      (kurzor ? `&startAfterDate=${kurzor}` : ""), { headers: H });
    if (!r.ok) return json({ ok: false, error: "ghl_search", kod: r.status }, 502);
    const kus = ((await r.json().catch(() => ({}))).conversations) || [];
    vsetky = vsetky.concat(kus);
    const posledna = kus.length ? Number(kus[kus.length - 1].lastMessageDate || 0) : 0;
    if (kus.length < 100 || posledna < od - PRESAH) break;
    kurzor = posledna;
  }
  const videne = new Set();
  const zmenene = vsetky
    .filter((k) => Number(k.lastMessageDate || 0) >= od - PRESAH && !videne.has(k.id) && videne.add(k.id))
    .sort((a, b) => Number(a.lastMessageDate) - Number(b.lastMessageDate));
  const naRad = zmenene.slice(0, NAJVIAC);
  // Keď sa nezmestilo všetko, ďalší beh začne pri prvej nespracovanej konverzácii.
  let noveOd = zmenene.length > NAJVIAC ? Number(naRad[naRad.length - 1].lastMessageDate) : teraz;

  const oznacene = [], uzOznacene = new Set();
  let chyby = 0;
  for (const k of naRad) {
    if (!k.contactId || k.contactId === MIRIAM_KONTAKT_ID) continue;
    const mr = await fetch(`${GHL}/conversations/${k.id}/messages?limit=20`, { headers: H });
    if (!mr.ok) { chyby++; noveOd = Math.min(noveOd, Number(k.lastMessageDate) - 1); continue; }
    const spravy = ((((await mr.json().catch(() => ({}))).messages) || {}).messages) || [];
    for (const m of spravy) {
      const kedy = Date.parse(m.dateAdded || "");
      if (!jeOdpoved(m) || !(kedy >= od - PRESAH)) continue;
      const uz = await env.DB.prepare("SELECT 1 AS x FROM odpovede_spracovane WHERE sprava = ?").bind(m.id).first();
      if (uz) continue;
      const cid = m.contactId || k.contactId;
      if (!uzOznacene.has(cid)) {
        const t = await fetch(`${GHL}/contacts/${cid}/tags`, { method: "POST", headers: hlavicky(env),
          body: JSON.stringify({ tags: ZNACKY }) });
        if (!t.ok) { chyby++; noveOd = Math.min(noveOd, kedy - 1); console.error("odpovede: značka zlyhala", t.status, cid); continue; }
        uzOznacene.add(cid);
        oznacene.push({ kontakt: cid, typ: String(m.messageType || m.type) });
      }
      await env.DB.prepare(
        "INSERT OR IGNORE INTO odpovede_spracovane (sprava, kontakt, typ, kedy, spracovane) VALUES (?, ?, ?, ?, ?)")
        .bind(m.id, cid, String(m.messageType || m.type), kedy, teraz).run();
    }
  }
  await env.DB.prepare("INSERT INTO odpovede_stav (kluc, hodnota) VALUES ('od', ?) ON CONFLICT(kluc) DO UPDATE SET hodnota = excluded.hodnota")
    .bind(noveOd).run();
  if (oznacene.length || chyby) console.log("odpovede:", JSON.stringify({ oznacene, chyby }));
  return json({ ok: true, od, konverzacii: naRad.length, zostalo: zmenene.length - naRad.length, oznacene, chyby });
}
