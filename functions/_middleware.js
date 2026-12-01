/**
 * Poddoména plan.miriamczompoly.sk (28. 10. 2026, Jano): len lievik „Plán od Miriam“ pre reklamu.
 * „/“ ukáže /profil a adresa ostane krátka. Lievik, plán, API a súbory idú ďalej ako na www.
 * Všetko ostatné (úvod, služby, diagnostika, blog) presmeruje na www, aby sa človek z lievika
 * cez odkaz „Domov“ nevrátil späť na formulár.
 * 🔴 Na každej inej adrese (www, náhľady) middleware nerobí nič, okrem videí nižšie.
 */
const LIEVIK = /^\/(profil|profil-rezervacia|plan|gdpr|robots\.txt)(\.html)?\/?$|^\/(api|assets)\//;

export async function onRequest({ request, next, env }) {
  const url = new URL(request.url);
  if (/^\/assets\/video\/[\w-]+\.mp4$/.test(url.pathname)) return video(request, env, url);
  if (!url.hostname.startsWith("plan.")) return next();
  if (url.pathname === "/") {
    return env.ASSETS.fetch(new Request(new URL("/profil" + url.search, url), request));
  }
  if (LIEVIK.test(url.pathname)) return next();
  return Response.redirect("https://www.miriamczompoly.sk" + url.pathname + url.search, 302);
}

/* Videá z /assets/video/ (Pred zmenou, 1. 12. 2026). 🔴 Statické súbory Pages odpovedajú na
   „Range: bytes=0-1“ kódom 200 a celým súborom, iPhone (Safari) chce 206 a bez neho video
   nemusí pustiť vôbec. Rozsah preto vyreže tento kód. Prevzaté z GHLtool lievik/02_KOD.md,
   časť „Range a _routes.json“ (zmerané na DKP 27. 9. 2026).
   Skúška: curl -s -o /dev/null -D - -H "Range: bytes=0-1" https://www.miriamczompoly.sk/assets/video/pz-vsl.mp4
   musí vrátiť 206 a Content-Range: bytes 0-1/<veľkosť>. */
async function video(request, env, url) {
  const cely = await env.ASSETS.fetch(new Request(url.toString(), { method: "GET" }));
  const typ = cely.headers.get("content-type") || "";
  // chýbajúci súbor Pages podá ako index.html s 200, pre <video> to má byť 404
  if (!cely.ok || typ.includes("text/html")) return new Response("", { status: 404 });
  let velkost = Number(cely.headers.get("content-length") || "");
  const rozsah = request.headers.get("range");
  let buffer = null;                        // lokálny wrangler dĺžku neposiela
  if (rozsah && !(velkost > 0)) {
    buffer = new Uint8Array(await cely.arrayBuffer()); velkost = buffer.byteLength;
  }
  const h = new Headers({ "Content-Type": typ || "video/mp4", "Accept-Ranges": "bytes" });
  for (const k of ["etag", "last-modified", "cache-control"]) {
    const v = cely.headers.get(k);
    if (v) h.set(k, v);
  }
  if (!rozsah) {
    if (velkost > 0) h.set("Content-Length", String(velkost));
    return new Response(request.method === "HEAD" ? null : cely.body, { status: 200, headers: h });
  }
  const m = /^bytes=(\d*)-(\d*)$/.exec(rozsah.trim());
  let od, po;
  if (m && m[1] !== "") { od = +m[1]; po = m[2] !== "" ? Math.min(+m[2], velkost - 1) : velkost - 1; }
  else if (m && m[2] !== "") { od = Math.max(0, velkost - +m[2]); po = velkost - 1; }
  if (od === undefined || !(od <= po) || od >= velkost) {
    return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${velkost}` } });
  }
  h.set("Content-Range", `bytes ${od}-${po}/${velkost}`);
  h.set("Content-Length", String(po - od + 1));
  if (buffer) return new Response(buffer.slice(od, po + 1), { status: 206, headers: h });
  let poz = 0; const citac = cely.body.getReader();
  return new Response(new ReadableStream({
    async pull(c) {
      for (;;) {
        const { done, value } = await citac.read();
        if (done) return c.close();
        const zac = poz, kon = poz + value.byteLength; poz = kon;
        if (kon <= od) continue;
        const z = Math.max(od, zac) - zac, k = Math.min(po + 1, kon) - zac;
        if (k > z) c.enqueue(value.subarray(z, k));
        if (kon > po) { c.close(); await citac.cancel(); }
        return;
      }
    },
    cancel() { return citac.cancel(); },
  }), { status: 206, headers: h });
}
