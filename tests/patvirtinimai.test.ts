import { describe, expect, it } from 'vitest';
import {
  atsakytiIPakeitima, atsaukti, galiojanti, patvirtintiSamata, pateiktiSamata, siulytiPakeitima, trumpesneUzZadeta, uzbaigti,
  vertintiPakeitima,
} from '../src/domain/byla';
import { suma } from '../src/domain/pinigai';
import type { Byla, Eilute } from '../src/domain/tipai';
import { DABAR, dalis, darbas, patvirtinta, samata, suIrodymais, suSamata, tiekejas } from './pagalba';

const GARANTIJA = { dalimsMen: 6, darbuiMen: 3, salygos: '' };

const keisti = (b: Byla, eilutes: Eilute[], x: { nuotraukos?: string[]; pabaigosData?: string; priezastis?: string } = {}) =>
  siulytiPakeitima(b, 't1', {
    priezastis: x.priezastis ?? 'Rastas įskilęs diskas',
    eilutes,
    pabaigosData: x.pabaigosData ?? '2026-01-15',
    nuotraukos: x.nuotraukos ?? ['foto'],
  }, DABAR);

describe('sąmatos patvirtinimas', () => {
  it('patvirtina matytą sumą ir pradeda darbus', () => {
    const b = patvirtinta();
    expect(b.busena).toBe('vykdoma');
    expect(b.patvirtinimas?.sumaCt).toBe(8500);
    expect(b.samatos[0]!.busena).toBe('patvirtinta');
  });

  it('neleidžia patvirtinti, jei ekrane matyta kita suma', () => {
    const b = suSamata();
    expect(() => patvirtintiSamata(b, b.samatos[0]!.id, 8000, DABAR)).toThrow(/Suma pasikeitė/);
  });

  it('pakeistos sąmatos senos versijos patvirtinti negalima', () => {
    const b1 = suSamata();
    const b2 = pateiktiSamata(b1, tiekejas(), samata([dalis({ vienetoKainaCt: 9000 })]), DABAR);
    expect(() => patvirtintiSamata(b2, b1.samatos[0]!.id, 8500, DABAR)).toThrow(/pakeitė/);
  });

  it('negalioja pasibaigus terminui, bet galioja paskutinę dieną', () => {
    const b = suSamata();
    const id = b.samatos[0]!.id;
    // Paskutinė diena pagal Lietuvos laiką (žiemą UTC+2); pabaigos data čia vėlesnė už galiojimą.
    b.samatos[0]!.pabaigosData = '2026-01-25';
    expect(() => patvirtintiSamata(b, id, 8500, new Date(Date.UTC(2026, 0, 20, 22, 1)))).toThrow(/galiojimas/);
    expect(patvirtintiSamata(b, id, 8500, new Date(Date.UTC(2026, 0, 20, 21, 59))).busena).toBe('vykdoma');
  });

  it('antrą kartą patvirtinti ar atšaukti negalima', () => {
    const b = patvirtinta();
    expect(() => patvirtintiSamata(b, b.samatos[0]!.id, 8500, DABAR)).toThrow();
    expect(() => atsaukti(b, DABAR)).toThrow();
  });

  it('funkcijos nekeičia perduotos bylos', () => {
    const b = suSamata();
    const kopija = structuredClone(b);
    patvirtintiSamata(b, b.samatos[0]!.id, 8500, DABAR);
    expect(b).toEqual(kopija);
  });
});

describe('kada reikia naujo patvirtinimo', () => {
  const senos = [dalis(), darbas()];
  const vertinti = (naujos: Eilute[], data = '2026-01-15') => vertintiPakeitima(senos, naujos, '2026-01-15', data);

  it.each([
    ['nauja eilutė', [...senos, dalis({ id: 'x' })]],
    ['brangesnė dalis', [dalis({ vienetoKainaCt: 4001 }), darbas()]],
    ['didesnis kiekis', [dalis({ kiekisX100: 200 }), darbas()]],
    ['daugiau valandų', [dalis(), darbas({ valandosX100: 175 })]],
    ['didesnis įkainis', [dalis(), darbas({ ikainisCt: 3100 })]],
    ['naudota vietoj analogo, net pigiau', [dalis({ daliesTipas: 'naudota', vienetoKainaCt: 100 }), darbas()]],
    ['pakeistas pavadinimas', [dalis({ pavadinimas: 'Kita' }), darbas()]],
    ['eilutė pakeista kita už tą pačią sumą', [dalis({ id: 'kita' }), darbas()]],
  ])('%s – reikia patvirtinimo ir nuotraukos', (_, naujos) => {
    const v = vertinti(naujos);
    expect(v.priezastys.length).toBeGreaterThan(0);
    expect(v.reikiaNuotraukos).toBe(true);
  });

  it('vėlesnė data – reikia patvirtinimo, nuotraukos nereikia', () => {
    const v = vertinti(senos, '2026-01-16');
    expect(v.priezastys).toHaveLength(1);
    expect(v.reikiaNuotraukos).toBe(false);
  });

  it.each([
    ['išbraukta dalis', [darbas()]],
    ['išbrauktas darbas', [dalis()]],
    ['mažesnis kiekis', [dalis({ kiekisX100: 50 }), darbas()]],
    ['mažiau valandų', [dalis(), darbas({ valandosX100: 100 })]],
    ['mažiau valandų ir pigesnis įkainis', [dalis(), darbas({ valandosX100: 100, ikainisCt: 2000 })]],
  ])('%s – reikia patvirtinimo, nuotraukos nereikia', (_, naujos) => {
    const v = vertinti(naujos);
    expect(v.priezastys.length).toBeGreaterThan(0);
    expect(v.reikiaNuotraukos).toBe(false);
  });

  it('tik pigesnė kaina ar įkainis – patvirtinimo nereikia', () => {
    const naujos = [dalis({ vienetoKainaCt: 3000 }), darbas({ ikainisCt: 2500 })];
    expect(vertinti(naujos, '2026-01-14').priezastys).toEqual([]);
  });
});

describe('pakeitimai', () => {
  const brangiau = [dalis(), darbas(), dalis({ id: 'x', pavadinimas: 'Diskas', vienetoKainaCt: 2500 })];

  it('brangimas be nuotraukos ar paaiškinimo atmetamas', () => {
    expect(() => keisti(patvirtinta(), brangiau, { nuotraukos: [] })).toThrow(/nuotrauka/);
    expect(() => keisti(patvirtinta(), brangiau, { priezastis: ' ' })).toThrow(/Paaiškinkite/);
  });

  it('kol klientas nepatvirtino, galioja sena suma', () => {
    const b = keisti(patvirtinta(), brangiau);
    expect(b.pakeitimai[0]!.busena).toBe('laukia');
    expect(galiojanti(b)!.sumaCt).toBe(8500);
  });

  it('patvirtinus galioja nauja suma, pradinė išlieka', () => {
    let b = keisti(patvirtinta(), brangiau);
    b = atsakytiIPakeitima(b, b.pakeitimai[0]!.id, true, 11000, DABAR);
    expect(galiojanti(b)!.sumaCt).toBe(11000);
    expect(b.patvirtinimas!.sumaCt).toBe(8500);
  });

  it('atmetus lieka sena suma', () => {
    let b = keisti(patvirtinta(), brangiau);
    b = atsakytiIPakeitima(b, b.pakeitimai[0]!.id, false, 11000, DABAR);
    expect(galiojanti(b)!.sumaCt).toBe(8500);
    expect(() => atsakytiIPakeitima(b, b.pakeitimai[0]!.id, true, 11000, DABAR)).toThrow();
  });

  it('neleidžia dviejų laukiančių pakeitimų ir užbaigimo, kol laukiama', () => {
    const b = keisti(suIrodymais(), brangiau);
    expect(() => keisti(b, brangiau)).toThrow(/neatsakė/);
    expect(() => uzbaigti(b, 't1', { galutineSumaCt: 8500, garantija: GARANTIJA }, DABAR)).toThrow(/neatsakytas/);
  });

  it('išbraukti darbo be kliento sutikimo negalima', () => {
    let b = keisti(patvirtinta(), [dalis()], { nuotraukos: [] });
    expect(b.pakeitimai[0]!.busena).toBe('laukia');
    expect(galiojanti(b)!.eilutes).toHaveLength(2);
    expect(galiojanti(b)!.sumaCt).toBe(8500);
    b = atsakytiIPakeitima(b, b.pakeitimai[0]!.id, true, 4000, DABAR);
    expect(galiojanti(b)!.eilutes).toHaveLength(1);
  });

  it('atpiginimas pritaikomas iš karto', () => {
    const b = keisti(patvirtinta(), [dalis({ vienetoKainaCt: 3000 }), darbas()], { nuotraukos: [], priezastis: '' });
    expect(b.pakeitimai[0]!.busena).toBe('automatinis');
    expect(galiojanti(b)!.sumaCt).toBe(7500);
  });

  it('kitas tiekėjas keisti negali; nepakeitus nieko – klaida', () => {
    expect(() => siulytiPakeitima(patvirtinta(), 't2', {
      priezastis: 'x', eilutes: brangiau, pabaigosData: '2026-01-15', nuotraukos: ['f'],
    }, DABAR)).toThrow(/kitas tiekėjas/);
    expect(() => keisti(patvirtinta(), [dalis(), darbas()])).toThrow(/Niekas nepasikeitė/);
  });
});

describe('senos dalys ir sąmatoje žadėta garantija', () => {
  it('prašymas ir pažadas įsimenami patvirtinant; trumpesnė garantija matoma', () => {
    const su = suSamata();
    const s = su.samatos[0]!;
    s.garantija = { dalimsMen: 12 };
    const b = patvirtintiSamata(su, s.id, suma(s.eilutes), DABAR, true);
    expect(b.patvirtinimas).toMatchObject({ noriSenuDaliu: true, garantija: { dalimsMen: 12 } });
    expect(b.zurnalas.at(-1)!.tekstas).toMatch(/senas dalis/);
    const su6 = { ...b, uzbaigimas: { garantija: { dalimsMen: 6, darbuiMen: 0, salygos: '' } } } as unknown as Byla;
    expect(trumpesneUzZadeta(su6)).toEqual(['dalims: žadėta 12 mėn., suteikta 6 mėn.']);
  });
  it('be prašymo niekas nepridedama', () => {
    expect(patvirtinta().patvirtinimas!.noriSenuDaliu).toBeUndefined();
  });
});
