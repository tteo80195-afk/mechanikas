import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { sukurtiServeri } from '../server/api';
import { SqliteSaugykla } from '../server/sqlite';
import { uzpildytiDemo } from '../src/data/demo';
import { ServerioPaslauga, type Atmintine } from '../src/data/serveris';
import { PasenesVaizdas } from '../src/domain/pagalbines';
import { FOTO } from './nuotraukos';
import { DABAR, dalis, darbas } from './pagalba';

const saugykla = new SqliteSaugykla();
let api: Server, baze: string, tiekejoRaktas: string, daliuRaktas: string;

const atmintine = (): Atmintine & { visi: Map<string, string> } => {
  const visi = new Map<string, string>();
  return { visi, getItem: (k) => visi.get(k) ?? null, setItem: (k, v) => void visi.set(k, v), removeItem: (k) => void visi.delete(k) };
};

beforeAll(async () => {
  await uzpildytiDemo(saugykla, DABAR);
  tiekejoRaktas = saugykla.tiekejoRaktas('demo-servisas');
  daliuRaktas = saugykla.tiekejoRaktas('demo-dalys');
  api = sukurtiServeri({ saugykla, laikrodis: () => DABAR });
  baze = await new Promise<string>((ok) => api.listen(0, '127.0.0.1', () => ok(`http://127.0.0.1:${(api.address() as AddressInfo).port}`)));
});
afterAll(() => {
  api.close();
});

describe('sąsajos serverio režimas', () => {
  it('visas srautas su atskirais kliento ir tiekėjo raktais; raktų nėra adresuose ir žurnale', async () => {
    const adresai: string[] = [];
    const tikras = globalThis.fetch;
    vi.stubGlobal('fetch', (u: string, o?: RequestInit) => (adresai.push(u), tikras(u, o)));
    const zurnalai = (['log', 'warn', 'error'] as const).map((k) => vi.spyOn(console, k));

    const ka = atmintine();
    const klientas = new ServerioPaslauga(ka, baze);
    const servisas = new ServerioPaslauga(atmintine(), baze);
    const dalys = new ServerioPaslauga(atmintine(), baze);
    await expect(servisas.lentosBylos('x')).rejects.toThrow(/tiekėjo raktą/);
    await expect(servisas.prijungti('a'.repeat(43))).rejects.toThrow(/netinka/);
    expect((await servisas.prijungti(tiekejoRaktas)).tiekejas!.id).toBe('demo-servisas');
    await dalys.prijungti(daliuRaktas);
    const t = (await servisas.manoTiekejas())!;
    expect(t.specializacijos).toContain('stabdziai');

    let b = await klientas.sukurtiByla({
      klientas: { vardas: 'Slaptas', telefonas: '' }, automobilis: { valstybinisNr: 'SRV 1', marke: 'M', modelis: 'N' },
      miestas: 'Kaunas', specializacija: 'stabdziai', aprasymas: 'Cypia', nuotraukos: [await klientas.nuotrauka(FOTO)],
    });
    expect((await klientas.klientoBylos()).map((x) => x.id)).toEqual([b.id]);
    expect((await klientas.nuotraukaPagalId(b.nuotraukos[0]!))!.dataUrl).toBe(FOTO);

    const lentoje = (await servisas.lentosBylos(t.id))[0]!;
    expect(lentoje.klientas.vardas).toBe('');
    expect(lentoje.automobilis.valstybinisNr).toBe('');
    await dalys.pasiulytiDali(b.id, 'demo-dalys', { pavadinimas: 'Kaladėlės', daliesTipas: 'analogas', kainaCt: 1200, daliesNumeris: '' });
    expect((await dalys.byla(b.id, 'tiekejas')).daliuPasiulymai).toHaveLength(1);

    await servisas.pateiktiSamata(b.id, t.id, {
      diagnoze: 'Kaladėlės', eilutes: [dalis(), darbas()], galiojaIki: '2026-01-20', pabaigosData: '2026-01-15',
    });
    b = await klientas.byla(b.id);
    await expect(klientas.patvirtintiSamata(b.id, b.samatos[0]!.id, 1)).rejects.toBeInstanceOf(PasenesVaizdas);
    await klientas.patvirtintiSamata(b.id, b.samatos[0]!.id, 8500);

    const nauja = await servisas.nuotrauka(FOTO);
    await servisas.siulytiPakeitima(b.id, t.id, {
      priezastis: 'Diskas', eilutes: [dalis(), darbas(), dalis({ id: 'x', pavadinimas: 'Diskas' })],
      pabaigosData: '2026-01-15', nuotraukos: [nauja],
    });
    b = await klientas.byla(b.id);
    expect((await klientas.nuotraukaPagalId(b.pakeitimai[0]!.nuotraukos[0]!))!.dataUrl).toBe(FOTO);
    await klientas.atsakytiIPakeitima(b.id, b.pakeitimai[0]!.id, false, b.pakeitimai[0]!.naujaSumaCt);

    await servisas.irasytiIrodymus(b.id, t.id, {
      pries: [await servisas.nuotrauka(FOTO)], po: [await servisas.nuotrauka(FOTO)], rida: 10,
      senosDalys: 'grazintos', daliuNumeriai: { d: 'AB-1' },
    });
    await expect(servisas.uzbaigti(b.id, t.id, {
      galutineSumaCt: 8500, matytaPatvirtintaCt: 1, garantija: { dalimsMen: 1, darbuiMen: 1, salygos: '' },
    })).rejects.toBeInstanceOf(PasenesVaizdas);
    await servisas.uzbaigti(b.id, t.id, { galutineSumaCt: 8500, garantija: { dalimsMen: 1, darbuiMen: 1, salygos: '' } });
    await klientas.palikti(b.id, 'Viskas gerai.');
    expect((await klientas.komentarai(t.id))[0]).toMatchObject({ tekstas: 'Viskas gerai.', specializacija: 'stabdziai' });
    expect((await klientas.faktai(t.id)).uzbaigta).toBe(1);
    expect((await servisas.tiekejoBylos(t.id)).map((x) => x.id)).toContain(b.id);

    const raktai = [tiekejoRaktas, daliuRaktas, ...Object.values(klientas.klientoRaktai())];
    const viskas = [...adresai, ...zurnalai.flatMap((z) => z.mock.calls.flat().map(String))].join('\n');
    expect(adresai.length).toBeGreaterThan(10);
    for (const r of raktai) expect(viskas).not.toContain(r);
    vi.unstubAllGlobals();
    zurnalai.forEach((z) => z.mockRestore());

    klientas.atsijungti();
    expect(ka.visi.size).toBe(0);
  });

  it('nepasiekus serverio pasako aiškiai', async () => {
    await expect(new ServerioPaslauga(atmintine(), 'http://127.0.0.1:1').tiekejai()).rejects.toThrow(/Nepavyko pasiekti serverio/);
  });

  it('klientas ištrina bylą: serveryje jos nebėra, raktas pamirštamas', async () => {
    const ka = atmintine();
    const klientas = new ServerioPaslauga(ka, baze);
    const b = await klientas.sukurtiByla({
      klientas: { vardas: 'Trinamas', telefonas: '' }, automobilis: { valstybinisNr: 'DEL 1', marke: 'M', modelis: 'N' },
      miestas: 'Kaunas', specializacija: 'stabdziai', aprasymas: 'x', nuotraukos: [],
    });
    expect(await klientas.istrintiDuomenis(b.id)).toBe('istrinti');
    expect(await saugykla.byla(b.id)).toBeUndefined();
    expect(klientas.klientoRaktai()).toEqual({});
    expect(await klientas.klientoBylos()).toEqual([]);
  });
});
