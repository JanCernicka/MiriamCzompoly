/* Potvrdenie úvodného hovoru deň vopred (2. 12. 2026). Miriam: „Pri úvodnom hovore mám veľa ľudí, ktorí
   neprídu, už 18. Mohli by ste im deň vopred poslať správu, nech mi potvrdia ÁNO?“ Jano: „sms pred hovorom urob“,
   text schválil 2. 12. („okej použi to“).

   Postup: GHL workflow (jeden na kalendár) počká na 24 h pred hovorom a zavolá /api/ghl/potvrdenie-hovoru.
   Tu sa overí, že termín stále platí a je naozaj o deň, a pošle sa SMS s odkazom /ok/<id termínu>.
   Klik na odkaz zapíše potvrdenie do D1 (tabuľka hovor_potvrdenie) a poznámku ku kontaktu. Konzola ho ukáže.
   🔴 Termín v GHL sa pri potvrdení NEMENÍ: každá zmena termínu zobudí customer_appointment a pripomienky
      by sa pustili znova.
   🔴 Potvrdzuje sa odkazom, nie odpoveďou ÁNO: odpoveď cez našu SMS bránu do GHL nepríde (GHLtool
      lievik/04_NAPOJENIE.md, 25. 10. 2026). */
import { GHL, hlavicky, KALENDAR_PLAN_ID, KALENDAR_ZMENA_ID } from "./ghl.js";
import { kedyText, gsm, smsOk } from "./profil.js";

/* Kľúč webhooku z GHL workflowov (je v adrese webhooku vo workflowoch „… potvrdenie hovoru deň vopred“). */
export const KLUC_POTVRDENIE = "itHMQlv3q6QqmoDvCLirUau9";
export const WEB_KRATKO = "miriamczompoly.sk";

/* Kalendár → čo hovoríme v SMS. Iné kalendáre (diagnostika) sem nepatria. */
export const KRATKE = {
  [KALENDAR_ZMENA_ID]: { co: "na 10 minut", nazov: "Úvodný hovor" },   // 11. 12.: predtým „na uvodny hovor“
  [KALENDAR_PLAN_ID]:  { co: "na 10 minut", nazov: "Hovor k plánu" },  // 11. 12.: predtým „k tvojmu planu“
};

const ZONA = "Europe/Bratislava";
function posunMin(ms) {
  const z = new Intl.DateTimeFormat("en-GB", { timeZone: ZONA, timeZoneName: "longOffset" })
    .formatToParts(new Date(ms)).find((p) => p.type === "timeZoneName");
  const m = String((z || {}).value || "").match(/GMT([+-])(\d{2}):(\d{2})/);
  return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0;
}
/* GHL vracia začiatok raz ako ISO s posunom, raz ako „2026-12-03 11:30:00“ v čase lokality. */
export function msZ(s) {
  const t = String(s || "");
  const m = t.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (m) {
    const naivne = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
    return naivne - posunMin(naivne) * 60000;
  }
  const d = Date.parse(t);
  return Number.isFinite(d) ? d : NaN;
}
const datum = (ms) => new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(new Date(ms));
const cas = (ms) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: ZONA, hour: "2-digit",
  minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return `${Number(p.hour)}:${p.minute}`; };
/* „zajtra o 11:30“, „dnes o 11:30“, inak „v stredu 3.12. o 11:30“ (bez diakritiky, do SMS) */
export function kedySms(ms, teraz = Date.now()) {
  if (datum(ms) === datum(teraz)) return `dnes o ${cas(ms)}`;
  if (datum(ms) === datum(teraz + 86400000)) return `zajtra o ${cas(ms)}`;
  return kedyText(ms, true);
}
/* „zajtra o 11:30“ s diakritikou, na stránku */
export function kedyStranka(ms, teraz = Date.now()) {
  if (datum(ms) === datum(teraz)) return `dnes o ${cas(ms)}`;
  if (datum(ms) === datum(teraz + 86400000)) return `zajtra o ${cas(ms)}`;
  return kedyText(ms, false);
}

export function smsText(termin, zaciatok, teraz = Date.now()) {
  const k = KRATKE[termin.calendarId];
  return gsm(`Miriam Czompoly: ${kedySms(zaciatok, teraz)} ti volam ${k.co}. Plati? Potvrd jednym klikom: ${WEB_KRATKO}/ok/${termin.id}`);
}
export { smsOk };

const stav = (e) => String(e.appointmentStatus || e.appointment_status || e.status || "").toLowerCase();
export const platny = (e) => !!e && !!KRATKE[e.calendarId] && !["cancelled", "canceled", "invalid", "noshow"].includes(stav(e));

export async function terminyKontaktu(env, kontakt) {
  const r = await fetch(`${GHL}/contacts/${kontakt}/appointments`, { headers: hlavicky(env, "2021-07-28") });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`termíny kontaktu ${r.status}`);
  return d.events || d.appointments || [];
}
export async function terminPodlaId(env, id) {
  const r = await fetch(`${GHL}/calendars/events/appointments/${id}`, { headers: hlavicky(env, "2021-04-15") });
  if (r.status === 404 || r.status === 400) return null;
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`termín ${r.status}`);
  return d.appointment || d.event || (d.id ? d : null);
}
export async function posliSms(env, contactId, message) {
  const r = await fetch(`${GHL}/conversations/messages`, { method: "POST", headers: hlavicky(env, "2021-04-15"),
    body: JSON.stringify({ type: "SMS", contactId, message }) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.messageId) { console.error("potvrdenie: SMS", r.status, JSON.stringify(d).slice(0, 300)); return false; }
  return true;
}
