/**
 * /ok/<id termínu>: odkaz zo SMS deň pred úvodným hovorom („Plati? Potvrd jednym klikom“). Viac v _lib/hovor.js.
 *   GET   stránka; keď termín platí, skript ho hneď potvrdí (POST) a ukáže „Ďakujem, hovor platí“
 *   POST  zapíše potvrdenie do D1 (hovor_potvrdenie.potvrdene) a poznámku ku kontaktu v GHL
 * 🔴 Potvrdzuje až POST zo skriptu alebo z tlačidla, nikdy samotné otvorenie odkazu: náhľady odkazov
 *    v správach a roboti stránku otvoria bez človeka a potvrdili by hovor, ktorý nikto nepotvrdil.
 * 🔴 Termín v GHL sa nemení (zmena by znova spustila pripomienky), len poznámka ku kontaktu.
 */
import { GHL, hlavicky, nastavene } from "../_lib/ghl.js";
import { ROBOT } from "../_lib/lievik.js";
import { KRATKE, msZ, platny, terminPodlaId, kedyStranka } from "../_lib/hovor.js";
import { kedyText } from "../_lib/profil.js";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function stranka(nadpis, text, { potvrdit = false, ok = false } = {}) {
  const telo = potvrdit
    ? `<h1 id="n">Potvrdzujem…</h1><p id="t">Chvíľku.</p>
       <form method="post" id="f"><button type="submit">Áno, hovor platí</button></form>
       <script>
       (function(){
         var f = document.getElementById("f"); f.style.display = "none";
         fetch(location.pathname, { method: "POST", headers: { "x-potvrdenie": "1" } })
           .then(function (r) { return r.json(); })
           .then(function (d) {
             if (!d.ok) throw 0;
             document.getElementById("n").innerHTML = "&#10003; Ďakujem, hovor platí";
             document.getElementById("t").textContent = d.text;
           })
           .catch(function () {
             document.getElementById("n").textContent = "Platí hovor?";
             document.getElementById("t").textContent = "Potvrď ho, prosím, tlačidlom.";
             f.style.display = "block";
           });
       })();
       </script>`
    : `<h1>${ok ? "&#10003; " : ""}${esc(nadpis)}</h1><p>${esc(text)}</p>`;
  return new Response(`<!doctype html><html lang="sk"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow">
<title>Úvodný hovor · Miriam Czompoly</title>
<style>
  body{margin:0;background:#fff;color:#262019;font:400 17px/1.5 Inter,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}
  main{max-width:520px;margin:0 auto;padding:48px 20px;text-align:center}
  .meno{font-size:13px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#6f5a36;margin:0 0 18px}
  h1{font:600 30px/1.15 "Cormorant Garamond",Georgia,serif;margin:0 0 12px}
  p{margin:0 0 18px}
  button{font:700 17px/1 Inter,system-ui,sans-serif;background:#262019;color:#fff;border:0;border-radius:12px;padding:16px 26px;cursor:pointer}
</style></head><body><main><p class="meno">Miriam Czompoly · interiérová dizajnérka</p>${telo}</main></body></html>`,
    { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

async function nacitaj(ctx) {
  const id = String(ctx.params.id || "");
  if (!/^[A-Za-z0-9]{10,40}$/.test(id) || !nastavene(ctx.env) || !ctx.env.DB) return { chyba: true };
  let e = null;
  try { e = await terminPodlaId(ctx.env, id); } catch (x) { console.error("ok:", String(x)); return { chyba: true }; }
  const zac = e ? msZ(e.startTime) : NaN;
  if (!platny(e) || !Number.isFinite(zac) || zac < Date.now() - 3600000) return { neplati: true };
  const riadok = await ctx.env.DB.prepare("SELECT zaciatok, potvrdene FROM hovor_potvrdenie WHERE termin = ?").bind(id).first();
  const potvrdene = !!(riadok && riadok.potvrdene && riadok.zaciatok === zac);
  return { id, e, zac, potvrdene };
}

export async function onRequestGet(ctx) {
  const s = await nacitaj(ctx);
  if (s.chyba) return stranka("Niečo sa pokazilo", "Skús odkaz otvoriť ešte raz o chvíľu.");
  if (s.neplati) return stranka("Tento hovor už nie je v kalendári", "Ak si chceš dohodnúť nový čas, napíš Miriam na dizajn@miriamczompoly.sk.");
  const text = `Zavolám ti ${kedyStranka(s.zac)}.`;
  if (s.potvrdene) return stranka("Hovor platí", `Už je potvrdený. ${text}`, { ok: true });
  return stranka("", "", { potvrdit: true });
}

export async function onRequestPost(ctx) {
  const ajax = ctx.request.headers.get("x-potvrdenie") === "1";
  const odpoved = (ok, text) => ajax
    ? new Response(JSON.stringify({ ok, text }), { status: ok ? 200 : 400, headers: { "content-type": "application/json", "cache-control": "no-store" } })
    : Response.redirect(new URL(ctx.request.url).toString(), 303);
  if (ROBOT.test(ctx.request.headers.get("user-agent") || "")) return odpoved(false, "");
  const s = await nacitaj(ctx);
  if (s.chyba || s.neplati) return odpoved(false, "");
  const text = `Zavolám ti ${kedyStranka(s.zac)}.`;
  if (s.potvrdene) return odpoved(true, text);
  const teraz = Date.now();
  await ctx.env.DB.prepare(
    `INSERT INTO hovor_potvrdenie (termin, kontakt, kalendar, zaciatok, sms, potvrdene) VALUES (?, ?, ?, ?, NULL, ?)
     ON CONFLICT(termin) DO UPDATE SET zaciatok = excluded.zaciatok, potvrdene = excluded.potvrdene`)
    .bind(s.id, s.e.contactId || "", s.e.calendarId, s.zac, teraz).run();
  if (s.e.contactId) {
    const nazov = (KRATKE[s.e.calendarId] || {}).nazov || "Hovor";
    const r = await fetch(`${GHL}/contacts/${s.e.contactId}/notes`, { method: "POST", headers: hlavicky(ctx.env),
      body: JSON.stringify({ body: `${nazov} ${kedyText(s.zac)} potvrdený kliknutím v SMS (${kedyText(teraz).replace(/^vo? \S+ /, "")}).` }) });
    if (!r.ok) console.error("ok: poznámka", r.status);
  }
  return odpoved(true, text);
}
