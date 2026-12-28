import { createHash, randomBytes } from 'node:crypto';
import { chmodSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { VersijosKonfliktas, type Saugykla } from '../src/data/saugykla';
import { bylosNuotraukos } from '../src/domain/byla';
import type { Faktai } from '../src/domain/faktai';
import type { Byla, Eilute, Nuotrauka, Tiekejas } from '../src/domain/tipai';
import type { Pranesimas } from '../src/integrations/sasajos';
import schema from './schema.sql?raw';

type Eil = Record<string, any>;

/** SQL NULL → laukas praleidžiamas. */
const be = <T>(o: Eil): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined)) as T;

/** Sąmatoje žadėta garantija. Senos bazės stulpeliai yra TEXT, todėl skaičius atstatomas. */
function zadama(o: Eil) {
  const [dalims, darbui] = [o.garantija_dalims, o.garantija_darbui].map((x) => (x === null || x === undefined ? undefined : Number(x)));
  if (dalims === undefined && darbui === undefined) return {};
  return { garantija: { ...(dalims !== undefined && { dalimsMen: dalims }), ...(darbui !== undefined && { darbuiMen: darbui }) } };
}

export const santrauka = (raktas: string) => createHash('sha256').update(raktas).digest('hex');
export const naujasRaktas = () => randomBytes(32).toString('base64url');

/** Kiek dienų galioja naujas raktas, jei nenurodyta kitaip. */
export const TIEKEJO_RAKTO_DIENOS = 365;
export const BYLOS_RAKTO_DIENOS = 730;
const poDienu = (nuo: Date, n: number) => new Date(nuo.getTime() + n * 864e5).toISOString();

export interface RaktoIrasas {
  /** Santraukos pradžia – raktui atpažinti; paties rakto atkurti iš jos negalima. */
  id: string;
  tipas: 'tiekejas' | 'byla';
  kam: string;
  sukurta?: string;
  galiojaIki?: string;
  atsauktas?: string;
}

export class SqliteSaugykla implements Saugykla {
  private db: DatabaseSync;

  constructor(kelias = ':memory:') {
    if (kelias !== ':memory:') {
      // Bazėje yra vardai, telefonai ir webhook paslaptys – kiti kompiuterio vartotojai jos neskaito.
      writeFileSync(kelias, '', { flag: 'a', mode: 0o600 });
      chmodSync(kelias, 0o600);
    }
    this.db = new DatabaseSync(kelias);
    // Jei bazę tuo metu rašo CLI komanda, palaukiama, o ne iškart metama klaida.
    this.db.exec('PRAGMA busy_timeout = 5000');
    // Ištrinti asmens duomenys perrašomi, o ne lieka laisvuose failo puslapiuose.
    this.db.exec('PRAGMA secure_delete = ON');
    this.db.exec(schema);
    this.atnaujintiSchema();
  }

  /** Anksčiau sukurtai bazei prideda naujus stulpelius. */
  private atnaujintiSchema(): void {
    if (!this.visi('PRAGMA table_info(zurnalas)').some((s) => s.name === 'mato_tiekejas')) {
      this.db.exec('ALTER TABLE zurnalas ADD COLUMN mato_tiekejas TEXT');
    }
    this.pridetiStulpelius('nuomones', ['samata_id']);
    this.pridetiStulpelius('webhookai', ['raktas']);
    this.pridetiStulpelius('bylos', ['nuasmeninta']);
    this.pridetiStulpelius('api_raktai', ['galioja_iki', 'atsauktas']);
    this.pridetiStulpelius('kliento_raktai', ['sukurta', 'galioja_iki', 'atsauktas']);
    this.pridetiStulpelius('samatos', ['garantija_dalims', 'garantija_darbui']);
    this.pridetiStulpelius('patvirtinimai', ['garantija_dalims', 'garantija_darbui', 'nori_senu']);
    // Prieš atsirandant galiojimui išduoti raktai neturi likti amžini: terminas skaičiuojamas nuo atnaujinimo.
    for (const [lentele, dienos] of [['api_raktai', TIEKEJO_RAKTO_DIENOS], ['kliento_raktai', BYLOS_RAKTO_DIENOS]] as const) {
      this.db.prepare(`UPDATE ${lentele} SET galioja_iki=? WHERE galioja_iki IS NULL`).run(poDienu(new Date(), dienos));
    }
  }

  private pridetiStulpelius(lentele: string, stulpeliai: string[]): void {
    const yra = new Set(this.visi(`PRAGMA table_info(${lentele})`).map((s) => s.name));
    for (const s of stulpeliai) if (!yra.has(s)) this.db.exec(`ALTER TABLE ${lentele} ADD COLUMN ${s} TEXT`);
  }

  /** Nuosekli kopija veikiančiai bazei. Faile yra asmens duomenų, todėl jis skaitomas tik savininkui. */
  kopija(kelias: string): void {
    mkdirSync(dirname(kelias), { recursive: true, mode: 0o700 });
    try {
      writeFileSync(kelias, '', { flag: 'wx', mode: 0o600 });
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'EEXIST') throw new Error(`Failas „${kelias}“ jau yra – neperrašomas.`);
      throw e;
    }
    this.db.prepare('VACUUM INTO ?').run(kelias);
    chmodSync(kelias, 0o600);
    const k = new DatabaseSync(kelias, { readOnly: true });
    const patikra = k.prepare('PRAGMA integrity_check').get() as Eil;
    k.close();
    if (patikra.integrity_check !== 'ok') throw new Error('Kopija sugadinta – bandykite dar kartą.');
  }

  uzdaryti(): void {
    this.db.close();
  }

  private visi(sql: string, ...p: SQLInputValue[]): Eil[] {
    return this.db.prepare(sql).all(...p) as Eil[];
  }
  private vienas(sql: string, ...p: SQLInputValue[]): Eil | undefined {
    return this.db.prepare(sql).get(...p) as Eil | undefined;
  }
  private run(sql: string, ...p: (SQLInputValue | undefined)[]): void {
    this.db.prepare(sql).run(...p.map((x) => x ?? null));
  }
  private iterpti(lentele: string, o: Eil): void {
    const k = Object.keys(o);
    this.run(`INSERT INTO ${lentele} (${k.join(',')}) VALUES (${k.map(() => '?').join(',')})`, ...Object.values(o));
  }
  private atomiskai<T>(f: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const r = f();
      this.db.exec('COMMIT');
      return r;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  /* ---------- Tiekėjai ---------- */

  async tiekejai(): Promise<Tiekejas[]> {
    return this.visi('SELECT * FROM tiekejai').map((r) => be<Tiekejas>({
      id: r.id, pavadinimas: r.pavadinimas, vaidmuo: r.vaidmuo, miestas: r.miestas, spindulysKm: r.spindulys_km,
      demo: Boolean(r.demo),
      specializacijos: this.visi('SELECT specializacija FROM tiekejo_specializacijos WHERE tiekejas_id=? ORDER BY eil_nr', r.id)
        .map((x) => x.specializacija),
      patikrinimas: r.patikr_data
        ? { data: r.patikr_data, kasTikrino: r.patikr_kas, saltinis: r.patikr_saltinis, irasas: r.patikr_irasas }
        : undefined,
    }));
  }

  async issaugotiTiekeja(t: Tiekejas): Promise<void> {
    this.atomiskai(() => {
      const p = t.patikrinimas;
      this.run(
        `INSERT INTO tiekejai (id,pavadinimas,vaidmuo,miestas,spindulys_km,demo,patikr_data,patikr_kas,patikr_saltinis,patikr_irasas)
         VALUES (?,?,?,?,?,?,?,?,?,?)
         ON CONFLICT(id) DO UPDATE SET pavadinimas=excluded.pavadinimas, vaidmuo=excluded.vaidmuo, miestas=excluded.miestas,
           spindulys_km=excluded.spindulys_km, demo=excluded.demo, patikr_data=excluded.patikr_data,
           patikr_kas=excluded.patikr_kas, patikr_saltinis=excluded.patikr_saltinis, patikr_irasas=excluded.patikr_irasas`,
        t.id, t.pavadinimas, t.vaidmuo, t.miestas, t.spindulysKm, Number(t.demo),
        p?.data, p?.kasTikrino, p?.saltinis, p?.irasas,
      );
      this.run('DELETE FROM tiekejo_specializacijos WHERE tiekejas_id=?', t.id);
      t.specializacijos.forEach((s, i) => this.iterpti('tiekejo_specializacijos', { tiekejas_id: t.id, eil_nr: i, specializacija: s }));
    });
  }

  /* ---------- Nuotraukos ---------- */

  async nuotrauka(id: string): Promise<Nuotrauka | undefined> {
    const r = this.vienas('SELECT * FROM nuotraukos WHERE id=?', id);
    return r && { id: r.id, dataUrl: r.data_url, ikelta: r.ikelta };
  }

  async pridetiNuotrauka(n: Nuotrauka): Promise<void> {
    this.run('INSERT OR IGNORE INTO nuotraukos (id,data_url,ikelta) VALUES (?,?,?)', n.id, n.dataUrl, n.ikelta);
  }

  /* ---------- Kliento duomenų trynimas ---------- */

  /**
   * Žurnalas ir nuotraukos saugomi nuo keitimo trigeriais. Kliento prašymu trinant, trigeriai nuimami
   * ir atstatomi toje pačioje transakcijoje, todėl kiti jų išjungtų nemato.
   */
  private trinant(f: () => void): void {
    this.atomiskai(() => {
      const trigeriai = this.visi(
        "SELECT name, sql FROM sqlite_master WHERE type='trigger' AND name IN ('zurnalas_netrinamas','nuotraukos_netrinamos')");
      for (const t of trigeriai) this.db.exec(`DROP TRIGGER ${t.name}`);
      f();
      for (const t of trigeriai) this.db.exec(t.sql);
    });
  }

  private pamirsti(bylaId: string): void {
    this.run('DELETE FROM kliento_raktai WHERE byla_id=?', bylaId);
    this.run('DELETE FROM pranesimai WHERE instr(tekstas, ?) > 0', `Byla ${bylaId}.`);
  }

  private trintiNuotraukas(ids: string[]): void {
    for (const id of ids) this.run('DELETE FROM nuotraukos WHERE id=?', id);
  }

  private tikrintiVersija(id: string, versija: number): void {
    if ((this.vienas('SELECT versija FROM bylos WHERE id=?', id)?.versija ?? 0) !== versija) throw new VersijosKonfliktas();
  }

  async trintiByla(byla: Byla): Promise<void> {
    this.trinant(() => {
      this.tikrintiVersija(byla.id, byla.versija);
      this.pamirsti(byla.id);
      this.run('DELETE FROM zurnalas WHERE byla_id=?', byla.id);
      this.run('DELETE FROM bylos_nuotraukos WHERE byla_id=?', byla.id);
      this.run('DELETE FROM garantiniu_nuotraukos WHERE byla_id=?', byla.id);
      this.run('DELETE FROM bylos WHERE id=?', byla.id);
      this.trintiNuotraukas(bylosNuotraukos(byla));
    });
  }

  async nuasmenintiByla(byla: Byla, trinamos: string[]): Promise<Byla> {
    const nauja = { ...byla, versija: byla.versija + 1 };
    this.trinant(() => {
      this.tikrintiVersija(byla.id, byla.versija);
      this.pamirsti(byla.id);
      this.run('DELETE FROM zurnalas WHERE byla_id=?', byla.id);
      this.irasyti(nauja, byla.versija);
      this.trintiNuotraukas(trinamos);
    });
    return nauja;
  }

  valytiNepanaudotas(senesnesUz: Date): void {
    const salyga = `ikelta < ? AND id NOT IN (SELECT nuotrauka_id FROM bylos_nuotraukos)
      AND id NOT IN (SELECT nuotrauka_id FROM garantiniu_nuotraukos)`;
    if (!this.vienas(`SELECT 1 FROM nuotraukos WHERE ${salyga}`, senesnesUz.toISOString())) return;
    this.trinant(() => this.run(`DELETE FROM nuotraukos WHERE ${salyga}`, senesnesUz.toISOString()));
  }

  /** Tas pats, ką skaičiuoja domain/faktai.ts, bet neįkeliant visų bylų: sąrašas yra viešas. */
  faktai(tiekejasId: string): Faktai {
    return this.vienas(
      `SELECT COUNT(*) AS uzbaigta,
         COALESCE(SUM(u.galutine_suma_ct <= u.patvirtinta_suma_ct), 0) AS nevirsijoPatvirtintos,
         COALESCE(SUM(u.galutine_suma_ct <= p.suma_ct), 0) AS nevirsijoPradines,
         COALESCE(SUM(u.laiku), 0) AS laiku,
         COALESCE(SUM(COALESCE(u.kliento_suma_ct, 0) > u.patvirtinta_suma_ct), 0) AS klientasNurodeDaugiau
       FROM bylos b JOIN uzbaigimai u ON u.byla_id = b.id JOIN patvirtinimai p ON p.byla_id = b.id
       WHERE b.busena = 'uzbaigta' AND p.tiekejas_id = ?`,
      tiekejasId,
    ) as unknown as Faktai;
  }

  async komentuotosBylos(tiekejasId: string): Promise<Byla[]> {
    return this.visi(
      `SELECT b.* FROM bylos b JOIN patvirtinimai p ON p.byla_id = b.id JOIN atsiliepimai a ON a.byla_id = b.id
       WHERE b.busena = 'uzbaigta' AND p.tiekejas_id = ? ORDER BY b.sukurta DESC`,
      tiekejasId,
    ).map((r) => this.surinkti(r));
  }

  /* ---------- Bylos ---------- */

  async bylos(): Promise<Byla[]> {
    return this.visi('SELECT * FROM bylos').map((r) => this.surinkti(r));
  }

  async byla(id: string): Promise<Byla | undefined> {
    const r = this.vienas('SELECT * FROM bylos WHERE id=?', id);
    return r && this.surinkti(r);
  }

  private eilutes(savininkas: string, id: string): Eilute[] {
    return this.visi('SELECT * FROM eilutes WHERE savininkas=? AND savininko_id=? ORDER BY eil_nr', savininkas, id).map((r) =>
      r.rusis === 'dalis'
        ? { id: r.eilutes_id, rusis: 'dalis', pavadinimas: r.pavadinimas, daliesTipas: r.dalies_tipas, kiekisX100: r.kiekis_x100, vienetoKainaCt: r.kaina_ct }
        : { id: r.eilutes_id, rusis: 'darbas', pavadinimas: r.pavadinimas, valandosX100: r.kiekis_x100, ikainisCt: r.kaina_ct });
  }

  private surinkti(r: Eil): Byla {
    const id: string = r.id;
    const pagal = (lentele: string) => this.visi(`SELECT * FROM ${lentele} WHERE byla_id=? ORDER BY eil_nr`, id);
    const foto = (paskirtis: string, pakeitimas = '') =>
      this.visi('SELECT nuotrauka_id FROM bylos_nuotraukos WHERE byla_id=? AND paskirtis=? AND pakeitimo_id=? ORDER BY eil_nr', id, paskirtis, pakeitimas)
        .map((x) => x.nuotrauka_id as string);
    const pv = this.vienas('SELECT * FROM patvirtinimai WHERE byla_id=?', id);
    const u = this.vienas('SELECT * FROM uzbaigimai WHERE byla_id=?', id);
    const a = this.vienas('SELECT * FROM atsiliepimai WHERE byla_id=?', id);

    return be<Byla>({
      id, versija: r.versija, sukurta: r.sukurta, demo: Boolean(r.demo), nuasmeninta: r.nuasmeninta,
      klientas: { vardas: r.kliento_vardas, telefonas: r.kliento_telefonas },
      automobilis: be({ valstybinisNr: r.valstybinis_nr, marke: r.marke, modelis: r.modelis, metai: r.metai, vin: r.vin }),
      miestas: r.miestas, specializacija: r.specializacija, aprasymas: r.aprasymas, busena: r.busena,
      nuotraukos: foto('gedimas'),
      samatos: pagal('samatos').map((s) => ({
        id: s.id, tiekejasId: s.tiekejas_id, sukurta: s.sukurta, diagnoze: s.diagnoze, eilutes: this.eilutes('samata', s.id),
        galiojaIki: s.galioja_iki, pabaigosData: s.pabaigos_data, busena: s.busena,
        ...zadama(s),
      })),
      patvirtinimas: pv && {
        samataId: pv.samata_id, tiekejasId: pv.tiekejas_id, laikas: pv.laikas, sumaCt: pv.suma_ct,
        eilutes: this.eilutes('patvirtinimas', id), pabaigosData: pv.pabaigos_data,
        ...zadama(pv), ...(Number(pv.nori_senu) === 1 && { noriSenuDaliu: true }),
      },
      pakeitimai: pagal('pakeitimai').map((p) => be({
        id: p.id, sukurta: p.sukurta, priezastis: p.priezastis, nuotraukos: foto('pakeitimas', p.id),
        ankstesnesEilutes: this.eilutes('pakeitimas_buvo', p.id), eilutes: this.eilutes('pakeitimas', p.id),
        ankstesneSumaCt: p.ankstesne_suma_ct, naujaSumaCt: p.nauja_suma_ct,
        ankstesnePabaigosData: p.ankstesne_pabaigos_data, pabaigosData: p.pabaigos_data, busena: p.busena, atsakyta: p.atsakyta,
      })),
      irodymai: be({
        pries: foto('pries'), po: foto('po'), rida: r.rida, senosDalys: r.senos_dalys,
        daliuNumeriai: Object.fromEntries(this.visi('SELECT * FROM daliu_numeriai WHERE byla_id=?', id).map((x) => [x.eilutes_id, x.numeris])),
      }),
      uzbaigimas: u && be({
        laikas: u.laikas, galutineSumaCt: u.galutine_suma_ct, patvirtintaSumaCt: u.patvirtinta_suma_ct,
        skirtumasCt: u.skirtumas_ct, laiku: Boolean(u.laiku), klientoNurodytaSumaCt: u.kliento_suma_ct,
        garantija: be({ dalimsMen: u.garantija_dalims_men, darbuiMen: u.garantija_darbui_men, kmRiba: u.garantija_km, salygos: u.garantijos_salygos }),
      }),
      antraNuomone: r.antra_samata_id
        ? { samataId: r.antra_samata_id, laikas: r.antra_laikas, rodytiSamata: Boolean(r.antra_rodyti) }
        : undefined,
      nuomones: pagal('nuomones').map((n) => be({ id: n.id, tiekejasId: n.tiekejas_id, samataId: n.samata_id, laikas: n.laikas, tekstas: n.tekstas })),
      daliuPasiulymai: pagal('daliu_pasiulymai').map((d) => ({
        id: d.id, tiekejasId: d.tiekejas_id, laikas: d.laikas, pavadinimas: d.pavadinimas, daliesTipas: d.dalies_tipas,
        kainaCt: d.kaina_ct, daliesNumeris: d.dalies_numeris,
      })),
      atsiliepimas: a && be({
        tekstas: a.tekstas, laikas: a.laikas,
        atsakymas: a.atsakymo_tekstas ? { tekstas: a.atsakymo_tekstas, laikas: a.atsakymo_laikas } : undefined,
      }),
      garantiniai: this.garantiniai(id),
      zurnalas: pagal('zurnalas').map((z) => be({ laikas: z.laikas, kas: z.kas, tekstas: z.tekstas, matoTiekejas: z.mato_tiekejas })),
    });
  }

  private garantiniai(bylaId: string): Byla['garantiniai'] {
    const eil = this.visi('SELECT * FROM garantiniai WHERE byla_id=? ORDER BY eil_nr', bylaId);
    if (!eil.length) return undefined;
    return eil.map((g) => be({
      id: g.id, sukurta: g.sukurta, aprasymas: g.aprasymas, rida: g.rida, uzdarytas: g.uzdarytas,
      nuotraukos: this.visi('SELECT nuotrauka_id FROM garantiniu_nuotraukos WHERE kreipinio_id=? ORDER BY eil_nr', g.id).map((x) => x.nuotrauka_id),
      zinutes: this.visi('SELECT * FROM garantiniu_zinutes WHERE kreipinio_id=? ORDER BY eil_nr', g.id)
        .map((z) => be({ laikas: z.laikas, kas: z.kas, tekstas: z.tekstas, sprendimas: z.sprendimas })),
    }));
  }

  async issaugotiByla(byla: Byla): Promise<Byla> {
    const nauja = { ...byla, versija: byla.versija + 1 };
    this.atomiskai(() => this.irasyti(nauja, byla.versija));
    return nauja;
  }

  private irasyti(b: Byla, buvusiVersija: number): void {
    const id = b.id;
    const buvo = this.vienas('SELECT versija FROM bylos WHERE id=?', id);
    if ((buvo?.versija ?? 0) !== buvusiVersija) throw new VersijosKonfliktas();

    const { automobilis: a, irodymai: i, antraNuomone: an } = b;
    const eilute: Eil = {
      id, versija: b.versija, sukurta: b.sukurta, demo: Number(b.demo), nuasmeninta: b.nuasmeninta ?? null, kliento_vardas: b.klientas.vardas,
      kliento_telefonas: b.klientas.telefonas, valstybinis_nr: a.valstybinisNr, marke: a.marke, modelis: a.modelis,
      metai: a.metai, vin: a.vin, miestas: b.miestas, specializacija: b.specializacija, aprasymas: b.aprasymas,
      busena: b.busena, rida: i.rida, senos_dalys: i.senosDalys, antra_samata_id: an?.samataId, antra_laikas: an?.laikas,
      antra_rodyti: an && Number(an.rodytiSamata),
    };
    const k = Object.keys(eilute);
    this.run(
      `INSERT INTO bylos (${k.join(',')}) VALUES (${k.map(() => '?').join(',')})
       ON CONFLICT(id) DO UPDATE SET ${k.slice(1).map((x) => `${x}=excluded.${x}`).join(',')}`,
      ...Object.values(eilute),
    );

    for (const l of ['garantiniai', 'garantiniu_zinutes', 'garantiniu_nuotraukos', 'samatos', 'patvirtinimai', 'pakeitimai', 'eilutes', 'bylos_nuotraukos', 'daliu_numeriai', 'uzbaigimai', 'nuomones', 'daliu_pasiulymai', 'atsiliepimai']) {
      this.run(`DELETE FROM ${l} WHERE byla_id=?`, id);
    }

    const eilutes = (savininkas: string, savininkoId: string, sar: Eilute[]) => sar.forEach((e, n) => this.iterpti('eilutes', {
      byla_id: id, savininkas, savininko_id: savininkoId, eil_nr: n, eilutes_id: e.id, rusis: e.rusis, pavadinimas: e.pavadinimas,
      dalies_tipas: e.rusis === 'dalis' ? e.daliesTipas : null,
      kiekis_x100: e.rusis === 'dalis' ? e.kiekisX100 : e.valandosX100,
      kaina_ct: e.rusis === 'dalis' ? e.vienetoKainaCt : e.ikainisCt,
    }));
    const foto = (paskirtis: string, ids: string[], pakeitimas = '') => ids.forEach((f, n) =>
      this.iterpti('bylos_nuotraukos', { byla_id: id, paskirtis, pakeitimo_id: pakeitimas, eil_nr: n, nuotrauka_id: f }));

    foto('gedimas', b.nuotraukos);
    foto('pries', i.pries);
    foto('po', i.po);
    b.samatos.forEach((s, n) => {
      this.iterpti('samatos', {
        id: s.id, byla_id: id, eil_nr: n, tiekejas_id: s.tiekejasId, sukurta: s.sukurta, diagnoze: s.diagnoze,
        galioja_iki: s.galiojaIki, pabaigos_data: s.pabaigosData, busena: s.busena,
        garantija_dalims: s.garantija?.dalimsMen ?? null, garantija_darbui: s.garantija?.darbuiMen ?? null,
      });
      eilutes('samata', s.id, s.eilutes);
    });
    const pv = b.patvirtinimas;
    if (pv) {
      this.iterpti('patvirtinimai', {
        byla_id: id, samata_id: pv.samataId, tiekejas_id: pv.tiekejasId, laikas: pv.laikas, suma_ct: pv.sumaCt, pabaigos_data: pv.pabaigosData,
        garantija_dalims: pv.garantija?.dalimsMen ?? null, garantija_darbui: pv.garantija?.darbuiMen ?? null,
        nori_senu: pv.noriSenuDaliu ? 1 : null,
      });
      eilutes('patvirtinimas', id, pv.eilutes);
    }
    b.pakeitimai.forEach((p, n) => {
      this.iterpti('pakeitimai', {
        id: p.id, byla_id: id, eil_nr: n, sukurta: p.sukurta, priezastis: p.priezastis, ankstesne_suma_ct: p.ankstesneSumaCt,
        nauja_suma_ct: p.naujaSumaCt, ankstesne_pabaigos_data: p.ankstesnePabaigosData, pabaigos_data: p.pabaigosData,
        busena: p.busena, atsakyta: p.atsakyta ?? null,
      });
      eilutes('pakeitimas_buvo', p.id, p.ankstesnesEilutes);
      eilutes('pakeitimas', p.id, p.eilutes);
      foto('pakeitimas', p.nuotraukos, p.id);
    });
    for (const [eilutesId, numeris] of Object.entries(i.daliuNumeriai)) {
      this.iterpti('daliu_numeriai', { byla_id: id, eilutes_id: eilutesId, numeris });
    }
    const u = b.uzbaigimas;
    if (u) {
      this.iterpti('uzbaigimai', {
        byla_id: id, laikas: u.laikas, galutine_suma_ct: u.galutineSumaCt, patvirtinta_suma_ct: u.patvirtintaSumaCt,
        skirtumas_ct: u.skirtumasCt, laiku: Number(u.laiku), garantija_dalims_men: u.garantija.dalimsMen,
        garantija_darbui_men: u.garantija.darbuiMen, garantija_km: u.garantija.kmRiba ?? null,
        garantijos_salygos: u.garantija.salygos, kliento_suma_ct: u.klientoNurodytaSumaCt ?? null,
      });
    }
    b.nuomones.forEach((x, n) => this.iterpti('nuomones', {
      id: x.id, byla_id: id, eil_nr: n, tiekejas_id: x.tiekejasId, samata_id: x.samataId ?? null, laikas: x.laikas, tekstas: x.tekstas,
    }));
    b.daliuPasiulymai.forEach((d, n) => this.iterpti('daliu_pasiulymai', {
      id: d.id, byla_id: id, eil_nr: n, tiekejas_id: d.tiekejasId, laikas: d.laikas, pavadinimas: d.pavadinimas,
      dalies_tipas: d.daliesTipas, kaina_ct: d.kainaCt, dalies_numeris: d.daliesNumeris,
    }));
    b.garantiniai?.forEach((g, n) => {
      this.iterpti('garantiniai', {
        id: g.id, byla_id: id, eil_nr: n, sukurta: g.sukurta, aprasymas: g.aprasymas, rida: g.rida ?? null, uzdarytas: g.uzdarytas ?? null,
      });
      g.zinutes.forEach((z, m) => this.iterpti('garantiniu_zinutes', {
        byla_id: id, kreipinio_id: g.id, eil_nr: m, laikas: z.laikas, kas: z.kas, tekstas: z.tekstas, sprendimas: z.sprendimas ?? null,
      }));
      g.nuotraukos.forEach((f, m) => this.iterpti('garantiniu_nuotraukos', { byla_id: id, kreipinio_id: g.id, eil_nr: m, nuotrauka_id: f }));
    });
    const at = b.atsiliepimas;
    if (at) {
      this.iterpti('atsiliepimai', {
        byla_id: id, tekstas: at.tekstas, laikas: at.laikas,
        atsakymo_tekstas: at.atsakymas?.tekstas ?? null, atsakymo_laikas: at.atsakymas?.laikas ?? null,
      });
    }
    const turima = this.vienas('SELECT COUNT(*) AS n FROM zurnalas WHERE byla_id=?', id)!.n as number;
    b.zurnalas.slice(turima).forEach((z, n) => this.iterpti('zurnalas', {
      byla_id: id, eil_nr: turima + n, laikas: z.laikas, kas: z.kas, tekstas: z.tekstas, mato_tiekejas: z.matoTiekejas ?? null,
    }));
  }

  /* ---------- Raktai, webhookai, pranešimai ---------- */

  tiekejoRaktas(tiekejasId: string, dabar = new Date(), dienos = TIEKEJO_RAKTO_DIENOS): string {
    const raktas = naujasRaktas();
    this.iterpti('api_raktai', {
      santrauka: santrauka(raktas), tiekejas_id: tiekejasId, sukurta: dabar.toISOString(), galioja_iki: poDienu(dabar, dienos),
    });
    return raktas;
  }

  klientoRaktas(bylaId: string, dabar = new Date(), dienos = BYLOS_RAKTO_DIENOS): string {
    const raktas = naujasRaktas();
    this.iterpti('kliento_raktai', {
      santrauka: santrauka(raktas), byla_id: bylaId, sukurta: dabar.toISOString(), galioja_iki: poDienu(dabar, dienos),
    });
    return raktas;
  }

  kieno(raktas: string, dabar = new Date()): { tiekejasId: string } | { bylaId: string } | undefined {
    const s = santrauka(raktas);
    const galioja = 'santrauka=? AND atsauktas IS NULL AND (galioja_iki IS NULL OR galioja_iki > ?)';
    const t = this.vienas(`SELECT tiekejas_id FROM api_raktai WHERE ${galioja}`, s, dabar.toISOString());
    if (t) return { tiekejasId: t.tiekejas_id };
    const k = this.vienas(`SELECT byla_id FROM kliento_raktai WHERE ${galioja}`, s, dabar.toISOString());
    return k && { bylaId: k.byla_id };
  }

  raktai(): RaktoIrasas[] {
    const is = (lentele: string, tipas: RaktoIrasas['tipas'], kam: string) =>
      this.visi(`SELECT * FROM ${lentele} ORDER BY sukurta`).map((r) => be<RaktoIrasas>({
        id: r.santrauka.slice(0, 12), tipas, kam: r[kam], sukurta: r.sukurta, galiojaIki: r.galioja_iki, atsauktas: r.atsauktas,
      }));
    return [...is('api_raktai', 'tiekejas', 'tiekejas_id'), ...is('kliento_raktai', 'byla', 'byla_id')];
  }

  atsauktiRakta(id: string, dabar = new Date()): boolean {
    if (!/^[0-9a-f]{12}$/.test(id)) return false;
    return ['api_raktai', 'kliento_raktai'].some((l) => Number(this.db
      .prepare(`UPDATE ${l} SET atsauktas=? WHERE substr(santrauka,1,12)=? AND atsauktas IS NULL`)
      .run(dabar.toISOString(), id).changes) > 0);
  }

  atsauktiBylosRaktus(bylaId: string, dabar = new Date()): number {
    return Number(this.db.prepare('UPDATE kliento_raktai SET atsauktas=? WHERE byla_id=? AND atsauktas IS NULL')
      .run(dabar.toISOString(), bylaId).changes);
  }

  /** Webhook gyvuoja tiek, kiek jį užregistravęs raktas: atšaukus pavogtą raktą, nutyla ir jo adresas. */
  irasytiWebhook(tiekejasId: string, url: string, raktas: string): string {
    const paslaptis = naujasRaktas();
    this.run(
      `INSERT INTO webhookai (tiekejas_id,url,paslaptis,raktas) VALUES (?,?,?,?)
       ON CONFLICT(tiekejas_id) DO UPDATE SET url=excluded.url, paslaptis=excluded.paslaptis, raktas=excluded.raktas`,
      tiekejasId, url, paslaptis, santrauka(raktas),
    );
    return paslaptis;
  }

  trintiWebhook(tiekejasId: string): void {
    this.run('DELETE FROM webhookai WHERE tiekejas_id=?', tiekejasId);
  }

  webhook(tiekejasId: string, dabar = new Date()): { url: string; paslaptis: string } | undefined {
    const r = this.vienas(
      `SELECT url, paslaptis FROM webhookai WHERE tiekejas_id=? AND EXISTS (SELECT 1 FROM api_raktai a
         WHERE a.santrauka = webhookai.raktas AND a.atsauktas IS NULL AND (a.galioja_iki IS NULL OR a.galioja_iki > ?))`,
      tiekejasId, dabar.toISOString(),
    );
    return r && { url: r.url, paslaptis: r.paslaptis };
  }

  /** Toks pat pranešimas, dar neišsiųstas ar ką tik įrašytas, antrą kartą į eilę nededamas. */
  iEile(p: Pranesimas, dabar = new Date()): void {
    const yra = this.vienas(
      'SELECT 1 FROM pranesimai WHERE kanalas=? AND gavejas=? AND tekstas=? AND (issiusta IS NULL OR sukurta > ?)',
      p.kanalas, p.gavejas, p.tekstas, new Date(dabar.getTime() - 3_600_000).toISOString(),
    );
    if (!yra) this.iterpti('pranesimai', { sukurta: dabar.toISOString(), ...p });
  }

  neissiusti(): Pranesimas[] {
    return this.visi('SELECT kanalas, gavejas, tema, tekstas FROM pranesimai WHERE issiusta IS NULL ORDER BY id')
      .map((r) => ({ ...r }) as Pranesimas);
  }
}
