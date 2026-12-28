/**
 * Užklausų dažnio ribos pagal jungties IP, laikomos atmintyje (vienas procesas).
 * Už tarpininko visi turės tą patį IP – X-Forwarded-For sąmoningai nepasitikima.
 */
export type Riba = [kiek: number, langasMs: number];

export interface Ribos {
  /** Visos užklausos. */
  visos: Riba;
  /** Užklausos su netinkamu raktu (spėliojimas). */
  nepavyke: Riba;
  /** Bylų kūrimas be rakto. */
  bylos: Riba;
  /** Nuotraukų įkėlimas – skaičiuojama kiekvienam tiekėjui. */
  foto: Riba;
}

export const RIBOS: Ribos = { visos: [600, 60_000], nepavyke: [20, 60_000], bylos: [30, 3_600_000], foto: [60, 3_600_000] };

export class Skaitiklis {
  private langai = new Map<string, { iki: number; n: number }>();

  /** Kiek sekundžių laukti, jei riba pasiekta; 0 – galima. */
  lauktiSek(raktas: string, [kiek]: Riba, dabar: number): number {
    const l = this.langai.get(raktas);
    return l && l.iki > dabar && l.n >= kiek ? Math.ceil((l.iki - dabar) / 1000) : 0;
  }

  prideti(raktas: string, [, langas]: Riba, dabar: number): void {
    const l = this.langai.get(raktas);
    if (l && l.iki > dabar) {
      l.n++;
      return;
    }
    if (this.langai.size >= 10_000) {
      for (const [k, v] of this.langai) if (v.iki <= dabar) this.langai.delete(k);
    }
    this.langai.set(raktas, { iki: dabar + langas, n: 1 });
  }
}
