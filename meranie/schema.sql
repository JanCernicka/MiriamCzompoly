-- Meranie lievika Miriam Czompoly. Tvar presne podľa GHLtool lievik/06_KONZOLA.md.
CREATE TABLE IF NOT EXISTS udalosti (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  cas         INTEGER NOT NULL,   -- Date.now(), milisekundy
  sid         TEXT    NOT NULL,   -- náhodné číslo návštevy, nie človek
  krok        TEXT    NOT NULL,   -- len z uzavretého zoznamu KROKY
  stranka     TEXT,
  kreativa    TEXT,               -- utm_content
  zdroj       TEXT,               -- utm_source
  zariadenie  TEXT,               -- mobil / tablet / desktop, samotný UA sa neukladá
  meta        TEXT,               -- napr. ktoré tlačidlo, koľko sekúnd
  umiestnenie TEXT,               -- utm_term
  varianta    TEXT                -- 'a' / 'b' pri A/B teste, inak NULL
);
CREATE INDEX IF NOT EXISTS idx_cas  ON udalosti (cas);
CREATE INDEX IF NOT EXISTS idx_sid  ON udalosti (sid);
CREATE INDEX IF NOT EXISTS idx_krok ON udalosti (krok, cas);

-- Potvrdenie úvodného hovoru deň vopred (2. 12. 2026, Miriam: „pri úvodnom hovore mám veľa ľudí, ktorí
-- neprídu, mohli by ste im deň vopred poslať správu, nech mi potvrdia“). Jeden riadok na termín.
-- Zapisuje functions/api/ghl/potvrdenie-hovoru.js (SMS odišla) a functions/ok/[id].js (klik v SMS),
-- číta konzola cez /api/potvrdenia. Pri presune termínu sa riadok prepíše (nový začiatok, nové potvrdenie).
CREATE TABLE IF NOT EXISTS hovor_potvrdenie (
  termin     TEXT PRIMARY KEY,    -- id termínu v GHL
  kontakt    TEXT NOT NULL,       -- id kontaktu v GHL
  kalendar   TEXT NOT NULL,
  zaciatok   INTEGER NOT NULL,    -- začiatok termínu, ms
  sms        INTEGER,             -- kedy odišla SMS, ms
  potvrdene  INTEGER              -- kedy klikol na odkaz, ms; NULL = zatiaľ nie
);

-- Zastavenie automatiky po odpovedi (11. 12. 2026). Zapisuje functions/api/ghl/odpovede.js,
-- ktorý každé 2 minúty volá worker miriam-odpovede (meranie/odpovede/).
CREATE TABLE IF NOT EXISTS odpovede_spracovane (
  sprava       TEXT PRIMARY KEY,  -- id správy v GHL, každá odpoveď sa spracuje raz
  kontakt      TEXT NOT NULL,     -- id kontaktu v GHL
  typ          TEXT,              -- TYPE_SMS, TYPE_EMAIL, ...
  kedy         INTEGER,           -- kedy prišla, ms
  spracovane   INTEGER            -- kedy dostal značky odpisal a zastav-sekvencie, ms
);
CREATE TABLE IF NOT EXISTS odpovede_stav (
  kluc     TEXT PRIMARY KEY,      -- 'od': od kedy hľadať nové odpovede, ms
  hodnota  INTEGER
);
