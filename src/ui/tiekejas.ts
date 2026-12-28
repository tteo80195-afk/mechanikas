import { atmintine } from './atmintine';
import { atstumasKm, galiTeiktiSamata, matoLentoje, MIESTAI } from '../domain/atranka';
import { arGalioja, atviraGarantija, galiojanti, irasytiIrodymus, siulytiPakeitima, trukstaIrodymu, vertintiPakeitima } from '../domain/byla';
import { DalykineKlaida, reikia, vietineData } from '../domain/pagalbines';
import { eurai, skaitytiX100, skirtumoTekstas, suma } from '../domain/pinigai';
import type { Byla, DaliesTipas, Eilute, GarantinisSprendimas, SenosDalys, Specializacija, Tiekejas, Vaidmuo } from '../domain/tipai';
import { saskaituCsv } from '../integrations/csv';
import { ics } from '../integrations/ics';
import {
  atsisiusti, busena, DALIES_TIPAS, data, eiluciuSarasas, faktaiTrumpai, forma, garantijaZodziais, kreipinioEiga, laikas, nuotraukos, SENOS_DALYS, SPEC,
  sumuJuosta, tekstas, tiekejoVardas, VAIDMUO, type Ctx, type Vaizdas, laisvas } from './bendri';
import { eiluciuRedaktorius, fotoLaukas, fotoVietos, skaitytiEilutes, suNuotraukomis, susietiRedaktoriu } from './formos';
import { html, type Html } from './html';

const RAKTAS = 'mechanikas.tiekejas';

/** Naršyklės režime prisijungimo nėra – tiekėjas pasirenkamas iš sąrašo; serverio režime jį nustato raktas. */
async function dabartinis(ctx: Ctx): Promise<{ visi: Tiekejas[]; t: Tiekejas }> {
  if (ctx.serveris) {
    const t = await ctx.serveris.manoTiekejas();
    reikia(t, 'Šiam vaizdui reikia tiekėjo rakto. Įveskite jį: Klientas → Serverio nustatymai ir raktai.');
    return { visi: [t], t };
  }
  const visi = await ctx.p.tiekejai();
  return { visi, t: visi.find((x) => x.id === atmintine.getItem(RAKTAS)) ?? visi.find((x) => x.id === 'demo-servisas') ?? visi[0]! };
}

function parinkiklis(visi: Tiekejas[], t: Tiekejas): Html {
  return html`<span hidden data-kas="${t.id}"></span>
    ${visi.length > 1 ? html`<label class="parinkiklis">Žiūrite kaip
    <select data-tiekejas>${visi.map((x) => html`<option value="${x.id}" ${x.id === t.id ? 'selected' : ''}>${x.pavadinimas}</option>`)}</select></label>`
    : html`<p class="parinkiklis">Prisijungta: <b>${t.pavadinimas}</b></p>`}
    <p class="pastaba">${VAIDMUO[t.vaidmuo]} · ${t.miestas}, iki ${t.spindulysKm} km · ${t.specializacijos.map((s) => SPEC[s]).join(', ')}</p>`;
}

function susietiParinkikli(ctx: Ctx, el: HTMLElement): void {
  el.querySelector<HTMLSelectElement>('[data-tiekejas]')?.addEventListener('change', (e) => {
    atmintine.setItem(RAKTAS, (e.target as HTMLSelectElement).value);
    ctx.isvalytiPranesima();
    // Kito tiekėjo formoms įvestis neperkeliama (data-kas), o vairuotojo juodraščiai lieka.
    void ctx.perpiesti();
  });
}

const auto = (b: Byla) => `${b.automobilis.marke} ${b.automobilis.modelis}${b.automobilis.metai ? ` (${b.automobilis.metai})` : ''}`;

export async function lenta(ctx: Ctx): Promise<Vaizdas> {
  const { visi, t } = await dabartinis(ctx);
  const uzklausos = await ctx.p.lentosBylos(t.id);
  return {
    skirtukas: 'lenta',
    antraste: 'Darbų lenta',
    turinys: html`${parinkiklis(visi, t)}
      ${uzklausos.length ? uzklausos.map((b) => html`<a class="korta" href="#/lenta/byla/${b.id}">
        <div class="eile"><strong>${auto(b)}</strong>${b.demo ? html`<span class="zyma demo">DEMO</span>` : ''}</div>
        <small>${SPEC[b.specializacija]} · ${b.miestas} · ${b.miestas === t.miestas ? 'jūsų mieste' : `apie ${Math.round(atstumasKm(b.miestas, t.miestas))} km`}</small>
        <p class="trumpai">${b.aprasymas}</p>
        ${b.antraNuomone ? html`<span class="zyma demesys">Prašo antros nuomonės</span>` : ''}
        ${b.samatos.filter((s) => s.tiekejasId === t.id && s.busena === 'aktyvi').map((s) => arGalioja(s, new Date())
          ? html`<span class="zyma vykdoma">Jūsų sąmata pateikta</span>` : html`<span class="zyma demesys">Jūsų sąmata nebegalioja</span>`)}
      </a>`) : html`<p class="pastaba">Pagal jūsų specializaciją ir atstumą atvirų užklausų nėra.</p>`}`,
    susieti: (el) => susietiParinkikli(ctx, el),
  };
}

export async function lentosByla(ctx: Ctx, id: string): Promise<Vaizdas> {
  const { visi, t } = await dabartinis(ctx);
  const b = await ctx.p.byla(id, 'tiekejas');
  const pagrindas = { skirtukas: 'lenta' as const, antraste: auto(b), atgal: '#/lenta' };
  if (!matoLentoje(b, t)) {
    return {
      ...pagrindas,
      turinys: html`${parinkiklis(visi, t)}<p class="pastaba">Ši užklausa jums nepasiekiama: ji uždaryta, ne jūsų specializacijos arba per toli.</p>`,
      susieti: (el) => susietiParinkikli(ctx, el),
    };
  }
  const mano = b.samatos.find((s) => s.tiekejasId === t.id && s.busena === 'aktyvi');
  const pirma = b.antraNuomone && b.samatos.find((s) => s.id === b.antraNuomone!.samataId);
  const galiNuomone = b.antraNuomone && galiTeiktiSamata(t.vaidmuo) && pirma?.tiekejasId !== t.id;
  const manoNuomone = b.nuomones.find((n) => n.tiekejasId === t.id && n.samataId === b.antraNuomone?.samataId);
  const siandien = vietineData(new Date());
  const poSavaites = vietineData(new Date(Date.now() + 7 * 864e5));
  const pasibaigusi = mano && !arGalioja(mano, new Date());
  const manoDalys = b.daliuPasiulymai.filter((d) => d.tiekejasId === t.id);

  return {
    ...pagrindas,
    turinys: html`${parinkiklis(visi, t)}
      <section class="korta"><small>${SPEC[b.specializacija]} · ${b.miestas}</small>
        <p>${laisvas(b.aprasymas)}</p>${b.nuotraukos.length ? nuotraukos(b.nuotraukos, 'Gedimo nuotrauka') : ''}</section>

      ${galiNuomone && html`<section class="korta svarbu"><h2>Klientas prašo antros nuomonės</h2>
        ${b.antraNuomone!.rodytiSamata && pirma ? html`<h3>Kito tiekėjo diagnozė</h3><p>${laisvas(pirma.diagnoze)}</p>${eiluciuSarasas(pirma.eilutes)}`
          : html`<p class="pastaba">Klientas pirmos sąmatos nerodo.</p>`}
        ${manoNuomone ? html`<blockquote><small>Jūsų pateikta nuomonė</small>${laisvas(manoNuomone.tekstas)}</blockquote>`
          : html`<form id="nuomone"><label>Jūsų nuomonė (faktai, ką siūlytumėte patikrinti)<textarea name="tekstas" rows="4"></textarea></label>
          <button class="mygtukas pilnas">Pateikti nuomonę</button></form>`}</section>`}

      ${t.vaidmuo === 'dalys' ? html`<form id="dalis" class="korta"><h2>Pasiūlyti dalį</h2>
          <label>Pavadinimas<input name="pavadinimas"></label>
          <label>Dalies tipas<select name="tipas"><option value="">— pasirinkite —</option>${Object.entries(DALIES_TIPAS).map(([v, x]) => html`<option value="${v}">${x}</option>`)}</select></label>
          <div class="du"><label>Kaina, €<input name="kaina" inputmode="decimal"></label><label>Dalies numeris<input name="numeris"></label></div>
          <button class="mygtukas pilnas">Siūlyti</button></form>
          ${manoDalys.length > 0 && html`<section class="korta"><h2>Jūsų pasiūlymai</h2><ul class="eilutes">${manoDalys.map((d) => html`<li>
            <div><strong>${d.pavadinimas}</strong><small>${DALIES_TIPAS[d.daliesTipas]}${d.daliesNumeris ? ` · nr. ${d.daliesNumeris}` : ''}</small></div>
            <span class="suma">${eurai(d.kainaCt)}</span></li>`)}</ul></section>`}`
      : html`<form id="samata" class="korta" novalidate><h2>${mano ? 'Keisti sąmatą' : 'Pateikti sąmatą'}</h2>
          ${mano && html`<p class="pastaba">Jūsų sąmata ${eurai(suma(mano.eilutes))} pateikta ${laikas(mano.sukurta)}. Pakeitus ją, klientas matys naują.</p>`}
          ${pasibaigusi && html`<p class="klaida">Jūsų sąmata nebegalioja: klientas jos patvirtinti nebegali. Įrašykite naujas datas ir atnaujinkite.</p>`}
          <label>Diagnozė<textarea name="diagnoze" rows="3">${mano?.diagnoze}</textarea></label>
          ${eiluciuRedaktorius(mano?.eilutes)}
          <p class="pastaba">Nurodykite galutines kainas su visais mokesčiais.</p>
          <label>Sąmata galioja iki<input type="date" name="galioja" min="${siandien}" value="${mano && mano.galiojaIki >= siandien ? mano.galiojaIki : poSavaites}"></label>
          <label>Žadu baigti iki<input type="date" name="pabaiga" min="${siandien}" value="${mano && mano.pabaigosData >= siandien ? mano.pabaigosData : ''}"></label>
          <div class="du"><label>Garantija dalims, mėn.<input name="gd" inputmode="numeric" value="${mano?.garantija?.dalimsMen}"></label>
            <label>Garantija darbui, mėn.<input name="gw" inputmode="numeric" value="${mano?.garantija?.darbuiMen}"></label></div>
          <p class="pastaba">Nebūtina. Ką įrašysite, klientas matys ir galės palyginti.</p>
          <button class="mygtukas pilnas">${mano ? 'Atnaujinti sąmatą' : 'Pateikti sąmatą'}</button></form>`}`,

    susieti(el) {
      susietiParinkikli(ctx, el);
      const samataF = el.querySelector<HTMLFormElement>('#samata');
      if (samataF) susietiRedaktoriu(samataF);
      forma(ctx, el, '#samata', async (d, f) => {
        const menesiai = (k: string) => {
          const v = tekstas(d, k).replace(/\s/g, '');
          if (v && !/^\d{1,3}$/.test(v)) throw new DalykineKlaida('Garantiją įrašykite mėnesiais, pvz., 12.');
          return v ? Number(v) : undefined;
        };
        const dalimsMen = menesiai('gd');
        const darbuiMen = menesiai('gw');
        await ctx.p.pateiktiSamata(b.id, t.id, {
          diagnoze: tekstas(d, 'diagnoze'), eilutes: skaitytiEilutes(f),
          galiojaIki: tekstas(d, 'galioja'), pabaigosData: tekstas(d, 'pabaiga'),
          ...((dalimsMen !== undefined || darbuiMen !== undefined) && { garantija: { dalimsMen, darbuiMen } }),
        });
        ctx.pranesti('Sąmata išsiųsta klientui.');
        await ctx.perpiesti();
        window.scrollTo(0, 0);
      });
      forma(ctx, el, '#nuomone', async (d) => {
        await ctx.p.pateiktiNuomone(b.id, t.id, tekstas(d, 'tekstas'));
        ctx.pranesti('Nuomonė išsiųsta.');
        await ctx.perpiesti();
      });
      forma(ctx, el, '#dalis', async (d) => {
        const kainaCt = skaitytiX100(tekstas(d, 'kaina'));
        if (kainaCt === null) throw new DalykineKlaida('Įrašykite kainą, pvz., 12,50.');
        const daliesTipas = tekstas(d, 'tipas') as DaliesTipas;
        if (!daliesTipas) throw new DalykineKlaida('Pasirinkite dalies tipą.');
        await ctx.p.pasiulytiDali(b.id, t.id, {
          pavadinimas: tekstas(d, 'pavadinimas'), daliesTipas, kainaCt, daliesNumeris: tekstas(d, 'numeris'),
        });
        ctx.pranesti('Pasiūlymas išsiųstas.');
        await ctx.perpiesti();
      });
    },
  };
}

export async function servisas(ctx: Ctx): Promise<Vaizdas> {
  const { visi, t } = await dabartinis(ctx);
  const bylos = await ctx.p.tiekejoBylos(t.id);
  const mano = bylos.filter((b) => b.patvirtinimas?.tiekejasId === t.id);
  const laukia = bylos.filter((b) => b.busena === 'atvira' && b.samatos.some((s) => s.tiekejasId === t.id && s.busena === 'aktyvi'));
  const korta = (b: Byla, nuoroda: string) => html`<a class="korta" href="${nuoroda}">
    <div class="eile"><strong>${auto(b)}</strong>${busena(b)}</div>
    <small>${b.miestas} · ${SPEC[b.specializacija]}</small></a>`;
  const f = await ctx.p.faktai(t.id);

  return {
    skirtukas: 'servisas',
    antraste: 'Serviso darbai',
    turinys: html`${parinkiklis(visi, t)}
      <div class="eile"><div>${tiekejoVardas(t)}</div></div>${faktaiTrumpai(f)}
      <h2>Vykdomi ir užbaigti</h2>
      ${mano.length ? mano.map((b) => korta(b, `#/servisas/byla/${b.id}`)) : html`<p class="pastaba">Patvirtintų darbų nėra.</p>`}
      ${laukia.length > 0 && html`<h2>Laukia kliento sprendimo</h2>${laukia.map((b) => korta(b, `#/lenta/byla/${b.id}`))}`}

      <h2>Eksportas</h2>
      <div class="du"><button class="mygtukas antrinis" id="csv">Darbai apskaitai (CSV)</button>
        <button class="mygtukas antrinis" id="kalendorius">Kalendorius (.ics)</button></div>

      ${!ctx.serveris && html`<details class="korta"><summary>Naujas tiekėjas</summary>
        <form id="naujas" novalidate>
          <label>Pavadinimas<input name="pavadinimas"></label>
          <label>Vaidmuo<select name="vaidmuo">${Object.entries(VAIDMUO).map(([v, x]) => html`<option value="${v}">${x}</option>`)}</select></label>
          <label>Miestas<select name="miestas">${Object.keys(MIESTAI).map((m) => html`<option>${m}</option>`)}</select></label>
          <label>Aptarnavimo atstumas, km<input name="spindulys" inputmode="numeric" value="30"></label>
          <fieldset><legend>Specializacijos</legend>${Object.entries(SPEC).map(([v, x]) =>
            html`<label class="varnele"><input type="checkbox" name="spec" value="${v}">${x}</label>`)}</fieldset>
          <button class="mygtukas pilnas">Registruoti</button>
        </form></details>`}
`,

    susieti(el) {
      susietiParinkikli(ctx, el);
      el.querySelector('#csv')!.addEventListener('click', () =>
        atsisiusti('mechanikas-darbai.csv', saskaituCsv(bylos, t.id), 'text/csv;charset=utf-8'));
      el.querySelector('#kalendorius')!.addEventListener('click', () =>
        atsisiusti('mechanikas.ics', ics(mano, new Date()), 'text/calendar'));
      forma(ctx, el, '#naujas', async (d) => {
        const n = await ctx.p.registruotiTiekeja({
          pavadinimas: tekstas(d, 'pavadinimas'), vaidmuo: tekstas(d, 'vaidmuo') as Vaidmuo,
          miestas: tekstas(d, 'miestas'), spindulysKm: Number(tekstas(d, 'spindulys')),
          specializacijos: d.getAll('spec') as Specializacija[],
        });
        atmintine.setItem(RAKTAS, n.id);
        ctx.pranesti('Tiekėjas įregistruotas (be žymos „patikrinta“).');
        await ctx.perpiesti();
        window.scrollTo(0, 0);
      });
    },
  };
}

function pakeitimoForma(eilutes: Eilute[], pabaiga: string): Html {
  return html`<details class="korta"><summary>Reikia papildomo darbo ar keičiasi kaina</summary>
    <form id="pakeitimas" novalidate>
      ${eiluciuRedaktorius(eilutes)}
      <div id="vertinimas" class="pastaba" aria-live="polite"></div>
      <label>Kodėl keičiasi?<textarea name="priezastis" rows="3"></textarea></label>
      ${fotoLaukas('foto', 'Nuotrauka (privaloma papildomam darbui ar brangimui)')}
      <label>Baigsiu iki<input type="date" name="pabaiga" value="${pabaiga}"></label>
      <button class="mygtukas pilnas">Siųsti klientui</button>
    </form></details>`;
}

export async function servisoByla(ctx: Ctx, id: string): Promise<Vaizdas> {
  const { visi, t } = await dabartinis(ctx);
  const b = await ctx.p.byla(id, 'tiekejas');
  const pagrindas = { skirtukas: 'servisas' as const, antraste: auto(b), atgal: '#/servisas' };
  const g = galiojanti(b);
  if (!g || b.patvirtinimas!.tiekejasId !== t.id) {
    return {
      ...pagrindas,
      turinys: html`${parinkiklis(visi, t)}<p class="pastaba">Šį darbą vykdo kitas tiekėjas arba sąmata dar nepatvirtinta.</p>`,
      susieti: (el) => susietiParinkikli(ctx, el),
    };
  }
  const i = b.irodymai;
  const u = b.uzbaigimas;
  const vykdoma = b.busena === 'vykdoma';
  const laukia = b.pakeitimai.find((p) => p.busena === 'laukia');
  const atsakytas = [...b.pakeitimai].reverse().find((p) => p.busena === 'patvirtinta' || p.busena === 'atmesta');
  const truksta = trukstaIrodymu(b);

  return {
    ...pagrindas,
    turinys: html`
      <div class="eile">${busena(b)}<small>${b.automobilis.valstybinisNr}${b.automobilis.vin ? ` · VIN ${b.automobilis.vin}` : ''}</small></div>
      <p>Klientas: <b>${b.klientas.vardas}</b>${b.klientas.telefonas && html` · <a href="tel:${b.klientas.telefonas}">${b.klientas.telefonas}</a>`}</p>
      ${sumuJuosta(b)}
      <section class="korta"><h2>Patvirtinti darbai</h2>${eiluciuSarasas(g.eilutes, i.daliuNumeriai)}<p class="pastaba">Baigti iki ${g.pabaigosData}</p>
        ${b.patvirtinimas!.garantija && html`<p class="pastaba">Sąmatoje žadėjote garantiją: ${garantijaZodziais(b.patvirtinimas!.garantija)}.</p>`}
        ${b.patvirtinimas!.noriSenuDaliu && html`<p class="savi">Klientas prašo grąžinti senas dalis.</p>`}</section>

      ${vykdoma && !laukia && atsakytas && html`<p class="korta${atsakytas.busena === 'atmesta' ? ' svarbu' : ''}">${atsakytas.busena === 'atmesta'
        ? `Klientas nesutiko su paskutiniu pakeitimu (${skirtumoTekstas(atsakytas.naujaSumaCt - atsakytas.ankstesneSumaCt)}). Lieka patvirtinta ${eurai(g.sumaCt)} – nepatvirtintų darbų nedarykite.`
        : `Klientas patvirtino paskutinį pakeitimą: ${eurai(atsakytas.naujaSumaCt)}.`}</p>`}

      ${vykdoma && (laukia
        ? html`<p class="korta svarbu">Laukiama, kol klientas atsakys į pakeitimą (${skirtumoTekstas(laukia.naujaSumaCt - laukia.ankstesneSumaCt)}). Kol nepatvirtinta, papildomų darbų nedarykite.</p>`
        : pakeitimoForma(g.eilutes, g.pabaigosData))}

      <section class="korta"><h2>Įrodymai</h2>
        <h3>Prieš</h3>${nuotraukos(i.pries, 'Nuotrauka prieš remontą')}<h3>Po</h3>${nuotraukos(i.po, 'Nuotrauka po remonto')}
        ${vykdoma ? html`<form id="irodymai" novalidate>
          ${fotoLaukas('pries', 'Pridėti nuotraukų „prieš“')}
          ${fotoLaukas('po', 'Pridėti nuotraukų „po“')}
          <label>Rida, km<input name="rida" inputmode="numeric" value="${i.rida}"></label>
          <fieldset><legend>Senos dalys</legend>${Object.entries(SENOS_DALYS).map(([v, x]) =>
            html`<label class="varnele"><input type="radio" name="senos" value="${v}" ${i.senosDalys === v ? 'checked' : ''}>${x}</label>`)}</fieldset>
          ${g.eilutes.filter((e) => e.rusis === 'dalis').map((e) => html`<label>Dalies numeris: ${e.pavadinimas}
            <input name="nr-${e.id}" value="${i.daliuNumeriai[e.id]}" placeholder="Jei nėra, parašykite „nėra“"></label>`)}
          <p class="pastaba">Įkeltų nuotraukų pašalinti negalima.</p>
          <button class="mygtukas pilnas antrinis">Išsaugoti įrodymus</button>
        </form>` : html`<p>Rida ${i.rida} km · senos dalys: ${i.senosDalys ? SENOS_DALYS[i.senosDalys].toLowerCase() : '—'}</p>`}
      </section>

      ${vykdoma && html`<form id="uzbaigti" class="korta" novalidate><h2>Užbaigti darbą</h2>
        ${truksta.length > 0 && html`<p class="pastaba">Dar trūksta: ${truksta.join(', ')}.</p>`}
        <label>Galutinė suma, €<input name="suma" inputmode="decimal" value="${(g.sumaCt / 100).toFixed(2).replace('.', ',')}" data-patvirtinta="${g.sumaCt}"></label>
        <p class="palyginimas" id="lyginimas"></p>
        <div class="du"><label>Garantija dalims, mėn.<input name="gd" inputmode="numeric" value="${b.patvirtinimas!.garantija?.dalimsMen}"></label>
          <label>Garantija darbui, mėn.<input name="gw" inputmode="numeric" value="${b.patvirtinimas!.garantija?.darbuiMen}"></label></div>
        <label>Ridos riba, km (nebūtina)<input name="km" inputmode="numeric"></label>
        <label>Garantijos sąlygos<textarea name="salygos" rows="2"></textarea></label>
        <button class="mygtukas pilnas">Užbaigti darbą</button></form>`}

      ${u && html`<section class="korta"><h2>Klientui</h2>
        <p>Užbaigta ${data(u.laikas)}${u.klientoNurodytaSumaCt !== undefined ? ` · klientas nurodė sumą ${eurai(u.klientoNurodytaSumaCt)}` : ''}</p>
        ${b.atsiliepimas?.tekstas && html`<blockquote><small>Kliento komentaras</small>${laisvas(b.atsiliepimas.tekstas)}</blockquote>`}
        ${b.atsiliepimas?.atsakymas ? html`<blockquote><small>Jūsų atsakymas</small>${laisvas(b.atsiliepimas.atsakymas.tekstas)}</blockquote>`
          : html`<form id="atsakymas"><label>Jūsų atsakymas (viešas)<textarea name="tekstas" rows="3"></textarea></label>
            <button class="mygtukas pilnas antrinis">Atsakyti</button></form>`}</section>`}

      ${b.garantiniai && html`<section class="korta${atviraGarantija(b) ? ' svarbu' : ''}"><h2>Garantiniai kreipiniai</h2>
        ${b.garantiniai.map((k) => html`${kreipinioEiga(k)}${!k.uzdarytas && html`<form id="kreipinys-${k.id}" data-kreipinys="${k.id}" novalidate>
          <label>Sprendimas<select name="sprendimas"><option value="">— pasirinkite —</option>
            <option value="apziura">Kviečiu apžiūrai</option><option value="priimta">Priimu – sutvarkysime</option><option value="atmesta">Nepriimu</option></select></label>
          <label>Atsakymas klientui<textarea name="tekstas" rows="3"></textarea></label>
          <button class="mygtukas pilnas">Atsakyti į kreipinį</button></form>`}`)}
      </section>`}

      <a class="mygtukas pilnas antrinis" href="#/servisas/spausdinti/${b.id}">Įrodymų suvestinė</a>
      `,

    susieti(el) {
      const pf = el.querySelector<HTMLFormElement>('#pakeitimas');
      if (pf) {
        const rodyti = (eilutes: Eilute[] | null) => {
          if (!eilutes) {
            pf.querySelector('#vertinimas')!.textContent = 'Patikrinkite skaičius eilutėse (pvz., 1200,50) – kol jie neįrašyti, skirtumas neskaičiuojamas.';
            return;
          }
          const pabaiga = pf.querySelector<HTMLInputElement>('[name=pabaiga]')!.value;
          const v = vertintiPakeitima(g.eilutes, eilutes, g.pabaigosData, pabaiga);
          const viso = suma(eilutes);
          pf.querySelector('#vertinimas')!.textContent = [
            `Skirtumas nuo patvirtintos: ${skirtumoTekstas(viso - g.sumaCt)}; nuo pradinės: ${skirtumoTekstas(viso - b.patvirtinimas!.sumaCt)}.`,
            v.priezastys.length ? `Reikės kliento patvirtinimo${v.reikiaNuotraukos ? ' ir nuotraukos' : ''}: ${v.priezastys.join('; ')}.` : 'Kliento patvirtinimo nereikia.',
          ].join(' ');
        };
        susietiRedaktoriu(pf, rodyti);
      }
      forma(ctx, el, '#pakeitimas', async (d, f) => {
        const n = {
          priezastis: tekstas(d, 'priezastis'), eilutes: skaitytiEilutes(f), pabaigosData: tekstas(d, 'pabaiga'),
        };
        siulytiPakeitima(b, t.id, { ...n, nuotraukos: fotoVietos(f, 'foto') }, new Date()); // patikra prieš įrašant nuotraukas
        await suNuotraukomis(ctx.p, f, ['foto'], ([foto]) => ctx.p.siulytiPakeitima(b.id, t.id, { ...n, nuotraukos: foto! }));
        await ctx.perpiesti();
        window.scrollTo(0, 0);
      });
      forma(ctx, el, '#irodymai', async (d, f) => {
        const ridaT = tekstas(d, 'rida').replace(/\s/g, '');
        if (ridaT && !/^\d{1,7}$/.test(ridaT)) throw new DalykineKlaida('Rida – tik skaičius kilometrais.');
        const n = {
          rida: ridaT ? Number(ridaT) : undefined,
          senosDalys: (tekstas(d, 'senos') || undefined) as SenosDalys | undefined,
          daliuNumeriai: Object.fromEntries(g.eilutes.map((e) => [e.id, tekstas(d, `nr-${e.id}`)])),
        };
        irasytiIrodymus(b, t.id, { ...n, pries: [], po: [] }, new Date()); // patikra prieš įrašant nuotraukas
        await suNuotraukomis(ctx.p, f, ['pries', 'po'], ([pries, po]) =>
          ctx.p.irasytiIrodymus(b.id, t.id, { ...n, pries: pries!, po: po! }));
        ctx.pranesti('Įrodymai išsaugoti.');
        await ctx.perpiesti();
      });
      const sumosLaukas = el.querySelector<HTMLInputElement>('#uzbaigti [name=suma]');
      const palyginti = () => {
        if (!sumosLaukas) return;
        const s = skaitytiX100(sumosLaukas.value);
        const virsija = s !== null && s > g.sumaCt;
        const p = el.querySelector('#lyginimas')!;
        p.className = 'palyginimas blogai';
        p.textContent = virsija ? `Viršija patvirtintą ${eurai(s - g.sumaCt)}. Pirma siųskite pakeitimą patvirtinti, kitaip tai bus matoma byloje ir faktuose.` : '';
      };
      sumosLaukas?.addEventListener('input', palyginti);
      palyginti(); // sugrąžinus neišsiųstą sumą perspėjimas turi būti matomas iš karto
      forma(ctx, el, '#uzbaigti', async (d) => {
        const galutineSumaCt = skaitytiX100(tekstas(d, 'suma'));
        if (galutineSumaCt === null) throw new DalykineKlaida('Įrašykite galutinę sumą.');
        const sveikas = (k: string, pav: string) => {
          const v = tekstas(d, k).replace(/\s/g, '');
          if (!/^\d{1,7}$/.test(v)) throw new DalykineKlaida(`${pav}: įrašykite skaičių (0 – nesuteikiama).`);
          return Number(v);
        };
        await ctx.p.uzbaigti(b.id, t.id, {
          galutineSumaCt,
          matytaPatvirtintaCt: g.sumaCt,
          garantija: {
            dalimsMen: sveikas('gd', 'Garantija dalims'), darbuiMen: sveikas('gw', 'Garantija darbui'),
            kmRiba: tekstas(d, 'km') ? sveikas('km', 'Ridos riba') : undefined, salygos: tekstas(d, 'salygos'),
          },
        });
        ctx.pranesti('Darbas užbaigtas.');
        await ctx.perpiesti();
        window.scrollTo(0, 0);
      });
      forma(ctx, el, '[data-kreipinys]', async (d, f) => {
        const sprendimas = tekstas(d, 'sprendimas') as GarantinisSprendimas;
        if (!sprendimas) throw new DalykineKlaida('Pasirinkite sprendimą.');
        await ctx.p.atsakytiGarantini(b.id, t.id, f.dataset.kreipinys!, { sprendimas, tekstas: tekstas(d, 'tekstas') });
        ctx.pranesti('Atsakymas išsiųstas.');
        await ctx.perpiesti();
      });
      forma(ctx, el, '#atsakymas', async (d) => {
        await ctx.p.atsakyti(b.id, t.id, tekstas(d, 'tekstas'));
        await ctx.perpiesti();
      });
    },
  };
}

export async function profilis(ctx: Ctx, id: string): Promise<Vaizdas> {
  const t = await ctx.p.tiekejas(id);
  const f = await ctx.p.faktai(id);
  const komentarai = await ctx.p.komentarai(id);
  const eil = (pav: string, k: number) => html`<dt>${pav}</dt><dd>${f.uzbaigta ? `${k} iš ${f.uzbaigta}` : '—'}</dd>`;
  return {
    skirtukas: 'klientas',
    antraste: t.pavadinimas,
    atgal: '#/klientas',
    atgalIstorija: true,
    turinys: html`<div>${tiekejoVardas(t)}</div>
      <p class="pastaba">${VAIDMUO[t.vaidmuo]} · ${t.miestas}${t.demo ? ' · išgalvotas demonstracinis tiekėjas' : ''}</p>
      <section class="korta"><h2>Faktai iš užbaigtų darbų</h2><dl class="skirtumai">
        <dt>Užbaigtų darbų</dt><dd>${f.uzbaigta}</dd>
        ${eil('Neviršijo patvirtintos sumos', f.nevirsijoPatvirtintos)}
        ${eil('Neviršijo pradinės sąmatos', f.nevirsijoPradines)}
        ${eil('Baigta laiku', f.laiku)}
        ${f.klientasNurodeDaugiau > 0 ? eil('Klientas nurodė, kad paprašė daugiau', f.klientasNurodeDaugiau) : ''}
      </dl><p class="pastaba">Jokių balų ir mokamų vietų.</p></section>
      ${komentarai.map((k) => html`<section class="korta">
        <small>${data(k.uzbaigta)} · ${SPEC[k.specializacija]}</small>
        ${k.tekstas && html`<p>${laisvas(k.tekstas)}</p>`}
        ${k.atsakymas && html`<blockquote><small>Tiekėjo atsakymas</small>${k.atsakymas}</blockquote>`}
      </section>`)}`,
  };
}
