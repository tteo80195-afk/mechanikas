import type { ManoByla } from '../domain/mano';
import { PasenesVaizdas } from '../domain/pagalbines';
import type { Byla, Nuotrauka, Tiekejas } from '../domain/tipai';

/**
 * Vienintelė vieta, per kurią programa pasiekia duomenis.
 * Realizacijos: IndexedDB (naršyklė), atmintis (testai), SQLite (server/).
 */
export interface Saugykla {
  bylos(): Promise<Byla[]>;
  byla(id: string): Promise<Byla | undefined>;
  /** Neprivaloma: tik tiekėjo užbaigtos bylos su komentaru (kad serveris neskaitytų visų). */
  komentuotosBylos?(tiekejasId: string): Promise<Byla[]>;
  /** Įrašo, jei saugoma versija sutampa su byla.versija (0 – nauja); priešingu atveju meta VersijosKonfliktas. */
  issaugotiByla(byla: Byla): Promise<Byla>;
  tiekejai(): Promise<Tiekejas[]>;
  issaugotiTiekeja(t: Tiekejas): Promise<void>;
  nuotrauka(id: string): Promise<Nuotrauka | undefined>;
  /** Nuotraukos – įrodymai: nekeičiamos ir trinamos tik kartu su kliento duomenimis. */
  pridetiNuotrauka(n: Nuotrauka): Promise<void>;
  /** Neprivaloma: tik niekur nepanaudotoms nuotraukoms (po nepavykusio įrašymo). */
  salintiNuotraukas?(ids: string[]): Promise<void>;
  /** Kliento prašymu ištrina visą bylą ir jos nuotraukas. Versija tikrinama kaip įrašant. */
  trintiByla(byla: Byla): Promise<void>;
  /** Pakeičia bylą nuasmeninta (ir jos žurnalą) bei ištrina nurodytas nuotraukas. */
  nuasmenintiByla(byla: Byla, trinamosNuotraukos: string[]): Promise<Byla>;
}

/** Vairuotojo savarankiškos bylos – tik naršyklėje, serverio saugykla jų neturi. */
export interface ManoSaugykla extends Pick<Saugykla, 'nuotrauka' | 'pridetiNuotrauka'> {
  manoBylos(): Promise<ManoByla[]>;
  manoByla(id: string): Promise<ManoByla | undefined>;
  /** Byla ir naujos jos nuotraukos įrašomos kartu: arba viskas, arba niekas (pvz., pilna saugykla). */
  issaugotiManoByla(b: ManoByla, naujos?: Nuotrauka[]): Promise<ManoByla>;
  /** Ištrina bylą ir jos nuotraukas. */
  trintiManoByla(b: ManoByla): Promise<void>;
}

export class VersijosKonfliktas extends PasenesVaizdas {
  constructor() {
    super('Byla ką tik buvo pakeista kitame lange. Peržiūrėkite ir bandykite dar kartą.');
  }
}
