import { galiojanti, trumpesneUzZadeta } from '../domain/byla';
import { eurai, skirtumoTekstas, suma } from '../domain/pinigai';
import {
  data, eiluciuSarasas, garantijaZodziais, kreipinioEiga, laikas, nuotraukos, SENOS_DALYS, SPEC, spausdinti, sumuJuosta, VAIDMUO, zurnalas, type Ctx, type Vaizdas, laisvas } from './bendri';
import { html } from './html';

/** Viskas apie bylą viename spausdinamame puslapyje. */
export async function suvestine(ctx: Ctx, id: string, kaipTiekejas = false): Promise<Vaizdas> {
  const b = await ctx.p.byla(id, kaipTiekejas ? 'tiekejas' : 'klientas');
  const tiekejai = new Map((await ctx.p.tiekejai()).map((t) => [t.id, t]));
  const g = galiojanti(b);
  const pv = b.patvirtinimas;
  const t = pv && tiekejai.get(pv.tiekejasId);
  const u = b.uzbaigimas;
  const i = b.irodymai;
  const vardas = (tid: string) => {
    const x = tiekejai.get(tid);
    return x ? `${x.pavadinimas}${x.demo ? ' [DEMO]' : ''}` : tid;
  };
  // Tiekėjo suvestinėje nėra kitų tiekėjų sąmatų ir nuomonių.
  const kitos = kaipTiekejas ? [] : b.samatos.filter((s) => s.id !== pv?.samataId);
  const nuomones = kaipTiekejas ? [] : b.nuomones;

  return {
    skirtukas: kaipTiekejas ? 'servisas' : 'klientas',
    antraste: 'Įrodymų suvestinė',
    atgal: `#/${kaipTiekejas ? 'servisas' : 'klientas'}/byla/${b.id}`,
    turinys: html`<button class="mygtukas pilnas nespausdinti" id="spausdinti" disabled>Ruošiama…</button>
    <article class="suvestine">
      <h1>Remonto bylos įrodymų suvestinė</h1>
      <p class="pastaba">Byla ${b.id} · sudaryta <span data-laikas>${laikas(new Date().toISOString())}</span>${b.demo ? ' · DEMO duomenys' : ''}.
        Sudaryta iš šalių įvestų duomenų; tai ne ekspertizės išvada ir ne teisinė konsultacija.</p>
      <h2>Šalys ir automobilis</h2>
      <dl class="skirtumai">
        <dt>Klientas</dt><dd>${b.klientas.vardas} ${b.klientas.telefonas}</dd>
        <dt>Tiekėjas</dt><dd>${t ? html`${vardas(t.id)}<br>${VAIDMUO[t.vaidmuo]}, ${t.miestas}` : 'dar nepasirinktas'}</dd>
        <dt>Automobilis</dt><dd>${[b.automobilis.marke, b.automobilis.modelis, b.automobilis.metai].filter(Boolean).join(' ')}, ${b.automobilis.valstybinisNr}</dd>
        ${b.automobilis.vin && html`<dt>VIN</dt><dd>${b.automobilis.vin}</dd>`}
      </dl>
      <h2>Gedimas (${SPEC[b.specializacija]}, ${laikas(b.sukurta)})</h2>
      <p>${laisvas(b.aprasymas)}</p>${nuotraukos(b.nuotraukos, 'Gedimo nuotrauka')}
      ${sumuJuosta(b)}
      ${pv && html`<h2>Pradinė patvirtinta sąmata</h2>
        <p>${laisvas(b.samatos.find((s) => s.id === pv.samataId)?.diagnoze)}</p>
        ${eiluciuSarasas(pv.eilutes)}
        <p>Klientas patvirtino ${laikas(pv.laikas)}: ${eurai(pv.sumaCt)}, baigti iki ${pv.pabaigosData}.</p>
        ${pv.garantija && html`<p>Sąmatoje žadėta garantija: ${garantijaZodziais(pv.garantija)}.</p>`}
        ${pv.noriSenuDaliu && html`<p>Klientas paprašė grąžinti senas dalis.</p>`}`}
      ${b.pakeitimai.length > 0 && html`<h2>Pakeitimai</h2>${b.pakeitimai.map((p, n) => html`
        <h3>${n + 1}. ${laikas(p.sukurta)} — ${skirtumoTekstas(p.naujaSumaCt - p.ankstesneSumaCt)}
          (${{ laukia: 'laukia atsakymo', patvirtinta: 'patvirtinta', atmesta: 'atmesta', automatinis: p.naujaSumaCt < p.ankstesneSumaCt ? 'atpiginimas' : 'paankstinta data' }[p.busena]}${p.atsakyta ? ` ${laikas(p.atsakyta)}` : ''})</h3>
        <p>${laisvas(p.priezastis)}</p>${p.nuotraukos.length ? nuotraukos(p.nuotraukos, 'Pakeitimo nuotrauka') : ''}${eiluciuSarasas(p.eilutes)}`)}`}
      ${g && html`<h2>Įrodymai</h2>
        <h3>Prieš</h3>${nuotraukos(i.pries, 'Nuotrauka prieš remontą')}<h3>Po</h3>${nuotraukos(i.po, 'Nuotrauka po remonto')}
        <dl class="skirtumai"><dt>Rida</dt><dd>${i.rida ?? '—'} km</dd>
          <dt>Senos dalys</dt><dd>${i.senosDalys ? SENOS_DALYS[i.senosDalys] : '—'}</dd></dl>
        <h3>Galiojantys darbai ir dalių numeriai</h3>${eiluciuSarasas(g.eilutes, i.daliuNumeriai)}`}
      ${u && html`<h2>Užbaigimas ir garantija</h2>
        <p>${laikas(u.laikas)} · galutinė ${eurai(u.galutineSumaCt)} · patvirtinta ${eurai(u.patvirtintaSumaCt)} · ${u.laiku ? 'laiku' : 'pavėluota'}</p>
        ${u.klientoNurodytaSumaCt !== undefined && html`<p>Kliento nurodyta paprašyta suma: ${eurai(u.klientoNurodytaSumaCt)}</p>`}
        <p>Garantija dalims ${u.garantija.dalimsMen ? `${u.garantija.dalimsMen} mėn.` : 'nesuteikta'}, darbui ${u.garantija.darbuiMen ? `${u.garantija.darbuiMen} mėn.` : 'nesuteikta'}${u.garantija.kmRiba ? `, iki ${u.garantija.kmRiba} km` : ''} ${u.garantija.salygos}</p>
        ${trumpesneUzZadeta(b).length > 0 && html`<p><b>Garantija trumpesnė, nei žadėta sąmatoje – ${trumpesneUzZadeta(b).join('; ')}.</b></p>`}`}
      ${b.garantiniai && html`<h2>Garantiniai kreipiniai</h2>${b.garantiniai.map(kreipinioEiga)}`}
      ${kitos.length > 0 && html`<h2>Kitos sąmatos</h2><ul>${kitos.map((s) =>
        html`<li>${data(s.sukurta)} ${vardas(s.tiekejasId)}: ${eurai(suma(s.eilutes))} (${s.busena}) — ${s.diagnoze}</li>`)}</ul>`}
      ${nuomones.length > 0 && html`<h2>Antros nuomonės</h2>${nuomones.map((n) => {
        const apie = b.samatos.find((s) => s.id === n.samataId);
        return html`<p><b>${vardas(n.tiekejasId)}</b>${apie ? ` (dėl ${vardas(apie.tiekejasId)} sąmatos)` : ''}: ${laisvas(n.tekstas)}</p>`;
      })}`}
      ${b.atsiliepimas && html`<h2>Komentaras ir atsakymas</h2><p><b>Klientas:</b> ${b.atsiliepimas.tekstas || '—'}</p><p><b>Tiekėjas:</b> ${b.atsiliepimas.atsakymas?.tekstas ?? '—'}</p>`}
      ${!kaipTiekejas && html`<h2>Žurnalas</h2>${zurnalas(b)}`}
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
