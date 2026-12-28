import { PasenesVaizdas } from '../domain/pagalbines';
import type { Byla, Nuotrauka, Tiekejas } from '../domain/tipai';

/**
 * Vienintelė vieta, per kurią programa pasiekia duomenis.
 * Realizacijos: IndexedDB (naršyklė), atmintis (testai), SQLite (server/).
 */
export interface Saugykla {
  bylos(): Promise<Byla[]>;
  byla(id: string): Promise<Byla | undefined>;
  /** Įrašo, jei saugoma versija sutampa su byla.versija (0 – nauja); priešingu atveju meta VersijosKonfliktas. */
  issaugotiByla(byla: Byla): Promise<Byla>;
  tiekejai(): Promise<Tiekejas[]>;
  issaugotiTiekeja(t: Tiekejas): Promise<void>;
  nuotrauka(id: string): Promise<Nuotrauka | undefined>;
  /** Nuotraukos nekeičiamos ir netrinamos – tai įrodymai. */
  pridetiNuotrauka(n: Nuotrauka): Promise<void>;
}

export class VersijosKonfliktas extends PasenesVaizdas {
  constructor() {
    super('Byla ką tik buvo pakeista kitame lange. Atnaujinkite puslapį ir bandykite dar kartą.');
  }
}
