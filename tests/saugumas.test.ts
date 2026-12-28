import { mkdtempSync, rmSync, statSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { sukurtiServeri, type Nustatymai } from '../server/api';
import { isvalytiNuotrauka } from '../server/foto';
import { SqliteSaugykla } from '../server/sqlite';
import { uzpildytiDemo } from '../src/data/demo';
import { baitai, GIF, JPEG, PNG, SLAPTA, url, WEBP } from './nuotraukos';
import { DABAR, naujaByla } from './pagalba';

const serveriai: Server[] = [];
afterEach(() => serveriai.splice(0).forEach((s) => s.close()));

async function paleisti(nust: Partial<Nustatymai> = {}) {
  const saugykla = new SqliteSaugykla();
  await uzpildytiDemo(saugykla, DABAR);
  let dabar = DABAR.getTime();
  const api = sukurtiServeri({ saugykla, laikrodis: () => new Date(dabar), ...nust });
  serveriai.push(api);
  const baze = await new Promise<string>((ok) => api.listen(0, '127.0.0.1', () => ok(`http://127.0.0.1:${(api.address() as AddressInfo).port}`)));
  const kviesti = (kelias: string, raktas?: string, kunas?: unknown) => fetch(baze + kelias, {
    method: kunas === undefined ? 'GET' : 'POST',
    headers: { ...(raktas && { Authorization: `Bearer ${raktas}` }), ...(kunas !== undefined && { 'Content-Type': 'application/json' }) },
    body: kunas === undefined ? undefined : JSON.stringify(kunas),
  });
  return { saugykla, kviesti, praeina: (ms: number) => (dabar += ms) };
}

describe('užklausų dažnio ribos', () => {
  it('per daug užklausų – 429 su Retry-After, o praėjus langui vėl galima', async () => {
    const s = await paleisti({ ribos: { visos: [3, 60_000] } });
    for (let n = 0; n < 3; n++) expect((await s.kviesti('/api/tiekejai')).status).toBe(200);
    const r = await s.kviesti('/api/tiekejai');
    expect(r.status).toBe(429);
    expect(r.headers.get('retry-after')).toBe('60');
    s.praeina(60_001);
    expect((await s.kviesti('/api/tiekejai')).status).toBe(200);
  });

  it('spėliojant raktus blokuojama, bet vieši puslapiai veikia', async () => {
    const s = await paleisti({ ribos: { nepavyke: [2, 60_000] } });
    const geras = s.saugykla.tiekejoRaktas('demo-servisas', DABAR);
    for (let n = 0; n < 2; n++) expect((await s.kviesti('/api/lenta', 'blogas-raktas')).status).toBe(401);
    expect((await s.kviesti('/api/lenta', 'blogas-raktas')).status).toBe(429);
    expect((await s.kviesti('/api/lenta', geras)).status).toBe(429);
    expect((await s.kviesti('/api/tiekejai')).status).toBe(200);
  });

  it('bylų kūrimas be rakto ribojamas atskirai', async () => {
    const s = await paleisti({ ribos: { bylos: [1, 3_600_000] } });
    const n = { klientas: { vardas: 'A', telefonas: '' }, automobilis: { valstybinisNr: 'A1', marke: 'M', modelis: 'N' }, miestas: 'Kaunas', specializacija: 'kita', aprasymas: 'x' };
    expect((await s.kviesti('/api/bylos', undefined, n)).status).toBe(200);
    expect((await s.kviesti('/api/bylos', undefined, n)).status).toBe(429);
  });
});

describe('raktų galiojimas ir atšaukimas', () => {
  it('pasibaigęs ar atšauktas tiekėjo raktas nebegalioja', async () => {
    const s = await paleisti();
    const trumpas = s.saugykla.tiekejoRaktas('demo-servisas', DABAR, 1);
    const kitas = s.saugykla.tiekejoRaktas('demo-servisas', DABAR);
    expect((await s.kviesti('/api/lenta', trumpas)).status).toBe(200);
    s.praeina(25 * 3_600_000);
    expect((await s.kviesti('/api/lenta', trumpas)).status).toBe(401);
    expect((await s.kviesti('/api/lenta', kitas)).status).toBe(200);

    const sarasas = s.saugykla.raktai();
    const id = sarasas.find((r) => r.galiojaIki! > new Date(DABAR.getTime() + 2 * 864e5).toISOString())!.id;
    expect(JSON.stringify(sarasas)).not.toContain(kitas);
    expect(s.saugykla.atsauktiRakta(id, DABAR)).toBe(true);
    expect((await s.kviesti('/api/lenta', kitas)).status).toBe(401);
    expect(s.saugykla.atsauktiRakta('nera-tokio', DABAR)).toBe(false);
  });

  it('bylos raktus galima atšaukti ir išduoti naują', async () => {
    const s = await paleisti();
    const b = await s.saugykla.issaugotiByla(naujaByla());
    const senas = s.saugykla.klientoRaktas(b.id, DABAR);
    expect((await s.kviesti(`/api/bylos/${b.id}`, senas)).status).toBe(200);
    expect(s.saugykla.atsauktiBylosRaktus(b.id, DABAR)).toBe(1);
    expect((await s.kviesti(`/api/bylos/${b.id}`, senas)).status).toBe(401);
    expect((await s.kviesti(`/api/bylos/${b.id}`, s.saugykla.klientoRaktas(b.id, DABAR))).status).toBe(200);
  });

  it('senos bazės raktų lentelės papildomos, o raktai lieka galioti', async () => {
    const aplankas = mkdtempSync(join(tmpdir(), 'mech-'));
    const kelias = join(aplankas, 'db.sqlite');
    const db = new DatabaseSync(kelias);
    db.exec(`CREATE TABLE api_raktai (santrauka TEXT PRIMARY KEY, tiekejas_id TEXT NOT NULL, sukurta TEXT NOT NULL);
             CREATE TABLE kliento_raktai (santrauka TEXT PRIMARY KEY, byla_id TEXT NOT NULL);`);
    db.close();
    const s = new SqliteSaugykla(kelias);
    await uzpildytiDemo(s, DABAR);
    expect(s.kieno(s.tiekejoRaktas('demo-servisas', DABAR), DABAR)).toEqual({ tiekejasId: 'demo-servisas' });
    s.uzdaryti();
    rmSync(aplankas, { recursive: true });
  });
});

describe('nuotraukų metaduomenys', () => {
  it.each([['jpeg', JPEG], ['png', PNG], ['webp', WEBP], ['gif', GIF]] as const)('%s: vieta ir komentarai pašalinami', (tipas, x) => {
    const svaru = baitai(isvalytiNuotrauka(url(tipas, x)));
    expect(x.includes(SLAPTA)).toBe(true);
    expect(svaru.includes(SLAPTA)).toBe(false);
    expect(isvalytiNuotrauka(url(tipas, svaru))).toBe(url(tipas, svaru));
  });

  it('JPEG išlaiko pasukimą ir vaizdo duomenis', () => {
    const svaru = baitai(isvalytiNuotrauka(url('jpeg', JPEG)));
    expect(svaru.includes(Buffer.from([0x01, 0x12, 0x00, 0x03, 0, 0, 0, 1, 0x00, 0x06]))).toBe(true);
    expect(svaru.includes(Buffer.from([0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd9]))).toBe(true);
  });

  it('atmeta tai, kas nėra nurodyto tipo paveikslėlis', () => {
    for (const blogas of [url('png', JPEG), url('jpeg', Buffer.from('<script>')), url('png', PNG.subarray(0, 20)), 'data:image/svg+xml;base64,AAAA']) {
      expect(() => isvalytiNuotrauka(blogas), blogas.slice(0, 30)).toThrow(/nuotrauk/i);
    }
  });

  it('per API įkelta nuotrauka saugoma be metaduomenų', async () => {
    const s = await paleisti();
    const raktas = s.saugykla.tiekejoRaktas('demo-servisas', DABAR);
    const { id } = await (await s.kviesti('/api/nuotraukos', raktas, { dataUrl: url('jpeg', JPEG) })).json() as { id: string };
    expect(baitai((await s.saugykla.nuotrauka(id))!.dataUrl).includes(SLAPTA)).toBe(false);
    const byla = { klientas: { vardas: 'A', telefonas: '' }, automobilis: { valstybinisNr: 'A1', marke: 'M', modelis: 'N' }, miestas: 'Kaunas', specializacija: 'kita', aprasymas: 'x', nuotraukos: [url('png', PNG)] };
    const { byla: b } = await (await s.kviesti('/api/bylos', undefined, byla)).json() as { byla: { nuotraukos: string[] } };
    expect(baitai((await s.saugykla.nuotrauka(b.nuotraukos[0]!))!.dataUrl).includes(SLAPTA)).toBe(false);
  });
});

describe('atsarginė kopija', () => {
  it('sukuria pilną, tik savininkui skaitomą kopiją ir neperrašo esamos', async () => {
    const aplankas = mkdtempSync(join(tmpdir(), 'mech-'));
    const s = new SqliteSaugykla(join(aplankas, 'db.sqlite'));
    await uzpildytiDemo(s, DABAR);
    const kopija = join(aplankas, 'kopijos', 'k.db');
    s.kopija(kopija);
    expect(statSync(kopija).mode & 0o077).toBe(0);
    const atkurta = new SqliteSaugykla(kopija);
    expect((await atkurta.tiekejai()).length).toBe((await s.tiekejai()).length);
    expect((await atkurta.bylos()).length).toBe((await s.bylos()).length);
    expect(() => s.kopija(kopija)).toThrow(/jau yra/);
    atkurta.uzdaryti();
    s.uzdaryti();
    rmSync(aplankas, { recursive: true });
  });
});
