/**
 * POST /api/ghl/potvrdenie-hovoru?kluc=…: SMS deň pred úvodným hovorom s odkazom na potvrdenie.
 * Volá ho GHL workflow „… potvrdenie hovoru deň vopred (Claude)“ 24 h pred hovorom, customData kontakt.
 * Viac v functions/_lib/hovor.js.
 *
 * 🔴 Workflow nevie, či termín medzitým niekto zrušil (zrušenie nezastaví čakanie, GHLtool workflow-cookbook.md),
 *    preto sa termín vždy prečíta z GHL znova: pošle sa len na platný termín v kalendári krátkych hovorov,
 *    ktorý začína o 18 až 30 hodín. Kto si hovor rezervoval neskôr než deň vopred, SMS nedostane.
 * 🔴 Na jeden termín a jeden začiatok najviac jedna SMS (D1 hovor_potvrdenie). Po presune termínu
 *    sa začiatok zmení a SMS príde znova, v nový čas.
 */
import { json, nastavene } from "../../_lib/ghl.js";
import { KLUC_POTVRDENIE, KRATKE, msZ, platny, terminyKontaktu, terminPodlaId, smsText, smsOk, posliSms } from "../../_lib/hovor.js";

const OD = 18 * 3600000, DO = 30 * 3600000;

export async function onRequestPost({ request, env }) {
  const url = new URL(request.url);
  if (url.searchParams.get("kluc") !== KLUC_POTVRDENIE) return json({ ok: false }, 401);
  let b;
  try { b = await request.json(); } catch { return json({ ok: false, error: "bad_json" }, 400); }
  const cd = b.customData || b.custom_data || {};
  const kontakt = String(cd.kontakt || b.kontakt || b.contact_id || b.contactId || "").trim();
  if (!/^[A-Za-z0-9]{10,40}$/.test(kontakt)) return json({ ok: false, error: "bad_contact" }, 400);
  if (!nastavene(env) || !env.DB) return json({ ok: false, error: "not_configured" }, 500);

  const teraz = Date.now();
  let terminy;
  try { terminy = await terminyKontaktu(env, kontakt); }
  catch (e) { console.error("potvrdenie:", String(e)); return json({ ok: false, error: "ghl" }, 502); }
  const casovo = terminy.filter(platny)
    .map((e) => ({ e, zac: msZ(e.startTime) }))
    .filter((x) => Number.isFinite(x.zac) && x.zac - teraz >= OD && x.zac - teraz <= DO)
    .sort((x, y) => x.zac - y.zac);
  // 🔴 Zoznam termínov kontaktu ukazuje `status: "booked"` aj pri ZRUŠENOM termíne (overené 11. 12. 2026
  //    na testovacom termíne). Skutočný stav (appointmentStatus) je len v detaile termínu.
  const kandidati = [];
  for (const x of casovo) {
    const d = await terminPodlaId(env, x.e.id).catch(() => null);
    if (d && platny({ ...x.e, ...d, calendarId: d.calendarId || x.e.calendarId })) kandidati.push(x);
  }
  if (!kandidati.length) {
    console.log("potvrdenie: kontakt nemá platný krátky hovor o deň, SMS neodchádza", kontakt);
    return json({ ok: true, poslane: false, dovod: "ziadny_termin_o_den" });
  }
  const { e, zac } = kandidati[0];
  const uz = await env.DB.prepare("SELECT zaciatok, sms FROM hovor_potvrdenie WHERE termin = ?").bind(e.id).first();
  if (uz && uz.sms && uz.zaciatok === zac) return json({ ok: true, poslane: false, dovod: "uz_poslane" });

  const text = smsText(e, zac, teraz);
  if (!smsOk(text)) { console.error("potvrdenie: SMS nie je čistý GSM-7 do 160 znakov", text); return json({ ok: false, error: "sms_text" }, 500); }
  const ok = await posliSms(env, kontakt, text);
  if (!ok) return json({ ok: false, error: "sms" }, 502);
  await env.DB.prepare(
    `INSERT INTO hovor_potvrdenie (termin, kontakt, kalendar, zaciatok, sms, potvrdene) VALUES (?, ?, ?, ?, ?, NULL)
     ON CONFLICT(termin) DO UPDATE SET kontakt = excluded.kontakt, kalendar = excluded.kalendar,
       zaciatok = excluded.zaciatok, sms = excluded.sms, potvrdene = NULL`)
    .bind(e.id, kontakt, e.calendarId, zac, teraz).run();
  return json({ ok: true, poslane: true, termin: e.id, kalendar: KRATKE[e.calendarId].nazov });
}
