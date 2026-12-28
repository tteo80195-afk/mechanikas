import { describe, expect, it } from 'vitest';
import { sukurtiServeri } from '../server/api';
import { SqliteSaugykla } from '../server/sqlite';
import { Paslauga } from '../src/app/paslauga';
import { AtmintiesSaugykla } from '../src/data/atmintis';
import { iKopija, skaitytiKopija } from '../src/data/atsargine';
import { uzpildytiDemo } from '../src/data/demo';
import { nuasmeninti, trynimoBudas } from '../src/domain/duomenys';
import { faktai } from '../src/domain/faktai';
import { atsakyti, palikti, uzbaigti } from '../src/domain/byla';
import { JPEG, url } from './nuotraukos';
import { DABAR, naujaByla, patvirtinta, suIrodymais } from './pagalba';

function uzbaigta() {
  const b = suIrodymais();
  b.klientas = { vardas: 'Jonas Slaptas', telefonas: '+37060000000' };
  const u = uzbaigti(b, 't1', {
    galutineSumaCt: 8500, matytaPatvirtintaCt: 8500, garantija: { dalimsMen: 6, darbuiMen: 3, salygos: 'Be smūgių' },
  }, DABAR);
  return palikti(u, 'Jonas: viskas gerai', DABAR);
}

describe('kliento duomenų trynimas: taisyklės', () => {
  it('nesutartą bylą galima ištrinti, vykdomos – ne, užbaigtą – tik nuasmeninti', () => {
    expect(trynimoBudas(naujaByla())).toBe('istrinti');
    expect(() => trynimoBudas(patvirtinta())).toThrow(/vykdomas/);
    expect(trynimoBudas(uzbaigta())).toBe('nuasmeninti');
  });

  it('nuasmeninant lieka sumos ir faktai, bet nelieka asmens duomenų', () => {
    const pries = uzbaigta();
    const po = nuasmeninti(pries, DABAR);
    const tekstas = JSON.stringify(po);
    for (const slapta of ['Jonas', 'Slaptas', '60000000', 'ABC123', 'Cypia', 'viskas gerai']) {
      expect(tekstas, slapta).not.toContain(`${slapta}`);
    }
    expect([po.irodymai.pries, po.irodymai.po, po.nuotraukos]).toEqual([[], [], []]);
    expect(po.uzbaigimas).toEqual(pries.uzbaigimas);
    expect(po.patvirtinimas).toEqual(pries.patvirtinimas);
    expect(faktai([po], 't1')).toEqual(faktai([pries], 't1'));
    expect(() => atsakyti(po, 't1', 'Ačiū', DABAR)).toThrow(/ištrinti/);
    expect(() => nuasmeninti(po, DABAR)).toThrow(/jau ištrinti/);
  });
});

const NAUJA = {
  klientas: { vardas: 'Jonas Slaptas', telefonas: '+37060000000' }, automobilis: { valstybinisNr: 'ABC123', marke: 'M', modelis: 'N' },
  miestas: 'Kaunas', specializacija: 'stabdziai' as const, aprasymas: 'Cypia',
};
const SAMATA = {
  diagnoze: 'Jono kaladėlės', galiojaIki: '2026-01-20', pabaigosData: '2026-01-15', garantija: { dalimsMen: 24, darbuiMen: 12 },
  eilutes: [{ id: 'w', rusis: 'darbas' as const, pavadinimas: 'Keitimas', valandosX100: 100, ikainisCt: 3000 }],
};

describe.each([
  ['atmintis', () => new AtmintiesSaugykla()],
  ['sqlite', () => new SqliteSaugykla()],
])('kliento duomenų trynimas: %s', (_, kurti) => {
  async function paruosti() {
    const s = kurti();
    await uzpildytiDemo(s, DABAR);
    const p = new Paslauga(s, () => DABAR);
    const foto = await p.nuotrauka(url('jpeg', JPEG));
    const b = await p.sukurtiByla({ ...NAUJA, nuotraukos: [foto] });
    return { s, p, b, foto };
  }

  it('atvira byla ir jos nuotraukos dingsta', async () => {
    const { s, p, b, foto } = await paruosti();
    await p.pateiktiSamata(b.id, 'demo-servisas', SAMATA);
    expect(await p.istrintiDuomenis(b.id)).toBe('istrinti');
    expect(await s.byla(b.id)).toBeUndefined();
    expect(await s.nuotrauka(foto)).toBeUndefined();
  });

  it('užbaigtos bylos žurnalas ir nuotraukos nebesaugo kliento duomenų', async () => {
    const { s, p, b, foto } = await paruosti();
    let x = await p.pateiktiSamata(b.id, 'demo-servisas', SAMATA);
    x = await p.patvirtintiSamata(b.id, x.samatos[0]!.id, 3000);
    await p.irasytiIrodymus(b.id, 'demo-servisas', {
      pries: [await p.nuotrauka(url('jpeg', JPEG))], po: [await p.nuotrauka(url('jpeg', JPEG))],
      rida: 1000, senosDalys: 'netaikoma', daliuNumeriai: {},
    });
    await p.uzbaigti(b.id, 'demo-servisas', { galutineSumaCt: 3000, garantija: { dalimsMen: 0, darbuiMen: 3, salygos: '' } });
    await p.palikti(b.id, 'Jonas: gerai');
    expect(await p.istrintiDuomenis(b.id)).toBe('nuasmeninti');
    const po = (await s.byla(b.id))!;
    expect(po.nuasmeninta).toBeTruthy();
    expect(JSON.stringify(po)).not.toMatch(/Jonas|Slaptas|60000000|ABC123|Cypia|Jono/);
    expect(po.zurnalas).toHaveLength(1);
    expect(po.uzbaigimas!.galutineSumaCt).toBe(3000);
    expect(await s.nuotrauka(foto)).toBeUndefined();
    expect((await p.klientoBylos()).map((y) => y.id)).not.toContain(b.id);
    await expect(p.istrintiDuomenis(b.id)).rejects.toThrow(/jau ištrinti/);
  });
});

describe('API: DELETE /api/bylos/{id}', () => {
  it('tik bylos raktu; po to raktas negalioja ir neišsiųstų SMS nelieka', async () => {
    const saugykla = new SqliteSaugykla();
    await uzpildytiDemo(saugykla, DABAR);
    const api = sukurtiServeri({ saugykla, laikrodis: () => DABAR });
    const baze = await new Promise<string>((ok) => api.listen(0, '127.0.0.1', () => ok(`http://127.0.0.1:${(api.address() as { port: number }).port}`)));
    const kviesti = (metodas: string, kelias: string, raktas?: string, kunas?: unknown) => fetch(baze + kelias, {
      method: metodas, body: kunas === undefined ? undefined : JSON.stringify(kunas),
      headers: { ...(raktas && { Authorization: `Bearer ${raktas}` }), ...(kunas !== undefined && { 'Content-Type': 'application/json' }) },
    });
    try {
      const servisas = saugykla.tiekejoRaktas('demo-servisas', DABAR);
      const { byla, klientoRaktas } = await (await kviesti('POST', '/api/bylos', undefined, NAUJA)).json();
      await kviesti('POST', `/api/bylos/${byla.id}/samata`, servisas, SAMATA);
      expect(saugykla.neissiusti()).toHaveLength(1);
      expect((await kviesti('DELETE', `/api/bylos/${byla.id}`, servisas)).status).toBe(403);
      const r = await kviesti('DELETE', `/api/bylos/${byla.id}`, klientoRaktas);
      expect(await r.json()).toEqual({ budas: 'istrinti' });
      expect((await kviesti('GET', `/api/bylos/${byla.id}`, klientoRaktas)).status).toBe(401);
      expect(saugykla.neissiusti()).toHaveLength(0);
      expect(saugykla.raktai().filter((x) => x.tipas === 'byla' && !x.atsauktas)).toHaveLength(0);
    } finally {
      api.close();
    }
  });
});

describe('atsarginė kopija (naršyklės režimas)', () => {
  const irAtgal = async (s: AtmintiesSaugykla) => skaitytiKopija(iKopija(await s.viskas(), DABAR));

  it('žadėta garantija lieka, o tai, ką programa leido įrašyti, atsikuria', async () => {
    const s = new AtmintiesSaugykla();
    await uzpildytiDemo(s, DABAR);
    const p = new Paslauga(s, () => DABAR);
    const b = await p.sukurtiByla({ ...NAUJA, aprasymas: 'ilgas '.repeat(2000), nuotraukos: [] });
    await p.pateiktiSamata(b.id, 'demo-servisas', SAMATA);
    const d = await irAtgal(s);
    expect(d.bylos.find((x) => x.id === b.id)!.samatos[0]!.garantija).toEqual({ dalimsMen: 24, darbuiMen: 12 });
    // Ankstesnės versijos leido trupmeninį atstumą.
    await s.issaugotiTiekeja({ ...d.tiekejai[0]!, id: 'senas', spindulysKm: 2.5 });
    expect((await irAtgal(s)).tiekejai.find((t) => t.id === 'senas')!.spindulysKm).toBe(2.5);
    await expect(p.registruotiTiekeja({ ...d.tiekejai[0]!, spindulysKm: 2.5 })).rejects.toThrow(/sveikas/);
  });

  it('atmeta reikšmes ir būsenas, kurios sugriautų vaizdą', async () => {
    const s = new AtmintiesSaugykla();
    const u = uzbaigta();
    await s.issaugotiTiekeja({
      id: 't1', pavadinimas: 'T', vaidmuo: 'autoservisas', miestas: 'Kaunas', spindulysKm: 10, specializacijos: ['stabdziai'], demo: true,
    });
    await s.issaugotiByla(u);
    const d = await s.viskas();
    const sugadinta = (f: (b: any) => void) => () => {
      const k = structuredClone(d);
      f(k.bylos[0]);
      return skaitytiKopija(iKopija(k, DABAR));
    };
    expect(sugadinta(() => {})).not.toThrow();
    expect(sugadinta((b) => { b.uzbaigimas.garantija.dalimsMen = 100000000; })).toThrow(/netinka/);
    expect(sugadinta((b) => { delete b.uzbaigimas; })).toThrow(/netinka/);
    expect(sugadinta((b) => { delete b.patvirtinimas; })).toThrow(/netinka/);
    expect(sugadinta((b) => { b.uzbaigimas.galutineSumaCt = -1; })).toThrow(/netinka/);
  });

  async function pilnas() {
    const s = new AtmintiesSaugykla();
    await uzpildytiDemo(s, DABAR);
    const p = new Paslauga(s, () => DABAR);
    const b = await p.sukurtiByla({ ...NAUJA, nuotraukos: [await p.nuotrauka(url('jpeg', JPEG))] });
    let x = await p.pateiktiSamata(b.id, 'demo-servisas', SAMATA);
    x = await p.patvirtintiSamata(b.id, x.samatos[0]!.id, 3000);
    await p.siulytiPakeitima(b.id, 'demo-servisas', {
      priezastis: 'Daugiau', eilutes: [...SAMATA.eilutes, { id: 'x', rusis: 'darbas', pavadinimas: 'Dar', valandosX100: 100, ikainisCt: 100 }],
      pabaigosData: '2026-01-15', nuotraukos: [await p.nuotrauka(url('jpeg', JPEG))],
    });
    return s;
  }

  it('atkūrus duomenys tokie patys', async () => {
    const pries = await (await pilnas()).viskas();
    const tuscia = new AtmintiesSaugykla();
    await tuscia.pakeistiViska(skaitytiKopija(iKopija(pries, DABAR)));
    expect(await tuscia.viskas()).toEqual(pries);
    expect(pries.nuotraukos).toHaveLength(2);
  });

  it('sugadintas ar svetimas failas atmetamas', async () => {
    const gera = JSON.parse(iKopija(await (await pilnas()).viskas(), DABAR));
    const sugadinti = (f: (k: any, b: any) => void) => {
      const k = structuredClone(gera);
      f(k, k.bylos.find((x: any) => x.aprasymas === 'Cypia'));
      return JSON.stringify(k);
    };
    for (const [kas, turinys] of [
      ['ne JSON', 'labas'],
      ['svetimas', '{"a":1}'],
      ['nuotrauka – skriptas', sugadinti((k) => (k.nuotraukos[0].dataUrl = 'javascript:alert(1)'))],
      ['id su kabutėmis', sugadinti((_, b) => (b.samatos[0].id = '"><img>'))],
      ['suma tekstu', sugadinti((_, b) => (b.patvirtinimas.sumaCt = '1'))],
      ['nežinomas tiekėjas', sugadinti((_, b) => (b.samatos[0].tiekejasId = 'nera'))],
      ['nėra sąrašo', sugadinti((_, b) => delete b.pakeitimai)],
    ]) expect(() => skaitytiKopija(turinys!), kas).toThrow(/netinka atkūrimui/);
  });

  it('nežinomi laukai neperkeliami', async () => {
    const k = JSON.parse(iKopija(await (await pilnas()).viskas(), DABAR));
    k.bylos[0].pridetas = 'x';
    expect(JSON.stringify(skaitytiKopija(JSON.stringify(k)))).not.toContain('pridetas');
  });
});
