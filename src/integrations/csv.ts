import { galiojanti } from '../domain/byla';
import { vietineData } from '../domain/pagalbines';
import { eilutesSuma, skaicius } from '../domain/pinigai';
import type { Byla } from '../domain/tipai';

/** Kablelis kaip dešimtainis skirtukas, „;“ tarp stulpelių, BOM – kad Excel rodytų lietuviškas raides. */

function laukas(v: string): string {
  // Apsauga nuo formulių vykdymo skaičiuoklėje.
  const t = /^[=+\-@\t\r]/.test(v) && !/^-\d+(,\d+)?$/.test(v) ? `'${v}` : v;
  return /[;"\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

const skaiciusCsv = (x100: number) => skaicius(x100).replace(/\u00a0/g, '').replace('−', '-');

export const CSV_ANTRASTE = [
  'Bylos ID', 'Užbaigta', 'Valstybinis nr.', 'Klientas', 'Eilutė', 'Rūšis', 'Kiekis / val.', 'Kaina, EUR', 'Suma, EUR',
];

/** Užbaigtų darbų eilutės apskaitai. Tai nėra sąskaita faktūra. */
export function saskaituCsv(bylos: Byla[], tiekejasId: string): string {
  const eilutes: string[][] = [CSV_ANTRASTE];
  for (const b of bylos) {
    const u = b.uzbaigimas;
    const g = galiojanti(b);
    if (!u || !g || b.patvirtinimas!.tiekejasId !== tiekejasId) continue;
    const pradzia = [b.id, vietineData(new Date(u.laikas)), b.automobilis.valstybinisNr, b.klientas.vardas];
    for (const e of g.eilutes) {
      const [kiekis, kaina, rusis] = e.rusis === 'dalis'
        ? [e.kiekisX100, e.vienetoKainaCt, `dalis (${e.daliesTipas})`]
        : [e.valandosX100, e.ikainisCt, 'darbas'];
      eilutes.push([...pradzia, e.pavadinimas, rusis, skaiciusCsv(kiekis), skaiciusCsv(kaina), skaiciusCsv(eilutesSuma(e))]);
    }
    if (u.skirtumasCt !== 0) {
      eilutes.push([...pradzia, 'Skirtumas nuo patvirtintų eilučių', 'skirtumas', '', '', skaiciusCsv(u.skirtumasCt)]);
    }
  }
  return '\ufeff' + eilutes.map((r) => r.map(laukas).join(';')).join('\r\n') + '\r\n';
}
