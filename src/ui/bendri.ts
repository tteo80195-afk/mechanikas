import type { Komandos } from '../app/komandos';
import type { ManoPaslauga } from '../app/mano';
import type { Atkuriama } from '../data/atsargine';
import type { ServerioPaslauga } from '../data/serveris';
import { arPatikrinta } from '../domain/atranka';
import { arGalioja, atviraGarantija, galiojanti, laukiaKliento } from '../domain/byla';
import type { Faktai } from '../domain/faktai';
import { DalykineKlaida, PasenesVaizdas, vietineData, reikia } from '../domain/pagalbines';
import { eilutesSuma, eurai, skaicius, skirtumoTekstas, suma } from '../domain/pinigai';
import type { Byla, DaliesTipas, Eilute, GarantinisKreipinys, ZadamaGarantija, Specializacija, Tiekejas, Vaidmuo } from '../domain/tipai';
import { html, type Html } from './html';

export interface Ctx {
  p: Komandos;
  /** Savarankiškos vairuotojo bylos – visada vietinės. */
  mano: ManoPaslauga;
  /** Yra tik serverio režime. */
  serveris?: ServerioPaslauga;
  /** Yra tik naršyklės režime: visų duomenų kopija ir atkūrimas. */
  kopijos: Atkuriama;
  /** pakeisti – be įrašo istorijoje, kad „atgal“ negrąžintų į išsiųstą formą ar ištrintą bylą. */
  eiti(hash: string, pakeisti?: boolean): void;
  /** Forma sėkmingai išsiųsta: jos įvesties (ir išėjus atidėtos kopijos) nebereikia. */
  issiusta(forma: HTMLFormElement, adresas: string): void;
  /** Įrašyti nepavyko, o forma jau nebe ekrane: įvestis turi likti pasiekiama. */
  nepavyko(forma: HTMLFormElement, adresas: string): void;
  /** Saugykla neprieinama – įrašai dings uždarius. */
  laikina: boolean;
  /** svarus – nepalikti formose įvestų duomenų (pvz., pakeitus tiekėją). */
  perpiesti(svarus?: boolean): Promise<void>;
  pranesti(tekstas: string): void;
  isvalytiPranesima(): void;
  /** Veiksmas nepavyko ir vaizdas nepasikeitė – tą patį mygtuką galima spausti iškart. */
  leistiKartoti(): void;
}

export interface Vaizdas {
  skirtukas: 'pradzia' | 'klientas' | 'lenta' | 'servisas';
  antraste: string;
  atgal?: string;
  /** „Atgal“ grįžta ten, iš kur atėjota; atgal – tik jei istorijos nėra. */
  atgalIstorija?: boolean;
  turinys: Html;
  susieti?(el: HTMLElement): void;
}

export const SPEC: Record<Specializacija, string> = {
  variklis: 'Variklis ir transmisija', vaziuokle: 'Važiuoklė', stabdziai: 'Stabdžiai', elektra: 'Elektra ir elektronika',
  diagnostika: 'Diagnostika', evakuacija: 'Evakuacija / pagalba kelyje', padangos: 'Padangos ir ratai',
  kebulas: 'Kėbulas', kita: 'Kita / nežinau',
};
export const VAIDMUO: Record<Vaidmuo, string> = {
  autoservisas: 'Autoservisas', mobilus: 'Mobilus mechanikas', diagnostika: 'Diagnostikos specialistas',
  pagalba: 'Techninė pagalba / evakuatorius', dalys: 'Dalių tiekėjas',
};
export const DALIES_TIPAS: Record<DaliesTipas, string> = {
  originali: 'nauja originali', analogas: 'analogas', naudota: 'naudota',
};
export const SENOS_DALYS = { grazintos: 'Grąžintos klientui', negrazintos: 'Negrąžintos', netaikoma: 'Netaikoma (dalys nekeistos)' };

export function garantijaZodziais(g: ZadamaGarantija | undefined): string {
  const men = (x: number | undefined) => (x === undefined ? 'nenurodyta' : x === 0 ? 'nesuteikiama' : `${x} mėn.`);
  return `dalims ${men(g?.dalimsMen)}, darbui ${men(g?.darbuiMen)}`;
}

// Sugadinta data parodoma kaip yra, o ne sugriauna visą vaizdą.
export const data = (t: string) => (Number.isNaN(Date.parse(t)) ? t : vietineData(new Date(t)));
export const laikas = (t: string) =>
  (Number.isNaN(Date.parse(t)) ? t : new Date(t).toLocaleString('lt-LT', { dateStyle: 'short', timeStyle: 'short' }));

const SPRENDIMAS = { priimta: 'Priima', apziura: 'Kviečia apžiūrai', atmesta: 'Nepriima' } as const;

/** Vienas kreipinys su visu susirašinėjimu – vienodai rodomas klientui, servisui ir suvestinėje. */
export function kreipinioEiga(g: GarantinisKreipinys): Html {
  const paskutine = g.zinutes.at(-1);
  return html`<div class="kreipinys">
    <div class="eile"><strong>Kreipinys ${data(g.sukurta)}</strong><span class="zyma ${g.uzdarytas ? 'uzbaigta' : 'demesys'}">${
      g.uzdarytas ? 'Uždarytas' : paskutine?.kas === 'tiekejas' ? 'Servisas atsakė' : 'Laukia serviso atsakymo'}</span></div>
    <p>${laisvas(g.aprasymas)}</p>
    ${g.rida !== undefined && html`<p class="pastaba">Rida: ${g.rida} km</p>`}
    ${g.nuotraukos.length ? nuotraukos(g.nuotraukos, 'Garantinio kreipinio nuotrauka') : ''}
    ${g.zinutes.map((z) => html`<blockquote><small>${z.kas === 'tiekejas' ? `Servisas · ${SPRENDIMAS[z.sprendimas!]}` : 'Klientas'} · ${laikas(z.laikas)}</small>${laisvas(z.tekstas)}</blockquote>`)}
  </div>`;
}

export function busena(b: Byla, klientui = false): Html {
  if (klientui && laukiaKliento(b, new Date())) return html`<span class="zyma laukia">Laukia jūsų patvirtinimo</span>`;
  if (atviraGarantija(b)) return html`<span class="zyma demesys">Garantinis kreipinys</span>`;
  if (b.pakeitimai.some((p) => p.busena === 'laukia')) return html`<span class="zyma demesys">Laukia kliento patvirtinimo</span>`;
  const aktyvios = b.samatos.filter((s) => s.busena === 'aktyvi');
  if (b.busena === 'atvira' && aktyvios.length && !aktyvios.some((s) => arGalioja(s, new Date()))) {
    return html`<span class="zyma demesys">Sąmata nebegalioja</span>`;
  }
  const t = {
    atvira: aktyvios.length ? 'Yra sąmata' : 'Laukia sąmatos',
    vykdoma: 'Vykdoma', uzbaigta: 'Užbaigta', atsaukta: 'Atšaukta',
  }[b.busena];
  return html`<span class="zyma ${b.busena}">${t}</span>`;
}

export function tiekejoVardas(t: Tiekejas): Html {
  return html`<a href="#/tiekejas/${t.id}" class="vardas">${t.pavadinimas}</a>
    ${t.demo && html`<span class="zyma demo">DEMO</span>`}
    ${arPatikrinta(t) && html`<span class="zyma patikrinta">patikrinta</span>`}`;
}

export function faktaiTrumpai(f: Faktai): Html {
  if (!f.uzbaigta) return html`<p class="pastaba">Dar nėra užbaigtų darbų.</p>`;
  return html`<p class="pastaba">Užbaigta: ${f.uzbaigta} · neviršijo patvirtintos sumos: ${f.nevirsijoPatvirtintos} iš ${f.uzbaigta}
    · baigta laiku: ${f.laiku} iš ${f.uzbaigta}
    ${f.klientasNurodeDaugiau > 0 ? ` · klientas nurodė, kad paprašė daugiau: ${f.klientasNurodeDaugiau}` : ''}</p>`;
}

export function eiluciuSarasas(eilutes: Eilute[], numeriai: Record<string, string> = {}): Html {
  return html`<ul class="eilutes">${eilutes.map((e) => html`<li>
    <div><strong>${e.pavadinimas}</strong><small>${e.rusis === 'dalis'
      ? html`${DALIES_TIPAS[e.daliesTipas]} · ${skaicius(e.kiekisX100)} × ${eurai(e.vienetoKainaCt)}${Object.hasOwn(numeriai, e.id) ? html` · nr. ${numeriai[e.id]}` : ''}`
      : html`darbas · ${skaicius(e.valandosX100)} val. × ${eurai(e.ikainisCt)}`}</small></div>
    <span class="suma">${eurai(eilutesSuma(e))}</span></li>`)}
    <li class="viso"><div>Iš viso</div><span class="suma">${eurai(suma(eilutes))}</span></li></ul>`;
}

/** Pradinė → patvirtinta → galutinė: svarbiausia bylos informacija vienoje vietoje. */
export function sumuJuosta(b: Byla): Html {
  const g = galiojanti(b);
  if (!g) return html``;
  const pradine = b.patvirtinimas!.sumaCt;
  const u = b.uzbaigimas;
  const langelis = (pav: string, sumaCt: number | undefined, pokytis?: number, blogai?: boolean) => html`<div>
    <small>${pav}</small><b>${sumaCt === undefined ? '—' : eurai(sumaCt)}</b>
    ${pokytis ? html`<em class="${blogai ? 'blogai' : ''}">${skirtumoTekstas(pokytis)}</em>` : ''}</div>`;
  return html`<section class="juosta">
    ${langelis('Pradinė sąmata', pradine)}
    ${langelis('Patvirtinta', g.sumaCt, g.sumaCt - pradine)}
    ${langelis('Galutinė', u?.galutineSumaCt, u?.skirtumasCt, (u?.skirtumasCt ?? 0) > 0)}
  </section>
  ${u && html`<p class="palyginimas ${u.skirtumasCt > 0 ? 'blogai' : 'gerai'}">${u.skirtumasCt > 0
    ? `Galutinė suma viršija patvirtintą ${eurai(u.skirtumasCt)}. Šio skirtumo klientas nepatvirtino.`
    : 'Galutinė suma neviršija patvirtintos.'}</p>`}`;
}

export function nuotraukos(ids: string[], aprasas = 'Nuotrauka'): Html {
  if (!ids.length) return html`<p class="pastaba">Nuotraukų nėra.</p>`;
  return html`<div class="foto">${ids.map((id, n) =>
    html`<figure><img data-foto="${id}" alt="${aprasas} ${n + 1} iš ${ids.length}"><figcaption></figcaption></figure>`)}</div>`;
}

export async function ikeltiNuotraukas(el: HTMLElement, p: Pick<Komandos, 'nuotraukaPagalId'>): Promise<void> {
  await Promise.all(Array.from(el.querySelectorAll<HTMLImageElement>('img[data-foto]'), async (img) => {
    const n = await p.nuotraukaPagalId(img.dataset.foto!).catch(() => undefined);
    if (!n) return;
    img.src = n.dataUrl;
    img.nextElementSibling!.textContent = 'Įkelta ' + laikas(n.ikelta);
    await img.decode().catch(() => {});
  }));
}

export function zurnalas(b: Byla): Html {
  const KAS = { klientas: 'Klientas', tiekejas: 'Tiekėjas', sistema: 'Sistema' };
  return html`<ol class="zurnalas">${b.zurnalas.map((z) =>
    html`<li><small>${laikas(z.laikas)} · ${KAS[z.kas]}</small>${z.tekstas}</li>`)}</ol>`;
}

/** Privati peržiūra rodoma ribotame rėmelyje: ten spausdinti ir atsisiųsti neleidžiama. */
export const PERZIURA = import.meta.env.VITE_PERZIURA === '1';
const negalima = () => dispatchEvent(new CustomEvent('perziura-negalima'));

export function spausdinti(): void {
  if (PERZIURA) negalima();
  else window.print();
}

export function atsisiusti(vardas: string, turinys: string, tipas: string): void {
  if (PERZIURA) {
    negalima();
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([turinys], { type: tipas }));
  a.download = vardas;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

/** Vykdo veiksmą, užrakina mygtuką, parodo klaidą šalia formos. */
function uzdengti(tekstas: string): HTMLElement {
  const d = document.createElement('div');
  d.className = 'uzdanga';
  d.setAttribute('role', 'status');
  d.appendChild(document.createElement('p')).textContent = tekstas;
  document.body.append(d);
  return d;
}

export async function vykdyti(ctx: Ctx, el: HTMLElement, veiksmas: () => Promise<void>): Promise<void> {
  const mygtukai = el.querySelectorAll('button');
  const adresas = location.hash;
  const klaida = el.querySelector<HTMLElement>(':scope > .klaida') ?? el.appendChild(document.createElement('p'));
  klaida.className = 'klaida';
  klaida.setAttribute('role', 'alert');
  klaida.textContent = '';
  mygtukai.forEach((m) => (m.disabled = true));
  // Kelios didelės nuotraukos įrašomos kelias sekundes: kad vartotojas nepalaikytų to strigtimi ir neišeitų.
  const uzdanga = Array.from(el.querySelectorAll<HTMLInputElement>('input[type=file]')).some((i) => i.files?.length)
    ? uzdengti('Įrašoma… Neuždarykite puslapio.') : undefined;
  try {
    await veiksmas();
    if (el instanceof HTMLFormElement && el.id) {
      el.dataset.baigta = '1';
      el.addEventListener('input', () => delete el.dataset.baigta, { once: true });
      ctx.issiusta(el, adresas);
    }
  } catch (e) {
    delete el.dataset.issiusta;
    if (e instanceof PasenesVaizdas && el.isConnected) {
      await ctx.perpiesti();
      ctx.pranesti(e.message);
      return;
    }
    let pranesimas = e instanceof Error ? e.message : String(e);
    if (!(e instanceof DalykineKlaida)) {
      console.error(e);
      pranesimas = `Neįrašyta. Bandykite dar kartą, o jei kartosis – perkraukite puslapį. (${pranesimas})`;
    }
    ctx.leistiKartoti();
    // Jei forma nebematoma (išėjo kitur), klaida pasakoma pranešimu, o įvestis lieka pasiekiama.
    if (!el.isConnected) {
      if (el instanceof HTMLFormElement && el.id) ctx.nepavyko(el, adresas);
      ctx.pranesti(`Neįrašyta: ${pranesimas}`);
    }
    // Klaida rodoma po mygtuku, o ne iššokančiame pranešime, kuris jį uždengtų. Pradėjus taisyti dingsta.
    klaida.textContent = pranesimas;
    klaida.scrollIntoView({ block: 'nearest' });
    const isvalyti = () => { klaida.textContent = ''; };
    el.addEventListener('input', isvalyti, { once: true });
    el.addEventListener('change', isvalyti, { once: true });
  } finally {
    uzdanga?.remove();
    delete el.dataset.issiusta;
    // Išsaugojus atidaromas kitas vaizdas; kol jis piešiamas, senas mygtukas lieka neaktyvus, kad nebūtų dublikato.
    if (location.hash === adresas) mygtukai.forEach((m) => (m.disabled = false));
  }
}

export function forma(
  ctx: Ctx, el: HTMLElement, pasirinkiklis: string,
  veiksmas: (d: FormData, f: HTMLFormElement, mygtukas: string) => Promise<void>,
): void {
  el.querySelectorAll<HTMLFormElement>(pasirinkiklis).forEach((f) =>
    f.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const mygtukas = (ev.submitter as HTMLButtonElement | null)?.value ?? '';
      const d = new FormData(f);
      f.dataset.issiusta = '1';
      void vykdyti(ctx, f, () => {
        // Pusiau įvesta data naršyklei yra tuščia – tyliai įrašytume „dabar“.
        reikia(!Array.from(f.querySelectorAll('input')).some((i) => i.validity.badInput),
          'Vienas laukas užpildytas ne iki galo: užbaikite jį arba palikite tuščią.');
        return veiksmas(d, f, mygtukas);
      });
    }));
}

/** Vartotojo tekstas su jo paties eilučių lūžiais (ir spausdinant). */
export const laisvas = (t: string | undefined) => html`<span class="laisvas">${t}</span>`;

export const tekstas = (d: FormData, k: string) => String(d.get(k) ?? '').trim();
