/**
 * Perpiešiant tą patį vaizdą, neišsiųstose formose įvesti duomenys neprarandami.
 * Perkeliama tik tai, ką vartotojas pats pakeitė – nauji numatytieji laukai lieka nauji.
 */
export function islaikytiIvestis(sena: HTMLElement, nauja: HTMLElement): void {
  nauja.querySelectorAll<HTMLFormElement>('form[id]').forEach((f) => {
    const s = sena.querySelector<HTMLFormElement>(`form#${f.id}`);
    if (!s || s.dataset.issiusta) return;
    if (s.closest('details')?.open) f.closest('details')!.open = true;
    const eilutes = s.dataset.liesta ? s.querySelector('[data-eilutes]') : null;
    if (eilutes) {
      f.dataset.liesta = '1';
      f.querySelector('[data-eilutes]')?.replaceChildren(...eilutes.childNodes);
    }
    f.querySelectorAll<HTMLInputElement>('[name]:not(button)').forEach((n) => {
      if (n.closest('[data-eilutes]')) return;
      const zymimas = n.type === 'checkbox' || n.type === 'radio';
      const x = s.querySelector<HTMLInputElement>(`[name="${n.name}"]${zymimas ? `[value="${n.value}"]` : ''}`);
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
}
