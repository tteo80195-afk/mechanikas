import './style.css';
import { Paslauga } from './app/paslauga';
import { AtmintiesSaugykla } from './data/atmintis';
import { uzpildytiDemo } from './data/demo';
import { bylosNuotraukos } from './domain/byla';
import { IndexedDbSaugykla } from './data/indexeddb';
import type { Saugykla } from './data/saugykla';
import type { Komandos } from './app/komandos';
import { ServerioPaslauga } from './data/serveris';
import { REZIMAS, serveris } from './ui/serveris';
import { islaikytiIvestis } from './ui/islaikymas';
import { atsisiusti, ikeltiNuotraukas, type Ctx, type Vaizdas } from './ui/bendri';
import { html } from './ui/html';
import { apie } from './ui/apie';
import { bylosVaizdas, naujas, pradzia } from './ui/klientas';
import { suvestine } from './ui/suvestine';
import { lenta, lentosByla, profilis, servisas, servisoByla } from './ui/tiekejas';

const DB = 'mechanikas';

const MARSRUTAI: [RegExp, (ctx: Ctx, id: string) => Promise<Vaizdas>][] = [
  [/^#\/$/, apie],
  [/^#\/klientas$/, pradzia],
  [/^#\/serveris$/, serveris],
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
  const serveryje = localStorage.getItem(REZIMAS) === 'serveris' ? new ServerioPaslauga(localStorage) : undefined;
  let saugykla: Saugykla | undefined;
  let vietine: Paslauga | undefined;
  let laikina = false;
  if (!serveryje) {
    try {
      saugykla = await IndexedDbSaugykla.atidaryti(DB);
    } catch {
      saugykla = new AtmintiesSaugykla();
      laikina = true;
    }
    await uzpildytiDemo(saugykla, new Date());
    vietine = new Paslauga(saugykla);
  }
  const p: Komandos = serveryje ?? vietine!;

  let eiles = 0;
  let perejimai = 0;
  let piesiama = 0;
  let renkamasiFaila = false;
  let parodyta = '';
  const ctx: Ctx = {
    p,
    serveris: serveryje,
    eiti: (h) => { location.hash = h; },
    perpiesti: (svarus) => piesti(false, svarus),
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
        <h1>${v.antraste}</h1>
        ${v.skirtukas !== 'pradzia' && html`<button type="button" class="atnaujinti" data-atnaujinti>Atnaujinti</button>`}
      </header>
      <p class="prototipas">${serveryje ? 'Prototipas: serverio režimas (vietinis API).'
        : `Prototipas: duomenys tik šioje naršyklėje${laikina ? ' ir dings uždarius (saugykla neprieinama)' : ''}.`} DEMO tiekėjai išgalvoti.</p>
      <main>${v.turinys}
        ${hash === '#/klientas' && vietine ? html`<footer>
          <button class="nuoroda" id="kopija">Atsisiųsti savo duomenų kopiją (JSON)</button>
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
    main.querySelector('#kopija')?.addEventListener('click', async () => {
      const bylos = await vietine!.bylos();
      const ids = new Set(bylos.flatMap(bylosNuotraukos));
      const nuotraukos = await Promise.all([...ids].map((id) => saugykla!.nuotrauka(id)));
      atsisiusti('mechanikas-kopija.json', JSON.stringify({ bylos, tiekejai: await p.tiekejai(), nuotraukos }), 'application/json');
    });
    main.querySelector('#isvalyti')?.addEventListener('click', () => {
      if (!confirm('Ištrinti visas bylas ir nuotraukas šioje naršyklėje? Atkurti nebus galima.')) return;
      const r = indexedDB.deleteDatabase(DB);
      r.onsuccess = r.onblocked = () => location.reload();
      localStorage.removeItem('mechanikas.tiekejas');
    });
    window.scrollTo(0, naujasPuslapis ? 0 : y);
    if (atnaujinimas) ctx.pranesti('Duomenys atnaujinti.');
    await ikeltiNuotraukas(main, p);
    main.dispatchEvent(new CustomEvent('nuotraukos-ikeltos'));
  }

  saknis.addEventListener('click', (e) => {
    const el = e.target as HTMLElement;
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
  const failasParinktas = () => { renkamasiFaila = false; };
  saknis.addEventListener('change', failasParinktas);
  saknis.addEventListener('cancel', failasParinktas, true);
  document.addEventListener('visibilitychange', () => atnaujinti('auto'));
  addEventListener('focus', () => atnaujinti('auto'));

  addEventListener('hashchange', () => {
    perejimai++;
    renkamasiFaila = false;
    void piesti(true);
  });
  await piesti(true);
}

void paleisti();
