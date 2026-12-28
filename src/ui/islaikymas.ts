import { nustatytiFailus } from './formos';

type Laukas = HTMLInputElement;

const zymimas = (n: Laukas) => n.type === 'checkbox' || n.type === 'radio';

/** Ar vartotojas pats ką nors pakeitė šiame lauke. */
function pakeistas(x: Element): boolean {
  if (x instanceof HTMLSelectElement) {
    // Be „selected“ atributo numatytasis yra pirmas variantas.
    return x.selectedIndex !== Math.max(0, Array.from(x.options).findIndex((o) => o.defaultSelected));
  }
  const l = x as Laukas;
  if (l.type === 'file') return !!l.files?.length;
  if (zymimas(l)) return l.checked !== l.defaultChecked;
  return l.value !== l.defaultValue;
}

/** Ar yra neišsiųsta įvestis, kurią verta pasilikti išėjus iš vaizdo. */
export function turiJuodrasti(el: HTMLElement): boolean {
  return Array.from(el.querySelectorAll<HTMLFormElement>('form[id]')).some((f) => !f.dataset.baigta
    && (!!f.dataset.liesta || Array.from(f.querySelectorAll('input, textarea, select')).some(pakeistas)));
}

/** Dar įrašomos formos kopija: kol nežinia, kuo baigsis, antrą kartą jos išsiųsti negalima. */
function uzrakinti(f: HTMLFormElement): void {
  f.dataset.kopija = '1';
  f.dataset.issiusta = '1';
  f.querySelectorAll<HTMLButtonElement>('button:not(:disabled)').forEach((m) => {
    m.disabled = true;
    m.dataset.uzrakinta = '1';
  });
}

export function atrakinti(f: HTMLElement): void {
  delete f.dataset.issiusta;
  f.querySelectorAll<HTMLButtonElement>('button[data-uzrakinta]').forEach((m) => {
    m.disabled = false;
    delete m.dataset.uzrakinta;
  });
}

/** Tai, ką vartotojas surašė formoje, kurios nebėra, – kad neprapultų tyliai. */
export function surasyta(f: HTMLFormElement): string[] {
  return Array.from(f.querySelectorAll<Laukas>('input, textarea')).filter((x) => !zymimas(x) && pakeistas(x)).map((x) => {
    const pavadinimas = x.closest('label')?.firstChild?.textContent?.trim() || x.name;
    return `${pavadinimas}: ${x.type === 'file' ? `pasirinkta nuotraukų – ${x.files!.length}` : x.value}`;
  });
}

/**
 * Perpiešiant tą patį vaizdą (arba į jį grįžus – atkuriama), neišsiųstose formose įvesti duomenys neprarandami.
 * Perkeliama tik tai, ką vartotojas pats pakeitė – nauji numatytieji laukai lieka nauji.
 * Forma atpažįstama pagal id, todėl į jį įeina tai, su kuo sutinkama (pvz., sąmatos ID).
 * Grąžina, kas buvo surašyta formose, kurių naujame vaizde nebėra.
 */
export function islaikytiIvestis(sena: HTMLElement, nauja: HTMLElement, atkuriama = false): string[] {
  // Pasikeitus, kieno vardu žiūrima (kitame skirtuke pakeistas tiekėjas), juodraščiai neperkeliami.
  const kas = (el: HTMLElement) => el.querySelector<HTMLElement>('[data-kas]')?.dataset.kas;
  if (kas(sena) !== kas(nauja)) return [];

  const aktyvus = document.activeElement instanceof HTMLElement && sena.contains(document.activeElement)
    ? document.activeElement : null;
  // Sėkmingai išsiųstos formos įvestis nebereikalinga. Grįžus į vaizdą dar įrašoma forma atkuriama užrakinta.
  const atlikta = (f: HTMLElement) => !!f.dataset.baigta || (!atkuriama && !!f.dataset.issiusta);

  // Ką tik sėkmingai išsiųsta forma suskleidžiama, visa kita lieka kaip buvo.
  const atskleista = new Set(Array.from(sena.querySelectorAll('details[open]'))
    .filter((d) => !Array.from(d.querySelectorAll('form')).some(atlikta))
    .map((d) => d.querySelector('summary')?.textContent));
  nauja.querySelectorAll('details').forEach((d) => {
    if (atskleista.has(d.querySelector('summary')?.textContent ?? '')) d.open = true;
  });

  const prarasta = Array.from(sena.querySelectorAll<HTMLFormElement>('form[id]'))
    // Dar įrašomos formos nebūti gali todėl, kad įrašas jau pavyko; nepavykus apie tai pasakys pats įrašymas.
    .filter((s) => !atlikta(s) && !s.dataset.issiusta && !nauja.querySelector(`form#${s.id}`))
    .flatMap(surasyta);

  nauja.querySelectorAll<HTMLFormElement>('form[id]').forEach((f) => {
    const s = sena.querySelector<HTMLFormElement>(`form#${f.id}`);
    if (!s || atlikta(s)) return;
    if (s.dataset.issiusta) uzrakinti(f);
    const eilutes = s.dataset.liesta ? s.querySelector('[data-eilutes]') : null;
    if (eilutes) {
      f.dataset.liesta = '1';
      f.querySelector('[data-eilutes]')?.replaceChildren(...eilutes.childNodes);
    }
    f.querySelectorAll<Laukas>('input, textarea, select').forEach((n) => {
      if (n.closest('[data-eilutes]') || !(n.name || n.id)) return;
      const x = s.querySelector<Laukas>(
        n.name ? `[name="${n.name}"]${zymimas(n) && n.hasAttribute('value') ? `[value="${n.value}"]` : ''}` : `#${n.id}`);
      if (!x || !pakeistas(x)) return;
      if (n.type === 'file') nustatytiFailus(n, Array.from(x.files!));
      else if (zymimas(n)) n.checked = x.checked;
      else n.value = x.value;
    });
  });

  if (aktyvus) {
    // Perkelta eilutė yra tas pats elementas; kitaip ieškomas toks pat laukas naujoje formoje.
    const formosId = aktyvus.closest('form')?.id;
    const vardas = aktyvus.getAttribute('name');
    const tikslas = nauja.contains(aktyvus) ? aktyvus
      : formosId && vardas ? nauja.querySelector<HTMLElement>(`form#${formosId} [name="${vardas}"]`) : null;
    tikslas?.focus({ preventScroll: true });
  }
  return prarasta;
}
