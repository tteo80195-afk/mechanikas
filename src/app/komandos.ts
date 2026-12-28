import type { Paslauga } from './paslauga';

/** Kieno vardu skaitoma byla (serverio režime nuo to priklauso raktas). */
export type Kaip = 'klientas' | 'tiekejas';

export interface Komentaras {
  uzbaigta: string;
  specializacija: import('../domain/tipai').Specializacija;
  tekstas: string;
  atsakymas?: string;
}

/** Viskas, ko reikia sąsajai. Realizacijos: Paslauga (naršyklė) ir ServerioPaslauga (vietinis API). */
export type Komandos = Pick<
  Paslauga,
  | 'klientoBylos' | 'lentosBylos' | 'tiekejoBylos' | 'byla' | 'tiekejai' | 'tiekejas' | 'faktai' | 'komentarai'
  | 'nuotrauka' | 'nuotraukaPagalId' | 'sukurtiByla' | 'pateiktiSamata' | 'patvirtintiSamata' | 'siulytiPakeitima'
  | 'atsakytiIPakeitima' | 'irasytiIrodymus' | 'uzbaigti' | 'nurodytiSumoketaSuma' | 'atsaukti'
  | 'prasytiAntrosNuomones' | 'pateiktiNuomone' | 'pasiulytiDali' | 'palikti' | 'atsakyti' | 'registruotiTiekeja' | 'istrintiDuomenis'
  | 'pranestiGarantini' | 'atsakytiGarantini' | 'papildytiGarantini' | 'uzdarytiGarantini'
> & {
  /** Tik naršyklės režime: ištrina ką tik įkeltas, bet į jokią bylą nepatekusias nuotraukas. */
  trintiNepanaudotas?(ids: string[]): Promise<void>;
};
