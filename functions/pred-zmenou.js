/**
 * /pred-zmenou: adresa, kam mieri reklama „Pred veľkou zmenou“. A/B test usporiadania stránky
 * (2. 12. 2026, Miriam: „otázky sú až pod videom a 12 recenziami, dajte ich na mobile hneď hore“,
 * Jano: „urob A/B test, jeden náš, jeden ich“). Podľa GHLtool lievik/03_AB_TEST.md.
 *
 *   varianta A  stránka, ako bola: nadpis, video, tlačidlo, recenzie, potom otázky
 *   varianta B  nadpis, hneď otázky, potom video, tlačidlo a recenzie. Na mobile aj na počítači
 *               (Jano 2. 12.: „uprav to aj na PC, nech je A/B test 100 %“).
 *
 * 🔴 Jedna adresa, žiadne presmerovanie. Obe varianty sú TEN ISTÝ súbor pred-zmenou.html,
 *    B sa z neho poskladá tu presunutím bloku s videom a recenziami za otázky. Text, formulár,
 *    meranie aj ďakovné stránky sú tak na A aj B rovnaké a meria sa len poradie.
 * 🔴 CACHE: no-store a Vary: Cookie, inak by CDN podávala jednu variantu všetkým.
 * 🔴 Keby čokoľvek zlyhalo, podá sa stránka bez úprav (A). Reklama nesmie skončiť na chybe.
 *
 * Kontrola: ?ab=a alebo ?ab=b ukáže danú variantu (a zapamätá si ju v cookie).
 *   for i in $(seq 1 20); do curl -s -o /dev/null -D - -A "Mozilla/5.0 (iPhone)" \
 *     https://www.miriamczompoly.sk/pred-zmenou | grep -i '^x-mc-pz'; done | sort | uniq -c
 */
import { citajCookie, ROBOT } from "./_lib/lievik.js";

/* 🔴 Delenie 50/50 zapnuté? false = každý dostane A, B len cez ?ab=b (kontrola pred spustením).
   Kto to prepne, zapíše čas nasadenia do VERZIE v konzole (konzola/dist/_worker.js). */
const DELENIE_ZAPNUTE = true;   // zapnuté 2. 12. 2026 (Jano: „ab test zapni“)
const COOKIE = "mc_pz";
const DNI = 30;

function rozhodni(url, req) {
  const nutene = (url.searchParams.get("ab") || "").toLowerCase();
  if (nutene === "a" || nutene === "b") return { v: nutene, nova: true, dovod: "parameter" };
  const c = citajCookie(req, COOKIE);
  if (c === "a" || c === "b") return { v: c, nova: false, dovod: "cookie" };
  if (ROBOT.test(req.headers.get("user-agent") || "")) return { v: "a", nova: false, dovod: "robot" };
  if (!DELENIE_ZAPNUTE) return { v: "a", nova: false, dovod: "test-vypnuty" };
  return { v: Math.random() < 0.5 ? "a" : "b", nova: true, dovod: "nahoda" };
}

/* Príchod sa hlási hneď v <head> (03_AB_TEST.md: meranie pred </body> by znevýhodnilo variantu,
   ktorej stránka sa načítava dlhšie). Zvyšok krokov hlási assets/js/pz-meranie.js. */
function hlava(v) {
  return `
<script>
(function(){
  try {
    window.PZ_AB = ${JSON.stringify(v)};
    if (window.top !== window.self) return;
    var s = sessionStorage.getItem("lievik_sid");
    if (!s) { s = ((window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()) + Math.random())
                .replace(/[^a-z0-9]/gi, "").slice(0, 32);
              sessionStorage.setItem("lievik_sid", s); }
    function drz(k, p){ var q = new URLSearchParams(location.search).get(p);
      if (q) sessionStorage.setItem("lievik_" + k, q); return sessionStorage.getItem("lievik_" + k) || ""; }
    var telo = JSON.stringify({ sid: s, ab: window.PZ_AB, krok: "pz-pristal", stranka: location.pathname,
      kreativa: drz("kreativa", "utm_content"), zdroj: drz("zdroj", "utm_source"), umiestnenie: drz("umiestnenie", "utm_term") });
    /* text/plain zámerne: iný typ spustí preflight a beacon pri odchode nestihne */
    if (!(navigator.sendBeacon && navigator.sendBeacon("/api/krok", new Blob([telo], {type:"text/plain"}))))
      fetch("/api/krok", {method:"POST", body:telo, keepalive:true});
  } catch(e){}
})();
<\/script>`;
}

/* Varianta B: blok s videom, tlačidlom a recenziami ide z úvodu za sekciu s otázkami.
   🔴 Značky ZACIATOK a KONIEC musia v pred-zmenou.html ostať presne takto. Keď sa nenájdu,
      vráti sa null a podá sa A (radšej žiadny test než rozbitá stránka). */
const ZACIATOK = "<!-- pz-ab-media -->";
const KONIEC = "<!-- /pz-ab-media -->";
const ZA_OTAZKAMI = "<!-- /pz-ab-formular -->";
function poskladajB(html) {
  const i = html.indexOf(ZACIATOK), j = html.indexOf(KONIEC), k = html.indexOf(ZA_OTAZKAMI);
  if (i < 0 || j < i || k < j) return null;
  const media = html.slice(i, j + KONIEC.length);
  const sekcia = `<section class="hero hero-media"><div class="obal">${media}</div></section>`;
  const bez = html.slice(0, i) + html.slice(j + KONIEC.length);
  const k2 = bez.indexOf(ZA_OTAZKAMI);
  return bez.slice(0, k2 + ZA_OTAZKAMI.length) + "\n" + sekcia + bez.slice(k2 + ZA_OTAZKAMI.length);
}

export async function onRequestGet(ctx) {
  const odpoved = await ctx.next();
  try {
    if (odpoved.status !== 200 || !(odpoved.headers.get("content-type") || "").includes("text/html")) return odpoved;
    const url = new URL(ctx.request.url);
    const r = rozhodni(url, ctx.request);
    let html = await odpoved.clone().text();
    if (r.v === "b") {
      const b = poskladajB(html);
      if (b === null) { console.error("pred-zmenou: značky pre variantu B chýbajú, podávam A"); r.v = "a"; }
      else html = b;
    }
    html = html.replace(/<html([^>]*)>/i, (m, a) => `<html${a} data-ab="${r.v}">`);
    html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + hlava(r.v)) : hlava(r.v) + html;
    const h = new Headers(odpoved.headers);
    h.set("content-type", "text/html; charset=utf-8");
    h.delete("content-length");            // 🔴 inak sa predĺžená odpoveď oreže
    h.delete("content-encoding");
    h.delete("etag");
    h.set("Cache-Control", "no-store");
    h.append("Vary", "Cookie");
    h.set("x-mc-pz", r.v);
    if (r.nova && r.dovod !== "robot") {
      h.append("Set-Cookie", `${COOKIE}=${r.v}; Path=/; Max-Age=${DNI * 86400}; SameSite=Lax; Secure`);
    }
    return new Response(html, { status: 200, headers: h });
  } catch (e) {
    console.error("pred-zmenou: delenie zlyhalo, podávam stránku bez úprav", String(e));
    return odpoved;
  }
}
