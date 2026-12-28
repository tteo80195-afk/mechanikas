import { describe, expect, it } from 'vitest';
import { eilutesSuma, eurai, skaicius, skaitytiX100, skirtumoTekstas, suma } from '../src/domain/pinigai';
import { dalis, darbas } from './pagalba';

describe('įvesties skaitymas', () => {
  it('priima kablelį, tašką ir tarpus', () => {
    expect(skaitytiX100('12,5')).toBe(1250);
    expect(skaitytiX100('1 200.05')).toBe(120005);
    expect(skaitytiX100(' 7 €')).toBe(700);
    expect(skaitytiX100('0')).toBe(0);
  });
  it('atmeta neaiškias reikšmes', () => {
    for (const t of ['', '-5', 'abc', '1,234', '1.200,50', '1e3']) expect(skaitytiX100(t)).toBeNull();
  });
});

describe('sumos', () => {
  it('dalis: kiekis × kaina; darbas: valandos × įkainis', () => {
    expect(eilutesSuma(dalis({ kiekisX100: 200, vienetoKainaCt: 1999 }))).toBe(3998);
    expect(eilutesSuma(darbas({ valandosX100: 150, ikainisCt: 3000 }))).toBe(4500);
  });
  it('kiekviena eilutė apvalinama atskirai', () => {
    const e = [darbas({ id: 'a', valandosX100: 33, ikainisCt: 50 }), darbas({ id: 'b', valandosX100: 33, ikainisCt: 50 })];
    expect(eilutesSuma(e[0]!)).toBe(17);
    expect(suma(e)).toBe(34);
  });
  it('nėra slankaus kablelio paklaidų', () => {
    const e = Array.from({ length: 10 }, (_, i) => dalis({ id: String(i), vienetoKainaCt: 10 }));
    expect(suma(e)).toBe(100);
    expect(suma([])).toBe(0);
  });
  it('formatuoja lietuviškai', () => {
    expect(eurai(123456)).toBe('1\u00a0234,56\u00a0€');
    expect(eurai(-5)).toBe('−0,05\u00a0€');
    expect(skirtumoTekstas(2500)).toBe('+25,00\u00a0€');
    expect(skaicius(150)).toBe('1,5');
    expect(skaicius(200)).toBe('2');
  });
});
