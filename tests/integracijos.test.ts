import { describe, expect, it } from 'vitest';
import { sukurtiByla, uzbaigti } from '../src/domain/byla';
import { saskaituCsv } from '../src/integrations/csv';
import { pridetiMenesius } from '../src/domain/pagalbines';
import { ics } from '../src/integrations/ics';
import { DABAR, patvirtinta, suIrodymais } from './pagalba';

const baigta = (galutineSumaCt = 8500) =>
  uzbaigti(suIrodymais(), 't1', { galutineSumaCt, garantija: { dalimsMen: 6, darbuiMen: 0, salygos: 'a; b, c' } }, DABAR);

describe('.ics', () => {
  it('vykdomam darbui – laikotarpis iki žadėtos datos imtinai', () => {
    const t = ics([patvirtinta()], DABAR);
    expect(t).toContain('DTSTART;VALUE=DATE:20260110');
    expect(t).toContain('DTEND;VALUE=DATE:20260116');
    expect(t.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });
  it('užbaigtam – tik suteiktos garantijos pabaiga, specialūs ženklai apsaugoti', () => {
    const t = ics([baigta()], DABAR);
    expect(t.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(t).toContain('DTSTART;VALUE=DATE:20260710');
    expect(t).toContain('a\\; b\\, c');
  });
  it('eilutės ne ilgesnės kaip 75 baitai', () => {
    const b = patvirtinta();
    b.aprasymas = 'ąčęėįšųūž '.repeat(30);
    const enc = new TextEncoder();
    for (const e of ics([b], DABAR).split('\r\n')) expect(enc.encode(e).length).toBeLessThanOrEqual(75);
  });
  it('mėnesių pridėjimas neperšoka mėnesio galo', () => {
    expect(pridetiMenesius('2026-01-31', 1)).toBe('2026-02-28');
    expect(pridetiMenesius('2026-12-15', 2)).toBe('2027-02-15');
  });
});

describe('CSV', () => {
  it('eksportuoja eilutes ir skirtumą', () => {
    const t = saskaituCsv([baigta(8000)], 't1');
    expect(t.startsWith('\ufeffBylos ID;')).toBe(true);
    expect(t).toContain('Keitimas;darbas;1,5;30;45');
    expect(t).toContain('skirtumas;;;-5');
  });
  it('apsaugo nuo formulių ir nerodo svetimų darbų', () => {
    const b = baigta();
    b.klientas.vardas = '=HYPERLINK("x")';
    expect(saskaituCsv([b], 't1')).toContain(`"'=HYPERLINK(""x"")"`);
    expect(saskaituCsv([b], 't2').trim().split('\r\n')).toHaveLength(1);
  });
});

describe('VIN', () => {
  it('tikrina tik formatą', () => {
    const n = (vin: string) => sukurtiByla({
      klientas: { vardas: 'T', telefonas: '' }, automobilis: { valstybinisNr: 'A1', marke: 'M', modelis: 'M', vin },
      miestas: 'Kaunas', specializacija: 'kita', aprasymas: 'x', nuotraukos: [],
    }, DABAR).automobilis.vin;
    expect(n('')).toBeUndefined();
    expect(n('abcdefgh123456789'.slice(0, 17))).toBe('ABCDEFGH123456789');
    expect(() => n('trumpas')).toThrow(/VIN/);
  });
});
