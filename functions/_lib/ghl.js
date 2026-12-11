/* Spoločné pre funkcie lievika. PIT žije len v secrets projektu, nikdy v gite. */
export const GHL = "https://services.leadconnectorhq.com";
export const LOCATION_TZ = "Europe/Bratislava";

// kalendár „Interiérová diagnostika“ (ten istý ako na /diagnostika, kapacita je spoločná)
export const KALENDAR_ID = "fUjAzOhv2VyiY3XTguPz";
// kalendár „Interiérová diagnostika online“ (od 5. 10. 2026). Samostatný, aby potvrdenie
// z WF3 („u teba doma“, adresa) nechodilo online zákazníčkam. Rezerva 120 min pred a 90 min
// po termíne, lebo Miriam môže byť na diagnostike u niekoho doma. Tá istá Miriam, GHL
// konflikty medzi kalendármi rešpektuje (overené na termíne 9. 10. o 16:30).
export const KALENDAR_ONLINE_ID = "wjoOfJUC7lOPYKU3pUlu";
// kalendár „Hovor k plánu (10 min)“ (12. 10. 2026) pre lievik /profil: horúcim z testu
// Miriam po telefóne odovzdá plán. Vlastný kalendár, aby nebežali workflowy iných kalendárov.
// Bez GHL notifikácií a bez Google pozvánky (bola po anglicky), potvrdenie posiela /api/rozhovor.
export const KALENDAR_PLAN_ID = "Mrfqa49pMQPuVyba2nqm";
// kalendár „Úvodný hovor Pred zmenou (10 min)“ (1. 12. 2026) pre lievik /pred-zmenou. Vlastný, lebo na kalendári
// Plánu beží workflow Plánu (SMS „k tvojmu planu“, e-mail „Tvoj plán“, značka plan-vlazny a s ňou sekvencia Plánu)
// a GHL ho spúšťa pri KAŽDEJ zmene termínu, aj pri presune. Bez značky sa to rozlíšiť nedá, s vlastným kalendárom áno.
// Pripomienka a zrušenie: workflowy „Pred zmenou: úvodný hovor, …“ na tomto kalendári.
// 🔴 Voľné časy sa z neho NEČÍTAJÚ: GHL tu ignoruje openHours (ponúka 8:00 až 17:30, zmerané 1. 12.), preto sa
// berú z KALENDAR_PLAN_ID (9 až 17, 2 h vopred). Termín v jednom kalendári blokuje čas v druhom, overené oboma smermi.
export const KALENDAR_ZMENA_ID = "oGBvoEAyn7d8J3VejuoG";
// ceny od 5. 10. 2026 (Miriam, zhodné s FAPI aj s návodom „Ako začať s interiérom“)
export const CENA_OSOBNE = 290, CENA_ONLINE = 250;
// Miriam, bez assignedUserId vráti GHL 422
export const MIRIAM_USER_ID = "hSQHxikFZUetHZUYqJZO";
// pipeline „Hlavný predajný proces“, fáza „Diagnostika rezervovaná“
export const PIPELINE_ID = "Ue40eB5LDhvgIAOIcDqC";
export const FAZA_REZERVOVANA = "3e4dff82-13e7-47c6-858a-67ba2a36d877";
// fáza „Krátky hovor rezervovaný“ (hovor k plánu z /profil)
export const FAZA_HOVOR = "af9825ca-fb11-4c7b-8efa-fe9e997a3ee7";
// fáza „Lead“ (prvá v pipeline). Karty z plánu tu boli len 3. 11., odvtedy idú do FAZA_LEAD_MAGNET.
export const FAZA_LEAD = "e8f6e92b-860a-4014-a2db-332b16cc2ffc";
// fáza „Zobral lead magnet (plán na víkend)“, hneď za Lead (4. 11. 2026, Jano): každý, kto odošle
// otázky na /profil. Karta sa odtiaľ posunie sama pri rezervácii hovoru alebo diagnostiky.
export const FAZA_LEAD_MAGNET = "51108ff3-4d4a-4ae3-80bf-c90fa36b278c";
// kontakt Miriam (+421 918 819 906): SMS o novom hovore k plánu idú sem, ako upozornenia z WF3
export const MIRIAM_KONTAKT_ID = "UQbUlsXxUiimaBoVuMHQ";

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

export const hlavicky = (env, version = "2021-07-28") => ({
  Authorization: `Bearer ${env.GHL_API_KEY}`,
  Version: version,
  "Content-Type": "application/json",
  Accept: "application/json",
});

export const nastavene = (env) => !!(env.GHL_API_KEY && env.GHL_LOCATION_ID);

/* Celé meno z formulára → krstné a priezvisko (11. 12. 2026). Miriam 9. 12.: „Ahoj Anna Kramárová“,
   meno aj priezvisko po „Ahoj“ prezrádza hromadný mail. Ľudia píšu celé meno aj do poľa „Krstné meno“
   (10 kontaktov z Plánu). Titul na začiatku (Ing., Mgr.) sa preskočí. */
export function rozdelMeno(cele) {
  let slova = String(cele || "").trim().split(/\s+/).filter(Boolean);
  while (slova.length > 1 && /\.$/.test(slova[0])) slova = slova.slice(1);
  // „mária“ → „Mária“, len keď je celé malými; „McKenzie“ a pod. sa nechá tak, ako to napísali.
  const velke = (w) => (w && w === w.toLocaleLowerCase("sk") ? w[0].toLocaleUpperCase("sk") + w.slice(1) : w);
  const priezvisko = slova.slice(1).filter((w) => !/\.$/.test(w) || w.length > 4)
    .map((w) => velke(w.replace(/[,;]+$/, ""))).filter(Boolean).join(" ");
  return { krstne: velke(slova[0] || ""), priezvisko };
}

// voľné termíny: { "2026-09-28": ["2026-09-28T09:00:00+02:00", ...], ... }
/* 🔴 1. 12. 2026: GHL odmieta súbežné dopyty na free-slots. Pri 16 naraz zlyhalo všetkých 16, pri 4 súbežných
   návštevníkoch 18 zo 72 a stránka s hovorom potom písala „obsadené“. Pri 429 a 5xx preto ešte dva pokusy. */
export async function volneSloty(env, odMs, doMs, kalendar = KALENDAR_ID) {
  const url = `${GHL}/calendars/${kalendar}/free-slots?startDate=${odMs}&endDate=${doMs}&timezone=${encodeURIComponent(LOCATION_TZ)}`;
  let r, d;
  for (let pokus = 0; pokus < 3; pokus++) {
    if (pokus) await new Promise((ok) => setTimeout(ok, pokus * 500 + Math.random() * 400));
    r = await fetch(url, { headers: hlavicky(env, "2021-04-15") });
    d = await r.json().catch(() => ({}));
    if (r.ok || (r.status !== 429 && r.status < 500)) break;
  }
  if (!r.ok) throw new Error(`free-slots ${r.status}`);
  const out = {};
  for (const [k, v] of Object.entries(d)) if (v && Array.isArray(v.slots)) out[k] = v.slots;
  return out;
}

/* Príležitosť kontaktu v hlavnej pipeline (3. 11. 2026). Kontakt bez otvorenej príležitosti dostane
   novú vo fáze `faza`. Otvorenú v tejto pipeline vo fáze zo zoznamu `posunZ` posunie do `faza`
   (len dopredu: z Lead na hovor, z Lead alebo z hovoru na diagnostiku). Inú otvorenú nechá tak,
   nech sa nikomu neprepíše karta, ktorú Miriam posunula ručne.
   Chyba sa len zapíše do logu, formulár ani rezervácia kvôli nej nespadnú. */
export async function prilezitost(env, contactId, { faza, posunZ = [], nazov, zdroj, hodnota }) {
  const H = hlavicky(env);
  try {
    const s = await fetch(`${GHL}/opportunities/search?location_id=${env.GHL_LOCATION_ID}&contact_id=${contactId}&status=open&limit=5`, { headers: H });
    const sd = await s.json().catch(() => ({}));
    if (!s.ok) { console.error("príležitosť hľadanie", s.status); return null; }
    const otvorene = sd.opportunities || [];
    if (!otvorene.length) {
      const telo = { locationId: env.GHL_LOCATION_ID, pipelineId: PIPELINE_ID, pipelineStageId: faza,
                     contactId, name: nazov, status: "open" };
      if (zdroj) telo.source = zdroj;
      if (hodnota) telo.monetaryValue = hodnota;
      const op = await fetch(`${GHL}/opportunities/`, { method: "POST", headers: H, body: JSON.stringify(telo) });
      if (!op.ok) { console.error("príležitosť založenie", op.status); return null; }
      return "zalozena";
    }
    const x = otvorene.find((o) => o.pipelineId === PIPELINE_ID && posunZ.includes(o.pipelineStageId));
    if (!x) return "uz-ma";
    // 🔴 PUT chce pipelineId aj pipelineStageId (rovnako ako presun v konzole)
    const zmena = { pipelineId: PIPELINE_ID, pipelineStageId: faza };
    if (hodnota && !Number(x.monetaryValue)) zmena.monetaryValue = hodnota;
    const p = await fetch(`${GHL}/opportunities/${x.id}`, { method: "PUT", headers: H, body: JSON.stringify(zmena) });
    if (!p.ok) { console.error("príležitosť posun", p.status); return null; }
    return "posunuta";
  } catch (e) { console.error("príležitosť", String(e)); return null; }
}
