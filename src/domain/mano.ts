/*
 * Vairuotojo savarankiška byla: remontas bet kuriame servise, kuris šia programa nesinaudoja.
 * Tai vairuotojo įrašai – servisas jų nemato ir nepatvirtina, todėl jie niekur neskelbiami ir
 * nepatenka į darbų lentą ar faktus. Įrašai tik pridedami: suklydus įrašas atšaukiamas, bet lieka matomas.
 */
import { MAX_KAINA_CT, MAX_RIDA } from './byla';
import { naujasId, reikia, reikiaSviezio } from './pagalbines';
import { eurai } from './pinigai';

export const BUDAI = ['rastu', 'zinute', 'zodziu'] as const;
export const KURAS = ['tuscias', 'ketvirtis', 'puse', 'trys-ketvirciai', 'pilnas'] as const;
export const ATSAKYMAI = ['sutikau', 'nesutikau', 'neatsakiau'] as const;
export const SENOS_DALYS_MAN = ['atgavau', 'negavau', 'neprasiau'] as const;
export const IRASU_TIPAI = ['samata', 'perdavimas', 'skambutis', 'pastaba', 'saskaita', 'atsiemimas'] as const;

export type Budas = (typeof BUDAI)[number];
export type Kuras = (typeof KURAS)[number];
export type Atsakymas = (typeof ATSAKYMAI)[number];
export type SenosDalysMan = (typeof SENOS_DALYS_MAN)[number];

interface Bendra {
  id: string;
  /** Kada įrašyta programoje – šio laiko vairuotojas nekeičia. */
  irasyta: string;
  /** Kada tai įvyko (vairuotojo nurodyta). */
  ivyko: string;
  pastaba: string;
  nuotraukos: string[];
  atsaukta?: string;
  /** Kada vėliau įrašyta trūkusi suma ar terminas. */
  papildyta?: string;
}

export type ManoIrasas = Bendra & (
  | { tipas: 'samata'; sumaCt?: number; terminas?: string; budas: Budas }
  | { tipas: 'perdavimas'; rida?: number; kuras?: Kuras }
  | { tipas: 'skambutis'; prase: string; sumaCt?: number; atsakymas: Atsakymas; atsakyta?: string }
  | { tipas: 'pastaba' }
  // Sąskaita ir atsiėmimas atskirai: ginčijantis sąskaita jau yra, o automobilis dar servise.
  | { tipas: 'saskaita'; sumaCt: number }
  | { tipas: 'atsiemimas'; rida?: number; senosDalys: SenosDalysMan }
);

type BeBendru<T> = T extends unknown
  ? Omit<T, 'id' | 'irasyta' | 'ivyko' | 'atsaukta' | 'atsakyta' | 'papildyta'> & { ivyko?: string } : never;
export type NaujasIrasas = BeBendru<ManoIrasas>;

export interface ManoByla {
  id: string;
  versija: number;
  sukurta: string;
  servisas: string;
  servisoTel: string;
  automobilis: string;
  darbas: string;
  noriuSenuDaliu: boolean;
  irasai: ManoIrasas[];
  /** Ankstesnės taisytų duomenų reikšmės – kad nebūtų galima tyliai perrašyti. */
  taisymai?: { laikas: string; buvo: Partial<NaujaManoByla> }[];
}

export type NaujaManoByla = Pick<ManoByla, 'servisas' | 'servisoTel' | 'automobilis' | 'darbas' | 'noriuSenuDaliu'>;

const MAX_IRASU = 100;
const MAX_NUOTRAUKU = 8;
const VIENKARTINIAI = { samata: 'Sąmata', perdavimas: 'Perdavimas', saskaita: 'Sąskaita', atsiemimas: 'Atsiėmimas' } as const;

function eilute(t: string, max: number, truksta: string): string {
  const x = t.trim();
  reikia(x, truksta);
  reikia(x.length <= max, `Tekstas per ilgas (iki ${max} ženklų).`);
  return x;
}

function suma(x: number | undefined): void {
  if (x !== undefined) reikia(Number.isSafeInteger(x) && x >= 0 && x <= MAX_KAINA_CT, 'Neteisinga suma.');
}

function duomenys(n: NaujaManoByla): NaujaManoByla {
  const tel = n.servisoTel.trim();
  reikia(!tel || /^\+?[\d\s()-]{3,20}$/.test(tel), 'Patikrinkite telefono numerį.');
  return {
    servisas: eilute(n.servisas, 80, 'Įrašykite serviso ar meistro pavadinimą.'),
    servisoTel: tel,
    automobilis: eilute(n.automobilis, 80, 'Įrašykite automobilį.'),
    darbas: eilute(n.darbas, 2000, 'Įrašykite, ką servisas darys ar kas negerai.'),
    noriuSenuDaliu: n.noriuSenuDaliu,
  };
}

export function sukurtiManoByla(n: NaujaManoByla, dabar: Date): ManoByla {
  return { id: naujasId(), versija: 0, sukurta: dabar.toISOString(), ...duomenys(n), irasai: [] };
}

export function taisytiManoByla(byla: ManoByla, n: NaujaManoByla, dabar: Date): ManoByla {
  const nauji = duomenys(n);
  const pakeisti = (Object.keys(nauji) as (keyof NaujaManoByla)[]).filter((k) => nauji[k] !== byla[k]);
  reikia(pakeisti.length, 'Niekas nepakeista.');
  reikia((byla.taisymai?.length ?? 0) < MAX_IRASU, 'Per daug taisymų.');
  const buvo = Object.fromEntries(pakeisti.map((k) => [k, byla[k]])) as Partial<NaujaManoByla>;
  return { ...structuredClone(byla), ...nauji, taisymai: [...(byla.taisymai ?? []), { laikas: dabar.toISOString(), buvo }] };
}

export const galiojantys = (b: ManoByla): ManoIrasas[] => b.irasai.filter((x) => !x.atsaukta);

export function irasasPagalTipa<T extends ManoIrasas['tipas']>(b: ManoByla, tipas: T) {
  return galiojantys(b).find((x): x is Extract<ManoIrasas, { tipas: T }> => x.tipas === tipas);
}

export function pridetiIrasa(byla: ManoByla, n: NaujasIrasas, dabar: Date): ManoByla {
  reikia(byla.irasai.length < MAX_IRASU, `Daugiausia ${MAX_IRASU} įrašų.`);
  reikia(n.nuotraukos.length <= MAX_NUOTRAUKU, `Viename įraše – iki ${MAX_NUOTRAUKU} nuotraukų.`);
  reikia(n.pastaba.length <= 2000, 'Tekstas per ilgas (iki 2000 ženklų).');
  const ivyko = new Date(n.ivyko ?? dabar);
  reikia(!Number.isNaN(ivyko.getTime()), 'Neteisingas laikas.');
  reikia(ivyko.getTime() <= dabar.getTime() + 5 * 60_000, 'Laikas negali būti ateityje.');
  reikia(ivyko.getTime() > dabar.getTime() - 2 * 366 * 864e5, 'Data per sena.');
  if (n.tipas in VIENKARTINIAI) {
    reikiaSviezio(!irasasPagalTipa(byla, n.tipas),
      `${VIENKARTINIAI[n.tipas as keyof typeof VIENKARTINIAI]} jau įrašyta(s). Jei suklydote, tą įrašą atšaukite.`);
  }
  const tuscia = !n.pastaba.trim() && !n.nuotraukos.length;
  switch (n.tipas) {
    case 'samata':
      suma(n.sumaCt);
      reikia(BUDAI.includes(n.budas), 'Pasirinkite, kaip sutarėte.');
      reikia(!n.terminas || /^\d{4}-\d{2}-\d{2}$/.test(n.terminas), 'Neteisinga data.');
      reikia(n.sumaCt !== undefined || n.terminas || !tuscia, 'Įrašykite sumą, terminą arba pridėkite sąmatos nuotrauką.');
      break;
    case 'perdavimas':
      reikia(n.rida === undefined || (Number.isSafeInteger(n.rida) && n.rida >= 0 && n.rida <= MAX_RIDA), 'Neteisinga rida.');
      reikia(n.kuras === undefined || KURAS.includes(n.kuras), 'Neteisingas kuro likutis.');
      reikia(n.rida !== undefined || n.kuras || !tuscia, 'Įrašykite ridą, kurą ar pridėkite nuotraukų.');
      break;
    case 'skambutis':
      eilute(n.prase, 500, 'Įrašykite, ko paprašė servisas.');
      suma(n.sumaCt);
      reikia(ATSAKYMAI.includes(n.atsakymas), 'Pažymėkite, ką atsakėte.');
      break;
    case 'saskaita':
      reikia(n.sumaCt !== undefined, 'Įrašykite, kiek prašo sąskaitoje.');
      suma(n.sumaCt);
      break;
    case 'atsiemimas':
      reikia(n.rida === undefined || (Number.isSafeInteger(n.rida) && n.rida >= 0 && n.rida <= MAX_RIDA), 'Neteisinga rida.');
      reikia(SENOS_DALYS_MAN.includes(n.senosDalys), 'Pažymėkite, ar gavote senas dalis.');
      break;
    case 'pastaba':
      reikia(!tuscia, 'Įrašykite pastabą arba pridėkite nuotrauką.');
      break;
    default:
      reikia(false, 'Neteisingas įrašas.');
  }
  const b = structuredClone(byla);
  b.irasai.push({
    ...structuredClone(n), pastaba: n.pastaba.trim(), id: naujasId(), irasyta: dabar.toISOString(), ivyko: ivyko.toISOString(),
    ...(n.tipas === 'skambutis' && { prase: n.prase.trim() }),
  } as ManoIrasas);
  return b;
}

function keistiIrasa(byla: ManoByla, id: string, f: (x: ManoIrasas) => void): ManoByla {
  const b = structuredClone(byla);
  const x = b.irasai.find((y) => y.id === id);
  reikia(x, 'Įrašas nerastas.');
  reikiaSviezio(!x.atsaukta, 'Šis įrašas jau atšauktas.');
  f(x);
  return b;
}

export const atsauktiIrasa = (byla: ManoByla, id: string, dabar: Date) =>
  keistiIrasa(byla, id, (x) => { x.atsaukta = dabar.toISOString(); });

/** Atsakymą į skambutį galima įrašyti vėliau, bet tik kartą. */
export const atsakytiSkambuti = (byla: ManoByla, id: string, atsakymas: 'sutikau' | 'nesutikau', dabar: Date) =>
  keistiIrasa(byla, id, (x) => {
    reikia(x.tipas === 'skambutis' && (atsakymas === 'sutikau' || atsakymas === 'nesutikau'), 'Įrašas nerastas.');
    reikiaSviezio(x.atsakymas === 'neatsakiau', 'Atsakymas jau įrašytas.');
    x.atsakymas = atsakymas;
    x.atsakyta = dabar.toISOString();
  });

/** Trūkusią sumą ar terminą galima įrašyti vėliau, bet jau įrašytų reikšmių pakeisti negalima. */
export function papildytiIrasa(byla: ManoByla, id: string, n: { sumaCt?: number; terminas?: string }, dabar: Date): ManoByla {
  return keistiIrasa(byla, id, (x) => {
    reikia(x.tipas === 'samata' || x.tipas === 'skambutis', 'Šio įrašo papildyti negalima.');
    suma(n.sumaCt);
    reikia(!n.terminas || /^\d{4}-\d{2}-\d{2}$/.test(n.terminas), 'Neteisinga data.');
    let pakeista = false;
    if (n.sumaCt !== undefined) {
      reikiaSviezio(x.sumaCt === undefined, 'Suma jau įrašyta. Jei ji klaidinga, įrašą atšaukite.');
      x.sumaCt = n.sumaCt;
      pakeista = true;
    }
    if (n.terminas && x.tipas === 'samata') {
      reikiaSviezio(!x.terminas, 'Terminas jau įrašytas.');
      x.terminas = n.terminas;
      pakeista = true;
    }
    reikia(pakeista, 'Įrašykite sumą ar terminą.');
    x.papildyta = dabar.toISOString();
  });
}

export interface ManoSumos {
  pradineCt?: number;
  /** Papildomų darbų, su kuriais sutikta, suma. */
  papildomaiCt: number;
  /** Sutikti papildomi darbai, kurių kaina nebuvo pasakyta – tada skirtumas negalutinis. */
  beKainos: number;
  neatsakyta: number;
  sutartaCt?: number;
  galutineCt?: number;
  /** Teigiamas – sąskaita didesnė, nei sutarta. */
  skirtumasCt?: number;
}

export function manoSumos(b: ManoByla): ManoSumos {
  const skambuciai = galiojantys(b).filter((x) => x.tipas === 'skambutis');
  const sutikta = skambuciai.filter((x) => x.atsakymas === 'sutikau');
  const pradineCt = irasasPagalTipa(b, 'samata')?.sumaCt;
  const papildomaiCt = sutikta.reduce((s, x) => s + (x.sumaCt ?? 0), 0);
  const galutineCt = irasasPagalTipa(b, 'saskaita')?.sumaCt;
  const sutartaCt = pradineCt === undefined ? undefined : pradineCt + papildomaiCt;
  const beKainos = sutikta.filter((x) => x.sumaCt === undefined).length;
  return {
    papildomaiCt,
    beKainos,
    neatsakyta: skambuciai.filter((x) => x.atsakymas === 'neatsakiau').length,
    ...(pradineCt !== undefined && { pradineCt, sutartaCt }),
    ...(galutineCt !== undefined && { galutineCt }),
    // Sutikus su darbu be kainos, negalima teigti, kad paprašė per daug.
    ...(galutineCt !== undefined && sutartaCt !== undefined && !beKainos && { skirtumasCt: galutineCt - sutartaCt }),
  };
}

export function manoBusena(b: ManoByla): 'ruosiamasi' | 'servise' | 'atsiimta' {
  if (irasasPagalTipa(b, 'atsiemimas')) return 'atsiimta';
  return irasasPagalTipa(b, 'perdavimas') ? 'servise' : 'ruosiamasi';
}

export const manoNuotraukos = (b: ManoByla): string[] => b.irasai.flatMap((x) => x.nuotraukos);

/**
 * Žinutės servisui tekstas. Ją siunčia pats vairuotojas: taip atsiranda rašytinis įrašas,
 * kurį turi abi pusės, nors servisas programa nesinaudoja.
 */
export function zinuteServisui(b: ManoByla, x: ManoIrasas): string | undefined {
  const apie = `Dėl ${b.automobilis}`;
  if (x.tipas === 'samata') {
    return [
      `Sveiki. ${apie}: kad neliktų nesusipratimų, užrašau, ką sutarėme – ${b.darbas}${/[.!?…]$/.test(b.darbas) ? '' : '.'}`,
      x.sumaCt !== undefined && `Suma ${eurai(x.sumaCt)}.`,
      x.terminas && `Baigti iki ${x.terminas}.`,
      'Jei kas keistųsi ar brangtų, prašau pirma parašyti – be mano sutikimo papildomų darbų nedarykite.',
      b.noriuSenuDaliu && 'Senas dalis noriu atgauti.',
    ].filter(Boolean).join(' ');
  }
  if (x.tipas !== 'skambutis') return undefined;
  const kaina = x.sumaCt === undefined ? '' : `, papildomai ${eurai(x.sumaCt)}`;
  if (x.atsakymas === 'sutikau') {
    return `${apie}: sutinku su „${x.prase}“${kaina}. ${x.sumaCt === undefined ? 'Prašau parašyti kainą prieš pradedant. ' : ''}`
      + 'Daugiau nieko be atskiro mano sutikimo nedarykite.';
  }
  if (x.atsakymas === 'nesutikau') return `${apie}: nesutinku su „${x.prase}“. Šio darbo nedarykite.`;
  return `${apie}: prašau raštu atsiųsti, ką siūlote („${x.prase}“) ir kiek tai kainuos. Kol neatsakiau, šio darbo nedarykite.`;
}
