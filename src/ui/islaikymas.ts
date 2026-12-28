/**
 * Perpiešiant tą patį vaizdą, neišsiųstose formose įvesti duomenys neprarandami.
 * Perkeliama tik tai, ką vartotojas pats pakeitė – nauji numatytieji laukai lieka nauji.
 * Forma atpažįstama pagal id, todėl į jį įeina tai, su kuo sutinkama (pvz., sąmatos ID).
 */
export function islaikytiIvestis(sena: HTMLElement, nauja: HTMLElement): void {
  // Pasikeitus, kieno vardu žiūrima (kitame skirtuke pakeistas tiekėjas), juodraščiai neperkeliami.
  const kas = (el: HTMLElement) => el.querySelector<HTMLElement>('[data-kas]')?.dataset.kas;
  if (kas(sena) !== kas(nauja)) return;

  const aktyvus = document.activeElement instanceof HTMLElement && sena.contains(document.activeElement)
    ? document.activeElement : null;

  // Ką tik sėkmingai išsiųsta forma suskleidžiama, visa kita lieka kaip buvo.
  const atskleista = new Set(Array.from(sena.querySelectorAll('details[open]'))
    .filter((d) => !d.querySelector('form[data-issiusta]'))
    .map((d) => d.querySelector('summary')?.textContent));
  nauja.querySelectorAll('details').forEach((d) => {
    if (atskleista.has(d.querySelector('summary')?.textContent ?? '')) d.open = true;
  });

  nauja.querySelectorAll<HTMLFormElement>('form[id]').forEach((f) => {
    const s = sena.querySelector<HTMLFormElement>(`form#${f.id}`);
    if (!s || s.dataset.issiusta) return;
    const eilutes = s.dataset.liesta ? s.querySelector('[data-eilutes]') : null;
    if (eilutes) {
      f.dataset.liesta = '1';
      f.querySelector('[data-eilutes]')?.replaceChildren(...eilutes.childNodes);
    }
    f.querySelectorAll<HTMLInputElement>('input, textarea, select').forEach((n) => {
      if (n.closest('[data-eilutes]') || !(n.name || n.id)) return;
      const zymimas = n.type === 'checkbox' || n.type === 'radio';
      const x = s.querySelector<HTMLInputElement>(
        n.name ? `[name="${n.name}"]${zymimas ? `[value="${n.value}"]` : ''}` : `#${n.id}`);
      if (!x) return;
      if (n.type === 'file') {
        if (x.files?.length) n.files = x.files;
      } else if (zymimas) {
        if (x.checked !== x.defaultChecked) n.checked = x.checked;
      } else if (x instanceof HTMLSelectElement) {
        if (Array.from(x.options).some((o) => o.selected !== o.defaultSelected)) n.value = x.value;
      } else if (x.value !== x.defaultValue) {
        n.value = x.value;
      }
    });
  });

  if (!aktyvus) return;
  // Perkelta eilutė yra tas pats elementas; kitaip ieškomas toks pat laukas naujoje formoje.
  const formosId = aktyvus.closest('form')?.id;
  const vardas = aktyvus.getAttribute('name');
  const tikslas = nauja.contains(aktyvus) ? aktyvus
    : formosId && vardas ? nauja.querySelector<HTMLElement>(`form#${formosId} [name="${vardas}"]`) : null;
  tikslas?.focus({ preventScroll: true });
}
