/** Maži tikri paveikslėliai su metaduomenimis, sudėti baitas po baito. */
import { crc32, deflateSync } from 'node:zlib';

export const SLAPTA = 'SLAPTA-GPS-54.6872N';

const b = (...x: (number | number[] | string | Buffer)[]) =>
  Buffer.concat(x.map((v) => (Buffer.isBuffer(v) ? v : Buffer.from(typeof v === 'number' ? [v] : (v as any)))));
const u16 = (n: number) => [n >> 8, n & 255];
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const le32 = (n: number) => u32(n).reverse();

export const url = (tipas: string, x: Buffer) => `data:image/${tipas};base64,${x.toString('base64')}`;
export const baitai = (dataUrl: string) => Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');

const segmentas = (zyma: number, turinys: Buffer) => b(0xff, zyma, u16(turinys.length + 2), turinys);
/** EXIF su orientacija (6 = pasukta 90°) ir „GPS“ tekstu po IFD. */
const exif = b('Exif\0\0', 'MM', u16(42), u32(8), u16(1), u16(0x0112), u16(3), u32(1), u16(6), u16(0), u32(0), SLAPTA);

export const JPEG = b(
  0xff, 0xd8,
  segmentas(0xe0, b('JFIF\0', 1, 1, 0, u16(1), u16(1), 0, 0)),
  segmentas(0xe1, exif),
  segmentas(0xed, b('Photoshop 3.0\0', SLAPTA)),
  segmentas(0xfe, b(SLAPTA)),
  segmentas(0xdb, b(0, Array(64).fill(1))),
  segmentas(0xda, b(1, 1, 0, 0, 63, 0)),
  [0x12, 0x34, 0xff, 0x00, 0x56],
  0xff, 0xd9,
  SLAPTA, // duomenys po paveikslėlio pabaigos
);

const gabalas = (tipas: string, d: Buffer) => b(u32(d.length), tipas, d, u32(crc32(b(tipas, d))));
export const PNG = b(
  [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  gabalas('IHDR', b(u32(1), u32(1), 8, 0, 0, 0, 0)),
  gabalas('tEXt', b('Comment\0', SLAPTA)),
  gabalas('eXIf', b(SLAPTA)),
  gabalas('IDAT', deflateSync(Buffer.from([0, 0]))),
  gabalas('IEND', b()),
  SLAPTA,
);

const riff = (tipas: string, d: Buffer) => b(tipas, le32(d.length), d, d.length % 2 ? [0] : []);
const webpKunas = b('WEBP', riff('VP8X', b(0x0c, 0, 0, 0, 0, 0, 0, 0, 0, 0)), riff('VP8 ', b(1, 2, 3, 4)), riff('EXIF', b(SLAPTA)), riff('XMP ', b(SLAPTA)));
export const WEBP = b('RIFF', le32(webpKunas.length), webpKunas);

export const GIF = b(
  'GIF89a', [1, 0, 1, 0, 0x80, 0, 0], [0, 0, 0, 255, 255, 255],
  [0x21, 0xfe, SLAPTA.length], SLAPTA, 0,
  [0x21, 0xff, 11], 'XMP DataXMP', [SLAPTA.length], SLAPTA, 0,
  [0x21, 0xff, 11], 'NETSCAPE2.0', [3, 1, 0, 0], 0,
  [0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0], [2, 2, 0x44, 0x01, 0],
  0x3b,
  SLAPTA,
);

/** Švarus paveikslėlis be metaduomenų – serveris jo nekeičia. */
export const FOTO = url('png', b(
  [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  gabalas('IHDR', b(u32(1), u32(1), 8, 0, 0, 0, 0)), gabalas('IDAT', deflateSync(Buffer.from([0, 0]))), gabalas('IEND', b()),
));
