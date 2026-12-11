/**
 * GET /api/sloty: voľné termíny kalendára diagnostiky pre variantu B.
 * Ten istý kalendár ako GHL widget na variante A, kapacita je spoločná.
 * Prvých 5 dní s voľnom, najviac 8 časov na deň (celé hodiny).
 * TEST_REZIM bez kľúča: termíny podľa skutočného rozvrhu kalendára
 * (pracovné dni 9:00 až 16:00), nič sa nečíta z GHL.
 */
import { json, nastavene, volneSloty, KALENDAR_ID, KALENDAR_ONLINE_ID, KALENDAR_PLAN_ID } from "../_lib/ghl.js";

function dve(n) { return (n < 10 ? "0" : "") + n; }
function testove() {
  const out = [];
  for (let i = 1; out.length < 5 && i < 20; i++) {
    const d = new Date(Date.now() + i * 86400000);
    const key = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Bratislava" }).format(d);
    const wd = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Bratislava", weekday: "short" }).format(d);
    if (wd === "Sat" || wd === "Sun") continue;
    const off = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Bratislava", timeZoneName: "shortOffset" })
      .format(d).match(/GMT([+-]\d+)/);
    const h = off ? parseInt(off[1], 10) : 2;
    const o = (h < 0 ? "-" : "+") + dve(Math.abs(h)) + ":00";
    const slots = [];
    for (let x = 9; x <= 16; x++) slots.push(`${key}T${dve(x)}:00:00${o}`);
    out.push({ date: key, slots });
  }
  return out;
}

/* 🔴 1. 12. 2026: GHL odmieta súbežné dopyty na free-slots. Odpoveď sa preto drží 45 s v cache na okraji,
   súbežní návštevníci dostanú jednu odpoveď a GHL jeden dopyt. Bezpečné, lebo každá rezervácia
   (/api/termin, /api/rozhovor, /api/zmena-hovor) overuje voľný čas priamo v GHL a obsadený vráti ako slot_taken. */
const CACHE_S = 45;

export async function onRequestGet({ request, env, waitUntil }) {
  // ?typ=online: kalendár online diagnostiky, ?typ=rozhovor: 10-minútový hovor k plánu z lievika /profil
  // (od 12. 10. 2026), inak diagnostika u zákazníčky doma
  const adresa = new URL(request.url);
  const typ = adresa.searchParams.get("typ");
  const kluc = new Request(`${adresa.origin}/api/sloty?typ=${encodeURIComponent(typ || "")}`, { method: "GET" });
  const cache = typeof caches !== "undefined" ? caches.default : null;
  if (cache && nastavene(env)) {
    const ulozene = await cache.match(kluc).catch(() => null);
    if (ulozene) return ulozene;
  }
  const online = typ === "online", rozhovor = typ === "rozhovor";
  const kalendar = rozhovor ? KALENDAR_PLAN_ID : online ? KALENDAR_ONLINE_ID : KALENDAR_ID;
  // diagnostika len celé hodiny (8 za deň), hovor k plánu aj polhodiny (celý deň, 9:00 až 16:30)
  const minuty = rozhovor ? ["00", "30"] : ["00"];
  const naDen = rozhovor ? 16 : 8;
  if (!nastavene(env)) {
    if (env.TEST_REZIM === "1") return json({ ok: true, test: true, days: testove() });
    return json({ ok: false, error: "not_configured" }, 500);
  }
  try {
    const teraz = Date.now();
    const sloty = await volneSloty(env, teraz, teraz + 14 * 86400000, kalendar);
    const days = Object.keys(sloty).sort()
      .map((date) => ({ date, slots: sloty[date].filter((s) => minuty.includes(s.slice(14, 16))).slice(0, naDen) }))
      .filter((d) => d.slots.length).slice(0, rozhovor ? 3 : 5);   // krátky hovor: 3 najbližšie dni (Jano 11. 12.)
    const odpoved = json({ ok: true, days });
    if (cache) {
      const doCache = new Response(odpoved.clone().body, odpoved);
      doCache.headers.set("Cache-Control", `public, max-age=${CACHE_S}`);
      const zapis = cache.put(kluc, doCache).catch(() => {});
      if (waitUntil) waitUntil(zapis); else await zapis;
    }
    return odpoved;
  } catch (e) {
    console.error("sloty zlyhali", String(e));
    return json({ ok: false, error: "ghl_error" }, 502);
  }
}
