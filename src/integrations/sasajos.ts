/**
 * Sąsajos būsimoms integracijoms. Realizacijų, kurioms reikia paskyrų ar raktų, čia nėra –
 * žr. docs/KO_REIKIA.md.
 */

export interface Pranesimas {
  kanalas: 'sms' | 'email';
  gavejas: string;
  tema: string;
  tekstas: string;
}

export interface PranesimuSiuntejas {
  siusti(p: Pranesimas): Promise<void>;
}

export interface VinDekoderis {
  dekoduoti(vin: string): Promise<{ marke: string; modelis: string; metai?: number } | null>;
}

export interface DaliuKatalogas {
  ieskoti(uzklausa: { vin?: string; tekstas: string }): Promise<{ pavadinimas: string; daliesNumeris: string; tiekejas: string }[]>;
}

/**
 * Mokėjimai tik per licencijuotą teikėją: pinigai keliauja tiekėjui, platforma jų nelaiko.
 * Patikrinti: kokios licencijos reikia teikėjui ir ar platformai netaikomi mokėjimo paslaugų reikalavimai.
 */
export interface MokejimuTeikejas {
  sukurtiMokejima(m: { bylaId: string; sumaCt: number; gavejoTiekejasId: string }): Promise<{ nuoroda: string }>;
}
