/* Meranie lievika „Pred veľkou zmenou“ do D1 pre A/B test usporiadania stránky (2. 12. 2026,
   Miriam: „otázky dajte na mobile hneď hore“, Jano: „urob A/B test, jeden náš, jeden ich“).
   Príchod na /pred-zmenou hlási functions/pred-zmenou.js už v <head> (aj s variantou), tu sú ďalšie kroky.
   Ten istý sid a tie isté kľúče v sessionStorage ako meranie plánu a diagnostiky.
   🔴 Nový krok treba pridať aj do KROKY vo functions/_lib/lievik.js, do zberača
      (meranie/zberac/dist/_worker.js, KROKY_PZ) a do konzoly (PZ_POPIS), inak ho server zahodí.
   Varianta: window.PZ_AB (na /pred-zmenou), inak cookie mc_pz. Bez cookie je to A (test vypnutý).
   Bez osobných údajov: náhodné číslo návštevy, reklama z adresy, typ zariadenia.
   Náhľady (TEST_REZIM) server do D1 nezapisuje. */
(function () {
  "use strict";
  var poslane = {};
  function sid() {
    var s = sessionStorage.getItem("lievik_sid");
    if (!s) {
      s = ((window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()) + Math.random())
        .replace(/[^a-z0-9]/gi, "").slice(0, 32);
      sessionStorage.setItem("lievik_sid", s);
    }
    return s;
  }
  function drz(k, p) {
    var q = new URLSearchParams(location.search).get(p);
    if (q) sessionStorage.setItem("lievik_" + k, q);
    return sessionStorage.getItem("lievik_" + k) || "";
  }
  function varianta() {
    if (window.PZ_AB === "a" || window.PZ_AB === "b") return window.PZ_AB;
    var m = document.cookie.match(/(?:^|;\s*)mc_pz=(a|b)/);
    return m ? m[1] : "a";
  }
  /* raz = krok sa za jednu návštevu stránky pošle najviac raz */
  window.PZ_KROK = function (krok, meta, raz) {
    try {
      if (window.top !== window.self) return;
      if (raz) { if (poslane[krok]) return; poslane[krok] = 1; }
      var telo = JSON.stringify({ sid: sid(), ab: varianta(), krok: krok, stranka: location.pathname,
        kreativa: drz("kreativa", "utm_content"), zdroj: drz("zdroj", "utm_source"),
        umiestnenie: drz("umiestnenie", "utm_term"), meta: meta == null ? null : String(meta) });
      /* text/plain zámerne: iný typ spustí preflight a beacon pri odchode nestihne */
      if (!(navigator.sendBeacon && navigator.sendBeacon("/api/krok", new Blob([telo], { type: "text/plain" }))))
        fetch("/api/krok", { method: "POST", body: telo, keepalive: true });
    } catch (e) { /* meranie nesmie pokaziť stránku */ }
  };
  try {
    var p = location.pathname.replace(/\.html$/, "").replace(/\/+$/, "");
    if (p === "/pred-zmenou-hovor") window.PZ_KROK("pz-hovor-pristal", null, true);
    /* Ďakovná stránka vlažných a studených (3. 12. 2026, Jano: „koľko z nich kliklo na to tlačidlo, že chcú ten e-book“).
       Teplota do `meta` z odpovedí v sessionStorage („pz“), keď tam sú. E-book stránka ukáže len pri novostavbe. */
    if (p === "/pred-zmenou-dakujem") {
      var tep = function () {
        try { var u = JSON.parse(sessionStorage.getItem("pz") || "null"); return u && window.PZ ? window.PZ.teplota(u.o) : null; }
        catch (e) { return null; }
      };
      document.addEventListener("DOMContentLoaded", function () {
        window.PZ_KROK("pz-dakujem-pristal", tep(), true);
        if (document.querySelector('a[href*="form.fapi.cz"]')) window.PZ_KROK("pz-ebook-ponuka", tep(), true);
      });
      document.addEventListener("click", function (e) {
        var a = e.target.closest && e.target.closest('a[href*="form.fapi.cz"], #zaujem, a[href*="/pred-zmenou-poradie"]');
        if (!a) return;
        var k = a.id === "zaujem" ? "pz-zaujem-klik" : /fapi/.test(a.getAttribute("href") || "") ? "pz-ebook-klik" : "pz-poradie-klik";
        window.PZ_KROK(k, tep(), true);
      }, true);
      return;
    }
    if (p !== "/pred-zmenou") return;
    document.addEventListener("DOMContentLoaded", function () {
      var f = document.getElementById("zmenaForm");
      if (!f) return;
      /* „uvidela otázky“ = prvá otázka je aspoň z tretiny na obrazovke. Na variante B je hneď pod nadpisom,
         na A až pod videom a recenziami. Práve tento rozdiel test meria. */
      var ciel = document.getElementById("otazky") || f;
      if ("IntersectionObserver" in window) {
        var io = new IntersectionObserver(function (z) {
          for (var i = 0; i < z.length; i++) if (z[i].isIntersecting) {
            window.PZ_KROK("pz-formular-videl", null, true); io.disconnect(); return;
          }
        }, { threshold: 0.33 });
        io.observe(ciel.querySelector(".otazka") || ciel);
      }
      f.addEventListener("change", function () { window.PZ_KROK("pz-formular-zacal", null, true); });
    });
  } catch (e) {}
})();
