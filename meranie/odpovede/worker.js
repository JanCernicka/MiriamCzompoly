/**
 * miriam-odpovede: každé 2 minúty zavolá web, ktorý nájde nové odpovede zákazníkov
 * a zastaví im automatické sekvencie. Celá logika je vo functions/api/ghl/odpovede.js,
 * tu je len budík (Pages nevedia cron). Kľúč je tajomstvo KLUC, rovnaké ako ODPOVEDE_KLUC na webe.
 * Nasadenie: cd meranie/odpovede && npx -y wrangler deploy
 */
const CIEL = "https://miriam-web-staging.pages.dev/api/ghl/odpovede";

export default {
  async scheduled(event, env, ctx) {
    const r = await fetch(`${CIEL}?kluc=${encodeURIComponent(env.KLUC)}`, {
      method: "POST", headers: { "User-Agent": "miriam-odpovede/1 (cron)" },
    });
    const t = await r.text();
    if (!r.ok || t.includes('"oznacene":[{')) console.log("odpovede", r.status, t.slice(0, 500));
  },
};
