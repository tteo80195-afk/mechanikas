import type { Eilute } from './tipai';

/** „1 200,50“ → 120050. Grąžina null, jei tai ne neneigiamas skaičius su ne daugiau kaip 2 skaitmenimis po kablelio. */
export function skaitytiX100(tekstas: string): number | null {
  const svarus = tekstas.replace(/[\s\u00a0€]/g, '').replace(',', '.');
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(svarus)) return null;
  const [sveika, trupmena = ''] = svarus.split('.');
  return Number(sveika) * 100 + Number(trupmena.padEnd(2, '0'));
}

function suKableliu(x100: number): { sveika: string; trupmena: string; zenklas: string } {
  const abs = Math.abs(x100);
  return {
    zenklas: x100 < 0 ? '−' : '',
    sveika: String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+$)/g, '\u00a0'),
    trupmena: String(abs % 100).padStart(2, '0'),
  };
}

export function eurai(centai: number): string {
  const { zenklas, sveika, trupmena } = suKableliu(centai);
  return `${zenklas}${sveika},${trupmena}\u00a0€`;
}

export function skirtumoTekstas(centai: number): string {
  return (centai > 0 ? '+' : '') + eurai(centai);
}

/** 150 → „1,5“, 200 → „2“ */
export function skaicius(x100: number): string {
  const { zenklas, sveika, trupmena } = suKableliu(x100);
  const t = trupmena.replace(/0+$/, '');
  return zenklas + sveika + (t ? ',' + t : '');
}

/** Kiekviena eilutė apvalinama iki cento atskirai, tada sumuojama. */
export function eilutesSuma(e: Eilute): number {
  const [kiekisX100, kainaCt] =
    e.rusis === 'dalis' ? [e.kiekisX100, e.vienetoKainaCt] : [e.valandosX100, e.ikainisCt];
  return Math.round((kiekisX100 * kainaCt) / 100);
}

export function suma(eilutes: Eilute[]): number {
  return eilutes.reduce((s, e) => s + eilutesSuma(e), 0);
}
