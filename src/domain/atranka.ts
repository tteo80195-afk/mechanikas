import type { Byla, Tiekejas, Vaidmuo } from './tipai';

/** Apytikslės miestų centrų koordinatės (platuma, ilguma). */
export const MIESTAI: Record<string, [number, number]> = {
  Vilnius: [54.687, 25.28],
  Kaunas: [54.898, 23.904],
  'Klaipėda': [55.71, 21.131],
  'Šiauliai': [55.933, 23.317],
  'Panevėžys': [55.735, 24.357],
  Alytus: [54.396, 24.045],
  'Marijampolė': [54.56, 23.35],
  'Mažeikiai': [56.317, 22.333],
  Utena: [55.498, 25.599],
  'Telšiai': [55.981, 22.249],
  'Tauragė': [55.252, 22.29],
  Jonava: [55.073, 24.28],
  'Ukmergė': [55.247, 24.761],
  Visaginas: [55.597, 26.431],
  Palanga: [55.917, 21.069],
  Trakai: [54.637, 24.934],
};

/** Atstumas tiesia linija tarp miestų centrų. */
export function atstumasKm(a: string, b: string): number {
  const p = MIESTAI[a];
  const q = MIESTAI[b];
  if (!p || !q) return a === b ? 0 : Infinity;
  const rad = (x: number) => (x * Math.PI) / 180;
  const h =
    Math.sin(rad(q[0] - p[0]) / 2) ** 2 +
    Math.cos(rad(p[0])) * Math.cos(rad(q[0])) * Math.sin(rad(q[1] - p[1]) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export function galiTeiktiSamata(vaidmuo: Vaidmuo): boolean {
  return vaidmuo !== 'dalys';
}

/** Darbų lenta: tik atviros užklausos pagal tiekėjo specializaciją ir atstumą. */
export function matoLentoje(byla: Byla, t: Tiekejas): boolean {
  return (
    byla.busena === 'atvira' &&
    t.specializacijos.includes(byla.specializacija) &&
    atstumasKm(byla.miestas, t.miestas) <= t.spindulysKm
  );
}

export function arPatikrinta(t: Tiekejas): boolean {
  const p = t.patikrinimas;
  return Boolean(p && p.data && p.kasTikrino.trim() && p.saltinis.trim() && p.irasas.trim());
}
