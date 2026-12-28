import { galiTeiktiSamata, matoLentoje, MIESTAI } from './atranka';
import { arData, naujasId, patikrintiToną, reikia, reikiaSviezio, vietineData } from './pagalbines';
import { eurai, skirtumoTekstas, suma } from './pinigai';
import { SPECIALIZACIJOS } from './tipai';
import type {
  Automobilis, Byla, DaliesPasiulymas, Eilute, Garantija, GarantinisKreipinys, GarantinisSprendimas, Irodymai, SenosDalys, Specializacija, Tiekejas, ZadamaGarantija, ZurnaloIrasas,
} from './tipai';

/*
 * Visos funkcijos grynos: gauna bylą ir grąžina naują. Taisyklės gyvena čia, ne sąsajoje,
 * kad vėliau jas būtų galima perkelti į serverį.
 */

export function kopija(b: Byla): Byla {
  return structuredClone(b);
}

function irasas(b: Byla, dabar: Date, kas: ZurnaloIrasas['kas'], tekstas: string, matoTiekejas?: string): void {
  b.zurnalas.push({ laikas: dabar.toISOString(), kas, tekstas, ...(matoTiekejas && { matoTiekejas }) });
}

export interface NaujaByla {
  klientas: { vardas: string; telefonas: string };
  automobilis: Automobilis;
  miestas: string;
  specializacija: Specializacija;
  aprasymas: string;
  nuotraukos: string[];
}

export function sukurtiByla(n: NaujaByla, dabar: Date, demo = false): Byla {
  reikia(n.klientas.vardas.trim(), 'Įrašykite vardą.');
  reikia(normalizuotiNr(n.automobilis.valstybinisNr), 'Įrašykite valstybinį numerį.');
  reikia(n.automobilis.marke.trim() && n.automobilis.modelis.trim(), 'Įrašykite automobilio markę ir modelį.');
  reikia(Object.hasOwn(MIESTAI, n.miestas), 'Pasirinkite miestą.');
  reikia(SPECIALIZACIJOS.includes(n.specializacija), 'Pasirinkite sritį.');
  reikia(n.aprasymas.trim(), 'Aprašykite gedimą.');
  const vin = n.automobilis.vin?.trim().toUpperCase() || undefined;
  reikia(!vin || /^[A-HJ-NPR-Z0-9]{17}$/.test(vin), 'VIN turi būti 17 simbolių (be raidžių I, O, Q) arba palikite tuščią.');
  const b: Byla = {
    ...n,
    automobilis: { ...n.automobilis, vin, valstybinisNr: normalizuotiNr(n.automobilis.valstybinisNr) },
    id: naujasId(),
    versija: 0,
    sukurta: dabar.toISOString(),
    demo,
    busena: 'atvira',
    samatos: [],
    pakeitimai: [],
    irodymai: { pries: [], po: [], daliuNumeriai: {} },
    nuomones: [],
    daliuPasiulymai: [],
    zurnalas: [],
  };
  irasas(b, dabar, 'klientas', 'Sukurta remonto byla.');
  return b;
}

export function normalizuotiNr(nr: string): string {
  return nr.toUpperCase().replace(/[^\p{L}\p{N}]/gu, '');
}

/* Ribos saugo nuo klaidų įvedant ir nuo reikšmių, kurių nebeįmanoma tiksliai suskaičiuoti ar nuskaityti. */
const MAX_EILUCIU = 100;
const MAX_KIEKIS_X100 = 1_000_000;
export const MAX_KAINA_CT = 1_000_000_000;
const MAX_SUMA_CT = 10_000_000_000;
export const MAX_RIDA = 10_000_000;
const MAX_GARANTIJA_MEN = 120;
/* Ribos nuo neriboto augimo: kiekvienas įrašymas perrašo visą bylą. */
const MAX_SAMATOS_VERSIJU = 20;
const MAX_PASIULYMU = 10;
const MAX_PAKEITIMU = 30;
const MAX_IRODYMO_NUOTRAUKU = 20;
const MAX_METU_I_PRIEKI = 3;

const arSuma = (x: number) => Number.isSafeInteger(x) && x >= 0 && x <= MAX_SUMA_CT;
const arEilutesId = (id: string) => /^[\w-]{1,64}$/.test(id) && id !== '__proto__';

/** Visos bylos nuotraukų ID. */
export function bylosNuotraukos(b: Byla): string[] {
  return [
    ...b.nuotraukos, ...b.irodymai.pries, ...b.irodymai.po, ...b.pakeitimai.flatMap((p) => p.nuotraukos),
    ...(b.garantiniai ?? []).flatMap((g) => g.nuotraukos),
  ];
}

function tikrintiEilutes(eilutes: Eilute[]): void {
  reikia(eilutes.length > 0, 'Sąmatoje turi būti bent viena eilutė.');
  reikia(eilutes.length <= MAX_EILUCIU, `Daugiausia ${MAX_EILUCIU} eilučių.`);
  const ids = new Set<string>();
  for (const e of eilutes) {
    reikia(e.pavadinimas.trim(), 'Kiekviena eilutė turi turėti pavadinimą.');
    reikia(arEilutesId(e.id), 'Netinkamas eilutės identifikatorius.');
    reikia(!ids.has(e.id), 'Pasikartojanti eilutė.');
    ids.add(e.id);
    const [kiekis, kaina] =
      e.rusis === 'dalis' ? [e.kiekisX100, e.vienetoKainaCt] : [e.valandosX100, e.ikainisCt];
    reikia(Number.isSafeInteger(kiekis) && kiekis > 0, `„${e.pavadinimas}“: kiekis ar valandos turi būti daugiau už 0.`);
    reikia(kiekis <= MAX_KIEKIS_X100, `„${e.pavadinimas}“: per didelis kiekis ar valandos.`);
    reikia(Number.isSafeInteger(kaina) && kaina >= 0 && kaina <= MAX_KAINA_CT, `„${e.pavadinimas}“: neteisinga kaina.`);
    if (e.rusis === 'dalis') {
      reikia(['originali', 'analogas', 'naudota'].includes(e.daliesTipas), `„${e.pavadinimas}“: nurodykite dalies tipą.`);
    }
  }
  reikia(arSuma(suma(eilutes)), 'Per didelė bendra suma.');
}

export interface NaujaSamata {
  diagnoze: string;
  eilutes: Eilute[];
  galiojaIki: string;
  pabaigosData: string;
  garantija?: ZadamaGarantija;
}

function tikrintiDataNetoli(d: string, dabar: Date): void {
  const [metai, ...like] = vietineData(dabar).split('-');
  reikia(d <= [Number(metai) + MAX_METU_I_PRIEKI, ...like].join('-'), `Data per toli ateityje (daugiausia ${MAX_METU_I_PRIEKI} metai).`);
}

export function pateiktiSamata(byla: Byla, t: Tiekejas, s: NaujaSamata, dabar: Date): Byla {
  reikia(byla.busena === 'atvira', 'Ši byla sąmatų nebepriima.');
  reikia(galiTeiktiSamata(t.vaidmuo), 'Dalių tiekėjas sąmatų neteikia – jis siūlo dalis.');
  reikia(matoLentoje(byla, t), 'Užklausa ne jūsų specializacijos arba per toli.');
  reikia(s.diagnoze.trim(), 'Įrašykite diagnozę.');
  patikrintiToną(s.diagnoze);
  tikrintiEilutes(s.eilutes);
  const siandien = vietineData(dabar);
  reikia(arData(s.galiojaIki) && s.galiojaIki >= siandien, 'Sąmatos galiojimo data negali būti praeityje.');
  reikia(arData(s.pabaigosData) && s.pabaigosData >= siandien, 'Darbų pabaigos data negali būti praeityje.');
  tikrintiDataNetoli(s.galiojaIki, dabar);
  tikrintiDataNetoli(s.pabaigosData, dabar);
  reikia(
    [s.garantija?.dalimsMen, s.garantija?.darbuiMen]
      .every((x) => x === undefined || (Number.isSafeInteger(x) && x >= 0 && x <= MAX_GARANTIJA_MEN)),
    `Garantijos mėnesiai: sveikas skaičius nuo 0 iki ${MAX_GARANTIJA_MEN}.`,
  );
  reikia(byla.samatos.filter((x) => x.tiekejasId === t.id).length < MAX_SAMATOS_VERSIJU,
    `Daugiausia ${MAX_SAMATOS_VERSIJU} sąmatos versijų vienoje byloje.`);
  const b = kopija(byla);
  const buvo = b.samatos.filter((x) => x.tiekejasId === t.id && x.busena === 'aktyvi');
  buvo.forEach((x) => (x.busena = 'pakeista'));
  const samata = { ...structuredClone(s), id: naujasId(), tiekejasId: t.id, sukurta: dabar.toISOString(), busena: 'aktyvi' as const };
  b.samatos.push(samata);
  // Jei klientas prašė antros nuomonės dėl pakeistos versijos, rodoma nauja.
  if (buvo.some((x) => x.id === b.antraNuomone?.samataId)) b.antraNuomone!.samataId = samata.id;
  irasas(b, dabar, 'tiekejas', `${t.pavadinimas}: ${buvo.length ? 'atnaujinta' : 'pateikta'} sąmata ${eurai(suma(s.eilutes))}.`, t.id);
  return b;
}

/** matytaSumaCt – suma, kurią klientas matė ekrane spausdamas „Patvirtinu“. */
export function patvirtintiSamata(
  byla: Byla, samataId: string, matytaSumaCt: number, dabar: Date, noriSenuDaliu = false,
): Byla {
  reikiaSviezio(byla.busena === 'atvira', 'Sąmata šioje byloje jau patvirtinta arba byla uždaryta.');
  const b = kopija(byla);
  const s = b.samatos.find((x) => x.id === samataId);
  reikia(s, 'Sąmata nerasta.');
  reikiaSviezio(s.busena === 'aktyvi', 'Servisas šią sąmatą pakeitė. Peržiūrėkite naują.');
  reikia(s.galiojaIki >= vietineData(dabar), 'Sąmatos galiojimas baigėsi. Paprašykite naujos.');
  reikia(s.pabaigosData >= vietineData(dabar), 'Sąmatoje žadėta pabaigos data jau praėjo. Paprašykite atnaujintos sąmatos.');
  const sumaCt = suma(s.eilutes);
  reikiaSviezio(sumaCt === matytaSumaCt, 'Suma pasikeitė. Peržiūrėkite sąmatą iš naujo.');
  s.busena = 'patvirtinta';
  b.samatos.filter((x) => x.busena === 'aktyvi').forEach((x) => (x.busena = 'nepasirinkta'));
  b.patvirtinimas = {
    samataId,
    tiekejasId: s.tiekejasId,
    laikas: dabar.toISOString(),
    sumaCt,
    eilutes: structuredClone(s.eilutes),
    pabaigosData: s.pabaigosData,
    ...(s.garantija && { garantija: { ...s.garantija } }),
    ...(noriSenuDaliu && { noriSenuDaliu }),
  };
  b.busena = 'vykdoma';
  irasas(b, dabar, 'klientas', `Patvirtinta sąmata ${eurai(sumaCt)}, baigti iki ${s.pabaigosData}.${
    noriSenuDaliu ? ' Prašoma grąžinti senas dalis.' : ''}`, s.tiekejasId);
  return b;
}

/** Ar sąmatą dar galima patvirtinti. */
export function arGalioja(s: { galiojaIki: string; pabaigosData: string }, dabar: Date): boolean {
  const siandien = vietineData(dabar);
  return s.galiojaIki >= siandien && s.pabaigosData >= siandien;
}

export interface Galiojanti {
  eilutes: Eilute[];
  sumaCt: number;
  pabaigosData: string;
}

/** Tai, ką klientas šiuo metu yra patvirtinęs. */
export function galiojanti(b: Byla): Galiojanti | undefined {
  if (!b.patvirtinimas) return undefined;
  const p = [...b.pakeitimai].reverse().find((x) => x.busena === 'patvirtinta' || x.busena === 'automatinis');
  return p
    ? { eilutes: p.eilutes, sumaCt: p.naujaSumaCt, pabaigosData: p.pabaigosData }
    : { eilutes: b.patvirtinimas.eilutes, sumaCt: b.patvirtinimas.sumaCt, pabaigosData: b.patvirtinimas.pabaigosData };
}

export interface PakeitimoVertinimas {
  /** Kodėl reikia kliento patvirtinimo (tuščia – nereikia). */
  priezastys: string[];
  reikiaNuotraukos: boolean;
}

/**
 * Patvirtinimo reikia viskam, kas keičia sutartą darbą: papildomai, brangiau, mažesnė apimtis ar vėlesnė data.
 * Be patvirtinimo galima tik sumažinti kainą ar įkainį (arba paankstinti datą).
 * Nuotraukos reikia papildomam darbui ir brangimui.
 */
export function vertintiPakeitima(
  senos: Eilute[], naujos: Eilute[], senaData: string, naujaData: string,
): PakeitimoVertinimas {
  const priezastys: string[] = [];
  const mazinimai: string[] = [];
  const pagalId = new Map(senos.map((e) => [e.id, e]));
  for (const n of naujos) {
    const s = pagalId.get(n.id);
    if (!s || s.rusis !== n.rusis) {
      priezastys.push(`Nauja eilutė: ${n.pavadinimas}`);
      continue;
    }
    if (s.pavadinimas !== n.pavadinimas) priezastys.push(`Kitas pavadinimas: ${s.pavadinimas} → ${n.pavadinimas}`);
    if (s.rusis === 'dalis' && n.rusis === 'dalis') {
      if (s.daliesTipas !== n.daliesTipas) priezastys.push(`Kitas dalies tipas: ${n.pavadinimas}`);
      if (n.vienetoKainaCt > s.vienetoKainaCt) priezastys.push(`Brangsta dalis: ${n.pavadinimas}`);
      if (n.kiekisX100 > s.kiekisX100) priezastys.push(`Didesnis kiekis: ${n.pavadinimas}`);
      if (n.kiekisX100 < s.kiekisX100) mazinimai.push(`Mažesnis kiekis: ${n.pavadinimas}`);
    } else if (s.rusis === 'darbas' && n.rusis === 'darbas') {
      if (n.ikainisCt > s.ikainisCt) priezastys.push(`Didesnis įkainis: ${n.pavadinimas}`);
      if (n.valandosX100 > s.valandosX100) priezastys.push(`Daugiau valandų: ${n.pavadinimas}`);
      if (n.valandosX100 < s.valandosX100) mazinimai.push(`Mažiau valandų: ${n.pavadinimas}`);
    }
  }
  const naujiIds = new Set(naujos.map((e) => e.id));
  for (const s of senos) if (!naujiIds.has(s.id)) mazinimai.push(`Išbraukta: ${s.pavadinimas}`);
  // Apvalinimas negali padidinti sumos, jei nepadidėjo nei kiekis, nei kaina, todėl atskiro patikrinimo sumai nereikia.
  const reikiaNuotraukos = priezastys.length > 0;
  priezastys.push(...mazinimai);
  if (naujaData > senaData) priezastys.push(`Vėlesnė pabaigos data: ${naujaData}`);
  return { priezastys, reikiaNuotraukos };
}

function priskirtas(b: Byla, tiekejasId: string): void {
  reikia(b.busena === 'vykdoma' && b.patvirtinimas, 'Darbai šioje byloje nevykdomi.');
  reikia(b.patvirtinimas.tiekejasId === tiekejasId, 'Šį darbą vykdo kitas tiekėjas.');
}

export interface NaujasPakeitimas {
  priezastis: string;
  eilutes: Eilute[];
  pabaigosData: string;
  nuotraukos: string[];
}

export function siulytiPakeitima(byla: Byla, tiekejasId: string, n: NaujasPakeitimas, dabar: Date): Byla {
  priskirtas(byla, tiekejasId);
  reikia(!byla.pakeitimai.some((p) => p.busena === 'laukia'), 'Klientas dar neatsakė į ankstesnį pakeitimą.');
  tikrintiEilutes(n.eilutes);
  reikia(arData(n.pabaigosData), 'Neteisinga pabaigos data.');
  tikrintiDataNetoli(n.pabaigosData, dabar);
  reikia(byla.pakeitimai.length < MAX_PAKEITIMU, `Daugiausia ${MAX_PAKEITIMU} pakeitimų vienoje byloje.`);
  reikia(n.nuotraukos.length <= 10, 'Daugiausia 10 nuotraukų prie vieno pakeitimo.');
  const dabartine = galiojanti(byla)!;
  const v = vertintiPakeitima(dabartine.eilutes, n.eilutes, dabartine.pabaigosData, n.pabaigosData);
  const naujaSumaCt = suma(n.eilutes);
  reikia(
    v.priezastys.length > 0 || naujaSumaCt !== dabartine.sumaCt || n.pabaigosData !== dabartine.pabaigosData,
    'Niekas nepasikeitė.',
  );
  const automatinis = v.priezastys.length === 0;
  if (!automatinis) reikia(n.priezastis.trim(), 'Paaiškinkite, kodėl reikia pakeitimo.');
  if (v.reikiaNuotraukos) reikia(n.nuotraukos.length > 0, 'Papildomam darbui ar brangimui būtina nuotrauka.');
  const b = kopija(byla);
  b.pakeitimai.push({
    id: naujasId(),
    sukurta: dabar.toISOString(),
    priezastis: n.priezastis.trim(),
    nuotraukos: [...n.nuotraukos],
    ankstesnesEilutes: structuredClone(dabartine.eilutes),
    eilutes: structuredClone(n.eilutes),
    ankstesneSumaCt: dabartine.sumaCt,
    naujaSumaCt,
    ankstesnePabaigosData: dabartine.pabaigosData,
    pabaigosData: n.pabaigosData,
    busena: automatinis ? 'automatinis' : 'laukia',
  });
  const skirtumas = skirtumoTekstas(naujaSumaCt - dabartine.sumaCt);
  irasas(b, dabar, 'tiekejas', !automatinis
    ? `Prašoma patvirtinti pakeitimą (${skirtumas}), nauja suma ${eurai(naujaSumaCt)}.`
    : naujaSumaCt < dabartine.sumaCt
      ? `Atpiginta (${skirtumas}), nauja suma ${eurai(naujaSumaCt)}.`
      : `Paankstinta pabaigos data: ${n.pabaigosData}.`, tiekejasId);
  return b;
}

export function atsakytiIPakeitima(
  byla: Byla, pakeitimasId: string, patvirtinti: boolean, matytaSumaCt: number, dabar: Date,
): Byla {
  reikia(byla.busena === 'vykdoma', 'Darbai šioje byloje nevykdomi.');
  const b = kopija(byla);
  const p = b.pakeitimai.find((x) => x.id === pakeitimasId);
  reikiaSviezio(p && p.busena === 'laukia', 'Šis pakeitimas atsakymo nebelaukia.');
  reikiaSviezio(p.naujaSumaCt === matytaSumaCt, 'Suma pasikeitė. Peržiūrėkite iš naujo.');
  p.busena = patvirtinti ? 'patvirtinta' : 'atmesta';
  p.atsakyta = dabar.toISOString();
  if (patvirtinti) anuliuotiNumerius(b, p, dabar);
  irasas(b, dabar, 'klientas', patvirtinti
    ? `Pakeitimas patvirtintas: ${eurai(p.naujaSumaCt)}.`
    : `Pakeitimas atmestas. Lieka patvirtinta ${eurai(p.ankstesneSumaCt)}.`, b.patvirtinimas!.tiekejasId);
  return b;
}

/** Kai eilutėje patvirtinama kita dalis, ankstesnis jos numeris nebegalioja. */
function anuliuotiNumerius(b: Byla, p: Byla['pakeitimai'][number], dabar: Date): void {
  for (const nauja of p.eilutes) {
    const sena = p.ankstesnesEilutes.find((e) => e.id === nauja.id);
    const ta = sena && sena.rusis === nauja.rusis && sena.pavadinimas === nauja.pavadinimas
      && (sena.rusis !== 'dalis' || nauja.rusis !== 'dalis' || sena.daliesTipas === nauja.daliesTipas);
    if (!ta && Object.hasOwn(b.irodymai.daliuNumeriai, nauja.id)) {
      irasas(b, dabar, 'sistema', `Pasikeitus daliai, anuliuotas jos numeris: ${b.irodymai.daliuNumeriai[nauja.id]}`, b.patvirtinimas!.tiekejasId);
      delete b.irodymai.daliuNumeriai[nauja.id];
    }
  }
}

const SENOS = { grazintos: 'grąžintos', negrazintos: 'negrąžintos', netaikoma: 'netaikoma' };

export interface NaujiIrodymai {
  pries: string[];
  po: string[];
  rida?: number;
  senosDalys?: SenosDalys;
  daliuNumeriai: Record<string, string>;
}

/** Nuotraukos tik pridedamos – įkeltų pašalinti negalima. */
export function irasytiIrodymus(byla: Byla, tiekejasId: string, n: NaujiIrodymai, dabar: Date): Byla {
  priskirtas(byla, tiekejasId);
  if (n.rida !== undefined) reikia(Number.isSafeInteger(n.rida) && n.rida >= 0 && n.rida <= MAX_RIDA, 'Neteisinga rida.');
  reikia(Object.keys(n.daliuNumeriai).every(arEilutesId), 'Netinkamas eilutės identifikatorius.');
  reikia(byla.irodymai.pries.length + n.pries.length <= MAX_IRODYMO_NUOTRAUKU
    && byla.irodymai.po.length + n.po.length <= MAX_IRODYMO_NUOTRAUKU,
    `Daugiausia ${MAX_IRODYMO_NUOTRAUKU} nuotraukų „prieš“ ir ${MAX_IRODYMO_NUOTRAUKU} „po“.`);
  const eilutes = new Set((galiojanti(byla)?.eilutes ?? []).map((e) => e.id));
  const b = kopija(byla);
  const i: Irodymai = b.irodymai;
  // Pakeistos reikšmės lieka žurnale – įrodymų negalima tyliai perrašyti.
  const pakeista: string[] = [];
  i.pries.push(...n.pries);
  i.po.push(...n.po);
  if (n.rida !== undefined) {
    if (i.rida !== undefined && i.rida !== n.rida) pakeista.push(`Rida: ${i.rida} → ${n.rida}`);
    i.rida = n.rida;
  }
  if (n.senosDalys) {
    if (i.senosDalys && i.senosDalys !== n.senosDalys) pakeista.push(`Senos dalys: ${SENOS[i.senosDalys]} → ${SENOS[n.senosDalys]}`);
    i.senosDalys = n.senosDalys;
  }
  for (const [id, nr] of Object.entries(n.daliuNumeriai)) {
    if (!nr.trim() || !eilutes.has(id)) continue;
    const senas = Object.hasOwn(i.daliuNumeriai, id) ? i.daliuNumeriai[id] : undefined;
    if (senas && senas !== nr.trim()) pakeista.push(`Dalies numeris: ${senas} → ${nr.trim()}`);
    i.daliuNumeriai[id] = nr.trim();
  }
  irasas(b, dabar, 'tiekejas', ['Atnaujinti įrodymai.', ...pakeista].join(' '), tiekejasId);
  return b;
}

export function trukstaIrodymu(b: Byla): string[] {
  const t: string[] = [];
  const i = b.irodymai;
  if (!i.pries.length) t.push('nuotraukos „prieš“');
  if (!i.po.length) t.push('nuotraukos „po“');
  if (i.rida === undefined) t.push('ridos');
  const eilutes = galiojanti(b)?.eilutes ?? [];
  if (!i.senosDalys) t.push('žymos apie senas dalis');
  else if (i.senosDalys === 'netaikoma' && eilutes.some((e) => e.rusis === 'dalis')) {
    t.push('žymos apie senas dalis („netaikoma“ netinka, kai dalys keičiamos)');
  }
  for (const e of eilutes) {
    if (e.rusis === 'dalis' && !(Object.hasOwn(i.daliuNumeriai, e.id) && i.daliuNumeriai[e.id])) t.push(`dalies numerio: ${e.pavadinimas}`);
  }
  return t;
}

/** Kur suteikta garantija trumpesnė, nei žadėta patvirtintoje sąmatoje. */
export function trumpesneUzZadeta(b: Byla): string[] {
  const z = b.patvirtinimas?.garantija;
  const g = b.uzbaigimas?.garantija;
  if (!z || !g) return [];
  return ([['dalims', z.dalimsMen, g.dalimsMen], ['darbui', z.darbuiMen, g.darbuiMen]] as const)
    .filter(([, zadeta, suteikta]) => zadeta !== undefined && suteikta < zadeta)
    .map(([kam, zadeta, suteikta]) => `${kam}: žadėta ${zadeta} mėn., suteikta ${suteikta} mėn.`);
}

export interface Uzbaigti {
  galutineSumaCt: number;
  garantija: Garantija;
  /** Patvirtinta suma, kurią servisas matė ekrane. */
  matytaPatvirtintaCt?: number;
}

export function uzbaigti(byla: Byla, tiekejasId: string, u: Uzbaigti, dabar: Date): Byla {
  priskirtas(byla, tiekejasId);
  reikiaSviezio(!byla.pakeitimai.some((p) => p.busena === 'laukia'), 'Yra kliento neatsakytas pakeitimas.');
  reikiaSviezio(
    u.matytaPatvirtintaCt === undefined || u.matytaPatvirtintaCt === galiojanti(byla)!.sumaCt,
    'Patvirtinta suma pasikeitė. Peržiūrėkite ir užbaikite iš naujo.',
  );
  const truksta = trukstaIrodymu(byla);
  reikia(truksta.length === 0, `Trūksta: ${truksta.join(', ')}.`);
  reikia(arSuma(u.galutineSumaCt), 'Neteisinga galutinė suma.');
  const g = u.garantija;
  reikia(
    [g.dalimsMen, g.darbuiMen].every((x) => Number.isSafeInteger(x) && x >= 0 && x <= MAX_GARANTIJA_MEN),
    `Garantijos mėnesiai: sveikas skaičius nuo 0 iki ${MAX_GARANTIJA_MEN} (0 – garantija nesuteikiama).`,
  );
  reikia(g.kmRiba === undefined || (Number.isSafeInteger(g.kmRiba) && g.kmRiba >= 0 && g.kmRiba <= MAX_RIDA), 'Neteisinga garantijos ridos riba.');
  const b = kopija(byla);
  const dabartine = galiojanti(b)!;
  const skirtumasCt = u.galutineSumaCt - dabartine.sumaCt;
  b.uzbaigimas = {
    laikas: dabar.toISOString(),
    galutineSumaCt: u.galutineSumaCt,
    patvirtintaSumaCt: dabartine.sumaCt,
    skirtumasCt,
    laiku: vietineData(dabar) <= dabartine.pabaigosData,
    garantija: structuredClone(g),
  };
  b.busena = 'uzbaigta';
  irasas(b, dabar, 'tiekejas', `Darbai užbaigti. Galutinė suma ${eurai(u.galutineSumaCt)}.`, tiekejasId);
  irasas(b, dabar, 'sistema', skirtumasCt > 0
    ? `Galutinė suma viršija patvirtintą ${eurai(skirtumasCt)}. Šio skirtumo klientas nepatvirtino.`
    : 'Galutinė suma neviršija patvirtintos.', tiekejasId);
  return b;
}

export function nurodytiSumoketaSuma(byla: Byla, sumaCt: number, dabar: Date): Byla {
  reikia(byla.busena === 'uzbaigta' && byla.uzbaigimas, 'Darbai dar neužbaigti.');
  reikia(arSuma(sumaCt), 'Neteisinga suma.');
  const b = kopija(byla);
  b.uzbaigimas!.klientoNurodytaSumaCt = sumaCt;
  irasas(b, dabar, 'klientas', `Kliento nurodyta paprašyta sumokėti suma: ${eurai(sumaCt)}.`, b.patvirtinimas!.tiekejasId);
  return b;
}

export function atsaukti(byla: Byla, dabar: Date): Byla {
  reikia(byla.busena === 'atvira', 'Atšaukti galima tik iki sąmatos patvirtinimo.');
  const b = kopija(byla);
  b.busena = 'atsaukta';
  irasas(b, dabar, 'klientas', 'Užklausa atšaukta.');
  return b;
}

export function prasytiAntrosNuomones(byla: Byla, samataId: string, rodytiSamata: boolean, dabar: Date): Byla {
  reikia(byla.busena === 'atvira', 'Antros nuomonės prašoma iki sąmatos patvirtinimo.');
  reikia(byla.samatos.some((s) => s.id === samataId && s.busena === 'aktyvi'), 'Sąmata nerasta.');
  const b = kopija(byla);
  b.antraNuomone = { samataId, laikas: dabar.toISOString(), rodytiSamata };
  irasas(b, dabar, 'klientas', 'Paprašyta antros nuomonės dėl sąmatos.');
  return b;
}

export function pateiktiNuomone(byla: Byla, t: Tiekejas, tekstas: string, dabar: Date): Byla {
  reikia(byla.antraNuomone, 'Antros nuomonės neprašoma.');
  reikia(galiTeiktiSamata(t.vaidmuo), 'Dalių tiekėjas antros nuomonės neteikia.');
  reikia(matoLentoje(byla, t), 'Užklausa ne jūsų specializacijos, per toli arba jau uždaryta.');
  const pirma = byla.samatos.find((s) => s.id === byla.antraNuomone!.samataId);
  reikia(pirma?.tiekejasId !== t.id, 'Antrą nuomonę turi pateikti kitas tiekėjas.');
  reikia(tekstas.trim(), 'Įrašykite nuomonę.');
  patikrintiToną(tekstas);
  const { samataId } = byla.antraNuomone;
  reikia(!byla.nuomones.some((n) => n.tiekejasId === t.id && n.samataId === samataId), 'Jūs jau pateikėte nuomonę dėl šios sąmatos.');
  const b = kopija(byla);
  b.nuomones.push({ id: naujasId(), tiekejasId: t.id, samataId, laikas: dabar.toISOString(), tekstas: tekstas.trim() });
  irasas(b, dabar, 'tiekejas', `${t.pavadinimas}: pateikta antra nuomonė.`, t.id);
  return b;
}

export function pasiulytiDali(
  byla: Byla, t: Tiekejas, p: Omit<DaliesPasiulymas, 'id' | 'tiekejasId' | 'laikas'>, dabar: Date,
): Byla {
  reikia(t.vaidmuo === 'dalys', 'Dalis siūlo dalių tiekėjai.');
  reikia(matoLentoje(byla, t), 'Užklausa ne jūsų specializacijos, per toli arba jau uždaryta.');
  reikia(p.pavadinimas.trim(), 'Įrašykite dalies pavadinimą.');
  reikia(['originali', 'analogas', 'naudota'].includes(p.daliesTipas), 'Nurodykite dalies tipą.');
  reikia(Number.isSafeInteger(p.kainaCt) && p.kainaCt >= 0 && p.kainaCt <= MAX_KAINA_CT, 'Neteisinga kaina.');
  reikia(byla.daliuPasiulymai.filter((x) => x.tiekejasId === t.id).length < MAX_PASIULYMU,
    `Daugiausia ${MAX_PASIULYMU} pasiūlymų vienoje byloje.`);
  const b = kopija(byla);
  b.daliuPasiulymai.push({ ...p, id: naujasId(), tiekejasId: t.id, laikas: dabar.toISOString() });
  irasas(b, dabar, 'tiekejas', `${t.pavadinimas}: pasiūlyta dalis „${p.pavadinimas}“.`, t.id);
  return b;
}

export function palikti(byla: Byla, tekstas: string, dabar: Date): Byla {
  reikia(byla.busena === 'uzbaigta', 'Komentuoti galima tik užbaigtus darbus.');
  // Tiekėjo paaiškinimas be komentaro neatima kliento teisės komentuoti.
  reikia(!byla.atsiliepimas?.tekstas, 'Komentaras jau paliktas.');
  reikia(tekstas.trim(), 'Įrašykite komentarą.');
  patikrintiToną(tekstas);
  const b = kopija(byla);
  const ankstesnis = b.atsiliepimas?.atsakymas;
  if (ankstesnis) {
    // Kad tiekėjas galėtų atsakyti į patį komentarą; ankstesnis tekstas išlieka žurnale.
    irasas(b, dabar, 'sistema', `Tiekėjo paaiškinimas iki komentaro: ${ankstesnis.tekstas}`, b.patvirtinimas!.tiekejasId);
  }
  b.atsiliepimas = { tekstas: tekstas.trim(), laikas: dabar.toISOString() };
  irasas(b, dabar, 'klientas', 'Paliktas komentaras.', b.patvirtinimas!.tiekejasId);
  return b;
}

/** Paprasta patikra, ne garantija: atpažįsta tik byloje įrašytus duomenis, parašytus be iškraipymų. */
function yraKlientoDuomenu(b: Byla, tekstas: string): boolean {
  const mazosios = (s: string) => s.toLocaleLowerCase('lt');
  const zodziai = (s: string) => mazosios(s).split(/[^\p{L}\p{N}]+/u).filter((z) => z.length >= 3);
  const vientisas = (s: string) => mazosios(s).replace(/[^\p{L}\p{N}]/gu, '');
  const tekste = new Set(zodziai(tekstas));
  if (zodziai(b.klientas.vardas).some((z) => tekste.has(z))) return true;
  // Paskutiniai 8 skaitmenys sutampa ir rašant +370…, ir 8…
  const telefonas = b.klientas.telefonas.replace(/\D/g, '').slice(-8);
  if (telefonas.length >= 6 && tekstas.replace(/[\s\-().\/]/g, '').includes(telefonas)) return true;
  return [b.automobilis.valstybinisNr, b.automobilis.vin ?? '']
    .map(vientisas).some((x) => x.length >= 4 && vientisas(tekstas).includes(x));
}

export function atsakyti(byla: Byla, tiekejasId: string, tekstas: string, dabar: Date): Byla {
  reikia(byla.busena === 'uzbaigta' && byla.patvirtinimas?.tiekejasId === tiekejasId, 'Atsakyti gali tik darbą atlikęs tiekėjas.');
  // Nuasmenintoje byloje nebėra su kuo palyginti, ar atsakyme neatskleidžiami kliento duomenys.
  reikia(!byla.nuasmeninta, 'Kliento duomenys ištrinti – atsakyti nebegalima.');
  reikia(tekstas.trim(), 'Įrašykite atsakymą.');
  patikrintiToną(tekstas);
  reikia(!yraKlientoDuomenu(byla, tekstas),
    'Atsakymas matomas visiems, todėl jame negali būti kliento asmens duomenų: vardo, telefono, valstybinio numerio ar VIN.');
  const b = kopija(byla);
  const laikas = dabar.toISOString();
  // Atsakyti galima ir be kliento komentaro – pvz., paaiškinti sumų skirtumą.
  b.atsiliepimas ??= { tekstas: '', laikas };
  reikia(!b.atsiliepimas.atsakymas, 'Jau atsakyta.');
  b.atsiliepimas.atsakymas = { tekstas: tekstas.trim(), laikas };
  irasas(b, dabar, 'tiekejas', 'Pateiktas atsakymas.', tiekejasId);
  return b;
}

/** Ko iš kliento dar laukiama: atsakymo į pakeitimą ar sąmatos patvirtinimo. */
export function laukiaKliento(b: Byla, dabar: Date): 'pakeitimas' | 'samata' | undefined {
  if (b.nuasmeninta) return undefined;
  if (b.busena === 'vykdoma' && b.pakeitimai.some((p) => p.busena === 'laukia')) return 'pakeitimas';
  if (b.busena === 'atvira' && b.samatos.some((s) => s.busena === 'aktyvi' && arGalioja(s, dabar))) return 'samata';
  return undefined;
}

/* ---------- Garantiniai kreipiniai ---------- */

const MAX_KREIPINIU = 10;
const MAX_ZINUCIU = 30;

export const atviraGarantija = (b: Byla): GarantinisKreipinys | undefined => b.garantiniai?.find((g) => !g.uzdarytas);

/** Iki kada galioja tiekėjo nurodyta garantija. Įstatyminės teisės gali būti platesnės (patikrinti). */
export function garantijosTerminai(b: Byla): { dalimsIki?: string; darbuiIki?: string; kmIki?: number } {
  const u = b.uzbaigimas;
  if (!u) return {};
  const po = (men: number) => {
    const d = new Date(vietineData(new Date(u.laikas)) + 'T00:00:00Z');
    d.setUTCMonth(d.getUTCMonth() + men);
    return d.toISOString().slice(0, 10);
  };
  const { dalimsMen, darbuiMen, kmRiba } = u.garantija;
  return {
    ...(dalimsMen && { dalimsIki: po(dalimsMen) }),
    ...(darbuiMen && { darbuiIki: po(darbuiMen) }),
    ...(kmRiba !== undefined && b.irodymai.rida !== undefined && { kmIki: b.irodymai.rida + kmRiba }),
  };
}

export interface NaujasKreipinys {
  aprasymas: string;
  rida?: number;
  nuotraukos: string[];
}

function tikrintiZinute(tekstas: string, truksta: string): string {
  reikia(tekstas.trim(), truksta);
  reikia(tekstas.length <= 2000, 'Tekstas per ilgas (iki 2000 ženklų).');
  patikrintiToną(tekstas);
  return tekstas.trim();
}

/** Pranešti galima ir pasibaigus garantijai: ar ji dar taikoma, sprendžia ne programa. */
export function pranestiGarantini(byla: Byla, n: NaujasKreipinys, dabar: Date): Byla {
  reikia(byla.busena === 'uzbaigta' && !byla.nuasmeninta, 'Garantinį kreipinį galima pateikti tik dėl užbaigto darbo.');
  reikiaSviezio(!atviraGarantija(byla), 'Atviras kreipinys jau yra – papildykite jį.');
  reikia((byla.garantiniai?.length ?? 0) < MAX_KREIPINIU, `Daugiausia ${MAX_KREIPINIU} kreipinių vienoje byloje.`);
  const aprasymas = tikrintiZinute(n.aprasymas, 'Aprašykite, kas negerai.');
  if (n.rida !== undefined) reikia(Number.isSafeInteger(n.rida) && n.rida >= 0 && n.rida <= MAX_RIDA, 'Neteisinga rida.');
  reikia(n.nuotraukos.length <= 4, 'Daugiausia 4 nuotraukos.');
  const b = kopija(byla);
  (b.garantiniai ??= []).push({
    id: naujasId(), sukurta: dabar.toISOString(), aprasymas, nuotraukos: [...n.nuotraukos], zinutes: [],
    ...(n.rida !== undefined && { rida: n.rida }),
  });
  irasas(b, dabar, 'klientas', 'Pateiktas garantinis kreipinys.', b.patvirtinimas!.tiekejasId);
  return b;
}

function keistiKreipini(byla: Byla, id: string, f: (g: GarantinisKreipinys, b: Byla) => void): Byla {
  const b = kopija(byla);
  const g = b.garantiniai?.find((x) => x.id === id);
  reikia(g, 'Kreipinys nerastas.');
  reikiaSviezio(!g.uzdarytas, 'Šis kreipinys jau uždarytas.');
  f(g, b);
  reikia(g.zinutes.length <= MAX_ZINUCIU, `Daugiausia ${MAX_ZINUCIU} žinučių viename kreipinyje.`);
  return b;
}

const SPRENDIMAI = { priimta: 'priima', apziura: 'kviečia apžiūrai', atmesta: 'nepriima' } as const;

export function atsakytiGarantini(
  byla: Byla, tiekejasId: string, id: string, a: { sprendimas: GarantinisSprendimas; tekstas: string }, dabar: Date,
): Byla {
  reikia(byla.patvirtinimas?.tiekejasId === tiekejasId, 'Atsakyti gali tik darbą atlikęs tiekėjas.');
  reikia(Object.hasOwn(SPRENDIMAI, a.sprendimas), 'Pasirinkite sprendimą.');
  const tekstas = tikrintiZinute(a.tekstas, 'Paaiškinkite sprendimą.');
  return keistiKreipini(byla, id, (g, b) => {
    g.zinutes.push({ laikas: dabar.toISOString(), kas: 'tiekejas', tekstas, sprendimas: a.sprendimas });
    irasas(b, dabar, 'tiekejas', `Atsakyta į garantinį kreipinį: servisas ${SPRENDIMAI[a.sprendimas]}.`, tiekejasId);
  });
}

export function papildytiGarantini(byla: Byla, id: string, tekstas: string, dabar: Date): Byla {
  const t = tikrintiZinute(tekstas, 'Įrašykite žinutę.');
  return keistiKreipini(byla, id, (g, b) => {
    g.zinutes.push({ laikas: dabar.toISOString(), kas: 'klientas', tekstas: t });
    irasas(b, dabar, 'klientas', 'Papildytas garantinis kreipinys.', b.patvirtinimas!.tiekejasId);
  });
}

/** Uždaro tik klientas – tiekėjas negali „išspręsti“ kliento skundo už jį. */
export function uzdarytiGarantini(byla: Byla, id: string, dabar: Date): Byla {
  return keistiKreipini(byla, id, (g, b) => {
    g.uzdarytas = dabar.toISOString();
    irasas(b, dabar, 'klientas', 'Garantinis kreipinys uždarytas.', b.patvirtinimas!.tiekejasId);
  });
}

