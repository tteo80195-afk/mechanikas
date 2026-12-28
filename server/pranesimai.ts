import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import { DalykineKlaida } from '../src/domain/pagalbines';
import type { SqliteSaugykla } from './sqlite';

export const IVYKIAI = [
  'byla.sukurta', 'byla.atsaukta', 'samata.patvirtinta', 'samata.nepasirinkta', 'pakeitimas.atsakytas',
  'antra_nuomone.prasoma', 'sumoketa.nurodyta', 'komentaras.paliktas', 'garantinis.pranesta',
] as const;
export type Ivykis = (typeof IVYKIAI)[number];

/** Vietinius adresus leidžiama nurodyti tik kuriant (leistiVietinius). DNS perrišimas čia netikrinamas. */
export function tikrintiWebhookUrl(url: string, leistiVietinius: boolean): string {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    throw new DalykineKlaida('Netinkamas adresas.');
  }
  const host = u.hostname.replace(/^\[|\]$/g, '').replace(/\.+$/, '');
  const vietinis = isIP(host) !== 0 || host === 'localhost' || !host.includes('.') || /\.(local|internal|localhost)$/.test(host);
  if (!leistiVietinius && (u.protocol !== 'https:' || vietinis)) {
    throw new DalykineKlaida('Webhook adresas turi būti viešas https:// adresas su domeno vardu.');
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new DalykineKlaida('Tik http(s) adresai.');
  return u.href;
}

export function parasas(paslaptis: string, laikas: string, kunas: string): string {
  return 'sha256=' + createHmac('sha256', paslaptis).update(`${laikas}.${kunas}`).digest('hex');
}

/** Siunčia tik įvykio pavadinimą ir bylos ID – jokių asmens duomenų. Pakartojimų nėra. */
export async function pranestiTiekejams(
  s: SqliteSaugykla, tiekejai: Iterable<string>, ivykis: Ivykis, bylaId: string, dabar = new Date(),
): Promise<void> {
  await Promise.all([...new Set(tiekejai)].map(async (id) => {
    const w = s.webhook(id, dabar);
    if (!w) return;
    const laikas = dabar.toISOString();
    const kunas = JSON.stringify({ ivykis, bylaId, laikas });
    try {
      await fetch(w.url, {
        method: 'POST', body: kunas, redirect: 'error', signal: AbortSignal.timeout(5000),
        headers: {
          'Content-Type': 'application/json', 'X-Mechanikas-Timestamp': laikas,
          'X-Mechanikas-Signature': parasas(w.paslaptis, laikas, kunas),
        },
      });
    } catch {
      console.warn(`Webhook nepristatytas: ${ivykis}, tiekėjas ${id}`);
    }
  }));
}
