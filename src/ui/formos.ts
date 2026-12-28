import type { Komandos } from '../app/komandos';
import { DalykineKlaida, naujasId } from '../domain/pagalbines';
import { eurai, skaicius, skaitytiX100, suma } from '../domain/pinigai';
import type { DaliesTipas, Eilute } from '../domain/tipai';
import { DALIES_TIPAS } from './bendri';
import { html, type Html } from './html';

/* ---------- Nuotraukos ---------- */

export function fotoLaukas(vardas: string, pavadinimas: string): Html {
  return html`<div class="foto-ivestis"><label class="foto-laukas">${pavadinimas}
    <input type="file" name="${vardas}" accept="image/*" multiple></label>
    <p class="foto-pasirinkta" role="status" hidden><span></span>
      <button type="button" class="nuoroda" data-valyti-foto>Pašalinti pasirinktas</button></p></div>`;
}

const pasirinkta = new WeakMap<HTMLInputElement, File[]>();

export function nustatytiFailus(i: HTMLInputElement, failai: File[]): void {
  if (typeof DataTransfer !== 'function') return;
  const dt = new DataTransfer();
  failai.forEach((f) => dt.items.add(f));
  i.files = dt.files;
  pasirinkta.set(i, failai);
  const p = i.closest('.foto-ivestis')?.querySelector<HTMLElement>('.foto-pasirinkta');
  if (!p) return;
  p.hidden = !failai.length;
  p.querySelector('span')!.textContent = `Pasirinkta nuotraukų: ${failai.length}.`;
}

/**
 * Telefone kiekvienas naujas pasirinkimas pakeičia ankstesnį – anksčiau nufotografuota dingtų be įspėjimo.
 * Todėl nuotraukos kaupiamos, o pašalinti galima tik atskiru mygtuku.
 */
export function kauptiNuotraukas(t: EventTarget | null): void {
  if (!(t instanceof HTMLInputElement) || !t.matches('.foto-laukas input[type=file]')) return;
  const raktas = (f: File) => `${f.name}|${f.size}|${f.lastModified}`;
  const buvo = pasirinkta.get(t) ?? [];
  const jau = new Set(buvo.map(raktas));
  nustatytiFailus(t, [...buvo, ...Array.from(t.files ?? []).filter((f) => !jau.has(raktas(f)))]);
}

/** Sumažina iki 1280 px JPEG, kad tilptų naršyklės saugykloje. */
async function sumazinti(failas: File): Promise<string> {
  const bmp = await createImageBitmap(failas).catch(() => {
    throw new DalykineKlaida(`Nepavyko perskaityti nuotraukos „${failas.name}“.`);
  });
  const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff'; // kitaip permatomas fonas JPEG faile tampa juodas
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  const url = c.toDataURL('image/jpeg', 0.75);
  // Kelios didelės nuotraukos iš eilės telefone gali pritrūkti atminties, todėl atlaisvinama iš karto.
  bmp.close();
  c.width = 0;
  return url;
}

/** Perskaito ir sumažina visas pasirinktas – sugedęs failas nepalieka saugykloje pusės rinkinio. */
export async function paruostiNuotraukas(f: HTMLFormElement, vardas: string): Promise<string[]> {
  const failai = Array.from(f.querySelector<HTMLInputElement>(`input[name="${vardas}"]`)?.files ?? []);
  if (failai.length > 8) throw new DalykineKlaida('Vienu kartu – ne daugiau kaip 8 nuotraukos.');
  const sumazintos: string[] = [];
  for (const failas of failai) sumazintos.push(await sumazinti(failas));
  return sumazintos;
}

/** Įrašas su nuotraukomis: jei įrašyti nepavyksta, nuotraukos nelieka be paskirties užimti vietos. */
export async function suNuotraukomis<T>(
  p: Pick<Komandos, 'nuotrauka' | 'trintiNepanaudotas'>, f: HTMLFormElement, vardai: string[], rasyti: (ids: string[][]) => Promise<T>,
): Promise<T> {
  const paruostos: string[][] = [];
  for (const v of vardai) paruostos.push(await paruostiNuotraukas(f, v));
  const ids: string[][] = paruostos.map(() => []);
  try {
    for (const [n, grupe] of paruostos.entries()) for (const url of grupe) ids[n]!.push(await p.nuotrauka(url));
    return await rasyti(ids);
  } catch (e) {
    await p.trintiNepanaudotas?.(ids.flat()).catch(() => {});
    throw e;
  }
}

/** Laikini ID formos patikrai prieš įrašant nuotraukas. */
export const fotoVietos = (f: HTMLFormElement, vardas: string): string[] =>
  Array.from(f.querySelector<HTMLInputElement>(`input[name="${vardas}"]`)?.files ?? [], (_, n) => `laikina-${n}`);

/* ---------- Sąmatos eilutės ---------- */

const reiksmeX100 = (x: number) => skaicius(x).replace(/\u00a0/g, '');

function eilutesLaukai(e: Partial<Eilute> & Pick<Eilute, 'id' | 'rusis'>): Html {
  const dalis = e.rusis === 'dalis' ? (e as Partial<Extract<Eilute, { rusis: 'dalis' }>>) : undefined;
  const darbas = e.rusis === 'darbas' ? (e as Partial<Extract<Eilute, { rusis: 'darbas' }>>) : undefined;
  const laukas = (vardas: string, pav: string, x: number | undefined, pradine = '') => html`<label>${pav}
    <input name="${vardas}" inputmode="decimal" value="${x === undefined ? pradine : reiksmeX100(x)}"></label>`;
  return html`<fieldset class="eilute" data-id="${e.id}" data-rusis="${e.rusis}">
    <legend>${dalis ? 'Dalis' : 'Darbas'}</legend>
    <label>Pavadinimas<input name="pavadinimas" value="${e.pavadinimas ?? ''}"></label>
    ${dalis && html`<label>Dalies tipas<select name="daliesTipas"><option value="">— pasirinkite —</option>
      ${Object.entries(DALIES_TIPAS).map(([v, t]) => html`<option value="${v}" ${dalis.daliesTipas === v ? 'selected' : ''}>${t}</option>`)}
    </select></label>`}
    <div class="du">${dalis
      ? [laukas('kiekis', 'Kiekis', dalis.kiekisX100, '1'), laukas('kaina', 'Vieneto kaina, €', dalis.vienetoKainaCt)]
      : [laukas('kiekis', 'Valandos', darbas!.valandosX100), laukas('kaina', 'Įkainis, €/val.', darbas!.ikainisCt)]}</div>
    <button type="button" class="nuoroda" data-salinti>Šalinti eilutę</button>
  </fieldset>`;
}

export function eiluciuRedaktorius(pradines: Eilute[] = []): Html {
  return html`<div class="redaktorius">
    <div data-eilutes>${pradines.map(eilutesLaukai)}</div>
    <div class="du">
      <button type="button" class="antrinis" data-prideti="dalis">+ Dalis</button>
      <button type="button" class="antrinis" data-prideti="darbas">+ Darbas</button>
    </div>
    <p class="redaktoriaus-suma">Iš viso: <b data-viso>${eurai(suma(pradines))}</b></p>
  </div>`;
}

function eilute(fs: HTMLFieldSetElement, griezta: boolean): Eilute | null {
  const v = (n: string) => fs.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${n}"]`)?.value ?? '';
  const kiekis = skaitytiX100(v('kiekis'));
  const kaina = skaitytiX100(v('kaina'));
  const pavadinimas = v('pavadinimas').trim();
  if (kiekis === null || kaina === null) {
    if (griezta) throw new DalykineKlaida(`Patikrinkite skaičius eilutėje „${pavadinimas || 'be pavadinimo'}“.`);
    return null;
  }
  const id = fs.dataset.id!;
  if (fs.dataset.rusis === 'darbas') return { id, rusis: 'darbas', pavadinimas, valandosX100: kiekis, ikainisCt: kaina };
  const daliesTipas = v('daliesTipas') as DaliesTipas;
  if (griezta && !daliesTipas) throw new DalykineKlaida(`„${pavadinimas}“: pasirinkite dalies tipą.`);
  return { id, rusis: 'dalis', pavadinimas, daliesTipas, kiekisX100: kiekis, vienetoKainaCt: kaina };
}

export function skaitytiEilutes(f: HTMLElement, griezta = true): Eilute[] {
  return Array.from(f.querySelectorAll<HTMLFieldSetElement>('fieldset.eilute'), (fs) => eilute(fs, griezta))
    .filter((e): e is Eilute => e !== null);
}

/** pasikeite gauna null, kol bent vienos eilutės skaičiai neperskaitomi. */
export function susietiRedaktoriu(f: HTMLElement, pasikeite: (eilutes: Eilute[] | null) => void = () => {}): void {
  const red = f.querySelector<HTMLElement>('.redaktorius');
  if (!red) return;
  const atnaujinti = () => {
    const e = skaitytiEilutes(red, false);
    const visos = e.length === red.querySelectorAll('fieldset.eilute').length;
    red.querySelector('[data-viso]')!.textContent = visos ? eurai(suma(e)) : '—';
    pasikeite(visos ? e : null);
  };
  f.addEventListener('input', (ev) => {
    if (red.contains(ev.target as Node)) f.dataset.liesta = '1';
    atnaujinti();
  });
  red.addEventListener('click', (ev) => {
    const t = ev.target as HTMLElement;
    const rusis = t.dataset.prideti as Eilute['rusis'] | undefined;
    if (rusis) {
      const kont = red.querySelector('[data-eilutes]')!;
      kont.insertAdjacentHTML('beforeend', eilutesLaukai({ id: naujasId(), rusis }).s);
      kont.lastElementChild!.querySelector('input')!.focus();
      f.dataset.liesta = '1';
      atnaujinti();
    } else if (t.hasAttribute('data-salinti')) {
      t.closest('fieldset')!.remove();
      f.dataset.liesta = '1';
      atnaujinti();
    }
  });
  atnaujinti();
}
