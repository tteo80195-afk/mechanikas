import { Paslauga } from '../app/paslauga';
import { DalykineKlaida } from '../domain/pagalbines';
import {
  ATSAKYMAI, BUDAI, IRASU_TIPAI, KURAS, SENOS_DALYS_MAN, type ManoByla, type ManoIrasas,
} from '../domain/mano';
import { MAX_GARANTIJA_MEN } from '../domain/byla';
import { SPECIALIZACIJOS, type Byla, type Eilute, type Nuotrauka, type Tiekejas } from '../domain/tipai';

/** Visi naršyklės režimo duomenys vienoje vietoje. */
export interface Duomenys {
  tiekejai: Tiekejas[];
  bylos: Byla[];
  nuotraukos: Nuotrauka[];
  manoBylos: ManoByla[];
}

export interface Atkuriama {
  viskas(): Promise<Duomenys>;
  /** Pakeičia visus duomenis. Arba pavyksta visas pakeitimas, arba nepasikeičia niekas. */
  pakeistiViska(d: Duomenys): Promise<void>;
}

export const PROGRAMA = 'mechanikas';

export const iKopija = (d: Duomenys, dabar: Date) =>
  JSON.stringify({ programa: PROGRAMA, formatas: 1, sukurta: dabar.toISOString(), ...d });

/*
 * Atkuriamas failas – nepatikima įvestis: jį galėjo atsiųsti bet kas. Todėl tikrinamas kiekvienas laukas,
 * kurį skaito programa, o nežinomi laukai atmetami.
 */
type O = Record<string, unknown>;
class Netinka extends Error {}

function reikia(salyga: unknown, kas: string): asserts salyga {
  if (!salyga) throw new Netinka(kas);
}

const obj = (x: unknown, k: string): O => {
  reikia(typeof x === 'object' && x !== null && !Array.isArray(x), k);
  return x as O;
};
const tekstas = (x: unknown, k: string): string => {
  // Riba tik nuo piktybinių failų: viską, ką programa leido įrašyti, turi pavykti ir atkurti.
  reikia(typeof x === 'string' && x.length <= 200_000, k);
  return x;
};
/** Netinkama data sugriautų vaizdą, kuris ją formatuoja. */
const laikoZyma = (x: unknown, k: string): string => {
  const t = tekstas(x, k);
  reikia(/^\d{4}-\d{2}-\d{2}/.test(t) && !Number.isNaN(Date.parse(t)), k);
  return t;
};
const id = (x: unknown, k: string): string => {
  reikia(typeof x === 'string' && /^[\w-]{1,64}$/.test(x), k);
  return x;
};
const sveikasSuZenklu = (x: unknown, k: string): number => {
  reikia(Number.isSafeInteger(x), k);
  return x as number;
};
const sveikas = (x: unknown, k: string, iki = Number.MAX_SAFE_INTEGER): number => {
  const n = sveikasSuZenklu(x, k);
  reikia(n >= 0 && n <= iki, k);
  return n;
};
/** Ankstesnės versijos leido ir trupmeninį atstumą. */
const atstumas = (x: unknown): number => {
  reikia(typeof x === 'number' && Number.isFinite(x) && x >= 0, 'atstumas');
  return x;
};
const menesiai = (x: unknown) => sveikas(x, 'garantija', MAX_GARANTIJA_MEN);
const logine = (x: unknown, k: string): boolean => {
  reikia(typeof x === 'boolean', k);
  return x;
};
const viena = <T extends string>(x: unknown, reiksmes: readonly T[], k: string): T => {
  reikia(reiksmes.includes(x as T), k);
  return x as T;
};
const sarasas = <T>(x: unknown, f: (v: unknown) => T, k: string): T[] => {
  reikia(Array.isArray(x) && x.length <= 100_000, k);
  return x.map(f);
};
const gal = <T>(x: unknown, f: (v: unknown) => T): T | undefined => (x === undefined || x === null ? undefined : f(x));
/** Laukai be reikšmės praleidžiami, kad byla būtų tokia pat kaip prieš kopijavimą. */
const be = <T>(o: T): T => Object.fromEntries(Object.entries(o as O).filter(([, v]) => v !== undefined)) as T;

const ids = (x: unknown, k: string) => sarasas(x, (v) => id(v, k), k);

function eilute(x: unknown): Eilute {
  const e = obj(x, 'eilutė');
  const bendra = { id: id(e.id, 'eilutė'), pavadinimas: tekstas(e.pavadinimas, 'eilutė') };
  return viena(e.rusis, ['dalis', 'darbas'], 'eilutė') === 'dalis'
    ? {
        ...bendra, rusis: 'dalis', daliesTipas: viena(e.daliesTipas, ['originali', 'analogas', 'naudota'], 'dalies tipas'),
        kiekisX100: sveikas(e.kiekisX100, 'kiekis'), vienetoKainaCt: sveikas(e.vienetoKainaCt, 'kaina'),
      }
    : { ...bendra, rusis: 'darbas', valandosX100: sveikas(e.valandosX100, 'valandos'), ikainisCt: sveikas(e.ikainisCt, 'įkainis') };
}
const eilutes = (x: unknown) => sarasas(x, eilute, 'eilutės');

function tiekejas(x: unknown): Tiekejas {
  const t = obj(x, 'tiekėjas');
  return be({
    id: id(t.id, 'tiekėjas'), pavadinimas: tekstas(t.pavadinimas, 'tiekėjas'), miestas: tekstas(t.miestas, 'miestas'),
    vaidmuo: viena(t.vaidmuo, ['autoservisas', 'mobilus', 'diagnostika', 'pagalba', 'dalys'], 'vaidmuo'),
    spindulysKm: atstumas(t.spindulysKm), demo: logine(t.demo, 'demo'),
    specializacijos: sarasas(t.specializacijos, (v) => viena(v, SPECIALIZACIJOS, 'sritis'), 'sritys'),
    patikrinimas: gal(t.patikrinimas, (v) => {
      const p = obj(v, 'patikrinimas');
      return {
        data: tekstas(p.data, 'patikrinimas'), kasTikrino: tekstas(p.kasTikrino, 'patikrinimas'),
        saltinis: tekstas(p.saltinis, 'patikrinimas'), irasas: tekstas(p.irasas, 'patikrinimas'),
      };
    }),
  });
}

function byla(x: unknown, tiekejai: Set<string>): Byla {
  const b = obj(x, 'byla');
  const tid = (v: unknown) => {
    const t = id(v, 'bylos tiekėjas');
    reikia(tiekejai.has(t), 'byloje minimas tiekėjas, kurio kopijoje nėra');
    return t;
  };
  const k = obj(b.klientas, 'klientas');
  const a = obj(b.automobilis, 'automobilis');
  const i = obj(b.irodymai, 'įrodymai');
  const rezultatas = be<Byla>({
    id: id(b.id, 'byla'), versija: sveikas(b.versija, 'versija'), sukurta: laikoZyma(b.sukurta, 'data'), demo: logine(b.demo, 'demo'),
    nuasmeninta: gal(b.nuasmeninta, (v) => laikoZyma(v, 'data')),
    klientas: { vardas: tekstas(k.vardas, 'vardas'), telefonas: tekstas(k.telefonas, 'telefonas') },
    automobilis: be({
      valstybinisNr: tekstas(a.valstybinisNr, 'numeris'), marke: tekstas(a.marke, 'markė'), modelis: tekstas(a.modelis, 'modelis'),
      metai: gal(a.metai, (v) => sveikas(v, 'metai')), vin: gal(a.vin, (v) => tekstas(v, 'VIN')),
    }),
    miestas: tekstas(b.miestas, 'miestas'), specializacija: viena(b.specializacija, SPECIALIZACIJOS, 'sritis'),
    aprasymas: tekstas(b.aprasymas, 'aprašymas'), nuotraukos: ids(b.nuotraukos, 'nuotraukos'),
    busena: viena(b.busena, ['atvira', 'vykdoma', 'uzbaigta', 'atsaukta'], 'būsena'),
    samatos: sarasas(b.samatos, (v) => {
      const s = obj(v, 'sąmata');
      return {
        id: id(s.id, 'sąmata'), tiekejasId: tid(s.tiekejasId), sukurta: laikoZyma(s.sukurta, 'data'),
        diagnoze: tekstas(s.diagnoze, 'diagnozė'), eilutes: eilutes(s.eilutes), galiojaIki: laikoZyma(s.galiojaIki, 'data'),
        pabaigosData: laikoZyma(s.pabaigosData, 'data'),
        busena: viena(s.busena, ['aktyvi', 'pakeista', 'patvirtinta', 'nepasirinkta'], 'sąmatos būsena'),
        ...(s.garantija !== undefined && { garantija: zadamaGarantija(s.garantija) }),
      };
    }, 'sąmatos'),
    patvirtinimas: gal(b.patvirtinimas, (v) => {
      const p = obj(v, 'patvirtinimas');
      return {
        samataId: id(p.samataId, 'patvirtinimas'), tiekejasId: tid(p.tiekejasId), laikas: laikoZyma(p.laikas, 'data'),
        sumaCt: sveikas(p.sumaCt, 'suma'), eilutes: eilutes(p.eilutes), pabaigosData: laikoZyma(p.pabaigosData, 'data'),
        ...(p.garantija !== undefined && { garantija: zadamaGarantija(p.garantija) }),
        ...(p.noriSenuDaliu !== undefined && { noriSenuDaliu: logine(p.noriSenuDaliu, 'senos dalys') }),
      };
    }),
    pakeitimai: sarasas(b.pakeitimai, (v) => {
      const p = obj(v, 'pakeitimas');
      return be({
        id: id(p.id, 'pakeitimas'), sukurta: laikoZyma(p.sukurta, 'data'), priezastis: tekstas(p.priezastis, 'priežastis'),
        nuotraukos: ids(p.nuotraukos, 'nuotraukos'), ankstesnesEilutes: eilutes(p.ankstesnesEilutes), eilutes: eilutes(p.eilutes),
        ankstesneSumaCt: sveikas(p.ankstesneSumaCt, 'suma'), naujaSumaCt: sveikas(p.naujaSumaCt, 'suma'),
        ankstesnePabaigosData: laikoZyma(p.ankstesnePabaigosData, 'data'), pabaigosData: laikoZyma(p.pabaigosData, 'data'),
        busena: viena(p.busena, ['laukia', 'patvirtinta', 'atmesta', 'automatinis'], 'pakeitimo būsena'),
        atsakyta: gal(p.atsakyta, (z) => laikoZyma(z, 'data')),
      });
    }, 'pakeitimai'),
    irodymai: be({
      pries: ids(i.pries, 'nuotraukos'), po: ids(i.po, 'nuotraukos'), rida: gal(i.rida, (v) => sveikas(v, 'rida')),
      senosDalys: gal(i.senosDalys, (v) => viena(v, ['grazintos', 'negrazintos', 'netaikoma'], 'senos dalys')),
      daliuNumeriai: Object.fromEntries(Object.entries(obj(i.daliuNumeriai, 'dalių numeriai'))
        .map(([e, n]) => [id(e, 'dalių numeriai'), tekstas(n, 'dalių numeriai')])),
    }),
    uzbaigimas: gal(b.uzbaigimas, (v) => {
      const u = obj(v, 'užbaigimas');
      const g = obj(u.garantija, 'garantija');
      return be({
        laikas: laikoZyma(u.laikas, 'data'), galutineSumaCt: sveikas(u.galutineSumaCt, 'suma'),
        patvirtintaSumaCt: sveikas(u.patvirtintaSumaCt, 'suma'), skirtumasCt: sveikasSuZenklu(u.skirtumasCt, 'suma'),
        laiku: logine(u.laiku, 'laiku'), klientoNurodytaSumaCt: gal(u.klientoNurodytaSumaCt, (z) => sveikas(z, 'suma')),
        garantija: be({
          dalimsMen: menesiai(g.dalimsMen), darbuiMen: menesiai(g.darbuiMen),
          kmRiba: gal(g.kmRiba, (z) => sveikas(z, 'garantija')), salygos: tekstas(g.salygos, 'garantija'),
        }),
      });
    }),
    antraNuomone: gal(b.antraNuomone, (v) => {
      const n = obj(v, 'antra nuomonė');
      return { samataId: id(n.samataId, 'antra nuomonė'), laikas: laikoZyma(n.laikas, 'data'), rodytiSamata: logine(n.rodytiSamata, 'antra nuomonė') };
    }),
    nuomones: sarasas(b.nuomones, (v) => {
      const n = obj(v, 'nuomonė');
      return be({
        id: id(n.id, 'nuomonė'), tiekejasId: tid(n.tiekejasId), samataId: gal(n.samataId, (z) => id(z, 'nuomonė')),
        laikas: laikoZyma(n.laikas, 'data'), tekstas: tekstas(n.tekstas, 'nuomonė'),
      });
    }, 'nuomonės'),
    daliuPasiulymai: sarasas(b.daliuPasiulymai, (v) => {
      const d = obj(v, 'dalies pasiūlymas');
      return {
        id: id(d.id, 'pasiūlymas'), tiekejasId: tid(d.tiekejasId), laikas: laikoZyma(d.laikas, 'data'),
        pavadinimas: tekstas(d.pavadinimas, 'pasiūlymas'), daliesTipas: viena(d.daliesTipas, ['originali', 'analogas', 'naudota'], 'dalies tipas'),
        kainaCt: sveikas(d.kainaCt, 'kaina'), daliesNumeris: tekstas(d.daliesNumeris, 'pasiūlymas'),
      };
    }, 'dalių pasiūlymai'),
    atsiliepimas: gal(b.atsiliepimas, (v) => {
      const at = obj(v, 'komentaras');
      return be({
        tekstas: tekstas(at.tekstas, 'komentaras'), laikas: laikoZyma(at.laikas, 'data'),
        atsakymas: gal(at.atsakymas, (z) => {
          const o = obj(z, 'atsakymas');
          return { tekstas: tekstas(o.tekstas, 'atsakymas'), laikas: laikoZyma(o.laikas, 'data') };
        }),
      });
    }),
    garantiniai: gal(b.garantiniai, (v) => sarasas(v, (x) => {
      const g = obj(x, 'kreipinys');
      return be({
        id: id(g.id, 'kreipinys'), sukurta: laikoZyma(g.sukurta, 'data'), aprasymas: tekstas(g.aprasymas, 'kreipinys'),
        rida: gal(g.rida, (z) => sveikas(z, 'rida')), nuotraukos: ids(g.nuotraukos, 'nuotraukos'),
        uzdarytas: gal(g.uzdarytas, (z) => laikoZyma(z, 'data')),
        zinutes: sarasas(g.zinutes, (y) => {
          const z = obj(y, 'žinutė');
          return be({
            laikas: laikoZyma(z.laikas, 'data'), kas: viena(z.kas, ['klientas', 'tiekejas'], 'žinutė'), tekstas: tekstas(z.tekstas, 'žinutė'),
            sprendimas: gal(z.sprendimas, (s) => viena(s, ['priimta', 'apziura', 'atmesta'], 'sprendimas')),
          });
        }, 'žinutės'),
      });
    }, 'kreipiniai')),
    zurnalas: sarasas(b.zurnalas, (v) => {
      const z = obj(v, 'žurnalas');
      return be({
        laikas: laikoZyma(z.laikas, 'data'), kas: viena(z.kas, ['klientas', 'tiekejas', 'sistema'], 'žurnalas'),
        tekstas: tekstas(z.tekstas, 'žurnalas'), matoTiekejas: gal(z.matoTiekejas, (m) => id(m, 'žurnalas')),
      });
    }, 'žurnalas'),
  });
  // Vaizdai remiasi tuo, kad vykdoma byla turi patvirtinimą, o užbaigta – ir užbaigimą.
  const { busena, patvirtinimas, uzbaigimas } = rezultatas;
  reikia(busena !== 'vykdoma' || patvirtinimas, 'būsena');
  reikia(busena !== 'uzbaigta' || (patvirtinimas && uzbaigimas), 'būsena');
  return rezultatas;
}

function zadamaGarantija(x: unknown) {
  const g = obj(x, 'garantija');
  return be({ dalimsMen: gal(g.dalimsMen, menesiai), darbuiMen: gal(g.darbuiMen, menesiai) });
}

function manoIrasas(x: unknown): ManoIrasas {
  const i = obj(x, 'įrašas');
  const tipas = viena(i.tipas, IRASU_TIPAI, 'įrašo tipas');
  const sk = (v: unknown, k: string) => gal(v, (z) => sveikas(z, k));
  const bendra = {
    id: id(i.id, 'įrašas'), irasyta: laikoZyma(i.irasyta, 'data'), ivyko: laikoZyma(i.ivyko, 'data'),
    pastaba: tekstas(i.pastaba, 'pastaba'), nuotraukos: ids(i.nuotraukos, 'nuotraukos'),
    atsaukta: gal(i.atsaukta, (z) => laikoZyma(z, 'data')),
    papildyta: gal(i.papildyta, (z) => laikoZyma(z, 'data')),
  };
  const savi = {
    samata: () => ({
      sumaCt: sk(i.sumaCt, 'suma'), terminas: gal(i.terminas, (z) => laikoZyma(z, 'data')), budas: viena(i.budas, BUDAI, 'būdas'),
    }),
    perdavimas: () => ({ rida: sk(i.rida, 'rida'), kuras: gal(i.kuras, (z) => viena(z, KURAS, 'kuras')) }),
    skambutis: () => ({
      prase: tekstas(i.prase, 'skambutis'), sumaCt: sk(i.sumaCt, 'suma'), atsakymas: viena(i.atsakymas, ATSAKYMAI, 'atsakymas'),
      atsakyta: gal(i.atsakyta, (z) => laikoZyma(z, 'data')),
    }),
    pastaba: () => ({}),
    saskaita: () => ({ sumaCt: sveikas(i.sumaCt, 'suma') }),
    atsiemimas: () => ({ rida: sk(i.rida, 'rida'), senosDalys: viena(i.senosDalys, SENOS_DALYS_MAN, 'senos dalys') }),
  };
  return be({ tipas, ...bendra, ...savi[tipas]() }) as ManoIrasas;
}

function taisymas(x: unknown) {
  const t = obj(x, 'taisymas');
  const b = obj(t.buvo, 'taisymas');
  const eil = (k: string) => gal(b[k], (z) => tekstas(z, 'taisymas'));
  return {
    laikas: laikoZyma(t.laikas, 'data'),
    buvo: be({
      servisas: eil('servisas'), servisoTel: eil('servisoTel'), automobilis: eil('automobilis'), darbas: eil('darbas'),
      noriuSenuDaliu: gal(b.noriuSenuDaliu, (z) => logine(z, 'taisymas')),
    }),
  };
}

function manoByla(x: unknown): ManoByla {
  const b = obj(x, 'mano byla');
  return {
    id: id(b.id, 'byla'), versija: sveikas(b.versija, 'versija'), sukurta: laikoZyma(b.sukurta, 'data'),
    servisas: tekstas(b.servisas, 'servisas'), servisoTel: tekstas(b.servisoTel, 'telefonas'),
    automobilis: tekstas(b.automobilis, 'automobilis'), darbas: tekstas(b.darbas, 'darbas'),
    noriuSenuDaliu: logine(b.noriuSenuDaliu, 'senos dalys'), irasai: sarasas(b.irasai, manoIrasas, 'įrašai'),
    ...(b.taisymai !== undefined && { taisymai: sarasas(b.taisymai, taisymas, 'taisymai') }),
  };
}

export function skaitytiKopija(turinys: string): Duomenys {
  let d: O;
  try {
    d = obj(JSON.parse(turinys), 'failas');
    reikia(d.programa === PROGRAMA && d.formatas === 1, 'tai ne šios programos kopija');
    const tiekejai = sarasas(d.tiekejai, tiekejas, 'tiekėjai');
    const zinomi = new Set(tiekejai.map((t) => t.id));
    const nuotraukos = sarasas(d.nuotraukos, (v) => {
      const n = obj(v, 'nuotrauka');
      reikia(typeof n.dataUrl === 'string' && n.dataUrl.length <= 4_000_000, 'nuotrauka');
      Paslauga.tikrintiDataUrl(n.dataUrl);
      return { id: id(n.id, 'nuotrauka'), dataUrl: n.dataUrl, ikelta: laikoZyma(n.ikelta, 'data') };
    }, 'nuotraukos');
    return {
      tiekejai, nuotraukos, bylos: sarasas(d.bylos, (b) => byla(b, zinomi), 'bylos'),
      // Senesnėse kopijose savarankiškų bylų dar nebuvo.
      manoBylos: d.manoBylos === undefined ? [] : sarasas(d.manoBylos, manoByla, 'mano bylos'),
    };
  } catch (e) {
    const kas = e instanceof Netinka || e instanceof DalykineKlaida ? ` (${e.message})` : '';
    throw new DalykineKlaida(`Failas netinka atkūrimui${kas}. Niekas nepakeista.`);
  }
}
