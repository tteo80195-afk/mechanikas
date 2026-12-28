import { kopija } from './byla';
import { reikia, reikiaSviezio } from './pagalbines';
import type { Byla } from './tipai';

/*
 * Kliento duomenų trynimas. Saugojimo terminai ir teisės reikalavimai – docs/DUOMENYS.md (patikrinti).
 *
 * - Darbas nesutartas (atvira, atšaukta): byla ištrinama visa.
 * - Darbas užbaigtas: nuasmeninama. Sumos, datos ir eilutės lieka, nes iš jų skaičiuojami tiekėjo faktai –
 *   nei klientas, nei tiekėjas negali ištrinti jam nepatogaus skaičiaus.
 * - Darbas vykdomas: netrinama, kol neužbaigtas.
 */
export type TrynimoBudas = 'istrinti' | 'nuasmeninti';

export const ISTRINTA = '(ištrinta)';

export function trynimoBudas(b: Byla): TrynimoBudas {
  reikiaSviezio(b.busena !== 'vykdoma', 'Darbas dar vykdomas. Duomenis galėsite ištrinti, kai tiekėjas jį užbaigs.');
  reikia(!b.nuasmeninta, 'Šios bylos asmens duomenys jau ištrinti.');
  return b.busena === 'uzbaigta' ? 'nuasmeninti' : 'istrinti';
}

/** Pašalina viską, kas rašyta laisvu tekstu ar fotografuota: ten gali būti vardai, numeriai, veidai. */
export function nuasmeninti(byla: Byla, dabar: Date): Byla {
  reikia(trynimoBudas(byla) === 'nuasmeninti', 'Šią bylą galima tik ištrinti.');
  const b = kopija(byla);
  const { marke, modelis, metai } = b.automobilis;
  b.nuasmeninta = dabar.toISOString();
  b.klientas = { vardas: ISTRINTA, telefonas: '' };
  b.automobilis = { valstybinisNr: ISTRINTA, marke, modelis, ...(metai !== undefined && { metai }) };
  b.aprasymas = ISTRINTA;
  b.nuotraukos = [];
  b.irodymai.pries = [];
  b.irodymai.po = [];
  for (const s of b.samatos) s.diagnoze = ISTRINTA;
  for (const p of b.pakeitimai) {
    p.priezastis = ISTRINTA;
    p.nuotraukos = [];
  }
  b.nuomones = [];
  delete b.atsiliepimas;
  delete b.garantiniai;
  b.zurnalas = [{
    laikas: b.nuasmeninta, kas: 'sistema', tekstas: 'Kliento asmens duomenys ištrinti kliento prašymu.',
    matoTiekejas: b.patvirtinimas!.tiekejasId,
  }];
  return b;
}
