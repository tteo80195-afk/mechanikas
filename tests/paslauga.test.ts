import { describe, expect, it } from 'vitest';
import { Paslauga } from '../src/app/paslauga';
import { AtmintiesSaugykla } from '../src/data/atmintis';
import { uzpildytiDemo } from '../src/data/demo';
import { VersijosKonfliktas } from '../src/data/saugykla';
import { DABAR, naujaByla, samata } from './pagalba';

async function paslauga() {
  const s = new AtmintiesSaugykla();
  await uzpildytiDemo(s, DABAR);
  return new Paslauga(s, () => DABAR);
}

describe('paslauga ir saugykla', () => {
  it('demo duomenys aiškiai pažymėti, be kainų ir patikrinimo žymų', async () => {
    const p = await paslauga();
    for (const t of await p.tiekejai()) {
      expect(t.demo).toBe(true);
      expect(t.pavadinimas).toMatch(/^DEMO/);
      expect(t.patikrinimas).toBeUndefined();
    }
    expect((await p.bylos()).every((b) => b.demo && b.samatos.length === 0)).toBe(true);
  });

  it('neperrašo pakeitimo iš kito lango', async () => {
    const s = new AtmintiesSaugykla();
    const b = await s.issaugotiByla(naujaByla());
    await s.issaugotiByla(b);
    await expect(s.issaugotiByla(b)).rejects.toBeInstanceOf(VersijosKonfliktas);
  });

  it('visas kelias per paslaugą', async () => {
    const p = await paslauga();
    const [uzklausa] = await p.bylos();
    let b = await p.pateiktiSamata(uzklausa!.id, 'demo-servisas', samata());
    b = await p.patvirtintiSamata(b.id, b.samatos[0]!.id, 8500);
    await expect(p.irasytiIrodymus(b.id, 'demo-servisas', { pries: ['nera'], po: [], daliuNumeriai: {} })).rejects.toThrow(/nerasta/);
    const foto = await p.nuotrauka('data:image/png;base64,AAAA');
    b = await p.irasytiIrodymus(b.id, 'demo-servisas', {
      pries: [foto], po: [foto], rida: 1, senosDalys: 'netaikoma', daliuNumeriai: { d: 'nėra' },
    });
    b = await p.uzbaigti(b.id, 'demo-servisas', {
      galutineSumaCt: 8500, garantija: { dalimsMen: 0, darbuiMen: 0, salygos: '' },
    });
    expect(b.busena).toBe('uzbaigta');
    expect((await p.faktai('demo-servisas')).nevirsijoPatvirtintos).toBe(1);
  });

  it('priima tik nuotraukų data URL', async () => {
    const p = await paslauga();
    await expect(p.nuotrauka('javascript:alert(1)')).rejects.toThrow();
    await expect(p.nuotrauka('data:image/svg+xml;base64,AAAA')).rejects.toThrow();
    expect(await p.nuotrauka('data:image/png;base64,AAAA')).toBeTruthy();
  });
});
