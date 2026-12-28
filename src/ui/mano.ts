/*
 * Savarankiška vairuotojo byla: veikia su bet kuriuo servisu. Visur aiškiai pasakoma,
 * kad tai vairuotojo įrašai, kurių servisas nepatvirtino. Niekas niekur nesiunčiama.
 */
import { patvirtinti } from './patvirtinti';
import {
  galiojantys, irasasPagalTipa, manoBusena, manoNuotraukos, manoSumos, pridetiIrasa, sukurtiManoByla, zinuteServisui,
  type Atsakymas, type Budas, type Kuras, type ManoByla, type ManoIrasas, type NaujasIrasas, type SenosDalysMan,
} from '../domain/mano';
import { DalykineKlaida } from '../domain/pagalbines';
import { eurai, skaitytiX100, skirtumoTekstas } from '../domain/pinigai';
import { atsisiusti, forma, laikas, nuotraukos, spausdinti, type Ctx, type Vaizdas, laisvas } from './bendri';
import { fotoLaukas, fotoVietos, paruostiNuotraukas } from './formos';
import { html, type Html } from './html';

const ZYMA = 'Įrašė vairuotojas, servisas nepatvirtino';
const BUDAS = { rastu: 'Raštu (sąmata ar dokumentas)', zinute: 'Žinute ar el. laišku', zodziu: 'Žodžiu' };
const KURAS_T = { tuscias: 'Beveik tuščias', ketvirtis: '¼ bako', puse: '½ bako', 'trys-ketvirciai': '¾ bako', pilnas: 'Pilnas' };
const ATSAKYMAS = { sutikau: 'Sutikau', nesutikau: 'Nesutikau', neatsakiau: 'Dar neatsakiau' };
const SENOS = { atgavau: 'Atgavau', negavau: 'Negavau', neprasiau: 'Neprašiau arba dalys nekeistos' };
const TIPAS = {
  samata: 'Sutarta', perdavimas: 'Automobilis perduotas', skambutis: 'Serviso siūlymas', pastaba: 'Pastaba',
  saskaita: 'Sąskaita', atsiemimas: 'Automobilis atsiimtas',
};
/** Vairuotojo įrašai rodomi jo telefono laiku – ir užsienyje. */
const telefonoData = (t: Date) => t.toLocaleDateString('en-CA');
const nuotraukuIrasai = async (ctx: Ctx, f: HTMLFormElement, vardas: string) =>
  (await paruostiNuotraukas(f, vardas)).map((u) => ctx.mano.paruostaNuotrauka(u));
/** Įrodymai neturi dingti naršyklei valantis vietą. */
const prasytiNetrinti = () => void navigator.storage?.persist?.().catch(() => {});
const laikinaPastaba = (ctx: Ctx) => ctx.laikina
  && html`<p class="klaida" role="alert">Naršyklė neleidžia išsaugoti: įrašai dings uždarius puslapį.</p>`;
const LAUKAI = { servisas: 'Servisas', servisoTel: 'Telefonas', automobilis: 'Automobilis', darbas: 'Darbas', noriuSenuDaliu: 'Senos dalys' };
const BUSENA = { ruosiamasi: 'Dar neperduotas', servise: 'Servise', atsiimta: 'Atsiimtas' };

const busenosZyma = (b: ManoByla) => html`<span class="zyma ${manoBusena(b) === 'servise' ? 'vykdoma' : ''}">${BUSENA[manoBusena(b)]}</span>`;

export function manoKorta(b: ManoByla): Html {
  const s = manoSumos(b);
  return html`<a class="korta" href="#/mano/byla/${b.id}">
    <div class="eile"><strong>${b.automobilis}</strong>${busenosZyma(b)}</div>
    <small>${b.servisas} · ${telefonoData(new Date(b.sukurta))} · jūsų įrašai</small>
    <p class="trumpai">${b.darbas}</p>
    ${(s.galutineCt ?? s.sutartaCt) !== undefined && html`<span class="suma">${eurai(s.galutineCt ?? s.sutartaCt!)}</span>`}
  </a>`;
}

export async function manoSarasas(ctx: Ctx): Promise<Vaizdas> {
  const bylos = await ctx.mano.sarasas();
  return {
    skirtukas: 'klientas',
    antraste: 'Mano remontai',
    atgal: '#/klientas',
    turinys: html`
      <p class="pastaba">Bet kuriam servisui, net jei jis šia programa nesinaudoja. ${ZYMA}.</p>
      <a class="mygtukas pilnas" href="#/mano/nauja">Naujas remontas</a>
      ${bylos.length ? bylos.map(manoKorta) : html`<p class="pastaba">Įrašų dar nėra.</p>`}`,
  };
}

/* ---------- Formų reikšmės ---------- */

const tekstas = (d: FormData, k: string) => String(d.get(k) ?? '').trim();

function pinigai(d: FormData, k: string): number | undefined {
  if (!tekstas(d, k)) return undefined;
  const x = skaitytiX100(tekstas(d, k));
  if (x === null) throw new DalykineKlaida('Sumą įrašykite skaičiais, pvz., 80 arba 80,50.');
  return x;
}

function rida(d: FormData): number | undefined {
  const t = tekstas(d, 'rida').replace(/\s/g, '');
  if (t && !/^\d{1,7}$/.test(t)) throw new DalykineKlaida('Rida – tik skaičius kilometrais.');
  return t ? Number(t) : undefined;
}

const kadaLaukas = (klausimas = 'Kada tai buvo (tuščia – dabar)') => html`<label>${klausimas}<input type="datetime-local" name="kada"></label>`;
const sumosLaukas = (pav: string, vardas = 'suma') => html`<label>${pav}<input name="${vardas}" inputmode="decimal"></label>`;
const pastabosLaukas = (pav = 'Pastaba (nebūtina)') => html`<label>${pav}<textarea name="pastaba" rows="2"></textarea></label>`;
const pasirinkimai = (vardas: string, legenda: string, v: Record<string, string>) => html`<fieldset><legend>${legenda}</legend>${
  Object.entries(v).map(([k, t]) => html`<label class="varnele"><input type="radio" name="${vardas}" value="${k}">${t}</label>`)}</fieldset>`;
const sutartiesLaukai = () => html`
  ${sumosLaukas('Sutarta suma, € (jei pasakė)')}
  <label>Žadėjo baigti iki<input type="date" name="terminas"></label>
  <label>Kaip pasakė?<select name="budas">${Object.entries(BUDAS).map(([k, t]) =>
    html`<option value="${k}" ${k === 'zodziu' ? 'selected' : ''}>${t}</option>`)}</select></label>
  ${fotoLaukas('samatos-foto', 'Sąmatos ar žinutės nuotrauka')}`;

export async function manoNauja(ctx: Ctx): Promise<Vaizdas> {
  return {
    skirtukas: 'klientas',
    antraste: 'Naujas remontas',
    atgal: '#/mano',
    turinys: html`<p class="pastaba">Šie įrašai lieka tik šiame telefone. Servisas jų nemato, o programa jam nieko nesiunčia.</p>
      ${laikinaPastaba(ctx)}
      <form id="mano-nauja" class="korta" novalidate>
        <label>Servisas ar meistras<input name="servisas" maxlength="80" placeholder="Pavadinimas, kaip jį vadinate"></label>
        <label>Jo telefonas (nebūtina)<input name="tel" type="tel" maxlength="20"></label>
        <label>Automobilis<input name="automobilis" maxlength="80" placeholder="Markė, modelis, numeris"></label>
        <label>Ką darys arba kas negerai?<textarea name="darbas" rows="3"></textarea></label>
        <label class="varnele"><input type="checkbox" name="senos">Noriu atgauti senas dalis</label>
        <h2>Ką pasakė dėl kainos</h2>
        <p class="pastaba">Jei dar nieko nepasakė, palikite tuščia – įrašysite vėliau.</p>
        ${sutartiesLaukai()}
        <button class="mygtukas pilnas">Išsaugoti</button>
      </form>`,
    susieti(el) {
      forma(ctx, el, '#mano-nauja', async (d, f) => {
        const sumaCt = pinigai(d, 'suma');
        const terminas = tekstas(d, 'terminas') || undefined;
        const n = {
          servisas: tekstas(d, 'servisas'), servisoTel: tekstas(d, 'tel'), automobilis: tekstas(d, 'automobilis'),
          darbas: tekstas(d, 'darbas'), noriuSenuDaliu: d.get('senos') !== null,
        };
        const vietos = fotoVietos(f, 'samatos-foto');
        const sutartis: NaujasIrasas | undefined = sumaCt !== undefined || terminas !== undefined || vietos.length > 0
          ? { tipas: 'samata', sumaCt, terminas, budas: tekstas(d, 'budas') as Budas, pastaba: '', nuotraukos: vietos }
          : undefined;
        // Pirma patikra, tada nuotraukos, galiausiai byla su įrašu vienu kartu – nepavykus nelieka dublikatų.
        const bandymas = sukurtiManoByla(n, new Date());
        if (sutartis) pridetiIrasa(bandymas, sutartis, new Date());
        const naujos = await nuotraukuIrasai(ctx, f, 'samatos-foto');
        const b = await ctx.mano.sukurti(n, sutartis && { ...sutartis, nuotraukos: naujos.map((x) => x.id) }, naujos);
        prasytiNetrinti();
        // Įrašymo metu išėjus kitur, vartotojas neperkeliamas atgal prieš jo valią.
        if (!f.isConnected && location.hash !== '#/mano/nauja') {
          ctx.pranesti('Remontas išsaugotas.');
          return ctx.perpiesti();
        }
        ctx.eiti(`#/mano/byla/${b.id}`, true);
      });
    },
  };
}

/* ---------- Byla ---------- */

function sumuKorta(b: ManoByla): Html {
  const s = manoSumos(b);
  const terminas = irasasPagalTipa(b, 'samata')?.terminas;
  const veluoja = terminas && manoBusena(b) !== 'atsiimta' && terminas < telefonoData(new Date());
  return html`<section class="korta"><h2>Sumos pagal jūsų įrašus</h2>
    <dl class="skirtumai">
      <dt>Sutarta iš pradžių</dt><dd>${s.pradineCt === undefined ? 'neįrašyta' : eurai(s.pradineCt)}</dd>
      <dt>Sutikau papildomai</dt><dd>${eurai(s.papildomaiCt)}</dd>
      ${s.sutartaCt !== undefined && html`<dt>${s.beKainos ? 'Žinoma sutarta suma' : 'Iš viso sutarta'}</dt><dd><b>${eurai(s.sutartaCt)}</b></dd>`}
      ${s.galutineCt !== undefined && html`<dt>Sąskaita</dt><dd><b>${eurai(s.galutineCt)}</b></dd>`}
      ${s.skirtumasCt !== undefined && html`<dt>Skirtumas</dt><dd><b>${skirtumoTekstas(s.skirtumasCt)}</b></dd>`}
      ${terminas && html`<dt>Žadėta iki</dt><dd>${terminas}</dd>`}
    </dl>
    ${s.skirtumasCt !== undefined && s.skirtumasCt > 0 && html`<p class="palyginimas blogai">Sąskaita ${eurai(s.skirtumasCt)} didesnė, nei sutarėte pagal jūsų įrašus. Paprašykite paaiškinti raštu.</p>`}
    ${s.beKainos > 0 && html`<p class="pastaba">Sutikote su darbais, kurių kaina neįrašyta (${s.beKainos}), todėl ar sąskaita per didelė, iš šių įrašų spręsti negalima.
      Kai servisas pasakys kainą, įrašykite ją prie to siūlymo.</p>`}
    ${s.neatsakyta > 0 && html`<p class="pastaba">Neatsakytų siūlymų: ${s.neatsakyta}.</p>`}
    ${veluoja && html`<p class="pastaba">Žadėtas terminas praėjo.</p>`}
  </section>`;
}

/** Įrašo turinys – vienodas byloje ir suvestinėje. */
function irasoTurinys(x: ManoIrasas): Html {
  const eil = (pav: string, v: unknown) => v !== undefined && v !== '' && html`<dt>${pav}</dt><dd>${v}</dd>`;
  return html`<div class="eile"><strong>${TIPAS[x.tipas]}</strong>${x.atsaukta
      ? html`<span class="zyma demesys">Atšaukta ${laikas(x.atsaukta)}</span>`
      : x.tipas === 'skambutis' && html`<span class="zyma ${x.atsakymas === 'neatsakiau' ? 'demesys' : ''}">${ATSAKYMAS[x.atsakymas]}</span>`}</div>
    <small>${laikas(x.ivyko)}${Math.abs(Date.parse(x.irasyta) - Date.parse(x.ivyko)) > 60_000 ? ` (įrašyta ${laikas(x.irasyta)})` : ''} · vairuotojo įrašas</small>
    <div class="${x.atsaukta ? 'atsaukta' : ''}">
      ${x.tipas === 'skambutis' && html`<p>${laisvas(x.prase)}</p>`}
      <dl class="skirtumai">
        ${x.tipas === 'samata' && html`${eil('Suma', x.sumaCt === undefined ? undefined : eurai(x.sumaCt))}${eil('Baigti iki', x.terminas)}${eil('Kaip pasakė', BUDAS[x.budas])}`}
        ${x.tipas === 'perdavimas' && html`${eil('Rida', x.rida === undefined ? undefined : `${x.rida} km`)}${eil('Kuras', x.kuras && KURAS_T[x.kuras])}`}
        ${x.tipas === 'skambutis' && html`${eil('Papildomai', x.sumaCt === undefined ? 'kainos nepasakė' : eurai(x.sumaCt))}${eil('Atsakymą įrašiau', x.atsakyta && laikas(x.atsakyta))}`}
        ${x.tipas === 'saskaita' && eil('Prašoma sumokėti', eurai(x.sumaCt))}
        ${x.tipas === 'atsiemimas' && html`${eil('Rida', x.rida === undefined ? undefined : `${x.rida} km`)}${eil('Senos dalys', SENOS[x.senosDalys])}`}
        ${eil('Suma ar terminas įrašyti vėliau', x.papildyta && laikas(x.papildyta))}
      </dl>
      ${x.pastaba && html`<p>${laisvas(x.pastaba)}</p>`}
      ${x.nuotraukos.length ? nuotraukos(x.nuotraukos, `${TIPAS[x.tipas]}: nuotrauka`) : ''}
    </div>`;
}

const eilesTvarka = (b: ManoByla) => [...b.irasai].sort((a, c) => a.ivyko.localeCompare(c.ivyko));

const trukstaSumos = (x: ManoIrasas): x is Extract<ManoIrasas, { tipas: 'samata' | 'skambutis' }> =>
  (x.tipas === 'skambutis' && x.sumaCt === undefined && x.atsakymas !== 'nesutikau')
  || (x.tipas === 'samata' && (x.sumaCt === undefined || !x.terminas));

function irasoVeiksmai(b: ManoByla, x: ManoIrasas): Html | false {
  if (x.atsaukta) return false;
  const zinute = zinuteServisui(b, x);
  const tel = b.servisoTel.replace(/[^\d+]/g, '');
  return html`
    ${trukstaSumos(x) && html`<details class="papildymas"><summary>Papildyti: ${[x.sumaCt === undefined && 'sumą', x.tipas === 'samata' && !x.terminas && 'terminą'].filter(Boolean).join(' ir ')} (${laikas(x.ivyko)})</summary>
      <form id="mano-papildyti-${x.id}" data-papildyti="${x.id}" novalidate>
        ${x.sumaCt === undefined && sumosLaukas('Suma, €')}
        ${x.tipas === 'samata' && !x.terminas && html`<label>Žadėjo baigti iki<input type="date" name="terminas"></label>`}
        <button class="mygtukas pilnas antrinis">Papildyti</button></form></details>`}
    ${x.tipas === 'skambutis' && x.atsakymas === 'neatsakiau' && html`<form id="mano-atsakymas-${x.id}" data-atsakymas="${x.id}">
      <div class="du"><button class="mygtukas" name="ats" value="sutikau">Sutinku</button>
        <button class="mygtukas pavojus" name="ats" value="nesutikau">Nesutinku</button></div></form>`}
    ${zinute && html`<details class="zinute"><summary>Žinutė servisui (${laikas(x.ivyko)})</summary>
      <p class="pastaba">Išsiųskite patys – tada raštiškas įrašas liks abiem pusėms. Programa nieko nesiunčia.</p>
      <textarea readonly rows="5" aria-label="Žinutės tekstas">${zinute}</textarea>
      <a class="mygtukas pilnas antrinis" href="sms:${tel}?&body=${encodeURIComponent(zinute)}">Atidaryti SMS</a>
      <button type="button" class="mygtukas pilnas antrinis" data-kopijuoti="${zinute}">Kopijuoti tekstą</button></details>`}
    <form id="mano-atsaukti-${x.id}" data-atsaukti="${x.id}"><button class="nuoroda">Įrašiau klaidingai – atšaukti</button></form>`;
}

function veiksmuFormos(b: ManoByla): Html {
  const yra = (t: ManoIrasas['tipas']) => galiojantys(b).some((x) => x.tipas === t);
  return html`
    ${!yra('perdavimas') && html`<details class="korta" ${manoBusena(b) === 'ruosiamasi' && !yra('saskaita') ? 'open' : ''}><summary>Perduodu automobilį</summary>
      <p class="pastaba">Nufotografuokite iš visų keturių pusių, prietaisų skydelį su rida ir kuru, esamus įbrėžimus. Išsiimkite vertingus daiktus.</p>
      <form id="mano-perdavimas" data-tipas="perdavimas" novalidate>
        <label>Rida, km<input name="rida" inputmode="numeric"></label>
        <label>Kuro likutis<select name="kuras"><option value="">— nepasirinkta —</option>${Object.entries(KURAS_T).map(([k, t]) =>
          html`<option value="${k}">${t}</option>`)}</select></label>
        ${fotoLaukas('foto', 'Kėbulo ir skydelio nuotraukos (iki 8)')}
        ${pastabosLaukas('Įbrėžimai, palikti daiktai (nebūtina)')}
        ${kadaLaukas()}
        <button class="mygtukas pilnas">Įrašyti perdavimą</button></form></details>`}

    <details class="korta"><summary>Servisas siūlo papildomą darbą ar didina kainą</summary>
      <p class="pastaba">Paprašykite, kad darbą ir kainą atsiųstų žinute. Galite neatsakyti iš karto – paprašykite laiko pagalvoti.</p>
      <form id="mano-skambutis" data-tipas="skambutis" novalidate>
        <label>Ko prašė?<textarea name="prase" rows="2" placeholder="Pvz., keisti priekinius diskus"></textarea></label>
        ${sumosLaukas('Kiek papildomai, € (tuščia – kainos nepasakė)')}
        ${pasirinkimai('atsakymas', 'Ką atsakiau', ATSAKYMAS)}
        ${kadaLaukas('Kada skambino (tuščia – ką tik)')}
        ${fotoLaukas('foto', 'Žinutės ar detalės nuotrauka (nebūtina)')}
        ${pastabosLaukas()}
        <button class="mygtukas pilnas">Įrašyti siūlymą</button></form></details>

    ${!yra('samata') && html`<details class="korta"><summary>Įrašyti sąmatą ar sutartą sumą</summary>
      <form id="mano-samata" data-tipas="samata" novalidate>${sutartiesLaukai()}${pastabosLaukas()}${kadaLaukas('Kada sutarėte (tuščia – dabar)')}
        <button class="mygtukas pilnas antrinis">Įrašyti sutartį</button></form></details>`}

    ${!yra('saskaita') && html`<details class="korta"><summary>Gavau sąskaitą</summary>
      <p class="pastaba">Prieš mokėdami palyginkite ją su sumomis aukščiau. Nesutinkate – paprašykite paaiškinti raštu.</p>
      <form id="mano-saskaita" data-tipas="saskaita" novalidate>
        ${sumosLaukas('Kiek prašo sumokėti, €')}
        ${fotoLaukas('foto', 'Sąskaitos ar kvito nuotrauka')}
        ${pastabosLaukas()}
        ${kadaLaukas()}
        <button class="mygtukas pilnas">Įrašyti sąskaitą</button></form></details>`}

    ${!yra('atsiemimas') && html`<details class="korta"><summary>Atsiimu automobilį</summary>
      <p class="pastaba">Apžiūrėkite kėbulą ir ridą.${b.noriuSenuDaliu ? ' Prašėte senų dalių – pasiimkite jas.' : ''}</p>
      <form id="mano-atsiemimas" data-tipas="atsiemimas" novalidate>
        <label>Rida, km<input name="rida" inputmode="numeric"></label>
        ${pasirinkimai('senos', 'Senos dalys', SENOS)}
        ${fotoLaukas('foto', 'Automobilio nuotraukos')}
        ${pastabosLaukas()}
        ${kadaLaukas()}
        <button class="mygtukas pilnas">Įrašyti atsiėmimą</button></form></details>`}

    <details class="korta"><summary>Pridėti pastabą ar nuotrauką</summary>
      <form id="mano-pastaba" data-tipas="pastaba" novalidate>${pastabosLaukas('Pastaba')}
        ${fotoLaukas('foto', 'Nuotraukos')}
        ${kadaLaukas()}
        <button class="mygtukas pilnas antrinis">Įrašyti pastabą</button></form></details>

    <details class="korta"><summary>Taisyti serviso ar automobilio duomenis</summary>
      <p class="pastaba">Senos reikšmės lieka matomos prie bylos.</p>
      <form id="mano-taisyti" novalidate>
        <label>Servisas ar meistras<input name="servisas" maxlength="80" value="${b.servisas}"></label>
        <label>Jo telefonas<input name="tel" type="tel" maxlength="20" value="${b.servisoTel}"></label>
        <label>Automobilis<input name="automobilis" maxlength="80" value="${b.automobilis}"></label>
        <label>Ką darys arba kas negerai?<textarea name="darbas" rows="3">${b.darbas}</textarea></label>
        <label class="varnele"><input type="checkbox" name="senos" ${b.noriuSenuDaliu ? 'checked' : ''}>Noriu atgauti senas dalis</label>
        <button class="mygtukas pilnas antrinis">Išsaugoti pataisymą</button></form></details>`;
}

function taisymuSarasas(b: ManoByla): Html | false {
  const reiksme = (v: unknown) => (typeof v === 'boolean' ? (v ? 'norima atgauti' : 'neprašyta') : String(v) || 'tuščia');
  return !!b.taisymai?.length && html`<ul class="pastaba">${b.taisymai.map((t) => Object.entries(t.buvo).map(([k, v]) =>
    html`<li>${laikas(t.laikas)} pataisyta. ${LAUKAI[k as keyof typeof LAUKAI]} buvo: „${reiksme(v)}“</li>`))}</ul>`;
}

/** Forma → naujas įrašas (dar be nuotraukų). */
function skaitytiIrasa(tipas: ManoIrasas['tipas'], d: FormData): NaujasIrasas {
  const kada = tekstas(d, 'kada');
  const bendra = {
    pastaba: tekstas(d, 'pastaba'), nuotraukos: [] as string[], ...(kada && { ivyko: new Date(kada).toISOString() }),
  };
  switch (tipas) {
    case 'perdavimas':
      return { ...bendra, tipas, rida: rida(d), kuras: (tekstas(d, 'kuras') || undefined) as Kuras | undefined };
    case 'skambutis':
      return { ...bendra, tipas, prase: tekstas(d, 'prase'), sumaCt: pinigai(d, 'suma'), atsakymas: tekstas(d, 'atsakymas') as Atsakymas };
    case 'samata':
      return { ...bendra, tipas, sumaCt: pinigai(d, 'suma'), terminas: tekstas(d, 'terminas') || undefined, budas: tekstas(d, 'budas') as Budas };
    case 'saskaita':
      return { ...bendra, tipas, sumaCt: pinigai(d, 'suma')! };
    case 'atsiemimas':
      return { ...bendra, tipas, rida: rida(d), senosDalys: tekstas(d, 'senos') as SenosDalysMan };
    default:
      return { ...bendra, tipas: 'pastaba' };
  }
}

export async function manoBylaVaizdas(ctx: Ctx, id: string): Promise<Vaizdas> {
  const b = await ctx.mano.byla(id);
  const irasai = eilesTvarka(b).reverse();
  return {
    skirtukas: 'klientas',
    antraste: b.automobilis,
    atgal: '#/mano',
    turinys: html`
      <p class="savi">${ZYMA}. Tik šiame telefone.</p>
      ${laikinaPastaba(ctx)}
      <div class="eile">${busenosZyma(b)}<small>${b.servisas}${b.servisoTel && html` · <a href="tel:${b.servisoTel}">${b.servisoTel}</a>`}</small></div>
      <p>${laisvas(b.darbas)}</p>
      ${b.noriuSenuDaliu && html`<p class="pastaba">Noriu atgauti senas dalis.</p>`}
      ${taisymuSarasas(b)}
      ${sumuKorta(b)}
      ${veiksmuFormos(b)}
      <h2>Įrašai (naujausi viršuje)</h2>
      ${irasai.length ? irasai.map((x) => html`<article class="korta">${irasoTurinys(x)}${irasoVeiksmai(b, x)}</article>`)
        : html`<p class="pastaba">Įrašų dar nėra.</p>`}
      <a class="mygtukas pilnas" href="#/mano/suvestine/${b.id}">Suvestinė ginčui</a>
      <button type="button" class="mygtukas pilnas antrinis" id="eksportas">Atsisiųsti šios bylos failą</button>
      <p class="pastaba">Šis failas skirtas perduoti kitiems, iš jo atkurti negalima. Įrašai yra tik šiame telefone: kad nedingtų, pasidarykite <a href="#/klientas">atsarginę kopiją</a>.</p>
      <details class="korta"><summary>Ištrinti bylą</summary>
        <form id="mano-istrinti"><p>Dings visi šio remonto įrašai ir nuotraukos. Jei gali kilti ginčas, pirma išsisaugokite suvestinę.</p>
          <label class="varnele"><input type="checkbox" name="supratau">Supratau, kad atkurti nebus galima.</label>
          <button class="mygtukas pilnas pavojus">Ištrinti bylą</button></form></details>`,
    susieti(el) {
      forma(ctx, el, '[data-tipas]', async (d, f) => {
        const n = skaitytiIrasa(f.dataset.tipas as ManoIrasas['tipas'], d);
        const foto = n.tipas === 'samata' ? 'samatos-foto' : 'foto';
        pridetiIrasa(b, { ...n, nuotraukos: fotoVietos(f, foto) }, new Date()); // patikra prieš įrašant nuotraukas
        const naujos = await nuotraukuIrasai(ctx, f, foto);
        await ctx.mano.irasyti(b.id, { ...n, nuotraukos: naujos.map((x) => x.id) }, naujos);
        prasytiNetrinti();
        ctx.pranesti('Įrašyta.');
        await ctx.perpiesti();
        window.scrollTo(0, 0);
      });
      forma(ctx, el, '[data-atsakymas]', async (_, f, ats) => {
        const x = b.irasai.find((y) => y.id === f.dataset.atsakymas);
        if (x?.tipas !== 'skambutis') return;
        const kas = `„${x.prase}“${x.sumaCt === undefined ? ' (kaina nepasakyta)' : `, papildomai ${eurai(x.sumaCt)}`}`;
        // Atšaukus klausimą, kitas paspaudimas yra sąmoningas, ne dvigubas bakstelėjimas.
        const gerai = ats === 'sutikau'
          ? await patvirtinti(`Įrašyti, kad SUTIKOTE su ${kas}?`, 'Taip, sutikau')
          : await patvirtinti(`Įrašyti, kad NESUTIKOTE su ${kas}?`, 'Taip, nesutikau');
        if (!gerai) return ctx.leistiKartoti();
        await ctx.mano.atsakyti(b.id, f.dataset.atsakymas!, ats as 'sutikau' | 'nesutikau');
        await ctx.perpiesti();
      });
      forma(ctx, el, '[data-atsaukti]', async (_, f) => {
        if (!(await patvirtinti('Atšaukti šį įrašą? Jis liks matomas su žyma „atšaukta“, bet nebebus skaičiuojamas.', 'Atšaukti įrašą'))) return ctx.leistiKartoti();
        await ctx.mano.atsaukti(b.id, f.dataset.atsaukti!);
        await ctx.perpiesti();
      });
      forma(ctx, el, '[data-papildyti]', async (d, f) => {
        await ctx.mano.papildyti(b.id, f.dataset.papildyti!, { sumaCt: pinigai(d, 'suma'), terminas: tekstas(d, 'terminas') || undefined });
        ctx.pranesti('Įrašyta.');
        await ctx.perpiesti();
      });
      forma(ctx, el, '#mano-taisyti', async (d) => {
        // Laukai, kurių vartotojas nelietė, imami iš dabartinės bylos: atidaryta sena forma neturi tyliai
        // grąžinti to, kas pataisyta kitame lange.
        const dabar = await ctx.mano.byla(b.id);
        const paliesta = (vardas: string) => {
          const x = el.querySelector<HTMLInputElement>(`#mano-taisyti [name="${vardas}"]`)!;
          return x.type === 'checkbox' ? x.checked !== x.defaultChecked : x.value !== x.defaultValue;
        };
        const imti = (vardas: string, buve: string) => (paliesta(vardas) ? tekstas(d, vardas) : buve);
        await ctx.mano.taisyti(b.id, {
          servisas: imti('servisas', dabar.servisas), servisoTel: imti('tel', dabar.servisoTel),
          automobilis: imti('automobilis', dabar.automobilis), darbas: imti('darbas', dabar.darbas),
          noriuSenuDaliu: paliesta('senos') ? d.get('senos') !== null : dabar.noriuSenuDaliu,
        });
        ctx.pranesti('Pataisyta.');
        await ctx.perpiesti();
        window.scrollTo(0, 0);
      });
      forma(ctx, el, '#mano-istrinti', async (d) => {
        if (!d.get('supratau')) throw new DalykineKlaida('Pažymėkite, kad suprantate, jog atkurti nebus galima.');
        await ctx.mano.trinti(b.id);
        ctx.eiti('#/mano', true);
      });
      el.querySelectorAll<HTMLButtonElement>('[data-kopijuoti]').forEach((m) => m.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(m.dataset.kopijuoti!);
          ctx.pranesti('Tekstas nukopijuotas.');
        } catch {
          ctx.pranesti('Nukopijuoti nepavyko – pažymėkite tekstą ranka.');
        }
      }));
      el.querySelector('#eksportas')!.addEventListener('click', async () => {
        const foto = await Promise.all(manoNuotraukos(b).map((n) => ctx.mano.nuotraukaPagalId(n)));
        atsisiusti(`mechanikas-remontas-${b.id}.json`,
          JSON.stringify({ programa: 'mechanikas', pastaba: ZYMA, byla: b, nuotraukos: foto }), 'application/json');
      });
    },
  };
}

export async function manoSuvestine(ctx: Ctx, id: string): Promise<Vaizdas> {
  const b = await ctx.mano.byla(id);
  return {
    skirtukas: 'klientas',
    antraste: 'Įrašų suvestinė',
    atgal: `#/mano/byla/${b.id}`,
    turinys: html`<button class="mygtukas pilnas nespausdinti" id="spausdinti" disabled>Ruošiama…</button>
    <article class="suvestine">
      <h1>Vairuotojo įrašai apie remontą</h1>
      <p><b>${ZYMA}.</b> Tai ne ekspertizės išvada ir ne teisinė konsultacija.</p>
      <p class="pastaba">Sudaryta <span data-laikas>${laikas(new Date().toISOString())}</span></p>
      <p class="pastaba">Laikai – pagal šio telefono laikrodį. Prie nuotraukos rodoma, kada ji pridėta į programą, o ne kada daryta.
        Telefone laikomus įrašus galima pakeisti, todėl svarbiausia – sąmata, sąskaita ir susirašinėjimas su servisu.</p>
      <dl class="skirtumai">
        <dt>Servisas (kaip įrašė vairuotojas)</dt><dd>${b.servisas}${b.servisoTel && html`<br>${b.servisoTel}`}</dd>
        <dt>Automobilis</dt><dd>${b.automobilis}</dd>
        <dt>Senos dalys</dt><dd>${b.noriuSenuDaliu ? 'norima atgauti' : 'neprašyta'}</dd>
      </dl>
      <p>${laisvas(b.darbas)}</p>
      ${taisymuSarasas(b)}
      ${sumuKorta(b)}
      <h2>Įrašai eilės tvarka</h2>
      ${eilesTvarka(b).map((x) => html`<section class="korta">${irasoTurinys(x)}</section>`)}
    </article>`,
    susieti(el) {
      const m = el.querySelector<HTMLButtonElement>('#spausdinti')!;
      el.addEventListener('nuotraukos-ikeltos', () => {
        m.disabled = false;
        m.textContent = 'Spausdinti / išsaugoti PDF';
      }, { once: true });
      m.addEventListener('click', () => spausdinti());
    },
  };
}
