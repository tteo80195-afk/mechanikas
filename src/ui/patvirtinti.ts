import { html } from './html';

let paskutinis = { laikas: -Infinity, x: 0, y: 0 };
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', (e) => { paskutinis = { laikas: e.timeStamp, x: e.clientX, y: e.clientY }; }, true);
}
const salia = (e: MouseEvent, t: { x: number; y: number }) => Math.abs(e.clientX - t.x) < 30 && Math.abs(e.clientY - t.y) < 30;

/** Antras dvigubo bakstelėjimo paspaudimas neturi pataikyti į mygtuką po užsidariusiu langu. */
function sugertiAntra(pirmas: MouseEvent): void {
  const f = (e: MouseEvent) => {
    if (!e.detail || !salia(e, { x: pirmas.clientX, y: pirmas.clientY })) return;
    e.preventDefault();
    e.stopPropagation();
  };
  document.addEventListener('click', f, true);
  setTimeout(() => document.removeEventListener('click', f, true), 400);
}

/**
 * Savas patvirtinimo langas. Naršyklės confirm() kai kuriose programėlių naršyklėse ir rėmeliuose
 * tyliai atmetamas – tada mygtukas atrodytų neveikiantis.
 */
export function patvirtinti(klausimas: string, taip: string): Promise<boolean> {
  const d = document.createElement('dialog');
  if (typeof d.showModal !== 'function') return Promise.resolve(confirm(klausimas));
  d.className = 'patvirtinimas';
  d.setAttribute('aria-labelledby', 'patvirtinimo-klausimas');
  d.innerHTML = html`<p id="patvirtinimo-klausimas">${klausimas}</p>
    <button type="button" class="mygtukas pilnas" data-taip>${taip}</button>
    <button type="button" class="mygtukas pilnas antrinis" data-ne autofocus>Ne, grįžti</button>`.s;
  const atidarymas = paskutinis;
  return new Promise((ok) => {
    const baigti = (atsakymas: boolean) => {
      if (!d.isConnected) return;
      d.close();
      d.remove();
      removeEventListener('hashchange', atsisakyti);
      ok(atsakymas);
    };
    const atsisakyti = () => baigti(false);
    d.addEventListener('click', (e) => {
      const m = (e.target as HTMLElement).closest('button');
      // Dvigubas bakstelėjimas į langą atidariusį mygtuką neturi iš karto atsakyti už vartotoją.
      if (!m || (e.detail && e.timeStamp - atidarymas.laikas < 500 && salia(e, atidarymas))) return;
      if (e.detail) sugertiAntra(e);
      baigti(m.hasAttribute('data-taip'));
    });
    d.addEventListener('cancel', atsisakyti);
    d.addEventListener('close', atsisakyti);
    addEventListener('hashchange', atsisakyti);
    document.body.append(d);
    d.showModal();
  });
}
