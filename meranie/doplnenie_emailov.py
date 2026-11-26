"""Doplnenie 2 nových e-mailov plánu („Nanútim ti svoj štýl?“ a o 3 dni „Koľko stojí jeden zlý nákup“) ľuďom,
ktorí boli v starej sekvencii pred 11. 11. 2026. Jano 11. 11.: „pošleš iba tie nové maily“. Jano 24. 11.: spúšťa sa
len v dňoch, keď niekto dobehne (jednorazové naplánované úlohy 27. 11. až 4. 12. o 9:17).

Skript je bez stavu, všetko odvodí z GHL pri každom spustení. Pôvodná verzia mala snímku a záznam v dočasnom
priečinku sedenia a 26. 11. zmizli aj s kontajnerom.
  Kto patrí:  kontakt so značkou plan-vlazny alebo plan-ostatni, pridaný pred snímkou 11. 11. 2026 09:20 UTC
  Hotovo:     má značku plan-doplnenie (tú spustí workflow „doplnenie“: Nanútim hneď, o 3 dni Koľko)
  Vynechaný:  DND, diagnostika, odpísal(a), už dostal(a) Nanútim, Janov testovací kontakt
  Pridať:     posledný e-mail starej sekvencie „Keď budeš chcieť ísť ďalej“ prišiel aspoň pred 20 h
  Inak čaká.  Kto nemá žiadny e-mail starej sekvencie, ten ju nedobehne („nedobehne“), počíta sa zvlášť.

  python3 meranie/doplnenie_emailov.py           iba vypíše, čo by spravil
  python3 meranie/doplnenie_emailov.py naozaj    pridá značku a najviac 6 minút čaká, či prišiel Nanútim

Potrebuje GHL_FIREBASE_REFRESH_TOKEN v prostredí a GHLtool vedľa (premenná GHLTOOL, predvolene /home/user/GHLtool).
Na výstupe nie sú mená ani adresy."""
import datetime as dt
import json
import os
import sys
import time

sys.path.insert(0, os.environ.get("GHLTOOL", "/home/user/GHLtool"))
from cli_anything.gohighlevel.utils.ghl_internal_client import InternalGHLClient, TokenManager  # noqa: E402

LOC = "o86atLjsdR9IoUTWgYna"
S = "https://services.leadconnectorhq.com"
SNIMKA = "2026-11-11T09:20"                  # kedy sa spustili nové workflowy; kto prišiel neskôr, má nové e-maily v sekvencii
VYNECHAT = {"z297q1TbLHIBHZ31S0Il"}          # Janov testovací kontakt; team@ (76Luqq…) ostáva ako kontrolka
STARA = ("Ako ti ide prvý krok?", "Skôr než pôjdeš nakupovať", "Keď budeš chcieť ísť ďalej")
POSLEDNY, NANUTIM = STARA[2], "Nanútim ti svoj štýl?"
c = InternalGHLClient(TokenManager(), LOC)


def get(p, v="2021-07-28"):
    for _ in range(3):
        r = c.request("GET", p, version=v, base_url=S)
        if r:
            return r
        time.sleep(2)
    return {}


def spravy(cid):
    """(smer, predmet, kedy) všetkých správ kontaktu."""
    v = []
    for kv in get(f"/conversations/search?locationId={LOC}&contactId={cid}", "2021-04-15").get("conversations") or []:
        for m in (get(f"/conversations/{kv['id']}/messages?limit=60", "2021-04-15").get("messages") or {}).get("messages") or []:
            v.append((m.get("direction"), ((m.get("meta") or {}).get("email") or {}).get("subject") or "", m.get("dateAdded") or ""))
    return v


def kontakty():
    ids = {}
    for tag in ("plan-vlazny", "plan-ostatni"):
        strana = 1
        while True:
            r = c.request("POST", "/contacts/search", {"locationId": LOC, "page": strana, "pageLimit": 100,
                          "filters": [{"field": "tags", "operator": "contains", "value": tag}]}, version="2021-07-28", base_url=S) or {}
            k = r.get("contacts") or []
            for x in k:
                d = x.get("dateAdded") or "9999"
                if isinstance(d, (int, float)):   # vyhľadávanie vracia milisekundy, detail kontaktu ISO text
                    d = dt.datetime.fromtimestamp(d / 1000, dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S")
                if d < SNIMKA:
                    ids[x["id"]] = x
            if len(k) < 100:
                break
            strana += 1
    return ids


def main():
    naozaj = len(sys.argv) > 1 and sys.argv[1] == "naozaj"
    teraz = time.time()
    vysl, pridane = {}, []
    pocet = lambda k: vysl.__setitem__(k, vysl.get(k, 0) + 1)  # noqa: E731
    vsetci = kontakty()
    for cid in sorted(vsetci):
        k = get(f"/contacts/{cid}").get("contact") or {}
        tagy = k.get("tags") or []
        if "plan-doplnenie" in tagy:
            pocet("hotovo (má nové e-maily)"); continue
        if cid in VYNECHAT:
            pocet("vynechaný: test"); continue
        if not k:
            pocet("vynechaný: nenájdený"); continue
        if k.get("dnd"):
            pocet("vynechaný: dnd"); continue
        if any(t.startswith("diagnostika") for t in tagy):
            pocet("vynechaný: diagnostika"); continue
        sp = spravy(cid)
        if any(smer == "inbound" for smer, *_ in sp):
            pocet("vynechaný: odpísal(a)"); continue
        if any(p.startswith(NANUTIM) for _, p, _ in sp):
            pocet("vynechaný: Nanútim už dostal(a)"); continue
        if not any(smer == "outbound" and p.startswith(STARA) for smer, p, _ in sp):
            pocet("nedobehne (nemá žiadny e-mail starej sekvencie)"); continue
        posl = [d for smer, p, d in sp if smer == "outbound" and p.startswith(POSLEDNY)]
        if not posl or teraz - dt.datetime.fromisoformat(max(posl).replace("Z", "+00:00")).timestamp() < 20 * 3600:
            pocet("čaká na koniec starej sekvencie"); continue
        if not naozaj:
            pocet("pridať teraz"); continue
        c.request("POST", f"/contacts/{cid}/tags", {"tags": ["plan-doplnenie"]}, version="2021-07-28", base_url=S)
        ok = "plan-doplnenie" in ((get(f"/contacts/{cid}").get("contact") or {}).get("tags") or [])
        pocet("pridaná značka" if ok else "CHYBA pri značke")
        if ok:
            pridane.append(cid)
        time.sleep(0.3)
    print(f"kontaktov zo starej sekvencie: {len(vsetci)} |", json.dumps(vysl, ensure_ascii=False))
    print("ešte čaká:", vysl.get("čaká na koniec starej sekvencie", 0) + vysl.get("pridať teraz", 0))
    if pridane:   # do 6 minút má prísť Nanútim (workflow „doplnenie“ ho posiela hneď)
        zostava, koniec = set(pridane), time.time() + 360
        while zostava and time.time() < koniec:
            for cid in list(zostava):
                if any(smer == "outbound" and p.startswith(NANUTIM) for smer, p, _ in spravy(cid)):
                    zostava.discard(cid)
            if zostava:
                time.sleep(45)
        print(f"dostali Nanútim: {len(pridane) - len(zostava)} z {len(pridane)}" + (f" | ZATIAĽ NIE: {len(zostava)}" if zostava else ""))


if __name__ == "__main__":
    main()
