-- Mechanikas duomenų bazės schema (SQLite).
-- Pinigai – centais, kiekiai ir valandos – šimtosiomis, laikai – ISO 8601 tekstu.
-- Perkeliant į PostgreSQL reikėtų perrašyti trigerius ir PRAGMA.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS tiekejai (
  id TEXT PRIMARY KEY,
  pavadinimas TEXT NOT NULL,
  vaidmuo TEXT NOT NULL CHECK (vaidmuo IN ('autoservisas','mobilus','diagnostika','pagalba','dalys')),
  miestas TEXT NOT NULL,
  spindulys_km INTEGER NOT NULL CHECK (spindulys_km > 0),
  demo INTEGER NOT NULL DEFAULT 0,
  -- Žyma „patikrinta“: arba visi keturi laukai, arba nė vieno.
  patikr_data TEXT, patikr_kas TEXT, patikr_saltinis TEXT, patikr_irasas TEXT,
  CHECK ((patikr_data IS NULL) = (patikr_kas IS NULL)
     AND (patikr_data IS NULL) = (patikr_saltinis IS NULL)
     AND (patikr_data IS NULL) = (patikr_irasas IS NULL))
);

CREATE TABLE IF NOT EXISTS tiekejo_specializacijos (
  tiekejas_id TEXT NOT NULL REFERENCES tiekejai(id) ON DELETE CASCADE,
  eil_nr INTEGER NOT NULL,
  specializacija TEXT NOT NULL,
  PRIMARY KEY (tiekejas_id, specializacija)
);

CREATE TABLE IF NOT EXISTS bylos (
  nuasmeninta TEXT, -- kada kliento prašymu ištrinti asmens duomenys
  id TEXT PRIMARY KEY,
  versija INTEGER NOT NULL,
  sukurta TEXT NOT NULL,
  demo INTEGER NOT NULL DEFAULT 0,
  kliento_vardas TEXT NOT NULL,
  kliento_telefonas TEXT NOT NULL,
  valstybinis_nr TEXT NOT NULL,
  marke TEXT NOT NULL,
  modelis TEXT NOT NULL,
  metai INTEGER,
  vin TEXT,
  miestas TEXT NOT NULL,
  specializacija TEXT NOT NULL,
  aprasymas TEXT NOT NULL,
  busena TEXT NOT NULL CHECK (busena IN ('atvira','vykdoma','uzbaigta','atsaukta')),
  rida INTEGER,
  senos_dalys TEXT CHECK (senos_dalys IN ('grazintos','negrazintos','netaikoma')),
  antra_samata_id TEXT, antra_laikas TEXT, antra_rodyti INTEGER
);
CREATE INDEX IF NOT EXISTS bylos_lenta ON bylos (busena, specializacija);
CREATE INDEX IF NOT EXISTS bylos_auto ON bylos (valstybinis_nr);

CREATE TABLE IF NOT EXISTS samatos (
  id TEXT PRIMARY KEY,
  byla_id TEXT NOT NULL REFERENCES bylos(id) ON DELETE CASCADE,
  eil_nr INTEGER NOT NULL,
  tiekejas_id TEXT NOT NULL REFERENCES tiekejai(id),
  sukurta TEXT NOT NULL,
  diagnoze TEXT NOT NULL,
  galioja_iki TEXT NOT NULL,
  pabaigos_data TEXT NOT NULL,
  busena TEXT NOT NULL CHECK (busena IN ('aktyvi','pakeista','patvirtinta','nepasirinkta')),
  garantija_dalims INTEGER,
  garantija_darbui INTEGER
);

CREATE TABLE IF NOT EXISTS patvirtinimai (
  byla_id TEXT PRIMARY KEY REFERENCES bylos(id) ON DELETE CASCADE,
  samata_id TEXT NOT NULL,
  tiekejas_id TEXT NOT NULL REFERENCES tiekejai(id),
  laikas TEXT NOT NULL,
  suma_ct INTEGER NOT NULL CHECK (suma_ct >= 0),
  pabaigos_data TEXT NOT NULL,
  garantija_dalims INTEGER,
  garantija_darbui INTEGER,
  nori_senu INTEGER
);

CREATE TABLE IF NOT EXISTS pakeitimai (
  id TEXT PRIMARY KEY,
  byla_id TEXT NOT NULL REFERENCES bylos(id) ON DELETE CASCADE,
  eil_nr INTEGER NOT NULL,
  sukurta TEXT NOT NULL,
  priezastis TEXT NOT NULL,
  ankstesne_suma_ct INTEGER NOT NULL,
  nauja_suma_ct INTEGER NOT NULL,
  ankstesne_pabaigos_data TEXT NOT NULL,
  pabaigos_data TEXT NOT NULL,
  busena TEXT NOT NULL CHECK (busena IN ('laukia','patvirtinta','atmesta','automatinis')),
  atsakyta TEXT
);

CREATE INDEX IF NOT EXISTS samatos_byla ON samatos (byla_id, eil_nr);
CREATE INDEX IF NOT EXISTS pakeitimai_byla ON pakeitimai (byla_id, eil_nr);

-- Sąmatos, patvirtinimo ir pakeitimų eilutės.
CREATE TABLE IF NOT EXISTS eilutes (
  byla_id TEXT NOT NULL REFERENCES bylos(id) ON DELETE CASCADE,
  savininkas TEXT NOT NULL CHECK (savininkas IN ('samata','patvirtinimas','pakeitimas_buvo','pakeitimas')),
  savininko_id TEXT NOT NULL,
  eil_nr INTEGER NOT NULL,
  eilutes_id TEXT NOT NULL,
  rusis TEXT NOT NULL CHECK (rusis IN ('dalis','darbas')),
  pavadinimas TEXT NOT NULL,
  dalies_tipas TEXT CHECK (dalies_tipas IN ('originali','analogas','naudota')),
  kiekis_x100 INTEGER NOT NULL CHECK (kiekis_x100 > 0),
  kaina_ct INTEGER NOT NULL CHECK (kaina_ct >= 0),
  CHECK ((rusis = 'dalis') = (dalies_tipas IS NOT NULL)),
  PRIMARY KEY (savininkas, savininko_id, eil_nr)
);

CREATE INDEX IF NOT EXISTS eilutes_byla ON eilutes (byla_id);

CREATE TABLE IF NOT EXISTS nuotraukos (
  id TEXT PRIMARY KEY,
  data_url TEXT NOT NULL,
  ikelta TEXT NOT NULL
);
CREATE TRIGGER IF NOT EXISTS nuotraukos_nekeiciamos BEFORE UPDATE ON nuotraukos
BEGIN SELECT RAISE(ABORT, 'Nuotraukos nekeičiamos'); END;
CREATE TRIGGER IF NOT EXISTS nuotraukos_netrinamos BEFORE DELETE ON nuotraukos
BEGIN SELECT RAISE(ABORT, 'Nuotraukos netrinamos'); END;

CREATE TABLE IF NOT EXISTS bylos_nuotraukos (
  byla_id TEXT NOT NULL REFERENCES bylos(id) ON DELETE CASCADE,
  paskirtis TEXT NOT NULL CHECK (paskirtis IN ('gedimas','pries','po','pakeitimas')),
  pakeitimo_id TEXT NOT NULL DEFAULT '',
  eil_nr INTEGER NOT NULL,
  nuotrauka_id TEXT NOT NULL REFERENCES nuotraukos(id),
  PRIMARY KEY (byla_id, paskirtis, pakeitimo_id, eil_nr)
);

CREATE TABLE IF NOT EXISTS daliu_numeriai (
  byla_id TEXT NOT NULL REFERENCES bylos(id) ON DELETE CASCADE,
  eilutes_id TEXT NOT NULL,
  numeris TEXT NOT NULL,
  PRIMARY KEY (byla_id, eilutes_id)
);

CREATE TABLE IF NOT EXISTS uzbaigimai (
  byla_id TEXT PRIMARY KEY REFERENCES bylos(id) ON DELETE CASCADE,
  laikas TEXT NOT NULL,
  galutine_suma_ct INTEGER NOT NULL,
  patvirtinta_suma_ct INTEGER NOT NULL,
  skirtumas_ct INTEGER NOT NULL,
  laiku INTEGER NOT NULL,
  garantija_dalims_men INTEGER NOT NULL,
  garantija_darbui_men INTEGER NOT NULL,
  garantija_km INTEGER,
  garantijos_salygos TEXT NOT NULL,
  kliento_suma_ct INTEGER,
  CHECK (skirtumas_ct = galutine_suma_ct - patvirtinta_suma_ct)
);

CREATE TABLE IF NOT EXISTS nuomones (
  id TEXT PRIMARY KEY,
  byla_id TEXT NOT NULL REFERENCES bylos(id) ON DELETE CASCADE,
  eil_nr INTEGER NOT NULL,
  tiekejas_id TEXT NOT NULL REFERENCES tiekejai(id),
  laikas TEXT NOT NULL,
  tekstas TEXT NOT NULL,
  samata_id TEXT
);

CREATE TABLE IF NOT EXISTS daliu_pasiulymai (
  id TEXT PRIMARY KEY,
  byla_id TEXT NOT NULL REFERENCES bylos(id) ON DELETE CASCADE,
  eil_nr INTEGER NOT NULL,
  tiekejas_id TEXT NOT NULL REFERENCES tiekejai(id),
  laikas TEXT NOT NULL,
  pavadinimas TEXT NOT NULL,
  dalies_tipas TEXT NOT NULL CHECK (dalies_tipas IN ('originali','analogas','naudota')),
  kaina_ct INTEGER NOT NULL CHECK (kaina_ct >= 0),
  dalies_numeris TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS nuomones_byla ON nuomones (byla_id, eil_nr);
CREATE INDEX IF NOT EXISTS daliu_pasiulymai_byla ON daliu_pasiulymai (byla_id, eil_nr);

CREATE TABLE IF NOT EXISTS atsiliepimai (
  byla_id TEXT PRIMARY KEY REFERENCES bylos(id) ON DELETE CASCADE,
  tekstas TEXT NOT NULL,
  laikas TEXT NOT NULL,
  atsakymo_tekstas TEXT,
  atsakymo_laikas TEXT
);

-- Žurnalas tik pildomas.
CREATE TABLE IF NOT EXISTS garantiniai (
  id TEXT PRIMARY KEY,
  byla_id TEXT NOT NULL REFERENCES bylos(id) ON DELETE CASCADE,
  eil_nr INTEGER NOT NULL,
  sukurta TEXT NOT NULL,
  aprasymas TEXT NOT NULL,
  rida INTEGER,
  uzdarytas TEXT
);

CREATE TABLE IF NOT EXISTS garantiniu_zinutes (
  byla_id TEXT NOT NULL REFERENCES bylos(id) ON DELETE CASCADE,
  kreipinio_id TEXT NOT NULL,
  eil_nr INTEGER NOT NULL,
  laikas TEXT NOT NULL,
  kas TEXT NOT NULL CHECK (kas IN ('klientas','tiekejas')),
  tekstas TEXT NOT NULL,
  sprendimas TEXT CHECK (sprendimas IN ('priimta','apziura','atmesta')),
  PRIMARY KEY (kreipinio_id, eil_nr)
);

CREATE TABLE IF NOT EXISTS garantiniu_nuotraukos (
  byla_id TEXT NOT NULL REFERENCES bylos(id) ON DELETE CASCADE,
  kreipinio_id TEXT NOT NULL,
  eil_nr INTEGER NOT NULL,
  nuotrauka_id TEXT NOT NULL REFERENCES nuotraukos(id),
  PRIMARY KEY (kreipinio_id, eil_nr)
);

CREATE TABLE IF NOT EXISTS zurnalas (
  byla_id TEXT NOT NULL REFERENCES bylos(id),
  eil_nr INTEGER NOT NULL,
  laikas TEXT NOT NULL,
  kas TEXT NOT NULL CHECK (kas IN ('klientas','tiekejas','sistema')),
  tekstas TEXT NOT NULL,
  mato_tiekejas TEXT,
  PRIMARY KEY (byla_id, eil_nr)
);
CREATE TRIGGER IF NOT EXISTS zurnalas_nekeiciamas BEFORE UPDATE ON zurnalas
BEGIN SELECT RAISE(ABORT, 'Žurnalas nekeičiamas'); END;
CREATE TRIGGER IF NOT EXISTS zurnalas_netrinamas BEFORE DELETE ON zurnalas
BEGIN SELECT RAISE(ABORT, 'Žurnalas netrinamas'); END;

-- Tik serveriui ----------------------------------------------------------

-- Saugomos tik raktų SHA-256 santraukos.
CREATE TABLE IF NOT EXISTS api_raktai (
  santrauka TEXT PRIMARY KEY,
  tiekejas_id TEXT NOT NULL REFERENCES tiekejai(id) ON DELETE CASCADE,
  sukurta TEXT NOT NULL,
  galioja_iki TEXT,
  atsauktas TEXT
);
CREATE TABLE IF NOT EXISTS kliento_raktai (
  santrauka TEXT PRIMARY KEY,
  byla_id TEXT NOT NULL REFERENCES bylos(id) ON DELETE CASCADE,
  sukurta TEXT,
  galioja_iki TEXT,
  atsauktas TEXT
);
CREATE TABLE IF NOT EXISTS webhookai (
  tiekejas_id TEXT PRIMARY KEY REFERENCES tiekejai(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  paslaptis TEXT NOT NULL,
  raktas TEXT -- jį užregistravusio rakto santrauka; negaliojant raktui nesiunčiama
);
-- Neišsiųsti el. laiškai ir SMS: siuntėjas prijungiamas vėliau.
CREATE TABLE IF NOT EXISTS pranesimai (
  id INTEGER PRIMARY KEY,
  sukurta TEXT NOT NULL,
  kanalas TEXT NOT NULL CHECK (kanalas IN ('sms','email')),
  gavejas TEXT NOT NULL,
  tema TEXT NOT NULL,
  tekstas TEXT NOT NULL,
  issiusta TEXT
);
