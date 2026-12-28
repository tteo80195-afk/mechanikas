import { patikrintiToną } from '../src/domain/pagalbines';
import { describe, expect, it } from 'vitest';
import { sukurtiServeri } from '../server/api';
import { SqliteSaugykla } from '../server/sqlite';
import { Paslauga } from '../src/app/paslauga';
import { AtmintiesSaugykla } from '../src/data/atmintis';
import { iKopija, skaitytiKopija } from '../src/data/atsargine';
import { uzpildytiDemo } from '../src/data/demo';
import { ServerioPaslauga } from '../src/data/serveris';
import {
  atsakytiGarantini, atviraGarantija, bylosNuotraukos, garantijosTerminai, papildytiGarantini, pranestiGarantini,
  uzbaigti, uzdarytiGarantini,
} from '../src/domain/byla';
import { nuasmeninti } from '../src/domain/duomenys';
import { FOTO } from './nuotraukos';
import { DABAR, patvirtinta, suIrodymais } from './pagalba';

const uzbaigta = () => uzbaigti(suIrodymais(), 't1', {
  galutineSumaCt: 8500, garantija: { dalimsMen: 6, darbuiMen: 3, kmRiba: 10000, salygos: '' },
}, DABAR);
const KREIPINYS = { aprasymas: 'Vėl cypia.', rida: 151000, nuotraukos: ['g1'] };

describe('garantinis kreipinys: taisyklės', () => {
  it('tik po užbaigto darbo ir tik po vieną atvirą', () => {
    expect(() => pranestiGarantini(patvirtinta(), KREIPINYS, DABAR)).toThrow(/užbaig/i);
    const b = pranestiGarantini(uzbaigta(), KREIPINYS, DABAR);
    expect(atviraGarantija(b)!.aprasymas).toBe('Vėl cypia.');
    expect(bylosNuotraukos(b)).toContain('g1');
    expect(() => pranestiGarantini(b, KREIPINYS, DABAR)).toThrow(/jau yra/);
    expect(b.zurnalas.at(-1)!.matoTiekejas).toBe('t1');
  });

  it('atsako tik darbą atlikęs tiekėjas; klientas papildo ir uždaro', () => {
    let b = pranestiGarantini(uzbaigta(), KREIPINYS, DABAR);
    const id = atviraGarantija(b)!.id;
    expect(() => atsakytiGarantini(b, 't2', id, { sprendimas: 'priimta', tekstas: 'x' }, DABAR)).toThrow();
    expect(() => atsakytiGarantini(b, 't1', id, { sprendimas: 'atmesta', tekstas: ' ' }, DABAR)).toThrow(/Paaiškinkite/);
    expect(() => atsakytiGarantini(b, 't1', id, { sprendimas: 'x' as never, tekstas: 'x' }, DABAR)).toThrow();
    b = atsakytiGarantini(b, 't1', id, { sprendimas: 'apziura', tekstas: 'Atvažiuokite pirmadienį.' }, DABAR);
    b = papildytiGarantini(b, id, 'Atvažiuosiu.', DABAR);
    b = atsakytiGarantini(b, 't1', id, { sprendimas: 'priimta', tekstas: 'Pakeisime.' }, DABAR);
    b = uzdarytiGarantini(b, id, DABAR);
    expect(b.garantiniai![0]!.zinutes.map((z) => z.kas)).toEqual(['tiekejas', 'klientas', 'tiekejas']);
    expect(atviraGarantija(b)).toBeUndefined();
    expect(() => papildytiGarantini(b, id, 'dar', DABAR)).toThrow(/uždarytas/);
    expect(pranestiGarantini(b, KREIPINYS, DABAR).garantiniai).toHaveLength(2);
  });

  it('parodo, iki kada galioja tiekėjo nurodyta garantija', () => {
    expect(garantijosTerminai(uzbaigta())).toEqual({ dalimsIki: '2026-07-10', darbuiIki: '2026-04-10', kmIki: 160000 });
  });

  it('mėnesio pabaiga neperšoka į kitą mėnesį, o 0 km – ne ridos riba', () => {
    const b = uzbaigta();
    b.uzbaigimas!.laikas = '2026-08-31T09:00:00.000Z';
    b.uzbaigimas!.garantija = { dalimsMen: 6, darbuiMen: 1, kmRiba: 0, salygos: '' };
    expect(garantijosTerminai(b)).toEqual({ dalimsIki: '2027-02-28', darbuiIki: '2026-09-30' });
  });

  it('„sukčiau vairą“ nėra kaltinimas, o „sukčiavo“ – yra', () => {
    expect(() => patikrintiToną('Kai sukčiau vairą į kairę, girdėti bildesys. Atsukčiau varžtą.')).not.toThrow();
    for (const t of ['Jie sukčiai', 'Mane apgavo', 'Servisas sukčiavo', 'sukčiauja', 'Sukčiavimas']) {
      expect(() => patikrintiToną(t), t).toThrow(/kaltinančių/);
    }
  });

  it('nuasmeninant kreipinių tekstai ir nuotraukos dingsta', () => {
    const b = pranestiGarantini(uzbaigta(), KREIPINYS, DABAR);
    const po = nuasmeninti(b, DABAR);
    expect(po.garantiniai).toBeUndefined();
    expect(JSON.stringify(po)).not.toMatch(/cypia|g1/);
  });
});

async function visasKelias(klientas: Paslauga | ServerioPaslauga, servisas: Paslauga | ServerioPaslauga) {
  let b = await klientas.sukurtiByla({
    klientas: { vardas: 'Testas', telefonas: '' }, automobilis: { valstybinisNr: 'GAR 1', marke: 'M', modelis: 'N' },
    miestas: 'Kaunas', specializacija: 'stabdziai', aprasymas: 'x', nuotraukos: [],
  });
  b = await servisas.pateiktiSamata(b.id, 'demo-servisas', {
    diagnoze: 'D', galiojaIki: '2026-01-20', pabaigosData: '2026-01-15', garantija: { dalimsMen: 12, darbuiMen: 0 },
    eilutes: [{ id: 'w', rusis: 'darbas', pavadinimas: 'K', valandosX100: 100, ikainisCt: 3000 }],
  });
  b = await klientas.byla(b.id);
  await klientas.patvirtintiSamata(b.id, b.samatos[0]!.id, 3000, true);
  b = await klientas.byla(b.id);
  expect(b.samatos[0]!.garantija).toEqual({ dalimsMen: 12, darbuiMen: 0 });
  expect(b.patvirtinimas).toMatchObject({ noriSenuDaliu: true, garantija: { dalimsMen: 12, darbuiMen: 0 } });
  await servisas.irasytiIrodymus(b.id, 'demo-servisas', {
    pries: [await servisas.nuotrauka(FOTO)], po: [await servisas.nuotrauka(FOTO)], rida: 1, senosDalys: 'netaikoma', daliuNumeriai: {},
  });
  await servisas.uzbaigti(b.id, 'demo-servisas', { galutineSumaCt: 3000, garantija: { dalimsMen: 6, darbuiMen: 6, salygos: '' } });
  await klientas.pranestiGarantini(b.id, { aprasymas: 'Vėl cypia', nuotraukos: [await klientas.nuotrauka(FOTO)] });
  const pas = await servisas.byla(b.id, 'tiekejas');
  const kid = pas.garantiniai![0]!.id;
  expect((await servisas.nuotraukaPagalId(pas.garantiniai![0]!.nuotraukos[0]!))!.dataUrl).toBe(FOTO);
  await servisas.atsakytiGarantini(b.id, 'demo-servisas', kid, { sprendimas: 'priimta', tekstas: 'Sutvarkysime' });
  await klientas.papildytiGarantini(b.id, kid, 'Ačiū');
  await klientas.uzdarytiGarantini(b.id, kid);
  b = await klientas.byla(b.id);
  expect(b.garantiniai![0]!.zinutes.map((z) => z.tekstas)).toEqual(['Sutvarkysime', 'Ačiū']);
  expect(b.garantiniai![0]!.uzdarytas).toBeTruthy();
  return b;
}

describe('garantinis kreipinys: saugyklos ir serveris', () => {
  it('naršyklės režimas ir atsarginė kopija', async () => {
    const s = new AtmintiesSaugykla();
    await uzpildytiDemo(s, DABAR);
    const p = new Paslauga(s, () => DABAR);
    const b = await visasKelias(p, p);
    const tuscia = new AtmintiesSaugykla();
    await tuscia.pakeistiViska(skaitytiKopija(iKopija(await s.viskas(), DABAR)));
    expect((await tuscia.byla(b.id))!.garantiniai).toEqual(b.garantiniai);
    await expect(p.pranestiGarantini(b.id, { aprasymas: 'x', nuotraukos: b.garantiniai![0]!.nuotraukos })).rejects.toThrow(/panaudota/);
    expect(await p.istrintiDuomenis(b.id)).toBe('nuasmeninti');
    expect(await s.nuotrauka(b.garantiniai![0]!.nuotraukos[0]!)).toBeUndefined();
  });

  it('per API su atskirais raktais; kitas tiekėjas kreipinio nemato', async () => {
    const saugykla = new SqliteSaugykla();
    await uzpildytiDemo(saugykla, DABAR);
    const api = sukurtiServeri({ saugykla, laikrodis: () => DABAR });
    const baze = await new Promise<string>((ok) => api.listen(0, '127.0.0.1', () => ok(`http://127.0.0.1:${(api.address() as { port: number }).port}`)));
    try {
      const atmintine = () => {
        const m = new Map<string, string>();
        return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
      };
      const klientas = new ServerioPaslauga(atmintine(), baze);
      const servisas = new ServerioPaslauga(atmintine(), baze);
      await servisas.prijungti(saugykla.tiekejoRaktas('demo-servisas'));
      const b = await visasKelias(klientas, servisas);
      const kitas = new ServerioPaslauga(atmintine(), baze);
      await kitas.prijungti(saugykla.tiekejoRaktas('demo-mobilus'));
      await expect(kitas.byla(b.id, 'tiekejas')).rejects.toThrow();
      // Perskaityta iš SQLite iš naujo ir nuasmeninta – nuotraukų nebelieka
      const nuotrauka = (await saugykla.byla(b.id))!.garantiniai![0]!.nuotraukos[0]!;
      await klientas.istrintiDuomenis(b.id);
      expect((await saugykla.byla(b.id))!.garantiniai).toBeUndefined();
      expect(await saugykla.nuotrauka(nuotrauka)).toBeUndefined();
    } finally {
      api.close();
    }
  });
});
