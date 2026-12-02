/**
 * GET /api/potvrdenia?heslo=…&ids=a,b,c: stav potvrdenia krátkych hovorov pre konzolu (kalendár).
 * Vráti { ok, terminy: { <id>: { sms: <ms|null>, potvrdene: <ms|null>, zaciatok } } } len pre termíny, kde niečo je.
 * Heslo je to isté ako pri meraní (STAT_HESLO). Viac v functions/_lib/hovor.js.
 */
import { json } from "../_lib/lievik.js";

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  if (!env.STAT_HESLO || url.searchParams.get("heslo") !== env.STAT_HESLO) return json({ ok: false }, 401);
  if (!env.DB) return json({ ok: false, error: "bez DB" }, 500);
  const ids = String(url.searchParams.get("ids") || "").split(",").map((s) => s.trim())
    .filter((s) => /^[A-Za-z0-9]{10,40}$/.test(s)).slice(0, 100);
  if (!ids.length) return json({ ok: true, terminy: {} });
  const r = await env.DB.prepare(
    `SELECT termin, zaciatok, sms, potvrdene FROM hovor_potvrdenie WHERE termin IN (${ids.map(() => "?").join(",")})`)
    .bind(...ids).all();
  const terminy = {};
  for (const x of r.results || []) terminy[x.termin] = { zaciatok: x.zaciatok, sms: x.sms, potvrdene: x.potvrdene };
  return json({ ok: true, terminy });
}
