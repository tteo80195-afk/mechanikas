export class DalykineKlaida extends Error {}

export function reikia(salyga: unknown, pranesimas: string): asserts salyga {
  if (!salyga) throw new DalykineKlaida(pranesimas);
}

/** Vartotojas mato pasenusius duomenis – sąsaja turi perpiešti vaizdą. */
export class PasenesVaizdas extends DalykineKlaida {}

export function reikiaSviezio(salyga: unknown, pranesimas: string): asserts salyga {
  if (!salyga) throw new PasenesVaizdas(pranesimas);
}

/** getRandomValues (o ne randomUUID) veikia ir atidarius telefone per http. */
export function naujasId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
}

const VILNIUS = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Vilnius', year: 'numeric', month: '2-digit', day: '2-digit',
});

/** Kalendorinė diena Lietuvoje (YYYY-MM-DD), kad ir kur veiktų serveris. */
export function vietineData(d: Date): string {
  return VILNIUS.format(d);
}

export function arData(t: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return false;
  const d = new Date(t + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t;
}

export function pridetiMenesius(data: string, n: number): string {
  const [m, men, d] = data.split('-').map(Number) as [number, number, number];
  const paskutine = new Date(Date.UTC(m, men - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(m, men - 1 + n, Math.min(d, paskutine))).toISOString().slice(0, 10);
}

/**
 * Paprastas filtras: platforma neleidžia tekstuose vadinti kito sukčiumi.
 * Tai nėra patikimas moderavimas – tik pirmas barjeras.
 */
export function patikrintiToną(tekstas: string): void {
  reikia(
    // „sukčiau vairą“ – veiksmažodžio „sukti“ forma, ne kaltinimas.
    !/suk[čc](?!iau(?![a-ząčęėįšųūž]))|apga[uv]|vagys|vagis|vagi[šs]|afer[ai]st/i.test(tekstas),
    'Aprašykite faktus (kas sutarta, kas padaryta, kokia suma) be kaltinančių žodžių.',
  );
}
