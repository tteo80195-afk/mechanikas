/** Visos pinigų sumos – centais (sveikas skaičius). Kiekiai ir valandos – šimtosiomis (1,5 → 150). */

export type Vaidmuo = 'autoservisas' | 'mobilus' | 'diagnostika' | 'pagalba' | 'dalys';

export const SPECIALIZACIJOS = [
  'variklis', 'vaziuokle', 'stabdziai', 'elektra', 'diagnostika', 'evakuacija', 'padangos', 'kebulas', 'kita',
] as const;
export type Specializacija = (typeof SPECIALIZACIJOS)[number];

export interface Patikrinimas {
  data: string;
  kasTikrino: string;
  saltinis: string;
  irasas: string;
}

export interface Tiekejas {
  id: string;
  pavadinimas: string;
  vaidmuo: Vaidmuo;
  miestas: string;
  spindulysKm: number;
  specializacijos: Specializacija[];
  demo: boolean;
  patikrinimas?: Patikrinimas;
}

export type DaliesTipas = 'originali' | 'analogas' | 'naudota';

export type Eilute =
  | { id: string; rusis: 'dalis'; pavadinimas: string; daliesTipas: DaliesTipas; kiekisX100: number; vienetoKainaCt: number }
  | { id: string; rusis: 'darbas'; pavadinimas: string; valandosX100: number; ikainisCt: number };

/** Garantija, kurią tiekėjas žada dar sąmatoje. Nenurodytas laukas – nieko nežadėta. */
export interface ZadamaGarantija {
  dalimsMen?: number;
  darbuiMen?: number;
}

export interface Samata {
  garantija?: ZadamaGarantija;
  id: string;
  tiekejasId: string;
  sukurta: string;
  diagnoze: string;
  eilutes: Eilute[];
  /** YYYY-MM-DD imtinai */
  galiojaIki: string;
  /** Žadama baigti iki, YYYY-MM-DD */
  pabaigosData: string;
  busena: 'aktyvi' | 'pakeista' | 'patvirtinta' | 'nepasirinkta';
}

export interface Patvirtinimas {
  garantija?: ZadamaGarantija;
  /** Tvirtindamas klientas paprašė grąžinti senas dalis. */
  noriSenuDaliu?: boolean;
  samataId: string;
  tiekejasId: string;
  laikas: string;
  sumaCt: number;
  eilutes: Eilute[];
  pabaigosData: string;
}

export interface Pakeitimas {
  id: string;
  sukurta: string;
  priezastis: string;
  nuotraukos: string[];
  ankstesnesEilutes: Eilute[];
  eilutes: Eilute[];
  ankstesneSumaCt: number;
  naujaSumaCt: number;
  ankstesnePabaigosData: string;
  pabaigosData: string;
  /** automatinis – grynas atpiginimas, patvirtinimo nereikia */
  busena: 'laukia' | 'patvirtinta' | 'atmesta' | 'automatinis';
  atsakyta?: string;
}

export type SenosDalys = 'grazintos' | 'negrazintos' | 'netaikoma';

export interface Irodymai {
  pries: string[];
  po: string[];
  rida?: number;
  senosDalys?: SenosDalys;
  /** eilutės id → dalies numeris */
  daliuNumeriai: Record<string, string>;
}

export interface Garantija {
  dalimsMen: number;
  darbuiMen: number;
  kmRiba?: number;
  salygos: string;
}

export interface Uzbaigimas {
  laikas: string;
  galutineSumaCt: number;
  patvirtintaSumaCt: number;
  skirtumasCt: number;
  laiku: boolean;
  garantija: Garantija;
  klientoNurodytaSumaCt?: number;
}

export interface Nuomone {
  id: string;
  tiekejasId: string;
  /** Dėl kurios sąmatos pateikta. */
  samataId?: string;
  laikas: string;
  tekstas: string;
}

export interface DaliesPasiulymas {
  id: string;
  tiekejasId: string;
  laikas: string;
  pavadinimas: string;
  daliesTipas: DaliesTipas;
  kainaCt: number;
  daliesNumeris: string;
}

export interface Atsiliepimas {
  tekstas: string;
  laikas: string;
  atsakymas?: { tekstas: string; laikas: string };
}

export type GarantinisSprendimas = 'priimta' | 'apziura' | 'atmesta';

export interface GarantineZinute {
  laikas: string;
  kas: 'klientas' | 'tiekejas';
  tekstas: string;
  /** Tik tiekėjo žinutėse. */
  sprendimas?: GarantinisSprendimas;
}

/** Kliento pranešimas apie gedimą po užbaigto darbo ir susirašinėjimas dėl jo. */
export interface GarantinisKreipinys {
  id: string;
  sukurta: string;
  aprasymas: string;
  rida?: number;
  nuotraukos: string[];
  zinutes: GarantineZinute[];
  uzdarytas?: string;
}

export interface ZurnaloIrasas {
  laikas: string;
  kas: 'klientas' | 'tiekejas' | 'sistema';
  tekstas: string;
  /** Vienintelis tiekėjas, kuris (be kliento) gali matyti įrašą. Nenurodyta – joks tiekėjas nemato. */
  matoTiekejas?: string;
}

export interface Automobilis {
  valstybinisNr: string;
  marke: string;
  modelis: string;
  metai?: number;
  vin?: string;
}

export interface Byla {
  id: string;
  /** Didėja kiekvieną kartą išsaugant – apsauga nuo perrašymo iš kito lango. */
  versija: number;
  sukurta: string;
  demo: boolean;
  /** Kada kliento prašymu ištrinti jo asmens duomenys (lieka tik sumos ir datos). */
  nuasmeninta?: string;
  klientas: { vardas: string; telefonas: string };
  automobilis: Automobilis;
  miestas: string;
  specializacija: Specializacija;
  aprasymas: string;
  nuotraukos: string[];
  busena: 'atvira' | 'vykdoma' | 'uzbaigta' | 'atsaukta';
  samatos: Samata[];
  patvirtinimas?: Patvirtinimas;
  pakeitimai: Pakeitimas[];
  irodymai: Irodymai;
  uzbaigimas?: Uzbaigimas;
  antraNuomone?: { samataId: string; laikas: string; rodytiSamata: boolean };
  nuomones: Nuomone[];
  daliuPasiulymai: DaliesPasiulymas[];
  atsiliepimas?: Atsiliepimas;
  garantiniai?: GarantinisKreipinys[];
  zurnalas: ZurnaloIrasas[];
}

export interface Nuotrauka {
  id: string;
  dataUrl: string;
  ikelta: string;
}
