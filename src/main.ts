import './style.css';
import { Paslauga } from './app/paslauga';
import { AtmintiesSaugykla } from './data/atmintis';
import type { Atkuriama } from './data/atsargine';
import { uzpildytiDemo } from './data/demo';
import { IndexedDbSaugykla } from './data/indexeddb';
import type { ManoSaugykla, Saugykla } from './data/saugykla';
import { ManoPaslauga } from './app/mano';
import type { Komandos } from './app/komandos';
import { ServerioPaslauga } from './data/serveris';
import { REZIMAS, serveris } from './ui/serveris';
import { islaikytiIvestis } from './ui/islaikymas';
import { atmintine } from './ui/atmintine';
import { ikeltiNuotraukas, PERZIURA, type Ctx, type Vaizdas } from './ui/bendri';
import { patvirtinti } from './ui/patvirtinti';
import { html } from './ui/html';
import { apie } from './ui/apie';
import { bylosVaizdas, naujas, pradzia } from './ui/klientas';
import { manoBylaVaizdas, manoNauja, manoSarasas, manoSuvestine } from './ui/mano';
import { suvestine } from './ui/suvestine';
import { lenta, lentosByla, profilis, servisas, servisoByla } from './ui/tiekejas';

const DB = 'mechanikas';

const MARSRUTAI: [RegExp, (ctx: Ctx, id: string) => Promise<Vaizdas>][] = [
  [/^#\/$/, apie],
  [/^#\/klientas$/, pradzia],
  [/^#\/serveris$/, serveris],
  [/^#\/mano$/, manoSarasas],
  [/^#\/mano\/nauja$/, manoNauja],
  [/^#\/mano\/byla\/(\w+)$/, manoBylaVaizdas],
  [/^#\/mano\/suvestine\/(\w+)$/, manoSuvestine],
  [/^#\/klientas\/naujas$/, naujas],
  [/^#\/klientas\/byla\/(\w+)$/, bylosVaizdas],
  [/^#\/lenta$/, lenta],
  [/^#\/lenta\/byla\/(\w+)$/, lentosByla],
  [/^#\/servisas$/, servisas],
  [/^#\/servisas\/byla\/(\w+)$/, servisoByla],
  [/^#\/tiekejas\/([\w-]+)$/, profilis],
  [/^#\/spausdinti\/(\w+)$/, (ctx, id) => suvestine(ctx, id)],
  [/^#\/servisas\/spausdinti\/(\w+)$/, (ctx, id) => suvestine(ctx, id, true)],
];

async function paleisti(): Promise<void> {
  const saknis = document.getElementById('app')!;
  const serveryje = atmintine.getItem(REZIMAS) === 'serveris' ? new ServerioPaslauga(localStorage) : undefined;
  // Vietinė saugykla reikalinga ir serverio režime: vairuotojo savarankiškos bylos į serverį nesiunčiamos.
  let saugykla: Saugykla & Atkuriama & ManoSaugykla;
  let laikina = false;
  try {
    saugykla = await IndexedDbSaugykla.atidaryti(DB);
  } catch {
    saugykla = new AtmintiesSaugykla();
    laikina = true;
  }
  let vietine: Paslauga | undefined;
  if (!serveryje) {
    // Pilna saugykla neturi sustabdyti programos – esamas bylas vis tiek galima peržiūrėti.
    await uzpildytiDemo(saugykla, new Date()).catch((e) => console.warn(e.message));
    vietine = new Paslauga(saugykla);
  }
  const p: Komandos = serveryje ?? vietine!;
  const mano = new ManoPaslauga(saugykla);

  let eiles = 0;
  let perejimai = 0;
  let piesiama = 0;
  let renkamasiFaila = false;
  let parodyta = '';
  // Antras bakstelėjimas į tą pačią vietą pataikytų į mygtuką, atsiradusį po pirmojo.
  let siuntimas = { laikas: -Infinity, x: 0, y: 0 };
  const ctx: Ctx = {
    p,
    mano,
    serveris: serveryje,
    kopijos: saugykla,
    eiti: (h, pakeisti) => {
      if (pakeisti) location.replace(new URL(h, location.href).href);
      else location.hash = h;
    },
    perpiesti: (svarus) => piesti(false, svarus),
    leistiKartoti: () => { siuntimas.laikas = -Infinity; },
    pranesti(t) {
      const el = document.getElementById('pranesimas')!;
      el.textContent = t;
      el.classList.add('matomas');
      clearTimeout(Number(el.dataset.laikmatis));
      el.dataset.laikmatis = String(setTimeout(() => el.classList.remove('matomas'), 3500));
    },
    isvalytiPranesima() {
      const el = document.getElementById('pranesimas')!;
      clearTimeout(Number(el.dataset.laikmatis));
      el.textContent = '';
      el.classList.remove('matomas');
    },
  };

  /** atnaujinimas: „auto“ – grįžus į langą, „ranka“ – paspaudus; tada be pakeitimų niekas neperpiešiama. */
  async function piesti(naujasPuslapis: boolean, svarus = false, atnaujinimas?: 'auto' | 'ranka'): Promise<void> {
    piesiama++;
    try {
      await piestiVaizda(naujasPuslapis, svarus, atnaujinimas);
    } finally {
      piesiama--;
    }
  }

  const issiunciama = () => saknis.querySelector('form[data-issiusta]') !== null;

  function atnaujinti(kaip: 'auto' | 'ranka'): void {
    if (piesiama || issiunciama() || document.visibilityState !== 'visible') return;
    // Telefone atidarius nuotraukų parinkiklį ar kamerą puslapis pasislepia – perpiešus parinkta nuotrauka dingtų.
    if (kaip === 'auto' && renkamasiFaila) return;
    void piesti(false, false, kaip);
  }

  async function piestiVaizda(naujasPuslapis: boolean, svarus: boolean, atnaujinimas?: 'auto' | 'ranka'): Promise<void> {
    const sitas = ++eiles;
    if (naujasPuslapis) ctx.isvalytiPranesima();
    const hash = location.hash || '#/';
    const rasta = MARSRUTAI.find(([r]) => r.test(hash));
    let v: Vaizdas;
    try {
      const [r, vaizdas] = rasta ?? MARSRUTAI[0]!;
      v = await vaizdas(ctx, hash.match(r)?.[1] ?? '');
    } catch (e) {
      // Atnaujinant nepavykus (pvz., nutrūkus ryšiui) ekrane lieka tai, kas buvo.
      if (atnaujinimas) {
        ctx.pranesti(e instanceof Error ? e.message : String(e));
        return;
      }
      v = {
        skirtukas: 'klientas', antraste: 'Nepavyko atidaryti', atgal: '#/klientas',
        turinys: html`<p class="klaida">${e instanceof Error ? e.message : String(e)}</p>`,
      };
    }
    // Kol buvo skaitoma, vartotojas galėjo pereiti kitur ar išsiųsti formą.
    if (sitas !== eiles || (atnaujinimas && issiunciama())) return;
    // Suvestinės sudarymo laikas keičiasi savaime – į palyginimą neįtraukiamas.
    const turinys = v.antraste + v.turinys.s.replace(/<span data-laikas>[^<]*<\/span>/, '');
    if (atnaujinimas && turinys === parodyta) {
      if (atnaujinimas === 'ranka') ctx.pranesti('Naujų pakeitimų nėra.');
      return;
    }
    parodyta = turinys;
    const y = window.scrollY;
    const sena = naujasPuslapis || svarus ? null : saknis.querySelector<HTMLElement>('main');
    const skirtukas = (id: Vaizdas['skirtukas'], t: string) =>
      html`<a href="#/${id}" ${v.skirtukas === id ? html`aria-current="page"` : ''}>${t}</a>`;
    saknis.innerHTML = html`
      <header class="virsus">
        ${v.atgal ? html`<a class="atgal" href="${v.atgal}" aria-label="Atgal">‹</a>` : html`<a class="logo" href="#/" aria-label="Pradžia: kaip tai veikia">M</a>`}
        <h1 tabindex="-1">${v.antraste}</h1>
        ${v.skirtukas !== 'pradzia' && html`<button type="button" class="atnaujinti" data-atnaujinti>Atnaujinti</button>`}
      </header>
      <aside class="prototipas" aria-label="Apie prototipą">${serveryje ? 'Prototipas: serverio režimas (vietinis API).'
        : `Prototipas: duomenys tik šioje naršyklėje${laikina ? ' ir dings uždarius (saugykla neprieinama)' : ''}.`} DEMO tiekėjai išgalvoti.
        ${PERZIURA && 'Privati peržiūra: čia neveikia spausdinimas, atsisiuntimas, įdiegimas ir darbas be ryšio.'}</aside>
      <main>${v.turinys}
        ${hash === '#/klientas' && vietine ? html`<footer>
          <button class="nuoroda" id="isvalyti">Ištrinti visus šios naršyklės duomenis</button></footer>` : ''}
      </main>
      <nav class="apacia">${skirtukas('klientas', 'Klientas')}${skirtukas('lenta', 'Darbų lenta')}${skirtukas('servisas', 'Servisas')}</nav>`.s;
    document.title = `${v.antraste} – Mechanikas`;
    const main = saknis.querySelector<HTMLElement>('main')!;
    if (sena) islaikytiIvestis(sena, main);
    if (v.atgalIstorija) {
      saknis.querySelector('.atgal')?.addEventListener('click', (e) => {
        if (!perejimai) return;
        e.preventDefault();
        history.back();
      });
    }
    v.susieti?.(main);
    main.querySelector('#isvalyti')?.addEventListener('click', () => {
      void patvirtinti('Ištrinti visas bylas ir nuotraukas šioje naršyklėje? Atkurti nebus galima.', 'Ištrinti viską').then((taip) => {
        if (!taip) return;
        const r = indexedDB.deleteDatabase(DB);
        r.onsuccess = r.onblocked = () => location.reload();
        atmintine.removeItem('mechanikas.tiekejas');
      });
    });
    window.scrollTo(0, naujasPuslapis ? 0 : y);
    // Perėjus į kitą vaizdą ekrano skaitytuvas perskaito antraštę, o klaviatūra tęsia nuo pradžios.
    if (naujasPuslapis && perejimai) saknis.querySelector('h1')!.focus({ preventScroll: true });
    if (atnaujinimas) ctx.pranesti('Duomenys atnaujinti.');
    // Savarankiškų bylų nuotraukos yra vietoje ir tada, kai kitos – serveryje.
    await ikeltiNuotraukas(main, {
      nuotraukaPagalId: async (id) => (await p.nuotraukaPagalId(id).catch(() => undefined)) ?? mano.nuotraukaPagalId(id),
    });
    main.dispatchEvent(new CustomEvent('nuotraukos-ikeltos'));
  }

  saknis.addEventListener('click', (e) => {
    const el = e.target as HTMLElement;
    if (e.detail && el.closest('form button:not([type=button])')) {
      const greitai = e.timeStamp - siuntimas.laikas < 500
        && Math.abs(e.clientX - siuntimas.x) < 30 && Math.abs(e.clientY - siuntimas.y) < 30;
      if (greitai) {
        e.preventDefault();
        return;
      }
      siuntimas = { laikas: e.timeStamp, x: e.clientX, y: e.clientY };
    } else siuntimas.laikas = -Infinity; // paliesta kas kita – toliau spaudžiama sąmoningai
    if (el instanceof HTMLInputElement && el.type === 'file') renkamasiFaila = true;
    if (el.closest('[data-atnaujinti]')) atnaujinti('ranka');
    // Paspaudus jau atidarytą skirtuką adresas nesikeičia, todėl perskaitoma čia.
    const skirtukas = el.closest<HTMLAnchorElement>('.apacia a');
    if (skirtukas && skirtukas.hash === (location.hash || '#/')) {
      e.preventDefault();
      window.scrollTo(0, 0);
      atnaujinti('ranka');
    }
  });
  // Jei tarp paspaudimų kažkas įrašyta ar pasirinkta, tai nebe atsitiktinis antras bakstelėjimas.
  saknis.addEventListener('input', () => { siuntimas.laikas = -Infinity; });
  const failasParinktas = () => { renkamasiFaila = false; };
  saknis.addEventListener('change', failasParinktas);
  saknis.addEventListener('cancel', failasParinktas, true);
  document.addEventListener('visibilitychange', () => atnaujinti('auto'));
  addEventListener('focus', () => atnaujinti('auto'));

  addEventListener('perziura-negalima', () => ctx.pranesti('Privačioje peržiūroje tai neveikia.'));
  addEventListener('hashchange', () => {
    perejimai++;
    renkamasiFaila = false;
    siuntimas.laikas = -Infinity;
    void piesti(true);
  });
  await piesti(true);
  if (import.meta.env.PROD && !PERZIURA && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch((e) => console.warn(e.message));
  }
}

void paleisti();
