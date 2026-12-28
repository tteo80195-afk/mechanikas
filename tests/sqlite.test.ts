import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SqliteSaugykla } from '../server/sqlite';
import { Paslauga } from '../src/app/paslauga';
import { uzpildytiDemo } from '../src/data/demo';
import { VersijosKonfliktas } from '../src/data/saugykla';
import type { Byla } from '../src/domain/tipai';
import { DABAR, dalis, darbas, samata } from './pagalba';

/** Pereina visą srautą, kad būtų užpildytos visos lentelės. */
export async function visasKelias(p: Paslauga): Promise<Byla> {
  const foto = () => p.nuotrauka('data:image/png;base64,AAAA');
  let b = await p.sukurtiByla({
    klientas: { vardas: 'Testas', telefonas: '+37000000000' },
    automobilis: { valstybinisNr: 'TST1', marke: 'M', modelis: 'N', metai: 2010, vin: 'ABCDEFGH123456789' },
    miestas: 'Kaunas', specializacija: 'stabdziai', aprasymas: 'Cypia', nuotraukos: [await foto()],
  });
  b = await p.pateiktiSamata(b.id, 'demo-servisas', samata());
  b = await p.prasytiAntrosNuomones(b.id, b.samatos[0]!.id, true);
  b = await p.pateiktiNuomone(b.id, 'demo-mobilus', 'Patikrinti diskus.');
  b = await p.pasiulytiDali(b.id, 'demo-dalys', { pavadinimas: 'Diskas', daliesTipas: 'naudota', kainaCt: 100, daliesNumeris: 'X' });
  b = await p.pateiktiSamata(b.id, 'demo-mobilus', samata([darbas()]));
  b = await p.patvirtintiSamata(b.id, b.samatos[0]!.id, 8500);
  b = await p.siulytiPakeitima(b.id, 'demo-servisas', {
    priezastis: 'Diskai', eilutes: [dalis(), darbas(), dalis({ id: 'x', vienetoKainaCt: 100 })], pabaigosData: '2026-01-16', nuotraukos: [await foto()],
  });
  b = await p.atsakytiIPakeitima(b.id, b.pakeitimai[0]!.id, true, 8600);
  b = await p.irasytiIrodymus(b.id, 'demo-servisas', {
    pries: [await foto()], po: [await foto()], rida: 1000, senosDalys: 'grazintos', daliuNumeriai: { d: 'A', x: 'B' },
  });
  b = await p.uzbaigti(b.id, 'demo-servisas', { galutineSumaCt: 8600, garantija: { dalimsMen: 6, darbuiMen: 3, kmRiba: 5000, salygos: 's' } });
  b = await p.nurodytiSumoketaSuma(b.id, 8600);
  b = await p.palikti(b.id, 'Gerai');
  return p.atsakyti(b.id, 'demo-servisas', 'Ačiū');
}

async function paruosti(kelias?: string) {
  const s = new SqliteSaugykla(kelias);
  await uzpildytiDemo(s, DABAR);
  return { s, p: new Paslauga(s, () => DABAR) };
}

describe('SQLite saugykla', () => {
  it('byla įrašoma ir nuskaitoma be praradimų', async () => {
    const { s, p } = await paruosti();
    const b = await visasKelias(p);
    expect(await s.byla(b.id)).toEqual(b);
    expect((await s.tiekejai()).map((t) => t.id)).toContain('demo-dalys');
    expect((await s.bylos())).toHaveLength(2);
  });

  it('neperrašo pakeitimo, padaryto kitur', async () => {
    const { s, p } = await paruosti();
    const [b] = await p.bylos();
    await s.issaugotiByla(b!);
    await expect(s.issaugotiByla(b!)).rejects.toBeInstanceOf(VersijosKonfliktas);
  });

  it('pati bazė neleidžia keisti žurnalo ir nuotraukų', async () => {
    const aplankas = mkdtempSync(join(tmpdir(), 'mech-'));
    const kelias = join(aplankas, 'db.sqlite');
    const { s, p } = await paruosti(kelias);
    await visasKelias(p);
    s.uzdaryti();
    const db = new DatabaseSync(kelias);
    expect(() => db.exec("UPDATE zurnalas SET tekstas='x'")).toThrow(/nekeičiamas/);
    expect(() => db.exec('DELETE FROM zurnalas')).toThrow(/netrinamas/);
    expect(() => db.exec('DELETE FROM nuotraukos')).toThrow(/netrinamos/);
    db.close();
    rmSync(aplankas, { recursive: true });
  });

  it('anksčiau sukurtai bazei prideda žurnalo stulpelį', async () => {
    const aplankas = mkdtempSync(join(tmpdir(), 'mech-'));
    const kelias = join(aplankas, 'db.sqlite');
    new SqliteSaugykla(kelias).uzdaryti();
    const db = new DatabaseSync(kelias);
    db.exec('ALTER TABLE zurnalas DROP COLUMN mato_tiekejas');
    db.close();
    const { s, p } = await paruosti(kelias);
    const b = await visasKelias(p);
    expect(await s.byla(b.id)).toEqual(b);
    s.uzdaryti();
    rmSync(aplankas, { recursive: true });
  });

  it('laukia užrakintos bazės, o ne iškart meta klaidą', () => {
    const s = new SqliteSaugykla();
    expect(s['db'].prepare('PRAGMA busy_timeout').get()).toEqual({ timeout: 5000 });
  });

  it('raktai saugomi tik kaip santraukos', async () => {
    const { s } = await paruosti();
    const raktas = s.tiekejoRaktas('demo-servisas');
    expect(s.kieno(raktas)).toEqual({ tiekejasId: 'demo-servisas' });
    expect(s.kieno(raktas + 'x')).toBeUndefined();
  });
});
