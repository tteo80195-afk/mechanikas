import { DalykineKlaida, reikia } from '../src/domain/pagalbines';
import type { DaliesTipas, Eilute } from '../src/domain/tipai';

/** API gauna nepatikimą JSON: imami tik žinomi laukai ir tikrinami jų tipai. */

export type Objektas = Record<string, unknown>;

export function objektas(v: unknown): Objektas {
  reikia(v !== null && typeof v === 'object' && !Array.isArray(v), 'Laukiama JSON objekto.');
  return v as Objektas;
}

/** SQLite nukerta tekstą ties NUL ir pakeičia nepilnas simbolių poras, todėl tokių nepriimame. */
const NETINKAMI = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]|\p{Cs}/u;

export function tekstas(o: Objektas, k: string, max = 4000): string {
  const v = o[k] ?? '';
  reikia(typeof v === 'string' && v.length <= max, `Laukas „${k}“: laukiama teksto iki ${max} ženklų.`);
  reikia(!NETINKAMI.test(v), `Laukas „${k}“: tekste yra netinkamų simbolių.`);
  return v.trim();
}

export function sveikas(o: Objektas, k: string): number {
  const v = o[k];
  reikia(typeof v === 'number' && Number.isSafeInteger(v) && v >= 0, `Laukas „${k}“: laukiama neneigiamo sveiko skaičiaus.`);
  return v;
}

export function neprivalomas(o: Objektas, k: string): number | undefined {
  return o[k] === undefined || o[k] === null ? undefined : sveikas(o, k);
}

export function loginis(o: Objektas, k: string): boolean {
  const v = o[k];
  reikia(typeof v === 'boolean', `Laukas „${k}“: laukiama true arba false.`);
  return v;
}

export function sarasas(o: Objektas, k: string, max: number): unknown[] {
  const v = o[k] ?? [];
  reikia(Array.isArray(v) && v.length <= max, `Laukas „${k}“: laukiama sąrašo iki ${max} elementų.`);
  return v;
}

export function tekstai(o: Objektas, k: string, max = 8, ilgis = 100): string[] {
  return sarasas(o, k, max).map((v) => {
    reikia(typeof v === 'string' && v.length <= ilgis && !NETINKAMI.test(v), `Laukas „${k}“: netinkama reikšmė.`);
    return v;
  });
}

export function viena<T extends string>(o: Objektas, k: string, galimos: readonly T[]): T {
  const v = o[k];
  if (!galimos.includes(v as T)) throw new DalykineKlaida(`Laukas „${k}“: galimos reikšmės ${galimos.join(', ')}.`);
  return v as T;
}

export const DALIES_TIPAI: readonly DaliesTipas[] = ['originali', 'analogas', 'naudota'];

export function eilutes(o: Objektas): Eilute[] {
  return sarasas(o, 'eilutes', 100).map((v) => {
    const e = objektas(v);
    const bendra = { id: tekstas(e, 'id', 64), pavadinimas: tekstas(e, 'pavadinimas', 200) };
    reikia(bendra.id, 'Kiekviena eilutė turi turėti „id“.');
    return viena(e, 'rusis', ['dalis', 'darbas']) === 'dalis'
      ? {
          ...bendra, rusis: 'dalis', daliesTipas: viena(e, 'daliesTipas', DALIES_TIPAI),
          kiekisX100: sveikas(e, 'kiekisX100'), vienetoKainaCt: sveikas(e, 'vienetoKainaCt'),
        }
      : { ...bendra, rusis: 'darbas', valandosX100: sveikas(e, 'valandosX100'), ikainisCt: sveikas(e, 'ikainisCt') };
  });
}
