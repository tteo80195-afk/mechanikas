import { describe, expect, it } from 'vitest';
import { arPatikrinta, atstumasKm, matoLentoje } from '../src/domain/atranka';
import {
  atsakyti, atsakytiIPakeitima, irasytiIrodymus, nurodytiSumoketaSuma, palikti, pasiulytiDali, patvirtintiSamata,
  pateiktiNuomone, pateiktiSamata, prasytiAntrosNuomones, siulytiPakeitima, trukstaIrodymu, uzbaigti,
} from '../src/domain/byla';
import { faktai } from '../src/domain/faktai';
import { ics } from '../src/integrations/ics';
import { DABAR, dalis, darbas, naujaByla, patvirtinta, samata, suIrodymais, suSamata, tiekejas } from './pagalba';

const GARANTIJA = { dalimsMen: 6, darbuiMen: 3, salygos: '' };
const baigti = (galutineSumaCt = 8500, dabar = DABAR) =>
  uzbaigti(suIrodymais(), 't1', { galutineSumaCt, garantija: GARANTIJA }, dabar);

describe('darbų lenta', () => {
  it('rodo tik savo specializacijos ir atstumo atviras užklausas', () => {
    const b = naujaByla();
    expect(matoLentoje(b, tiekejas())).toBe(true);
    expect(matoLentoje(b, tiekejas({ specializacijos: ['padangos'] }))).toBe(false);
    expect(matoLentoje(b, tiekejas({ miestas: 'Klaipėda' }))).toBe(false);
    expect(matoLentoje(patvirtinta(), tiekejas())).toBe(false);
  });
  it('atstumas Vilnius–Kaunas apie 90 km', () => {
    expect(atstumasKm('Vilnius', 'Kaunas')).toBeGreaterThan(80);
    expect(atstumasKm('Vilnius', 'Kaunas')).toBeLessThan(100);
  });
  it('sąmatos negali teikti dalių tiekėjas ar per toli esantis', () => {
    expect(() => pateiktiSamata(naujaByla(), tiekejas({ vaidmuo: 'dalys' }), samata(), DABAR)).toThrow(/Dalių tiekėjas/);
    expect(() => pateiktiSamata(naujaByla(), tiekejas({ miestas: 'Utena' }), samata(), DABAR)).toThrow(/per toli/);
  });
  it('dalis siūlo tik dalių tiekėjas', () => {
    const p = { pavadinimas: 'Diskas', daliesTipas: 'naudota' as const, kainaCt: 1000, daliesNumeris: '' };
    expect(pasiulytiDali(naujaByla(), tiekejas({ vaidmuo: 'dalys' }), p, DABAR).daliuPasiulymai).toHaveLength(1);
    expect(() => pasiulytiDali(naujaByla(), tiekejas(), p, DABAR)).toThrow();
  });
});

describe('patikrinimo žyma', () => {
  it('tik su pilnu rankinio patikrinimo įrašu', () => {
    const p = { data: '2026-01-01', kasTikrino: 'Administratorius', saltinis: 'sąrašas', irasas: '123' };
    expect(arPatikrinta(tiekejas())).toBe(false);
    expect(arPatikrinta(tiekejas({ patikrinimas: { ...p, irasas: ' ' } }))).toBe(false);
    expect(arPatikrinta(tiekejas({ patikrinimas: p }))).toBe(true);
  });
});

describe('užbaigimas', () => {
  it('reikalauja visų įrodymų', () => {
    const b = patvirtinta();
    expect(trukstaIrodymu(b)).toHaveLength(5);
    expect(() => uzbaigti(b, 't1', { galutineSumaCt: 8500, garantija: GARANTIJA }, DABAR)).toThrow(/Trūksta/);
    expect(trukstaIrodymu(suIrodymais())).toEqual([]);
  });
  it('nuotraukos tik pridedamos', () => {
    const b = irasytiIrodymus(suIrodymais(), 't1', { pries: ['f3'], po: [], daliuNumeriai: {} }, DABAR);
    expect(b.irodymai.pries).toEqual(['f1', 'f3']);
    expect(b.irodymai.po).toEqual(['f2']);
  });
  it('lygina galutinę sumą su patvirtinta', () => {
    expect(baigti(8500).uzbaigimas!.skirtumasCt).toBe(0);
    const b = baigti(9000);
    expect(b.uzbaigimas!.skirtumasCt).toBe(500);
    expect(b.zurnalas.at(-1)!.tekstas).toMatch(/viršija/);
  });
  it('laiku – iki žadėtos datos imtinai', () => {
    expect(baigti(8500, new Date(Date.UTC(2026, 0, 15, 20))).uzbaigimas!.laiku).toBe(true);
    expect(baigti(8500, new Date(Date.UTC(2026, 0, 16, 1))).uzbaigimas!.laiku).toBe(false);
  });
});

describe('peržiūros radiniai', () => {
  const vel = (diena: number, val = 12) => new Date(Date.UTC(2026, 0, diena, val));

  it('negalima patvirtinti sąmatos, kurios žadėta data jau praėjusi', () => {
    const b = suSamata();
    expect(() => patvirtintiSamata(b, b.samatos[0]!.id, 8500, vel(18))).toThrow(/pabaigos data jau praėjo/);
  });

  it('pakeisti įrodymai lieka žurnale su sena ir nauja reikšme', () => {
    const b = irasytiIrodymus(suIrodymais(), 't1', {
      pries: [], po: [], rida: 9, senosDalys: 'netaikoma', daliuNumeriai: { d: 'CD-2' },
    }, DABAR);
    const z = b.zurnalas.map((x) => x.tekstas).join(' | ');
    expect(z).toContain('150000 → 9');
    expect(z).toContain('AB-1 → CD-2');
    expect(z).toContain('Senos dalys: grąžintos → netaikoma');
  });

  it('patvirtinus kitą dalį toje pačioje eilutėje, senas numeris nebegalioja', () => {
    let b = siulytiPakeitima(suIrodymais(), 't1', {
      priezastis: 'Kita dalis', eilutes: [dalis({ pavadinimas: 'Diskas', daliesTipas: 'originali' }), darbas()],
      pabaigosData: '2026-01-15', nuotraukos: ['f9'],
    }, DABAR);
    expect(b.irodymai.daliuNumeriai.d).toBe('AB-1');
    b = atsakytiIPakeitima(b, b.pakeitimai[0]!.id, true, 8500, DABAR);
    expect(trukstaIrodymu(b)).toEqual(['dalies numerio: Diskas']);
  });

  it('eilutės id „constructor“ neapeina dalies numerio', () => {
    let b = suSamata();
    b = pateiktiSamata(b, tiekejas(), samata([dalis({ id: 'constructor' })]), DABAR);
    b = patvirtintiSamata(b, b.samatos[1]!.id, 4000, DABAR);
    expect(trukstaIrodymu(b).join()).toContain('dalies numerio');
  });

  it('diena skaičiuojama Lietuvos laiku, ne serverio', () => {
    // 2026-01-15 22:30 UTC = sausio 16 d. 00:30 Vilniuje
    expect(baigti(8500, new Date(Date.UTC(2026, 0, 15, 22, 30))).uzbaigimas!.laiku).toBe(false);
    expect(baigti(8500, new Date(Date.UTC(2026, 0, 15, 21, 30))).uzbaigimas!.laiku).toBe(true);
  });

  it('antra nuomonė susieta su sąmata; vienas tiekėjas – viena nuomonė apie ją', () => {
    let b = suSamata();
    b = prasytiAntrosNuomones(b, b.samatos[0]!.id, false, DABAR);
    b = pateiktiNuomone(b, tiekejas({ id: 't2' }), 'Verta patikrinti.', DABAR);
    expect(b.nuomones[0]!.samataId).toBe(b.samatos[0]!.id);
    expect(() => pateiktiNuomone(b, tiekejas({ id: 't2' }), 'Dar', DABAR)).toThrow(/jau pateikėte/);
  });
});

describe('ribos', () => {
  it.each([
    ['milžiniška kaina', [dalis({ vienetoKainaCt: Number.MAX_SAFE_INTEGER })]],
    ['milžiniškas kiekis', [dalis({ kiekisX100: 10_000_000 })]],
    ['per daug eilučių', Array.from({ length: 101 }, (_, i) => dalis({ id: `d${i}` }))],
    ['eilutės id su nematomu simboliu', [dalis({ id: 'a\u00001' })]],
  ])('atmeta: %s', (_, eilutes) => {
    expect(() => pateiktiSamata(naujaByla(), tiekejas(), samata(eilutes), DABAR)).toThrow();
  });

  it('riboja galutinę sumą, garantiją, ridą ir kliento sumą', () => {
    expect(() => baigti(Number.MAX_SAFE_INTEGER)).toThrow(/suma/);
    expect(() => uzbaigti(suIrodymais(), 't1', { galutineSumaCt: 1, garantija: { ...GARANTIJA, dalimsMen: 4_000_000 } }, DABAR)).toThrow(/Garantij/);
    expect(() => nurodytiSumoketaSuma(baigti(), 2 ** 53 - 1, DABAR)).toThrow(/suma/);
    expect(() => irasytiIrodymus(patvirtinta(), 't1', { pries: [], po: [], rida: 1e12, daliuNumeriai: {} }, DABAR)).toThrow(/rida/);
  });
});

describe('sąsajos peržiūros radiniai', () => {
  it('neužbaigia, jei servisas matė seną patvirtintą sumą', () => {
    expect(() => uzbaigti(suIrodymais(), 't1', { galutineSumaCt: 9000, matytaPatvirtintaCt: 9000, garantija: GARANTIJA }, DABAR))
      .toThrow(/pasikeitė/);
  });
  it('„netaikoma“ netinka, kai byloje keičiamos dalys', () => {
    const b = irasytiIrodymus(suIrodymais(), 't1', { pries: [], po: [], senosDalys: 'netaikoma', daliuNumeriai: {} }, DABAR);
    expect(trukstaIrodymu(b).join()).toContain('netaikoma');
  });
  it('vien paankstinta data nevadinama atpiginimu', () => {
    const b = siulytiPakeitima(patvirtinta(), 't1', {
      priezastis: '', eilutes: [dalis(), darbas()], pabaigosData: '2026-01-14', nuotraukos: [],
    }, DABAR);
    expect(b.zurnalas.at(-1)!.tekstas).toMatch(/Paankstinta/);
    expect(b.zurnalas.at(-1)!.tekstas).not.toMatch(/Atpiginta/);
  });
  it('anksčiau įrašyta nesąmoninga garantija nenulaužia kalendoriaus', () => {
    const b = baigti();
    b.uzbaigimas!.garantija.dalimsMen = 9_999_999;
    expect(() => ics([b], DABAR)).not.toThrow();
    expect(ics([b], DABAR).match(/BEGIN:VEVENT/g)).toHaveLength(1);
  });
});

describe('faktai, komentarai, antra nuomonė', () => {
  it('skaičiuoja tik užbaigtus darbus', () => {
    const bylos = [patvirtinta(), baigti(8500), nurodytiSumoketaSuma(baigti(8500), 9900, DABAR), baigti(9000)];
    expect(faktai(bylos, 't1')).toEqual({
      uzbaigta: 3, nevirsijoPatvirtintos: 2, nevirsijoPradines: 2, laiku: 3, klientasNurodeDaugiau: 1,
    });
    expect(faktai(bylos, 't2').uzbaigta).toBe(0);
  });
  it('servisas gali atsakyti; kaltinantys žodžiai neleidžiami', () => {
    expect(() => palikti(baigti(), 'Sukčiai!', DABAR)).toThrow(/faktus/);
    const b = palikti(baigti(), 'Darbas užtruko ilgiau.', DABAR);
    expect(atsakyti(b, 't1', 'Laukėme dalies.', DABAR).atsiliepimas?.atsakymas?.tekstas).toBe('Laukėme dalies.');
    expect(() => atsakyti(b, 't2', 'x', DABAR)).toThrow();
  });
  it('pakeitus sąmatą, antros nuomonės prašymas rodo naują versiją', () => {
    let b = suSamata();
    b = prasytiAntrosNuomones(b, b.samatos[0]!.id, true, DABAR);
    b = pateiktiSamata(b, tiekejas(), samata(), DABAR);
    expect(b.antraNuomone!.samataId).toBe(b.samatos[1]!.id);
  });
  it('tiekėjas, parašęs pirmas, negali užtildyti kliento ir gali atsakyti į jo komentarą', () => {
    const paaiskinta = atsakyti(baigti(), 't1', 'Išankstinis paaiškinimas.', DABAR);
    const b = palikti(paaiskinta, 'Darbas užtruko.', DABAR);
    expect(b.atsiliepimas!.tekstas).toBe('Darbas užtruko.');
    // Ankstesnis tekstas nerodomas kaip atsakymas į komentarą, kurio tiekėjas dar nematė, bet lieka žurnale.
    expect(b.atsiliepimas!.atsakymas).toBeUndefined();
    expect(b.zurnalas.map((z) => z.tekstas).join(' ')).toContain('Išankstinis paaiškinimas.');
    const c = atsakyti(b, 't1', 'Laukėme dalies.', DABAR);
    expect(c.atsiliepimas!.atsakymas!.tekstas).toBe('Laukėme dalies.');
    expect(() => palikti(c, 'Dar kartą', DABAR)).toThrow(/jau paliktas/);
    expect(() => atsakyti(c, 't1', 'Dar kartą', DABAR)).toThrow(/Jau atsakyta/);
  });
  it('antrą nuomonę teikia tik kitas tiekėjas', () => {
    const b = suSamata();
    const s = prasytiAntrosNuomones(b, b.samatos[0]!.id, false, DABAR);
    expect(() => pateiktiNuomone(s, tiekejas(), 'Sutinku', DABAR)).toThrow(/kitas tiekėjas/);
    expect(pateiktiNuomone(s, tiekejas({ id: 't2' }), 'Verta patikrinti diskus.', DABAR).nuomones).toHaveLength(1);
    expect(() => pateiktiNuomone(b, tiekejas({ id: 't2' }), 'x', DABAR)).toThrow(/neprašoma/);
  });
});
