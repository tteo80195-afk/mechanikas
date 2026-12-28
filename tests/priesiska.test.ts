// Priešiška įvestis: sugadintos ir didelės nuotraukos, dideli kūnai, neribotas augimas. Iš peržiūros radinių.
import { request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { sukurtiServeri, type Nustatymai } from '../server/api';
import { isvalytiNuotrauka } from '../server/foto';
import { SqliteSaugykla } from '../server/sqlite';
import { Paslauga } from '../src/app/paslauga';
import { uzpildytiDemo } from '../src/data/demo';
import { pateiktiSamata, pasiulytiDali, siulytiPakeitima, irasytiIrodymus } from '../src/domain/byla';
import { faktai } from '../src/domain/faktai';
import { baitai, FOTO, url } from './nuotraukos';
import { DABAR, dalis, darbas, naujaByla, patvirtinta, samata, tiekejas } from './pagalba';

const serveriai: Server[] = [];
afterEach(() => serveriai.splice(0).forEach((s) => {
  s.closeAllConnections();
  s.close();
}));

async function paleisti(nust: Partial<Nustatymai> = {}) {
  const saugykla = new SqliteSaugykla();
  await uzpildytiDemo(saugykla, DABAR);
  let dabar = DABAR.getTime();
  const api = sukurtiServeri({ saugykla, laikrodis: () => new Date(dabar), ...nust });
  serveriai.push(api);
  const baze = await new Promise<string>((ok) => api.listen(0, '127.0.0.1', () => ok(`http://127.0.0.1:${(api.address() as AddressInfo).port}`)));
  const kviesti = (kelias: string, raktas?: string, kunas?: string | object) => fetch(baze + kelias, {
    method: kunas === undefined ? 'GET' : 'POST',
    headers: { ...(raktas && { Authorization: `Bearer ${raktas}` }), ...(kunas !== undefined && { 'Content-Type': 'application/json' }) },
    body: kunas === undefined || typeof kunas === 'string' ? kunas : JSON.stringify(kunas),
  });
  return { saugykla, api, baze, kviesti, praeina: (ms: number) => (dabar += ms) };
}

const NAUJA = {
  klientas: { vardas: 'Testas', telefonas: '' }, automobilis: { valstybinisNr: 'A1', marke: 'M', modelis: 'N' },
  miestas: 'Kaunas', specializacija: 'stabdziai', aprasymas: 'x',
};

const b = (...x: (number | number[] | string | Buffer)[]) =>
  Buffer.concat(x.map((v) => (Buffer.isBuffer(v) ? v : Buffer.from(typeof v === 'number' ? [v] : (v as any)))));
const u16 = (n: number) => [n >> 8, n & 255];
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const le32 = (n: number) => u32(n).reverse();
const SLAPTA = 'PASLEPTA';
const segmentas = (zyma: number, turinys: Buffer) => b(0xff, zyma, u16(turinys.length + 2), turinys);
const vaizdas = [0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0, 0x12, 0x34, 0xff, 0xd9];
const svaru = (tipas: string, x: Buffer) => baitai(isvalytiNuotrauka(url(tipas, x))).includes(SLAPTA);

describe('priešiškos nuotraukos', () => {
  it('tūkstančiai EXIF segmentų su milžinišku įrašų skaičiumi neužšaldo serverio', () => {
    const exif = segmentas(0xe1, b('Exif\0\0', 'MM', u16(42), u32(8), u16(0xffff)));
    const x = b([0xff, 0xd8], Buffer.concat(Array(70_000).fill(exif)), vaizdas);
    const pradzia = performance.now();
    isvalytiNuotrauka(url('jpeg', x));
    expect(performance.now() - pradzia).toBeLessThan(1500);
  });

  it('paslėpti duomenys nelieka', () => {
    expect(svaru('jpeg', b([0xff, 0xd8], segmentas(0xf0, b(SLAPTA)), vaizdas))).toBe(false);
    const gabalas = (tipas: string, d: Buffer) => b(u32(d.length), tipas, d, u32(0));
    const png = (iend: Buffer, w = 1, h = 1) => b([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
      gabalas('IHDR', b(u32(w), u32(h), 8, 0, 0, 0, 0)), gabalas('IDAT', b(1, 2)), gabalas('IEND', iend));
    expect(() => isvalytiNuotrauka(url('png', png(b(SLAPTA))))).toThrow(/sugadinta/);
    expect(() => isvalytiNuotrauka(url('png', png(b(), 100_000, 100_000)))).toThrow(/per didel/i);

    const riff = (t: string, d: Buffer) => b(t, le32(d.length), d, d.length % 2 ? 0 : []);
    const anmf = riff('ANMF', b(Array(16).fill(0), riff('VP8 ', b(1, 2)), riff('EXIF', b(SLAPTA))));
    const webpKunas = b('WEBP', riff('VP8X', b(Array(10).fill(0))), anmf);
    expect(svaru('webp', b('RIFF', le32(webpKunas.length), webpKunas))).toBe(false);

    const gif = (pletinys: Buffer) => b('GIF89a', 1, 0, 1, 0, 0, 0, 0, pletinys, 0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x44, 0x01, 0, 0x3b);
    expect(svaru('gif', gif(b(0x21, 0xf9, 4, 0, 0, 0, 0, SLAPTA.length, SLAPTA, 0)))).toBe(false);
    expect(svaru('gif', gif(b(0x21, 0xff, 11, 'NETSCAPE2.0', 3, 1, 0, 0, SLAPTA.length, SLAPTA, 0)))).toBe(false);
  });
});

describe('dideli užklausų kūnai', () => {
  it('įprastam veiksmui – tik mažas kūnas; didelis atmetamas su 413', async () => {
    const s = await paleisti();
    const raktas = s.saugykla.tiekejoRaktas('demo-dalys', DABAR);
    const didelis = JSON.stringify({ x: 'a'.repeat(400_000) });
    expect((await s.kviesti('/api/bylos/abc/dalys', raktas, didelis)).status).toBe(413);
  });

  it('nuotraukų maršrutuose atmetamas JSON su daugybe elementų', async () => {
    const s = await paleisti();
    const daug = `{"a":[${'[],'.repeat(100_000)}[]]}`;
    expect((await s.kviesti('/api/bylos', undefined, daug)).status).toBe(413);
  });

  it('vienu metu kaupiamų nebaigtų kūnų suma ribota', async () => {
    const s = await paleisti({ buferioRiba: 1000 });
    const pusiau = request(`${s.baze}/api/bylos`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': 5000 } });
    pusiau.on('error', () => {});
    pusiau.write('{"a":"' + 'x'.repeat(900));
    await new Promise((ok) => setTimeout(ok, 100));
    expect((await s.kviesti('/api/bylos', undefined, { ...NAUJA, aprasymas: 'y'.repeat(500) })).status).toBe(503);
    pusiau.destroy();
    await new Promise((ok) => setTimeout(ok, 100));
    expect((await s.kviesti('/api/bylos', undefined, NAUJA)).status).toBe(200);
  });

  it('serveris turi užklausos trukmės ir jungčių ribas', async () => {
    const s = await paleisti();
    expect(s.api.requestTimeout).toBeLessThanOrEqual(120_000);
    expect(s.api.maxConnections).toBeGreaterThan(0);
  });
});

describe('neribotas augimas', () => {
  it('pasiūlymų, sąmatų versijų ir pakeitimų skaičius byloje ribotas', () => {
    const dalys = tiekejas({ id: 'd1', vaidmuo: 'dalys' });
    const pasiulymas = { pavadinimas: 'x', daliesTipas: 'analogas' as const, kainaCt: 1, daliesNumeris: '' };
    let x = naujaByla();
    for (let n = 0; n < 10; n++) x = pasiulytiDali(x, dalys, pasiulymas, DABAR);
    expect(() => pasiulytiDali(x, dalys, pasiulymas, DABAR)).toThrow(/Daugiausia/);

    let y = naujaByla();
    for (let n = 0; n < 20; n++) y = pateiktiSamata(y, tiekejas(), samata(), DABAR);
    expect(() => pateiktiSamata(y, tiekejas(), samata(), DABAR)).toThrow(/Daugiausia/);

    let z = patvirtinta();
    const pakeitimas = (n: number) => ({
      priezastis: 'x', nuotraukos: [`f${n}`], pabaigosData: '2026-01-15', eilutes: [dalis(), darbas(), dalis({ id: `n${n}` })],
    });
    expect(() => {
      for (let n = 0; n < 40; n++) z = siulytiPakeitima(z, 't1', pakeitimas(n), DABAR);
    }).toThrow();
  });

  it('įrodymų nuotraukų skaičius ribotas, o numeriai – tik esamoms eilutėms', () => {
    const ids = (n: number) => Array.from({ length: n }, (_, i) => `f${i}`);
    expect(() => irasytiIrodymus(patvirtinta(), 't1', { pries: ids(21), po: [], daliuNumeriai: {} }, DABAR)).toThrow(/Daugiausia/);
    const x = irasytiIrodymus(patvirtinta(), 't1', { pries: [], po: [], daliuNumeriai: { d: 'A', isgalvota: 'B' } }, DABAR);
    expect(x.irodymai.daliuNumeriai).toEqual({ d: 'A' });
  });

  it('datos toli ateityje nepriimamos', () => {
    expect(() => pateiktiSamata(naujaByla(), tiekejas(), { ...samata(), pabaigosData: '9999-12-31' }, DABAR)).toThrow(/toli/);
    expect(() => pateiktiSamata(naujaByla(), tiekejas(), { ...samata(), galiojaIki: '2099-01-01' }, DABAR)).toThrow(/toli/);
  });

  it('nepriskirtos nuotraukos ribojamos ir po paros išvalomos', async () => {
    const s = await paleisti({ ribos: { foto: [2, 3_600_000] } });
    const raktas = s.saugykla.tiekejoRaktas('demo-servisas', DABAR);
    const ikelti = () => s.kviesti('/api/nuotraukos', raktas, { dataUrl: FOTO });
    const { id } = await (await ikelti()).json();
    expect((await ikelti()).status).toBe(200);
    expect((await ikelti()).status).toBe(429);
    expect(await s.saugykla.nuotrauka(id)).toBeTruthy();
    s.praeina(25 * 3_600_000);
    expect((await ikelti()).status).toBe(200);
    expect(await s.saugykla.nuotrauka(id)).toBeUndefined();
  });

  it('viešas tiekėjų sąrašas skaičiuoja faktus neįkeldamas visų bylų, o rezultatas toks pat', async () => {
    const s = await paleisti();
    const p = new Paslauga(s.saugykla, () => DABAR);
    for (const [suma, laukiama] of [[3000, 3000], [3000, 4000]] as const) {
      const byla = await p.sukurtiByla({ ...NAUJA, specializacija: 'stabdziai', nuotraukos: [] });
      let x = await p.pateiktiSamata(byla.id, 'demo-servisas', { ...samata([darbas({ valandosX100: 100 })]) });
      x = await p.patvirtintiSamata(byla.id, x.samatos[0]!.id, 3000);
      await p.irasytiIrodymus(byla.id, 'demo-servisas', {
        pries: [await p.nuotrauka(FOTO)], po: [await p.nuotrauka(FOTO)], rida: 1, senosDalys: 'netaikoma', daliuNumeriai: {},
      });
      await p.uzbaigti(byla.id, 'demo-servisas', { galutineSumaCt: suma, garantija: { dalimsMen: 0, darbuiMen: 1, salygos: '' } });
      await p.nurodytiSumoketaSuma(byla.id, laukiama);
      await p.palikti(byla.id, 'Gerai');
    }
    const bylos = await s.saugykla.bylos();
    for (const t of await s.saugykla.tiekejai()) expect(s.saugykla.faktai(t.id), t.id).toEqual(faktai(bylos, t.id));
    expect(s.saugykla.faktai('demo-servisas')).toMatchObject({ uzbaigta: 2, klientasNurodeDaugiau: 1 });
    s.saugykla.bylos = () => Promise.reject(new Error('nereikia visų bylų'));
    expect((await s.kviesti('/api/tiekejai')).status).toBe(200);
    const profilis = await (await s.kviesti('/api/tiekejai/demo-servisas')).json();
    expect(profilis.komentarai).toHaveLength(2);
  });
});
