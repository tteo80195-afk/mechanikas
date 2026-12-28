import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { Paslauga } from '../src/app/paslauga';
import { arPatikrinta, galiTeiktiSamata, matoLentoje } from '../src/domain/atranka';
import { bylosNuotraukos, pranestiGarantini, sukurtiByla, type NaujaByla } from '../src/domain/byla';
import { DalykineKlaida, PasenesVaizdas } from '../src/domain/pagalbines';
import { SPECIALIZACIJOS, type Byla, type Tiekejas, type ZadamaGarantija } from '../src/domain/tipai';
import { saskaituCsv } from '../src/integrations/csv';
import { ics } from '../src/integrations/ics';
import { isvalytiNuotrauka } from './foto';
import * as iv from './ivestis';
import { pranestiTiekejams, tikrintiWebhookUrl, type Ivykis } from './pranesimai';
import { RIBOS, Skaitiklis, type Riba, type Ribos } from './ribos';
import type { SqliteSaugykla } from './sqlite';

class ApiKlaida extends Error {
  constructor(readonly kodas: number, pranesimas: string, readonly lauktiSek?: number) {
    super(pranesimas);
  }
}
const nerasta = () => new ApiKlaida(404, 'Nerasta.');

export interface Nustatymai {
  saugykla: SqliteSaugykla;
  laikrodis?: () => Date;
  leistiVietiniusWebhook?: boolean;
  ribos?: Partial<Ribos>;
  /** Kiek baitų vienu metu gali būti kaupiama iš visų dar nebaigtų užklausų. */
  buferioRiba?: number;
}

interface Uzklausa {
  p: Paslauga;
  s: SqliteSaugykla;
  dabar: Date;
  params: string[];
  kunas: iv.Objektas;
  tiekejas?: Tiekejas;
  klientoByla?: string;
  raktas?: string;
  nust: Nustatymai;
}

/** kas: viesas – be rakto; tiekejas – serviso raktas; klientas – bylos raktas; dalyvis – bet kuris iš jų. */
type Prieiga = 'viesas' | 'tiekejas' | 'klientas' | 'dalyvis';

interface Marsrutas {
  metodas: 'GET' | 'POST' | 'PUT' | 'DELETE';
  kelias: string;
  prieiga: Prieiga;
  /** Didžiausias kūnas baitais; didelį priima tik maršrutai, kuriais keliauja nuotraukos. */
  kunas?: number;
  daryti(u: Uzklausa): Promise<unknown>;
}

const MAZAS_KUNAS = 256_000;
/** Tiek elementų nė vienai tikrai užklausai neprireikia, o milijonai jų užimtų serverį sekundėms. */
const MAX_ELEMENTU = 20_000;

class Failas {
  constructor(readonly turinys: string, readonly tipas: string) {}
}

/* ---------- Ką kas mato ---------- */

/** Darbų lentos vaizdas: be kliento, numerio, VIN ir kitų tiekėjų duomenų. */
function anonimine(b: Byla, t: Tiekejas) {
  // Kito tiekėjo sąmatą mato tik tas, kuris gali pateikti antrą nuomonę.
  const pirma = galiTeiktiSamata(t.vaidmuo) && b.antraNuomone?.rodytiSamata
    ? b.samatos.find((s) => s.id === b.antraNuomone!.samataId) : undefined;
  return {
    id: b.id, sukurta: b.sukurta, demo: b.demo, busena: b.busena, miestas: b.miestas, specializacija: b.specializacija,
    aprasymas: b.aprasymas, nuotraukos: b.nuotraukos,
    automobilis: { marke: b.automobilis.marke, modelis: b.automobilis.modelis, metai: b.automobilis.metai },
    samatos: b.samatos.filter((s) => s.tiekejasId === t.id),
    nuomones: b.nuomones.filter((n) => n.tiekejasId === t.id),
    daliuPasiulymai: b.daliuPasiulymai.filter((d) => d.tiekejasId === t.id),
    antraNuomone: b.antraNuomone && {
      samataId: b.antraNuomone.samataId, rodytiSamata: Boolean(pirma),
      samata: pirma && { diagnoze: pirma.diagnoze, eilutes: pirma.eilutes },
    },
  };
}

/**
 * Darbą vykdančio tiekėjo vaizdas. Laukai išvardyti po vieną: naujas bylos laukas
 * čia neatsiranda, kol sąmoningai nepridedamas.
 */
function vykdytojoVaizdas(b: Byla, t: Tiekejas): Omit<Byla, 'antraNuomone'> {
  const savo = <T extends { tiekejasId: string }>(x: T[]) => x.filter((e) => e.tiekejasId === t.id);
  return {
    id: b.id, versija: b.versija, sukurta: b.sukurta, demo: b.demo, busena: b.busena,
    klientas: b.klientas, automobilis: b.automobilis, miestas: b.miestas, specializacija: b.specializacija,
    aprasymas: b.aprasymas, nuotraukos: b.nuotraukos,
    patvirtinimas: b.patvirtinimas, pakeitimai: b.pakeitimai, irodymai: b.irodymai, uzbaigimas: b.uzbaigimas,
    atsiliepimas: b.atsiliepimas, garantiniai: b.garantiniai,
    samatos: savo(b.samatos), nuomones: savo(b.nuomones), daliuPasiulymai: savo(b.daliuPasiulymai),
    zurnalas: b.zurnalas.filter((z) => z.matoTiekejas === t.id),
  };
}

function tiekejoVaizdas(b: Byla, t: Tiekejas) {
  if (b.patvirtinimas?.tiekejasId === t.id) return vykdytojoVaizdas(b, t);
  const dalyvauja = b.busena === 'atvira' && b.samatos.some((s) => s.tiekejasId === t.id && s.busena === 'aktyvi');
  if (dalyvauja || matoLentoje(b, t)) return anonimine(b, t);
  throw nerasta();
}

async function matomaByla(u: Uzklausa, id: string) {
  if (u.klientoByla !== undefined) {
    if (u.klientoByla !== id) throw nerasta();
    return u.p.byla(id);
  }
  const b = await u.s.byla(id);
  if (!b) throw nerasta();
  return tiekejoVaizdas(b, u.tiekejas!);
}

/** Anoniminiame vaizde įrodymų nėra, todėl trūkstami laukai praleidžiami. */
function nuotraukuIds(v: object): Set<string> {
  const b = v as Partial<Byla>;
  return new Set(bylosNuotraukos({
    nuotraukos: b.nuotraukos ?? [], irodymai: b.irodymai ?? { pries: [], po: [], daliuNumeriai: {} },
    pakeitimai: b.pakeitimai ?? [], garantiniai: b.garantiniai,
  } as unknown as Byla));
}

function viesasTiekejas(s: SqliteSaugykla, t: Tiekejas) {
  return {
    id: t.id, pavadinimas: t.pavadinimas, vaidmuo: t.vaidmuo, miestas: t.miestas, demo: t.demo,
    spindulysKm: t.spindulysKm, specializacijos: t.specializacijos,
    patikrinta: arPatikrinta(t), faktai: s.faktai(t.id),
  };
}

/** Kliento raktas galioja tik savo bylai. */
function klientui(u: Uzklausa): string {
  const id = u.params[0]!;
  if (u.klientoByla !== id) throw nerasta();
  return id;
}

const pranesti = (u: Uzklausa, kam: Iterable<string>, ivykis: Ivykis, bylaId: string) =>
  void pranestiTiekejams(u.s, kam, ivykis, bylaId, u.dabar);

function zadamaGarantija(kunas: iv.Objektas): ZadamaGarantija | undefined {
  if (kunas.garantija === undefined) return undefined;
  const g = iv.objektas(kunas.garantija);
  const dalimsMen = iv.neprivalomas(g, 'dalimsMen');
  const darbuiMen = iv.neprivalomas(g, 'darbuiMen');
  return { ...(dalimsMen !== undefined && { dalimsMen }), ...(darbuiMen !== undefined && { darbuiMen }) };
}

const siulusieji = (b: Byla) => b.samatos.filter((s) => s.busena !== 'pakeista').map((s) => s.tiekejasId);

/** El. laiškai / SMS tik įrašomi į eilę – siuntėjo dar nėra. */
function zinuteKlientui(u: Uzklausa, b: Byla, tema: string): void {
  if (!b.klientas.telefonas) return;
  u.s.iEile({ kanalas: 'sms', gavejas: b.klientas.telefonas, tema, tekstas: `Mechanikas: ${tema}. Byla ${b.id}.` }, u.dabar);
}

/** Tiekėjo veiksmo atsakymas – tik tai, ką tiekėjui leidžiama matyti. */
const atsakymas = (u: Uzklausa, b: Byla) => tiekejoVaizdas(b, u.tiekejas!);

/* ---------- Maršrutai ---------- */

export const MARSRUTAI: Marsrutas[] = [
  {
    metodas: 'GET', kelias: '/api/tiekejai', prieiga: 'viesas',
    async daryti(u) {
      return (await u.p.tiekejai()).map((t) => viesasTiekejas(u.s, t));
    },
  },
  {
    metodas: 'GET', kelias: '/api/tiekejai/{id}', prieiga: 'viesas',
    async daryti(u) {
      const t = (await u.p.tiekejai()).find((x) => x.id === u.params[0]);
      if (!t) throw nerasta();
      return { ...viesasTiekejas(u.s, t), komentarai: await u.p.komentarai(t.id) };
    },
  },
  {
    // Kam priklauso raktas: tiekėjui ar bylai.
    metodas: 'GET', kelias: '/api/as', prieiga: 'dalyvis',
    async daryti(u) {
      return u.tiekejas ? { tiekejas: viesasTiekejas(u.s, u.tiekejas) } : { bylaId: u.klientoByla };
    },
  },
  {
    metodas: 'POST', kelias: '/api/bylos', prieiga: 'viesas', kunas: 17_000_000,
    async daryti(u) {
      const k = u.kunas;
      const klientas = iv.objektas(k.klientas);
      const a = iv.objektas(k.automobilis);
      const n: NaujaByla = {
        klientas: { vardas: iv.tekstas(klientas, 'vardas', 100), telefonas: iv.tekstas(klientas, 'telefonas', 30) },
        automobilis: {
          valstybinisNr: iv.tekstas(a, 'valstybinisNr', 15), marke: iv.tekstas(a, 'marke', 60),
          modelis: iv.tekstas(a, 'modelis', 60), metai: iv.neprivalomas(a, 'metai'), vin: iv.tekstas(a, 'vin', 17),
        },
        miestas: iv.tekstas(k, 'miestas', 60),
        specializacija: iv.viena(k, 'specializacija', SPECIALIZACIJOS),
        aprasymas: iv.tekstas(k, 'aprasymas'),
        nuotraukos: [],
      };
      sukurtiByla(n, u.dabar); // laukai ir visos nuotraukos patikrinami prieš ką nors įrašant
      const foto = iv.tekstai(k, 'nuotraukos', 8, 2_000_000).map(isvalytiNuotrauka);
      for (const dataUrl of foto) n.nuotraukos.push(await u.p.nuotrauka(dataUrl));
      const b = await u.p.sukurtiByla(n);
      const tiekejai = (await u.p.tiekejai()).filter((t) => matoLentoje(b, t));
      pranesti(u, tiekejai.map((t) => t.id), 'byla.sukurta', b.id);
      return { byla: b, klientoRaktas: u.s.klientoRaktas(b.id, u.dabar) };
    },
  },
  {
    // Kliento prašymu: nesutarta byla ištrinama, užbaigta – nuasmeninama, vykdomos trinti negalima.
    metodas: 'DELETE', kelias: '/api/bylos/{id}', prieiga: 'klientas',
    async daryti(u) {
      return { budas: await u.p.istrintiDuomenis(klientui(u)) };
    },
  },
  {
    metodas: 'POST', kelias: '/api/bylos/{id}/garantinis', prieiga: 'klientas', kunas: 9_000_000,
    async daryti(u) {
      const id = klientui(u);
      const k = u.kunas;
      const n = { aprasymas: iv.tekstas(k, 'aprasymas', 2000), rida: iv.neprivalomas(k, 'rida'), nuotraukos: [] as string[] };
      pranestiGarantini(await u.p.byla(id), n, u.dabar); // taisyklės patikrinamos prieš įrašant nuotraukas
      const foto = iv.tekstai(k, 'nuotraukos', 4, 2_000_000).map(isvalytiNuotrauka);
      for (const dataUrl of foto) n.nuotraukos.push(await u.p.nuotrauka(dataUrl));
      const b = await u.p.pranestiGarantini(id, n);
      pranesti(u, [b.patvirtinimas!.tiekejasId], 'garantinis.pranesta', id);
      return b;
    },
  },
  {
    metodas: 'POST', kelias: '/api/bylos/{id}/garantinis/{kreipinys}/atsakymas', prieiga: 'tiekejas',
    async daryti(u) {
      const [id, kid] = u.params as [string, string];
      const b = await u.p.atsakytiGarantini(id, u.tiekejas!.id, kid, {
        sprendimas: iv.viena(u.kunas, 'sprendimas', ['priimta', 'apziura', 'atmesta']), tekstas: iv.tekstas(u.kunas, 'tekstas', 2000),
      });
      zinuteKlientui(u, b, 'atsakyta į garantinį kreipinį');
      return atsakymas(u, b);
    },
  },
  {
    metodas: 'POST', kelias: '/api/bylos/{id}/garantinis/{kreipinys}/zinute', prieiga: 'klientas',
    async daryti(u) {
      const b = await u.p.papildytiGarantini(klientui(u), u.params[1]!, iv.tekstas(u.kunas, 'tekstas', 2000));
      pranesti(u, [b.patvirtinimas!.tiekejasId], 'garantinis.pranesta', b.id);
      return b;
    },
  },
  {
    metodas: 'POST', kelias: '/api/bylos/{id}/garantinis/{kreipinys}/uzdarymas', prieiga: 'klientas',
    daryti: (u) => u.p.uzdarytiGarantini(klientui(u), u.params[1]!),
  },
  {
    metodas: 'GET', kelias: '/api/lenta', prieiga: 'tiekejas',
    daryti: async (u) => (await u.p.bylos()).filter((b) => matoLentoje(b, u.tiekejas!)).map((b) => anonimine(b, u.tiekejas!)),
  },
  {
    metodas: 'GET', kelias: '/api/darbai', prieiga: 'tiekejas',
    daryti: async (u) => (await u.p.bylos())
      .filter((b) => b.patvirtinimas?.tiekejasId === u.tiekejas!.id).map((b) => tiekejoVaizdas(b, u.tiekejas!)),
  },
  {
    metodas: 'GET', kelias: '/api/bylos/{id}', prieiga: 'dalyvis',
    daryti: (u) => matomaByla(u, u.params[0]!),
  },
  {
    metodas: 'GET', kelias: '/api/bylos/{id}/nuotraukos/{nuotraukaId}', prieiga: 'dalyvis',
    async daryti(u) {
      const [id, nid] = u.params as [string, string];
      if (!nuotraukuIds(await matomaByla(u, id)).has(nid)) throw nerasta();
      return u.s.nuotrauka(nid);
    },
  },
  {
    metodas: 'POST', kelias: '/api/nuotraukos', prieiga: 'tiekejas', kunas: 2_100_000,
    async daryti(u) {
      const dataUrl = isvalytiNuotrauka(iv.tekstas(u.kunas, 'dataUrl', 2_000_000));
      // Įkelta, bet per parą niekur nepanaudota nuotrauka nebesaugoma.
      u.s.valytiNepanaudotas(new Date(u.dabar.getTime() - 864e5));
      return { id: await u.p.nuotrauka(dataUrl) };
    },
  },
  {
    metodas: 'POST', kelias: '/api/bylos/{id}/samata', prieiga: 'tiekejas',
    async daryti(u) {
      const b = await u.p.pateiktiSamata(u.params[0]!, u.tiekejas!.id, {
        diagnoze: iv.tekstas(u.kunas, 'diagnoze'), eilutes: iv.eilutes(u.kunas),
        galiojaIki: iv.tekstas(u.kunas, 'galiojaIki', 10), pabaigosData: iv.tekstas(u.kunas, 'pabaigosData', 10),
        garantija: zadamaGarantija(u.kunas),
      });
      zinuteKlientui(u, b, 'gauta sąmata');
      return atsakymas(u, b);
    },
  },
  {
    metodas: 'POST', kelias: '/api/bylos/{id}/patvirtinimas', prieiga: 'klientas',
    async daryti(u) {
      const b = await u.p.patvirtintiSamata(
        klientui(u), iv.tekstas(u.kunas, 'samataId', 64), iv.sveikas(u.kunas, 'sumaCt'),
        u.kunas.noriSenuDaliu !== undefined && iv.loginis(u.kunas, 'noriSenuDaliu'),
      );
      pranesti(u, [b.patvirtinimas!.tiekejasId], 'samata.patvirtinta', b.id);
      pranesti(u, siulusieji(b).filter((t) => t !== b.patvirtinimas!.tiekejasId), 'samata.nepasirinkta', b.id);
      return b;
    },
  },
  {
    metodas: 'POST', kelias: '/api/bylos/{id}/pakeitimai', prieiga: 'tiekejas',
    async daryti(u) {
      const b = await u.p.siulytiPakeitima(u.params[0]!, u.tiekejas!.id, {
        priezastis: iv.tekstas(u.kunas, 'priezastis'), eilutes: iv.eilutes(u.kunas),
        pabaigosData: iv.tekstas(u.kunas, 'pabaigosData', 10), nuotraukos: iv.tekstai(u.kunas, 'nuotraukos'),
      });
      if (b.pakeitimai.at(-1)!.busena === 'laukia') zinuteKlientui(u, b, 'reikia jūsų patvirtinimo');
      return atsakymas(u, b);
    },
  },
  {
    metodas: 'POST', kelias: '/api/bylos/{id}/pakeitimai/{pakeitimasId}', prieiga: 'klientas',
    async daryti(u) {
      const b = await u.p.atsakytiIPakeitima(
        klientui(u), u.params[1]!, iv.loginis(u.kunas, 'patvirtinti'), iv.sveikas(u.kunas, 'sumaCt'));
      pranesti(u, [b.patvirtinimas!.tiekejasId], 'pakeitimas.atsakytas', b.id);
      return b;
    },
  },
  {
    metodas: 'POST', kelias: '/api/bylos/{id}/irodymai', prieiga: 'tiekejas',
    async daryti(u) {
      const numeriai = iv.objektas(u.kunas.daliuNumeriai ?? {});
      const b = await u.p.irasytiIrodymus(u.params[0]!, u.tiekejas!.id, {
        pries: iv.tekstai(u.kunas, 'pries'), po: iv.tekstai(u.kunas, 'po'), rida: iv.neprivalomas(u.kunas, 'rida'),
        senosDalys: u.kunas.senosDalys === undefined
          ? undefined : iv.viena(u.kunas, 'senosDalys', ['grazintos', 'negrazintos', 'netaikoma'] as const),
        daliuNumeriai: Object.fromEntries(Object.keys(numeriai).slice(0, 100).map((k) => [k, iv.tekstas(numeriai, k, 100)])),
      });
      return atsakymas(u, b);
    },
  },
  {
    metodas: 'POST', kelias: '/api/bylos/{id}/uzbaigimas', prieiga: 'tiekejas',
    async daryti(u) {
      const g = iv.objektas(u.kunas.garantija);
      const b = await u.p.uzbaigti(u.params[0]!, u.tiekejas!.id, {
        galutineSumaCt: iv.sveikas(u.kunas, 'galutineSumaCt'),
        matytaPatvirtintaCt: iv.neprivalomas(u.kunas, 'matytaPatvirtintaCt'),
        garantija: {
          dalimsMen: iv.sveikas(g, 'dalimsMen'), darbuiMen: iv.sveikas(g, 'darbuiMen'),
          kmRiba: iv.neprivalomas(g, 'kmRiba'), salygos: iv.tekstas(g, 'salygos'),
        },
      });
      zinuteKlientui(u, b, 'darbai užbaigti');
      return atsakymas(u, b);
    },
  },
  {
    metodas: 'POST', kelias: '/api/bylos/{id}/sumoketa', prieiga: 'klientas',
    async daryti(u) {
      const b = await u.p.nurodytiSumoketaSuma(klientui(u), iv.sveikas(u.kunas, 'sumaCt'));
      pranesti(u, [b.patvirtinimas!.tiekejasId], 'sumoketa.nurodyta', b.id);
      return b;
    },
  },
  {
    metodas: 'POST', kelias: '/api/bylos/{id}/komentaras', prieiga: 'klientas',
    async daryti(u) {
      const b = await u.p.palikti(klientui(u), iv.tekstas(u.kunas, 'tekstas'));
      pranesti(u, [b.patvirtinimas!.tiekejasId], 'komentaras.paliktas', b.id);
      return b;
    },
  },
  {
    metodas: 'POST', kelias: '/api/bylos/{id}/atsakymas', prieiga: 'tiekejas',
    daryti: async (u) => atsakymas(u, await u.p.atsakyti(u.params[0]!, u.tiekejas!.id, iv.tekstas(u.kunas, 'tekstas'))),
  },
  {
    metodas: 'POST', kelias: '/api/bylos/{id}/atsaukimas', prieiga: 'klientas',
    async daryti(u) {
      const b = await u.p.atsaukti(klientui(u));
      pranesti(u, siulusieji(b), 'byla.atsaukta', b.id);
      return b;
    },
  },
  {
    metodas: 'POST', kelias: '/api/bylos/{id}/antra-nuomone', prieiga: 'klientas',
    async daryti(u) {
      const b = await u.p.prasytiAntrosNuomones(
        klientui(u), iv.tekstas(u.kunas, 'samataId', 64), iv.loginis(u.kunas, 'rodytiSamata'));
      const pirma = b.samatos.find((s) => s.id === b.antraNuomone!.samataId)!.tiekejasId;
      const kiti = (await u.p.tiekejai()).filter((t) => t.id !== pirma && matoLentoje(b, t));
      pranesti(u, kiti.map((t) => t.id), 'antra_nuomone.prasoma', b.id);
      return b;
    },
  },
  {
    metodas: 'POST', kelias: '/api/bylos/{id}/nuomone', prieiga: 'tiekejas',
    daryti: async (u) => atsakymas(u, await u.p.pateiktiNuomone(u.params[0]!, u.tiekejas!.id, iv.tekstas(u.kunas, 'tekstas'))),
  },
  {
    metodas: 'POST', kelias: '/api/bylos/{id}/dalys', prieiga: 'tiekejas',
    daryti: async (u) => atsakymas(u, await u.p.pasiulytiDali(u.params[0]!, u.tiekejas!.id, {
      pavadinimas: iv.tekstas(u.kunas, 'pavadinimas', 200), daliesTipas: iv.viena(u.kunas, 'daliesTipas', iv.DALIES_TIPAI),
      kainaCt: iv.sveikas(u.kunas, 'kainaCt'), daliesNumeris: iv.tekstas(u.kunas, 'daliesNumeris', 100),
    })),
  },
  {
    metodas: 'GET', kelias: '/api/saskaitos.csv', prieiga: 'tiekejas',
    daryti: async (u) => new Failas(saskaituCsv(await u.p.bylos(), u.tiekejas!.id), 'text/csv; charset=utf-8'),
  },
  {
    metodas: 'GET', kelias: '/api/kalendorius.ics', prieiga: 'dalyvis',
    async daryti(u) {
      const bylos = u.tiekejas
        ? (await u.p.bylos()).filter((b) => b.patvirtinimas?.tiekejasId === u.tiekejas!.id)
        : [await u.p.byla(u.klientoByla!)];
      return new Failas(ics(bylos, u.dabar), 'text/calendar; charset=utf-8');
    },
  },
  {
    metodas: 'PUT', kelias: '/api/webhook', prieiga: 'tiekejas',
    async daryti(u) {
      const url = tikrintiWebhookUrl(iv.tekstas(u.kunas, 'url', 500), Boolean(u.nust.leistiVietiniusWebhook));
      return { url, paslaptis: u.s.irasytiWebhook(u.tiekejas!.id, url, u.raktas!) };
    },
  },
  {
    metodas: 'DELETE', kelias: '/api/webhook', prieiga: 'tiekejas',
    async daryti(u) {
      u.s.trintiWebhook(u.tiekejas!.id);
      return {};
    },
  },
];

const SABLONAI = MARSRUTAI.map((m) => ({ m, r: new RegExp(`^${m.kelias.replace(/\./g, '\\.').replace(/\{\w+\}/g, '([\\w-]+)')}$`) }));

/** Kableliai ir atidarantys skliaustai – apytikslis elementų skaičius dar prieš skaidant JSON. */
function peržiūrėtiElementus(x: Buffer): void {
  let n = 0;
  for (let i = 0; i < x.length; i++) {
    const c = x[i];
    if ((c === 0x2c || c === 0x5b || c === 0x7b) && ++n > MAX_ELEMENTU) throw new ApiKlaida(413, 'Per daug elementų užklausoje.');
  }
}

async function skaitytiKuna(req: IncomingMessage, riba: number, buferis: { yra: number; riba: number }): Promise<iv.Objektas> {
  const perDidele = () => new ApiKlaida(413, 'Per didelė užklausa.');
  if (Number(req.headers['content-length'] ?? 0) > riba) throw perDidele();
  const dalys: Buffer[] = [];
  let dydis = 0;
  try {
    for await (const d of req) {
      const n = (d as Buffer).length;
      dydis += n;
      buferis.yra += n;
      if (dydis > riba) throw perDidele();
      if (buferis.yra > buferis.riba) throw new ApiKlaida(503, 'Serveris užimtas. Pabandykite po minutės.');
      dalys.push(d as Buffer);
    }
  } finally {
    buferis.yra -= dydis;
  }
  if (!dydis) return {};
  if (!req.headers['content-type']?.startsWith('application/json')) throw new ApiKlaida(415, 'Laukiama application/json.');
  const visas = Buffer.concat(dalys);
  peržiūrėtiElementus(visas);
  try {
    return iv.objektas(JSON.parse(visas.toString('utf8')));
  } catch {
    throw new ApiKlaida(400, 'Netinkamas JSON.');
  }
}

function atsakyti(res: ServerResponse, kodas: number, kunas: unknown): void {
  const failas = kunas instanceof Failas ? kunas : undefined;
  res.writeHead(kodas, {
    'Content-Type': failas?.tipas ?? 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(failas ? failas.turinys : JSON.stringify(kunas));
}

export function sukurtiServeri(nust: Nustatymai): Server {
  const s = nust.saugykla;
  const laikrodis = nust.laikrodis ?? (() => new Date());
  const p = new Paslauga(s, laikrodis);
  const ribos = { ...RIBOS, ...nust.ribos };
  const skaitiklis = new Skaitiklis();
  const buferis = { yra: 0, riba: nust.buferioRiba ?? 64_000_000 };

  const serveris = createServer(async (req, res) => {
    const ip = req.socket.remoteAddress ?? '?';
    let suRaktu = false;
    const tikrinti = (vardas: keyof Ribos, riba: Riba, kas = ip) => {
      const sek = skaitiklis.lauktiSek(`${vardas} ${kas}`, riba, laikrodis().getTime());
      if (sek) throw new ApiKlaida(429, `Per daug užklausų. Palaukite ${sek} s.`, sek);
    };
    const skaiciuoti = (vardas: keyof Ribos, kas = ip) => skaitiklis.prideti(`${vardas} ${kas}`, ribos[vardas], laikrodis().getTime());
    try {
      tikrinti('visos', ribos.visos);
      skaiciuoti('visos');
      if (!URL.canParse(req.url ?? '/', 'http://serveris')) throw nerasta();
      const url = new URL(req.url ?? '/', 'http://serveris');
      const rasta = SABLONAI.find((x) => x.m.metodas === req.method && x.r.test(url.pathname));
      if (!rasta) throw nerasta();

      const raktas = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1];
      suRaktu = raktas !== undefined;
      if (suRaktu) tikrinti('nepavyke', ribos.nepavyke);
      if (rasta.m.metodas === 'POST' && rasta.m.kelias === '/api/bylos') {
        tikrinti('bylos', ribos.bylos);
        skaiciuoti('bylos');
      }
      const kas = raktas ? s.kieno(raktas, laikrodis()) : undefined;
      const tiekejas = kas && 'tiekejasId' in kas ? await p.tiekejas(kas.tiekejasId) : undefined;
      const klientoByla = kas && 'bylaId' in kas ? kas.bylaId : undefined;
      const { prieiga } = rasta.m;
      if (prieiga !== 'viesas') {
        if (!kas) throw new ApiKlaida(401, 'Reikia galiojančio rakto (Authorization: Bearer …).');
        if ((prieiga === 'tiekejas' && !tiekejas) || (prieiga === 'klientas' && klientoByla === undefined)) {
          throw new ApiKlaida(403, 'Šiam veiksmui reikia kito tipo rakto.');
        }
      }

      if (tiekejas && rasta.m.metodas === 'POST' && rasta.m.kelias === '/api/nuotraukos') {
        tikrinti('foto', ribos.foto, tiekejas.id);
        skaiciuoti('foto', tiekejas.id);
      }
      const kunas = req.method === 'GET' ? {} : await skaitytiKuna(req, rasta.m.kunas ?? MAZAS_KUNAS, buferis);
      // Kūnas gali būti siunčiamas ilgai – per tą laiką raktas galėjo būti atšauktas ar pasibaigti.
      if (prieiga !== 'viesas' && !s.kieno(raktas!, laikrodis())) throw new ApiKlaida(401, 'Raktas nebegalioja.');
      const atsakas = await rasta.m.daryti({
        p, s, nust, tiekejas, klientoByla, raktas, dabar: laikrodis(),
        params: rasta.r.exec(url.pathname)!.slice(1), kunas,
      });
      atsakyti(res, 200, atsakas);
    } catch (e) {
      if (e instanceof ApiKlaida) {
        if (e.kodas === 401 && suRaktu) skaiciuoti('nepavyke');
        if (e.lauktiSek) res.setHeader('Retry-After', String(e.lauktiSek));
        return atsakyti(res, e.kodas, { klaida: e.message });
      }
      if (e instanceof PasenesVaizdas) return atsakyti(res, 409, { klaida: e.message });
      if (e instanceof DalykineKlaida) return atsakyti(res, 422, { klaida: e.message });
      console.error(e);
      atsakyti(res, 500, { klaida: 'Serverio klaida.' });
    }
  });
  // Lėtos ar nebaigiamos užklausos negali kauptis be galo.
  serveris.headersTimeout = 20_000;
  serveris.requestTimeout = 120_000;
  serveris.maxConnections = 200;
  return serveris;
}
