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
import { kauptiNuotraukas, nustatytiFailus } from './ui/formos';
import { atrakinti, islaikytiIvestis, surasyta, turiJuodrasti } from './ui/islaikymas';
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
  let rodomas: string | undefined; // vaizdas, kuris dabar ekrane (žr. raktas)
  /** Vaizdas atpažįstamas pagal adresą ir tai, kieno vardu žiūrima: vieno tiekėjo juodraštis nepatenka kitam. */
  const raktas = (adresas: string, main: Element | null) =>
    `${adresas || '#/'} ${main?.querySelector<HTMLElement>('[data-kas]')?.dataset.kas ?? ''}`;
  // Išėjus iš vaizdo su neišsiųsta įvestimi, jis atidedamas ir grįžus įvestis atkuriama (tik kol puslapis neperkrautas).
  const juodrasciai = new Map<string, HTMLElement>();
  /** Surašyta formose, kurių nebeliko (pvz., kitame lange jau įrašyta): rodoma, kol vartotojas uždaro. */
  const neirasyta = new Map<string, string[]>();
  // Antras bakstelėjimas į tą pačią vietą pataikytų į mygtuką, atsiradusį po pirmojo.
  let siuntimas = { laikas: -Infinity, x: 0, y: 0 };
  const ctx: Ctx = {
    p,
    mano,
    serveris: serveryje,
    kopijos: saugykla,
    laikina,
    issiusta(forma, adresas) {
      const vaizdas = raktas(adresas, forma.closest('main'));
      const pasirinkiklis = `form#${forma.id}`;
      const atidetas = juodrasciai.get(vaizdas);
      atidetas?.querySelector<HTMLElement>(pasirinkiklis)?.setAttribute('data-baigta', '1');
      if (atidetas && !turiJuodrasti(atidetas)) juodrasciai.delete(vaizdas);
      // Įrašymo metu grįžus į tą patį vaizdą, jame yra užrakinta formos kopija – ją reikia išvalyti.
      const kopija = rodomas === vaizdas ? saknis.querySelector<HTMLElement>(`${pasirinkiklis}[data-kopija]`) : null;
      if (!kopija || kopija === forma) return;
      kopija.dataset.baigta = '1';
      void piesti(false);
    },
    nepavyko(forma, adresas) {
      const vaizdas = raktas(adresas, forma.closest('main'));
      const pasirinkiklis = `form#${forma.id}[data-kopija]`;
      const ekrane = rodomas === vaizdas ? saknis.querySelector<HTMLElement>(pasirinkiklis) : null;
      const atidetas = juodrasciai.get(vaizdas);
      const atideta = atidetas?.querySelector<HTMLElement>(pasirinkiklis);
      if (ekrane) atrakinti(ekrane);
      if (atideta) atrakinti(atideta);
      // Formos niekur nebeliko – surašyta parodoma tekstu, kad neprapultų.
      if (!ekrane && !atideta && !atidetas?.contains(forma)) neirasyta.set(vaizdas, [...(neirasyta.get(vaizdas) ?? []), ...surasyta(forma)]);
      if (rodomas === vaizdas) void piesti(false);
    },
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
    let pavyko = true;
    try {
      const [r, vaizdas] = rasta ?? MARSRUTAI[0]!;
      v = await vaizdas(ctx, hash.match(r)?.[1] ?? '');
    } catch (e) {
      // Atnaujinant nepavykus (pvz., nutrūkus ryšiui) ekrane lieka tai, kas buvo.
      if (atnaujinimas) {
        ctx.pranesti(e instanceof Error ? e.message : String(e));
        return;
      }
      pavyko = false;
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
    const esama = saknis.querySelector<HTMLElement>('main');
    const buves = svarus ? undefined : rodomas;
    if (svarus) {
      // Pasikeitė duomenys ar tapatybė – senos įvesties perkelti nebegalima.
      // Vairuotojo vietinės bylos nuo tapatybės nepriklauso, todėl jų juodraščiai lieka.
      for (const zemelapis of [juodrasciai, neirasyta]) {
        for (const h of zemelapis.keys()) if (!h.startsWith('#/mano')) zemelapis.delete(h);
      }
    }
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
    const vaizdas = pavyko ? raktas(hash, main) : undefined;
    rodomas = vaizdas;
    if (esama && buves !== undefined && buves !== vaizdas) {
      if (turiJuodrasti(esama)) juodrasciai.set(buves, esama);
      else juodrasciai.delete(buves);
    }
    if (vaizdas !== undefined) {
      const tasPats = buves === vaizdas;
      const sena = tasPats ? esama : juodrasciai.get(vaizdas);
      juodrasciai.delete(vaizdas);
      if (sena) {
        const dingo = islaikytiIvestis(sena, main, !tasPats);
        if (dingo.length) neirasyta.set(vaizdas, [...(neirasyta.get(vaizdas) ?? []), ...dingo]);
      }
    }
    const prarasta = vaizdas === undefined ? undefined : neirasyta.get(vaizdas);
    if (prarasta) {
      main.insertAdjacentHTML('afterbegin', html`<div class="korta svarbu" role="alert" data-neirasyta>
        <p><b>Neįrašyta.</b> Pradėtos pildyti formos nebėra. Buvote surašę:</p>
        <p class="neirasyta">${prarasta.join('\n')}</p>
        <button type="button" class="mygtukas pilnas antrinis" data-supratau>Supratau</button></div>`.s);
      main.querySelector('[data-supratau]')!.addEventListener('click', (e) => {
        neirasyta.delete(vaizdas!);
        (e.target as HTMLElement).closest('[data-neirasyta]')!.remove();
      });
    }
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
        juodrasciai.clear();
        saknis.innerHTML = '';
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
  saknis.addEventListener('change', (e) => {
    failasParinktas();
    kauptiNuotraukas(e.target);
  });
  saknis.addEventListener('click', (e) => {
    const valyti = (e.target as HTMLElement).closest('[data-valyti-foto]');
    const laukas = valyti?.closest('.foto-ivestis')?.querySelector<HTMLInputElement>('input[type=file]');
    if (laukas) nustatytiFailus(laukas, []);
  });
  // Perkraunant ar uždarant puslapį atidėta įvestis dingtų – naršyklė (kur leidžia) paklaus.
  addEventListener('beforeunload', (e) => {
    const main = saknis.querySelector('main');
    if (juodrasciai.size || neirasyta.size || (main && turiJuodrasti(main)) || document.querySelector('.uzdanga')) e.preventDefault();
  });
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
