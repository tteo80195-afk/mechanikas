import { describe, expect, it } from 'vitest';
import { SqliteSaugykla } from '../server/sqlite';
import { ManoPaslauga } from '../src/app/mano';
import { Paslauga } from '../src/app/paslauga';
import { AtmintiesSaugykla } from '../src/data/atmintis';
import { FOTO } from './nuotraukos';
import { DABAR } from './pagalba';

const NAUJA = { servisas: 'Garažas', servisoTel: '', automobilis: 'VW', darbas: 'Stabdžiai', noriuSenuDaliu: false };
const SASKAITA = { tipas: 'saskaita', sumaCt: 10000, pastaba: '' } as const;
const NAUJA_UZKLAUSA = {
  klientas: { vardas: 'Testas', telefonas: '' }, automobilis: { valstybinisNr: 'ABC123', marke: 'M', modelis: 'N' },
  miestas: 'Kaunas', specializacija: 'stabdziai' as const, aprasymas: 'Cypia',
};

describe('vairuotojo įrašas ir jo nuotraukos – viskas arba nieko', () => {
  const aplinka = () => {
    const s = new AtmintiesSaugykla();
    return { s, p: new ManoPaslauga(s, () => DABAR) };
  };

  it('nuotraukos įrašomos kartu su byla', async () => {
    const { s, p } = aplinka();
    const a = p.paruostaNuotrauka(FOTO);
    const b = await p.sukurti(NAUJA, { ...SASKAITA, nuotraukos: [a.id] }, [a]);
    expect(await s.nuotrauka(a.id)).toBeTruthy();
    const c = p.paruostaNuotrauka(FOTO);
    await p.irasyti(b.id, { tipas: 'pastaba', pastaba: '', nuotraukos: [c.id] }, [c]);
    expect(await s.nuotrauka(c.id)).toBeTruthy();
  });

  it('atmetus įrašą ar bylą pakeitus kitur, nuotraukų nelieka', async () => {
    const { s, p } = aplinka();
    const b = await p.sukurti(NAUJA);
    const a = p.paruostaNuotrauka(FOTO);
    await expect(p.irasyti(b.id, { ...SASKAITA, sumaCt: -1, nuotraukos: [a.id] }, [a])).rejects.toThrow();
    // Kitas langas įrašė tarp nuskaitymo ir rašymo
    await expect(s.issaugotiManoByla({ ...b, versija: 0 }, [a])).rejects.toThrow(/pakeista kitame lange/);
    expect(await s.nuotrauka(a.id)).toBeUndefined();
    expect((await p.byla(b.id)).irasai).toEqual([]);
  });

  it('negalima nurodyti nuotraukos, kurios nėra nei saugykloje, nei tarp naujų', async () => {
    const { p } = aplinka();
    const b = await p.sukurti(NAUJA);
    await expect(p.irasyti(b.id, { ...SASKAITA, nuotraukos: ['nera'] })).rejects.toThrow(/Nuotrauka nerasta/);
  });
});

describe.each([
  ['atmintis', () => new AtmintiesSaugykla()],
  ['sqlite', () => new SqliteSaugykla()],
])('nepanaudotos nuotraukos (%s)', (_, kurti) => {
  it('ištrinamos, o byloje esančios lieka', async () => {
    const s = kurti();
    const p = new Paslauga(s, () => DABAR);
    const [panaudota, palikta] = [await p.nuotrauka(FOTO), await p.nuotrauka(FOTO)];
    await p.sukurtiByla({ ...NAUJA_UZKLAUSA, nuotraukos: [panaudota] });
    await p.trintiNepanaudotas([panaudota, palikta]);
    expect(await s.nuotrauka(panaudota)).toBeTruthy();
    // Serverio saugykla to nepalaiko (serveryje įkėlimus riboja kvota)
    if (s instanceof AtmintiesSaugykla) expect(await s.nuotrauka(palikta)).toBeUndefined();
  });
});
