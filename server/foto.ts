/**
 * Pašalina nuotraukų metaduomenis (vietą, laiką, įrenginį, komentarus) be išorinių bibliotekų.
 * Paliekama tik tai, ko reikia vaizdui parodyti. Kartu patikrinama, kad tai tikrai nurodyto tipo paveikslėlis.
 */
import { DalykineKlaida, reikia } from '../src/domain/pagalbines';

const blogas = () => new DalykineKlaida('Netinkama ar sugadinta nuotrauka.');

export function isvalytiNuotrauka(dataUrl: string): string {
  const m = /^data:image\/(jpeg|png|webp|gif);base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
  reikia(m, 'Netinkamas nuotraukos formatas.');
  const valyti = { jpeg, png, webp, gif }[m[1] as 'jpeg' | 'png' | 'webp' | 'gif'];
  const svaru = valyti(Buffer.from(m[2]!, 'base64'));
  return `data:image/${m[1]};base64,${svaru.toString('base64')}`;
}

/** Kraštinės riba: mažas failas, pasiskelbęs milžinišku, užimtų visą žiūrinčiojo telefono atmintį. */
const MAX_KRASTINE = 12_000;
function tikrintiDydi(plotis: number, aukstis: number): void {
  reikia(plotis <= MAX_KRASTINE && aukstis <= MAX_KRASTINE, `Nuotrauka per didelė: daugiausia ${MAX_KRASTINE} taškų kraštinė.`);
}

/** Ištrauka, kuri privalo tilpti faile. */
function dalis(x: Buffer, nuo: number, ilgis: number): Buffer {
  if (ilgis < 0 || nuo + ilgis > x.length) throw blogas();
  return x.subarray(nuo, nuo + ilgis);
}

/* ---------- JPEG ---------- */

const prasideda = (x: Buffer, t: string) => x.subarray(0, t.length).toString('latin1') === t;

/** EXIF pasukimo žyma – be jos telefono nuotrauka būtų rodoma ant šono. */
function pasukimas(app1: Buffer): number {
  if (!prasideda(app1, 'Exif\0\0') || app1.length < 16) return 1;
  const t = app1.subarray(6);
  const le = prasideda(t, 'II');
  const u16 = (p: number) => (p + 2 <= t.length ? (le ? t.readUInt16LE(p) : t.readUInt16BE(p)) : 0);
  const u32 = (p: number) => (p + 4 <= t.length ? (le ? t.readUInt32LE(p) : t.readUInt32BE(p)) : 0);
  const ifd = u32(4);
  // Įrašų skaičius imamas iš failo, todėl ribojamas tuo, kiek jų iš tikrųjų telpa.
  const irasu = Math.min(u16(ifd), Math.max(0, Math.floor((t.length - ifd - 2) / 12)));
  for (let n = 0; n < irasu; n++) {
    const irasas = ifd + 2 + n * 12;
    if (u16(irasas) === 0x0112) {
      const v = u16(irasas + 8);
      return v >= 1 && v <= 8 ? v : 1;
    }
  }
  return 1;
}

const tikPasukimas = (v: number) => Buffer.from([
  0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8,
  0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, v, 0, 0, 0, 0, 0, 0,
]);

function jpeg(x: Buffer): Buffer {
  if (x[0] !== 0xff || x[1] !== 0xd8) throw blogas();
  const dalys: Buffer[] = [x.subarray(0, 2)];
  let p = 2;
  let kryptis = 1;
  let skaitytasExif = false;
  let turiVaizda = false;
  while (p < x.length) {
    if (x[p] !== 0xff) throw blogas();
    while (x[p + 1] === 0xff) p++;
    const zyma = x[p + 1];
    if (zyma === undefined) break;
    if (zyma === 0xd9) break;
    if (zyma === 0x01 || (zyma >= 0xd0 && zyma <= 0xd7)) {
      dalys.push(dalis(x, p, 2));
      p += 2;
      continue;
    }
    const ilgis = dalis(x, p + 2, 2).readUInt16BE(0);
    if (ilgis < 2) throw blogas();
    const segmentas = dalis(x, p, ilgis + 2);
    const turinys = segmentas.subarray(4);
    p += ilgis + 2;
    if (zyma === 0xe1 && !skaitytasExif && prasideda(turinys, 'Exif\0\0')) {
      skaitytasExif = true;
      kryptis = pasukimas(turinys);
    }
    const programos = zyma >= 0xe0 && zyma <= 0xef;
    const reikalingas = (zyma === 0xe0 && prasideda(turinys, 'JFIF\0'))
      || (zyma === 0xe2 && prasideda(turinys, 'ICC_PROFILE\0'))
      || (zyma === 0xee && prasideda(turinys, 'Adobe'));
    // Paliekamos tik vaizdui reikalingos žymos: kadrai ir lentelės (C0–CF, DA–DF, be rezervuotos C8).
    const vaizdo = (zyma >= 0xc0 && zyma <= 0xcf && zyma !== 0xc8) || (zyma >= 0xda && zyma <= 0xdf);
    if (programos ? !reikalingas : !vaizdo) continue;
    const kadras = vaizdo && zyma <= 0xcf && zyma !== 0xc4 && zyma !== 0xcc;
    if (kadras && turinys.length >= 5) tikrintiDydi(turinys.readUInt16BE(3), turinys.readUInt16BE(1));
    dalys.push(segmentas);
    if (zyma === 0xda) {
      // Suspausti vaizdo duomenys iki kitos žymos (FF00 ir RSTn yra duomenų dalis).
      turiVaizda = true;
      let g = p;
      while (g < x.length && !(x[g] === 0xff && x[g + 1] !== 0 && !(x[g + 1]! >= 0xd0 && x[g + 1]! <= 0xd7))) g++;
      dalys.push(x.subarray(p, g));
      p = g;
    }
  }
  if (!turiVaizda) throw blogas();
  if (kryptis !== 1) dalys.splice(dalys[1]?.[1] === 0xe0 ? 2 : 1, 0, tikPasukimas(kryptis));
  return Buffer.concat([...dalys, Buffer.from([0xff, 0xd9])]);
}

/* ---------- PNG ---------- */

const PNG_PARASAS = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_REIKALINGI = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'iCCP', 'sBIT', 'bKGD', 'pHYs', 'acTL', 'fcTL', 'fdAT']);

function png(x: Buffer): Buffer {
  if (!x.subarray(0, 8).equals(PNG_PARASAS)) throw blogas();
  const dalys: Buffer[] = [PNG_PARASAS];
  const rasta = new Set<string>();
  let p = 8;
  while (!rasta.has('IEND')) {
    const ilgis = dalis(x, p, 4).readUInt32BE(0);
    const gabalas = dalis(x, p, ilgis + 12);
    const tipas = gabalas.subarray(4, 8).toString('latin1');
    if (!rasta.size) {
      if (tipas !== 'IHDR' || ilgis !== 13) throw blogas();
      tikrintiDydi(gabalas.readUInt32BE(8), gabalas.readUInt32BE(12));
    }
    if (tipas === 'IEND' && ilgis !== 0) throw blogas();
    rasta.add(tipas);
    if (PNG_REIKALINGI.has(tipas)) dalys.push(gabalas);
    p += ilgis + 12;
  }
  if (!rasta.has('IDAT')) throw blogas();
  return Buffer.concat(dalys);
}

/* ---------- WebP ---------- */

/** RIFF gabalas: tipas, ilgis, turinys ir lygiavimo baitas. */
function riff(tipas: string, turinys: Buffer): Buffer {
  const antraste = Buffer.alloc(8);
  antraste.write(tipas, 'latin1');
  antraste.writeUInt32LE(turinys.length, 4);
  return Buffer.concat([antraste, turinys, Buffer.alloc(turinys.length % 2)]);
}

/** Animacijos kadras turi savo gabalus – paliekami tik vaizdo. */
function kadras(t: Buffer): Buffer {
  const dalys = [dalis(t, 0, 16)];
  for (let p = 16; p + 8 <= t.length;) {
    const tipas = t.subarray(p, p + 4).toString('latin1');
    const ilgis = t.readUInt32LE(p + 4);
    const turinys = dalis(t, p + 8, ilgis);
    p += 8 + ilgis + (ilgis % 2);
    if (tipas === 'VP8 ' || tipas === 'VP8L' || tipas === 'ALPH') dalys.push(riff(tipas, turinys));
  }
  return Buffer.concat(dalys);
}

const WEBP_REIKALINGI = new Set(['VP8 ', 'VP8L', 'VP8X', 'ICCP', 'ANIM', 'ANMF', 'ALPH']);

function webp(x: Buffer): Buffer {
  if (!prasideda(x, 'RIFF') || x.subarray(8, 12).toString('latin1') !== 'WEBP') throw blogas();
  const galas = x.readUInt32LE(4) + 8;
  if (galas > x.length) throw blogas();
  const dalys: Buffer[] = [];
  let turiVaizda = false;
  for (let p = 12; p + 8 <= galas;) {
    const tipas = x.subarray(p, p + 4).toString('latin1');
    const ilgis = dalis(x, p + 4, 4).readUInt32LE(0);
    const turinys = dalis(x, p + 8, ilgis);
    p += 8 + ilgis + (ilgis % 2);
    if (!WEBP_REIKALINGI.has(tipas)) continue;
    const kopija = tipas === 'ANMF' ? kadras(turinys) : Buffer.from(turinys);
    if (tipas === 'VP8X' && kopija.length >= 10) {
      kopija[0] = kopija[0]! & ~0x0c; // žymos „yra EXIF“ ir „yra XMP“
      tikrintiDydi(kopija.readUIntLE(4, 3) + 1, kopija.readUIntLE(7, 3) + 1);
    }
    if (tipas === 'VP8 ' || tipas === 'VP8L' || tipas === 'ANMF') turiVaizda = true;
    dalys.push(riff(tipas, kopija));
  }
  if (!turiVaizda) throw blogas();
  const kunas = Buffer.concat([Buffer.from('WEBP', 'latin1'), ...dalys]);
  const pradzia = Buffer.alloc(8);
  pradzia.write('RIFF', 'latin1');
  pradzia.writeUInt32LE(kunas.length, 4);
  return Buffer.concat([pradzia, kunas]);
}

/* ---------- GIF ---------- */

function gif(x: Buffer): Buffer {
  if (!prasideda(x, 'GIF87a') && !prasideda(x, 'GIF89a')) throw blogas();
  const spalvos = (vele: number) => (vele & 0x80 ? 3 * 2 ** ((vele & 7) + 1) : 0);
  const antraste = 13 + spalvos(dalis(x, 10, 1)[0]!);
  tikrintiDydi(dalis(x, 6, 4).readUInt16LE(0), dalis(x, 6, 4).readUInt16LE(2));
  const dalys: Buffer[] = [dalis(x, 0, antraste)];
  let p = antraste;
  let turiVaizda = false;
  const poBloku = (nuo: number) => {
    let g = nuo;
    for (let n = dalis(x, g, 1)[0]!; n; n = dalis(x, g, 1)[0]!) g += n + 1;
    return g + 1;
  };
  for (;;) {
    const zyma = dalis(x, p, 1)[0];
    if (zyma === 0x3b) break;
    let g: number;
    let palikti = true;
    if (zyma === 0x2c) {
      g = poBloku(p + 10 + spalvos(dalis(x, p + 9, 1)[0]!) + 1);
      turiVaizda = true;
    } else if (zyma === 0x21) {
      const rusis = dalis(x, p + 1, 1)[0];
      g = poBloku(p + 2);
      const programa = x.subarray(p + 3, p + 14).toString('latin1');
      // Tik tikslios formos blokai: papildomuose poblokiuose galima paslėpti bet ką.
      const kartojimas = rusis === 0xff && (programa === 'NETSCAPE2.0' || programa === 'ANIMEXTS1.0')
        && g - p === 19 && x[p + 2] === 11 && x[p + 14] === 3 && x[p + 15] === 1;
      palikti = (rusis === 0xf9 && g - p === 8 && x[p + 2] === 4) || kartojimas;
    } else {
      throw blogas();
    }
    if (palikti) dalys.push(dalis(x, p, g - p));
    p = g;
  }
  if (!turiVaizda) throw blogas();
  return Buffer.concat([...dalys, Buffer.from([0x3b])]);
}
