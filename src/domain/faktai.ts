import type { Byla } from './tipai';

export interface Faktai {
  uzbaigta: number;
  nevirsijoPatvirtintos: number;
  nevirsijoPradines: number;
  laiku: number;
  klientasNurodeDaugiau: number;
}

/** Tik iš užbaigtų darbų. Jokių balų, žvaigždučių ar mokamų vietų. */
export function faktai(bylos: Byla[], tiekejasId: string): Faktai {
  const f: Faktai = { uzbaigta: 0, nevirsijoPatvirtintos: 0, nevirsijoPradines: 0, laiku: 0, klientasNurodeDaugiau: 0 };
  for (const b of bylos) {
    const u = b.uzbaigimas;
    if (b.busena !== 'uzbaigta' || !u || b.patvirtinimas?.tiekejasId !== tiekejasId) continue;
    f.uzbaigta++;
    if (u.galutineSumaCt <= u.patvirtintaSumaCt) f.nevirsijoPatvirtintos++;
    if (u.galutineSumaCt <= b.patvirtinimas.sumaCt) f.nevirsijoPradines++;
    if (u.laiku) f.laiku++;
    if ((u.klientoNurodytaSumaCt ?? 0) > u.patvirtintaSumaCt) f.klientasNurodeDaugiau++;
  }
  return f;
}
