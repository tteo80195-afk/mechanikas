import { galiojanti } from '../domain/byla';
import { vietineData } from '../domain/pagalbines';
import type { Byla } from '../domain/tipai';

/** iCalendar (RFC 5545): darbų laikotarpis ir garantijų pabaigos. */

const tekstas = (t: string) => t.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1').replace(/\r/g, '');

/** Eilutės ne ilgesnės kaip 75 baitai, neperskeliant UTF-8 simbolio. */
function lankstyti(eilute: string): string {
  const enc = new TextEncoder();
  let rez = '';
  let ilgis = 0;
  for (const c of eilute) {
    const n = enc.encode(c).length;
    if (ilgis + n > 75) {
      rez += '\r\n ';
      ilgis = 1;
    }
    rez += c;
    ilgis += n;
  }
  return rez;
}

const diena = (d: string) => d.replace(/-/g, '');

function pridetiDienas(data: string, n: number): string {
  const d = new Date(data + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function pridetiMenesius(data: string, n: number): string {
  const [m, men, d] = data.split('-').map(Number) as [number, number, number];
  const paskutine = new Date(Date.UTC(m, men - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(m, men - 1 + n, Math.min(d, paskutine))).toISOString().slice(0, 10);
}

interface Ivykis {
  uid: string;
  nuo: string;
  iki: string;
  pavadinimas: string;
  aprasymas: string;
}

export function bylosIvykiai(b: Byla): Ivykis[] {
  const auto = `${b.automobilis.marke} ${b.automobilis.modelis} (${b.automobilis.valstybinisNr})`;
  const rez: Ivykis[] = [];
  const g = galiojanti(b);
  if (b.busena === 'vykdoma' && g) {
    const nuo = vietineData(new Date(b.patvirtinimas!.laikas));
    rez.push({
      uid: `${b.id}-darbai`, nuo: nuo < g.pabaigosData ? nuo : g.pabaigosData, iki: g.pabaigosData,
      pavadinimas: `Remontas: ${auto}`, aprasymas: b.aprasymas,
    });
  }
  const u = b.uzbaigimas;
  if (u) {
    const nuo = vietineData(new Date(u.laikas));
    for (const [kas, men] of [['dalims', u.garantija.dalimsMen], ['darbui', u.garantija.darbuiMen]] as const) {
      if (!men || men > 120) continue; // anksčiau įrašytos nesąmoningos reikšmės praleidžiamos
      const d = pridetiMenesius(nuo, men);
      rez.push({
        uid: `${b.id}-garantija-${kas}`, nuo: d, iki: d,
        pavadinimas: `Baigiasi garantija ${kas}: ${auto}`, aprasymas: u.garantija.salygos,
      });
    }
  }
  return rez;
}

export function ics(bylos: Byla[], dabar: Date): string {
  const laikas = dabar.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const eilutes = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mechanikas//LT', 'CALSCALE:GREGORIAN'];
  for (const e of bylos.flatMap(bylosIvykiai)) {
    eilutes.push(
      'BEGIN:VEVENT', `UID:${e.uid}@mechanikas`, `DTSTAMP:${laikas}`,
      `DTSTART;VALUE=DATE:${diena(e.nuo)}`, `DTEND;VALUE=DATE:${diena(pridetiDienas(e.iki, 1))}`,
      `SUMMARY:${tekstas(e.pavadinimas)}`, `DESCRIPTION:${tekstas(e.aprasymas)}`, 'END:VEVENT',
    );
  }
  eilutes.push('END:VCALENDAR');
  return eilutes.map(lankstyti).join('\r\n') + '\r\n';
}
