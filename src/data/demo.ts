import { sukurtiByla } from '../domain/byla';
import type { Tiekejas } from '../domain/tipai';
import type { Saugykla } from './saugykla';

/** Visi tiekėjai išgalvoti. Jokių adresų, telefonų, kainų ar atsiliepimų. */
export const DEMO_TIEKEJAI: Tiekejas[] = [
  {
    id: 'demo-servisas', pavadinimas: 'DEMO Autoservisas „Pavyzdys“', vaidmuo: 'autoservisas', miestas: 'Kaunas',
    spindulysKm: 40, specializacijos: ['variklis', 'vaziuokle', 'stabdziai', 'kebulas', 'kita'], demo: true,
  },
  {
    id: 'demo-mobilus', pavadinimas: 'DEMO Mobilus mechanikas „Testas“', vaidmuo: 'mobilus', miestas: 'Kaunas',
    spindulysKm: 30, specializacijos: ['stabdziai', 'vaziuokle', 'elektra', 'padangos'], demo: true,
  },
  {
    id: 'demo-diagnostika', pavadinimas: 'DEMO Diagnostika „Bandymas“', vaidmuo: 'diagnostika', miestas: 'Vilnius',
    spindulysKm: 120, specializacijos: ['diagnostika', 'elektra', 'variklis', 'stabdziai'], demo: true,
  },
  {
    id: 'demo-pagalba', pavadinimas: 'DEMO Evakuatorius „Maketas“', vaidmuo: 'pagalba', miestas: 'Vilnius',
    spindulysKm: 150, specializacijos: ['evakuacija'], demo: true,
  },
  {
    id: 'demo-dalys', pavadinimas: 'DEMO Dalys „Šablonas“', vaidmuo: 'dalys', miestas: 'Kaunas',
    spindulysKm: 150, specializacijos: ['variklis', 'vaziuokle', 'stabdziai', 'elektra'], demo: true,
  },
];

export async function uzpildytiDemo(s: Saugykla, dabar: Date): Promise<void> {
  if ((await s.tiekejai()).length) return;
  for (const t of DEMO_TIEKEJAI) await s.issaugotiTiekeja(t);
  await s.issaugotiByla(sukurtiByla({
    klientas: { vardas: 'DEMO klientas', telefonas: '' },
    automobilis: { valstybinisNr: 'DEMO01', marke: 'DEMO', modelis: 'Automobilis' },
    miestas: 'Kaunas',
    specializacija: 'stabdziai',
    aprasymas: 'DEMO užklausa: stabdant girdėti cypimas iš priekio.',
    nuotraukos: [],
  }, dabar, true));
}
