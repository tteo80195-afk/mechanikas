import { irasytiIrodymus, patvirtintiSamata, pateiktiSamata, sukurtiByla } from '../src/domain/byla';
import { suma } from '../src/domain/pinigai';
import type { Byla, Eilute, Tiekejas } from '../src/domain/tipai';

export const DABAR = new Date(2026, 0, 10, 12, 0);

export function tiekejas(x: Partial<Tiekejas> = {}): Tiekejas {
  return {
    id: 't1', pavadinimas: 'DEMO Servisas', vaidmuo: 'autoservisas', miestas: 'Kaunas',
    spindulysKm: 30, specializacijos: ['stabdziai'], demo: true, ...x,
  };
}

export const dalis = (x: Partial<Extract<Eilute, { rusis: 'dalis' }>> = {}): Eilute => ({
  id: 'd', rusis: 'dalis', pavadinimas: 'Stabdžių kaladėlės', daliesTipas: 'analogas',
  kiekisX100: 100, vienetoKainaCt: 4000, ...x,
});

export const darbas = (x: Partial<Extract<Eilute, { rusis: 'darbas' }>> = {}): Eilute => ({
  id: 'w', rusis: 'darbas', pavadinimas: 'Keitimas', valandosX100: 150, ikainisCt: 3000, ...x,
});

export function naujaByla(): Byla {
  return sukurtiByla({
    klientas: { vardas: 'Testas', telefonas: '' },
    automobilis: { valstybinisNr: 'abc 123', marke: 'Marke', modelis: 'Modelis' },
    miestas: 'Kaunas', specializacija: 'stabdziai', aprasymas: 'Cypia stabdžiai', nuotraukos: [],
  }, DABAR);
}

export const samata = (eilutes: Eilute[] = [dalis(), darbas()]) => ({
  diagnoze: 'Susidėvėjo kaladėlės', eilutes, galiojaIki: '2026-01-20', pabaigosData: '2026-01-15',
});

export function suSamata(t = tiekejas()): Byla {
  return pateiktiSamata(naujaByla(), t, samata(), DABAR);
}

/** Patvirtinta byla: 40,00 + 1,5 × 30,00 = 85,00 € */
export function patvirtinta(): Byla {
  const b = suSamata();
  return patvirtintiSamata(b, b.samatos[0]!.id, suma(b.samatos[0]!.eilutes), DABAR);
}

export function suIrodymais(b = patvirtinta()): Byla {
  return irasytiIrodymus(b, 't1', {
    pries: ['f1'], po: ['f2'], rida: 150000, senosDalys: 'grazintos', daliuNumeriai: { d: 'AB-1' },
  }, DABAR);
}
