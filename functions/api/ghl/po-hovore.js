/**
 * POST /api/ghl/po-hovore?kluc=…: dva dni po hovore k plánu zapne sekvenciu vlažných (značka plan-vlazny),
 * ale len tomu, kto medzitým neodpísal.
 *
 * Volá ho posledný krok GHL workflowu „Plán: hovor k plánu, pripomienka a plán po hovore (Claude)“
 * (predtým tam bola priamo značka plan-vlazny). customData: kontakt = {{contact.id}}.
 *
 * Prečo (Miriam 9. 12.): zákazníčka dvakrát napísala „ruším“ a dva dni po termíne jej workflow zapol
 * sekvenciu vlažných, prišlo jej ďalších päť e-mailov. Kto odpísal, má značku odpisal
 * (functions/api/ghl/odpovede.js) a Miriam mu píše osobne.
 * Vetvenie priamo v GHL (if/else) sa cez API nedá spoľahlivo overiť (GHLtool workflow-cookbook.md),
 * preto rozhoduje web. Kľúč je ten istý ako pri odpovediach (ODPOVEDE_KLUC).
 */
import { GHL, json, hlavicky, nastavene } from "../../_lib/ghl.js";

export async function onRequestPost({ request, env }) {
  const kluc = new URL(request.url).searchParams.get("kluc");
  if (!env.ODPOVEDE_KLUC || kluc !== env.ODPOVEDE_KLUC) return json({ ok: false }, 401);
  if (!nastavene(env)) return json({ ok: false, error: "not_configured" }, 500);
  let b;
  try { b = await request.json(); } catch { return json({ ok: false, error: "bad_json" }, 400); }
  const cd = b.customData || b.custom_data || {};
  const kontakt = String(cd.kontakt || b.kontakt || b.contact_id || b.contactId || "").trim();
  if (!/^[A-Za-z0-9]{10,40}$/.test(kontakt)) return json({ ok: false, error: "bad_contact" }, 400);

  const r = await fetch(`${GHL}/contacts/${kontakt}`, { headers: hlavicky(env) });
  if (!r.ok) return json({ ok: false, error: "ghl_contact", kod: r.status }, 502);
  const c = ((await r.json().catch(() => ({}))).contact) || {};
  const tagy = (c.tags || []).map((t) => String(t).toLowerCase());
  if (tagy.includes("odpisal")) {
    console.log("po-hovore: kontakt odpísal, sekvencia vlažných sa nezapína", kontakt);
    return json({ ok: true, pokracuje: false, dovod: "odpisal" });
  }
  const t = await fetch(`${GHL}/contacts/${kontakt}/tags`, { method: "POST", headers: hlavicky(env),
    body: JSON.stringify({ tags: ["plan-vlazny"] }) });
  if (!t.ok) return json({ ok: false, error: "ghl_tag", kod: t.status }, 502);
  return json({ ok: true, pokracuje: true });
}
