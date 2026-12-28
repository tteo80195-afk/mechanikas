import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { MARSRUTAI, sukurtiServeri } from '../server/api';
import { parasas, tikrintiWebhookUrl } from '../server/pranesimai';
import { SqliteSaugykla } from '../server/sqlite';
import { uzpildytiDemo } from '../src/data/demo';
import { FOTO } from './nuotraukos';
import { DABAR, dalis, darbas } from './pagalba';

const saugykla = new SqliteSaugykla();
let api: Server, gavejas: Server, baze: string, gavejoUrl: string;
const gauta: { antrastes: Record<string, any>; kunas: string }[] = [];
let servisas: string, kitas: string;

const klausyti = (s: Server) => new Promise<string>((ok) =>
  s.listen(0, '127.0.0.1', () => ok(`http://127.0.0.1:${(s.address() as AddressInfo).port}`)));

beforeAll(async () => {
  await uzpildytiDemo(saugykla, DABAR);
  servisas = saugykla.tiekejoRaktas('demo-servisas');
  kitas = saugykla.tiekejoRaktas('demo-mobilus');
  // Laikrodis stovi vietoje, todėl ribos čia atlaisvintos (jas tikrina saugumas.test.ts).
  api = sukurtiServeri({ saugykla, laikrodis: () => DABAR, leistiVietiniusWebhook: true, ribos: { nepavyke: [1000, 1], bylos: [1000, 1] } });
  gavejas = createServer((req, res) => {
    let kunas = '';
    req.on('data', (d) => (kunas += d));
    req.on('end', () => {
      gauta.push({ antrastes: req.headers, kunas });
      res.end();
    });
  });
  baze = await klausyti(api);
  gavejoUrl = await klausyti(gavejas);
});
afterAll(() => {
  api.close();
  gavejas.close();
});

async function kviesti(metodas: string, kelias: string, raktas?: string, kunas?: unknown) {
  const r = await fetch(baze + kelias, {
    method: metodas,
    headers: {
      ...(raktas && { Authorization: `Bearer ${raktas}` }),
      ...(kunas !== undefined && { 'Content-Type': 'application/json' }),
    },
    body: kunas === undefined ? undefined : typeof kunas === 'string' ? kunas : JSON.stringify(kunas),
  });
  const tipas = r.headers.get('content-type')!;
  return { kodas: r.status, d: (tipas.startsWith('application/json') ? await r.json() : await r.text()) as any };
}

const naujaUzklausa = {
  klientas: { vardas: 'Slaptas Vardas', telefonas: '+37000000000' },
  automobilis: { valstybinisNr: 'API 001', marke: 'M', modelis: 'N' },
  miestas: 'Kaunas', specializacija: 'stabdziai', aprasymas: 'Cypia', nuotraukos: [FOTO],
};
const samataApi = { diagnoze: 'Kaladėlės', eilutes: [dalis(), darbas()], galiojaIki: '2026-01-20', pabaigosData: '2026-01-15' };

describe('API', () => {
  it('visas srautas su teisėmis ir webhook', async () => {
    expect((await kviesti('PUT', '/api/webhook', servisas, { url: gavejoUrl })).kodas).toBe(200);
    const paslaptis = saugykla.webhook('demo-servisas')!.paslaptis;

    const s = await kviesti('POST', '/api/bylos', undefined, naujaUzklausa);
    expect(s.kodas).toBe(200);
    const id = s.d.byla.id;
    const klientas = s.d.klientoRaktas;
    const kelias = `/api/bylos/${id}`;

    // Darbų lenta – be kliento duomenų
    const lenta = await kviesti('GET', '/api/lenta', servisas);
    expect(JSON.stringify(lenta.d)).not.toMatch(/Slaptas|API001|\+370/);
    expect(lenta.d.map((b: any) => b.id)).toContain(id);

    const po = await kviesti('POST', `${kelias}/samata`, servisas, samataApi);
    expect(po.kodas).toBe(200);
    expect(JSON.stringify(po.d)).not.toMatch(/Slaptas|API001/);
    const samataId = po.d.samatos[0].id;
    // Kitas tiekėjas svetimos sąmatos nemato
    expect((await kviesti('GET', kelias, kitas)).d.samatos).toEqual([]);

    // Tiekėjas negali patvirtinti už klientą, klientas – keisti už tiekėją
    expect((await kviesti('POST', `${kelias}/patvirtinimas`, servisas, { samataId, sumaCt: 8500 })).kodas).toBe(403);
    expect((await kviesti('POST', `${kelias}/samata`, klientas, samataApi)).kodas).toBe(403);
    expect((await kviesti('POST', `${kelias}/patvirtinimas`, klientas, { samataId, sumaCt: 1 })).kodas).toBe(409);
    expect((await kviesti('POST', `${kelias}/patvirtinimas`, klientas, { samataId, sumaCt: 8500 })).kodas).toBe(200);

    expect((await kviesti('GET', kelias, kitas)).kodas).toBe(404);
    expect((await kviesti('GET', kelias, servisas)).d.klientas.vardas).toBe('Slaptas Vardas');

    const foto = (await kviesti('POST', '/api/nuotraukos', servisas, { dataUrl: FOTO })).d.id;
    const brangiau = { priezastis: 'Diskai', eilutes: [dalis(), darbas(), dalis({ id: 'x' })], pabaigosData: '2026-01-15' };
    expect((await kviesti('POST', `${kelias}/pakeitimai`, servisas, brangiau)).kodas).toBe(422);
    const pk = await kviesti('POST', `${kelias}/pakeitimai`, servisas, { ...brangiau, nuotraukos: [foto] });
    expect(pk.kodas).toBe(200);
    expect((await kviesti('POST', `${kelias}/pakeitimai/${pk.d.pakeitimai[0].id}`, klientas, { patvirtinti: true, sumaCt: 12500 })).kodas).toBe(200);
    expect((await kviesti('GET', `${kelias}/nuotraukos/${foto}`, klientas)).d.dataUrl).toBe(FOTO);

    const naujaFoto = async () => (await kviesti('POST', '/api/nuotraukos', servisas, { dataUrl: FOTO })).d.id;
    expect((await kviesti('POST', `${kelias}/irodymai`, servisas, {
      pries: [await naujaFoto()], po: [await naujaFoto()], rida: 5, senosDalys: 'grazintos', daliuNumeriai: { d: '1', x: '2' },
    })).kodas).toBe(200);
    expect((await kviesti('POST', `${kelias}/uzbaigimas`, servisas, {
      galutineSumaCt: 12500, garantija: { dalimsMen: 6, darbuiMen: 3, salygos: '' },
    })).kodas).toBe(200);
    expect((await kviesti('POST', `${kelias}/komentaras`, klientas, { tekstas: 'Gerai' })).kodas).toBe(200);
    expect((await kviesti('GET', '/api/tiekejai/demo-servisas')).d.faktai.nevirsijoPatvirtintos).toBe(1);
    expect((await kviesti('GET', '/api/saskaitos.csv', servisas)).d).toContain('API001');
    expect((await kviesti('GET', '/api/kalendorius.ics', klientas)).d).toContain('BEGIN:VCALENDAR');
    expect(saugykla.neissiusti().map((p) => p.tema)).toEqual(['gauta sąmata', 'reikia jūsų patvirtinimo', 'darbai užbaigti']);

    await expect.poll(() => gauta.length).toBeGreaterThanOrEqual(4);
    for (const g of gauta) {
      expect(g.antrastes['x-mechanikas-signature']).toBe(parasas(paslaptis, g.antrastes['x-mechanikas-timestamp'], g.kunas));
      expect(Object.keys(JSON.parse(g.kunas))).toEqual(['ivykis', 'bylaId', 'laikas']);
    }
  });

  it('laimėjęs tiekėjas nemato konkurentų sąmatų, sumų ir dalių pasiūlymų', async () => {
    const dalys = saugykla.tiekejoRaktas('demo-dalys');
    const { d: nauja } = await kviesti('POST', '/api/bylos', undefined, naujaUzklausa);
    const klientas = nauja.klientoRaktas;
    const kelias = `/api/bylos/${nauja.byla.id}`;
    const po = await kviesti('POST', `${kelias}/samata`, servisas, samataApi);
    const samataId = po.d.samatos[0].id;
    await kviesti('POST', `${kelias}/samata`, kitas, {
      ...samataApi, diagnoze: 'SVETIMA-DIAGNOZE', eilutes: [darbas({ valandosX100: 100, ikainisCt: 77700 })],
    });
    await kviesti('POST', `${kelias}/antra-nuomone`, klientas, { samataId, rodytiSamata: true });
    await kviesti('POST', `${kelias}/nuomone`, kitas, { tekstas: 'SVETIMA-NUOMONE' });
    await kviesti('POST', `${kelias}/dalys`, dalys, {
      pavadinimas: 'SVETIMA-DALIS', daliesTipas: 'naudota', kainaCt: 66600, daliesNumeris: '',
    });
    expect((await kviesti('POST', `${kelias}/patvirtinimas`, klientas, { samataId, sumaCt: 8500 })).kodas).toBe(200);

    const svetima = /Mobilus|777,00|77700|SVETIMA|Šablonas|demo-mobilus|demo-dalys|66600|antros nuomonės/;
    const atsakymai = [
      await kviesti('GET', kelias, servisas),
      await kviesti('GET', '/api/darbai', servisas),
      // Komandų atsakymai grąžina tą patį vaizdą.
      await kviesti('POST', `${kelias}/irodymai`, servisas, { rida: 1 }),
    ];
    for (const a of atsakymai) {
      expect(a.kodas).toBe(200);
      expect(JSON.stringify(a.d)).not.toMatch(svetima);
    }
    // Savo įrašai lieka.
    const zurnalas = atsakymai[0]!.d.zurnalas.map((z: any) => z.tekstas).join(' | ');
    expect(zurnalas).toMatch(/pateikta sąmata 85,00/);
    expect(zurnalas).toMatch(/Patvirtinta sąmata 85,00/);
    // Klientas mato viską.
    expect(JSON.stringify((await kviesti('GET', kelias, klientas)).d)).toMatch(/SVETIMA-DALIS/);
  });

  it('atmeta blogas užklausas', async () => {
    expect((await kviesti('GET', '/api/lenta')).kodas).toBe(401);
    expect((await kviesti('GET', '/api/lenta', 'blogas')).kodas).toBe(401);
    expect((await kviesti('POST', '/api/bylos', undefined, '{')).kodas).toBe(400);
    expect((await kviesti('POST', '/api/bylos', undefined, { ...naujaUzklausa, klientas: 'x' })).kodas).toBe(422);
    expect((await kviesti('POST', '/api/bylos', undefined, { ...naujaUzklausa, specializacija: 'x' })).kodas).toBe(422);
    expect((await kviesti('GET', '/api/nera')).kodas).toBe(404);
  });

  it('kliento raktas neatveria svetimos bylos', async () => {
    const a = (await kviesti('POST', '/api/bylos', undefined, naujaUzklausa)).d;
    const b = (await kviesti('POST', '/api/bylos', undefined, naujaUzklausa)).d;
    expect((await kviesti('GET', `/api/bylos/${b.byla.id}`, a.klientoRaktas)).kodas).toBe(404);
    expect((await kviesti('POST', `/api/bylos/${b.byla.id}/atsaukimas`, a.klientoRaktas, {})).kodas).toBe(404);
  });

  it('milžiniška suma atmetama ir nieko nesugadina', async () => {
    const { d } = await kviesti('POST', '/api/bylos', undefined, naujaUzklausa);
    const e = [dalis({ vienetoKainaCt: Number.MAX_SAFE_INTEGER })];
    expect((await kviesti('POST', `/api/bylos/${d.byla.id}/samata`, servisas, { ...samataApi, eilutes: e })).kodas).toBe(422);
    expect((await kviesti('GET', '/api/tiekejai')).kodas).toBe(200);
    expect((await kviesti('GET', '/api/lenta', servisas)).kodas).toBe(200);
  });

  it('atmeta nematomus simbolius ir tuščią numerį', async () => {
    const blogi = [
      { aprasymas: '\u0000abc' }, { klientas: { vardas: '\u0000Jonas', telefonas: '' } }, { aprasymas: 'a\ud800' },
      { automobilis: { valstybinisNr: '---', marke: 'M', modelis: 'N' } },
    ];
    for (const x of blogi) {
      expect((await kviesti('POST', '/api/bylos', undefined, { ...naujaUzklausa, ...x })).kodas, JSON.stringify(x)).toBe(422);
    }
    expect((await kviesti('POST', '/api/bylos', undefined, { ...naujaUzklausa, aprasymas: 'Dvi\neilutės 🚗' })).kodas).toBe(200);
  });

  it('dalių tiekėjas nemato kito tiekėjo sąmatos, net prašant antros nuomonės', async () => {
    const dalys = saugykla.tiekejoRaktas('demo-dalys');
    const { d } = await kviesti('POST', '/api/bylos', undefined, naujaUzklausa);
    const kelias = `/api/bylos/${d.byla.id}`;
    const po = await kviesti('POST', `${kelias}/samata`, servisas, { ...samataApi, diagnoze: 'KONKURENTO-DIAGNOZE' });
    await kviesti('POST', `${kelias}/antra-nuomone`, d.klientoRaktas, { samataId: po.d.samatos[0].id, rodytiSamata: true });
    expect(JSON.stringify((await kviesti('GET', kelias, kitas)).d)).toContain('KONKURENTO-DIAGNOZE');
    expect(JSON.stringify((await kviesti('GET', kelias, dalys)).d)).not.toContain('KONKURENTO-DIAGNOZE');
    expect(JSON.stringify((await kviesti('GET', '/api/lenta', dalys)).d)).not.toContain('KONKURENTO-DIAGNOZE');
  });

  it('nepavykus sukurti bylos, nuotraukos neįrašomos', async () => {
    const irasymai = vi.spyOn(saugykla, 'pridetiNuotrauka');
    expect((await kviesti('POST', '/api/bylos', undefined, { ...naujaUzklausa, nuotraukos: [FOTO, 'blogas'] })).kodas).toBe(422);
    expect(irasymai).not.toHaveBeenCalled();
    irasymai.mockRestore();
  });

  it('viešas tiekėjų sąrašas bylas skaito vieną kartą', async () => {
    const skaitymai = vi.spyOn(saugykla, 'bylos');
    expect((await kviesti('GET', '/api/tiekejai')).kodas).toBe(200);
    expect(skaitymai).toHaveBeenCalledTimes(1);
    skaitymai.mockRestore();
  });

  it('keistas kelias – 404, ne 500', async () => {
    expect((await kviesti('GET', '//')).kodas).toBe(404);
  });

  it('gamyboje webhook tik į viešą https adresą', () => {
    for (const u of ['https://localhost./', 'https://db.internal./', 'https://printer.local./', 'http://example.com', 'https://127.0.0.1/x', 'https://localhost', 'https://[::1]/', 'https://2130706433/', 'https://db.internal', 'file:///etc/passwd']) {
      expect(() => tikrintiWebhookUrl(u, false), u).toThrow();
    }
    expect(tikrintiWebhookUrl('https://example.com/kabliukas', false)).toBe('https://example.com/kabliukas');
  });

  it('API aprašas sutampa su serveriu', () => {
    const yaml = readFileSync(new URL('../docs/openapi.yaml', import.meta.url), 'utf8');
    const aprasyta: string[] = [];
    let kelias = '';
    for (const e of yaml.split('\n')) {
      const k = /^ {2}(\/api\/\S+):\s*$/.exec(e);
      if (k) kelias = k[1]!;
      const m = /^ {4}(get|post|put|delete):\s*$/.exec(e);
      if (m && kelias) aprasyta.push(`${m[1]!.toUpperCase()} ${kelias}`);
    }
    expect(aprasyta.sort()).toEqual(MARSRUTAI.map((m) => `${m.metodas} ${m.kelias}`).sort());
  });
});
