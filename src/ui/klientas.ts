import { patvirtinti } from './patvirtinti';
import { MIESTAI } from '../domain/atranka';
import { iKopija, skaitytiKopija } from '../data/atsargine';
import {
  arGalioja, atviraGarantija, bylosNuotraukos, galiojanti, garantijosTerminai, laukiaKliento, normalizuotiNr, pranestiGarantini, sukurtiByla, trumpesneUzZadeta, vertintiPakeitima,
} from '../domain/byla';
import { DalykineKlaida, vietineData } from '../domain/pagalbines';
import { eurai, skaitytiX100, skaicius, skirtumoTekstas, suma } from '../domain/pinigai';
import type { Byla, Pakeitimas, Samata, Specializacija, Tiekejas } from '../domain/tipai';
import { bylosIvykiai, ics } from '../integrations/ics';
import {
  atsisiusti, busena, DALIES_TIPAS, data, eiluciuSarasas, faktaiTrumpai, forma, garantijaZodziais, kreipinioEiga, laikas, nuotraukos, SENOS_DALYS, SPEC,
  sumuJuosta, tekstas, tiekejoVardas, zurnalas, type Ctx, type Vaizdas, laisvas } from './bendri';
import { fotoLaukas, fotoVietos, suNuotraukomis } from './formos';
import { manoKorta } from './mano';
import { html, type Html } from './html';

function korta(b: Byla): Html {
  const g = galiojanti(b);
  return html`<a class="korta${laukiaKliento(b, new Date()) ? ' svarbu' : ''}" href="#/klientas/byla/${b.id}">
    <div class="eile"><strong>${b.automobilis.marke} ${b.automobilis.modelis}</strong>${busena(b, true)}</div>
    <small>${b.automobilis.valstybinisNr} · ${SPEC[b.specializacija]} · ${b.miestas}${b.demo ? ' · DEMO' : ''}</small>
    <p class="trumpai">${b.aprasymas}</p>
    ${g && html`<span class="suma">${eurai(b.uzbaigimas?.galutineSumaCt ?? g.sumaCt)}</span>`}
  </a>`;
}

export async function pradzia(ctx: Ctx): Promise<Vaizdas> {
  const dabar = new Date();
  // Laukiančios kliento atsakymo – viršuje.
  const bylos = (await ctx.p.klientoBylos()).sort((a, b) => Number(!laukiaKliento(a, dabar)) - Number(!laukiaKliento(b, dabar)));
  const laukia = bylos.filter((b) => laukiaKliento(b, dabar)).length;
  const manos = await ctx.mano.sarasas();
  return {
    skirtukas: 'klientas',
    antraste: 'Mano remonto bylos',
    turinys: html`
      <a class="mygtukas pilnas" href="#/klientas/naujas">Aprašyti gedimą</a>
      <a class="mygtukas pilnas antrinis" href="${manos.length ? '#/mano' : '#/mano/nauja'}">Remontas servise, kurio čia nėra</a>
      ${manos.length > 0 && html`<h2>Mano įrašai apie servisus</h2>${manos.map(manoKorta)}<h2>Bylos su sąmatomis programoje</h2>`}
      ${laukia > 0 && html`<p class="korta svarbu"><b>Laukia jūsų patvirtinimo: ${laukia}</b></p>`}
      ${bylos.length ? bylos.map(korta) : html`<p class="pastaba">Bylų dar nėra.</p>`}
      <details class="korta"><summary>Atsarginė kopija</summary>
        <p class="pastaba">${ctx.serveris ? 'Kopijoje – tik tai, kas saugoma šioje naršyklėje, pvz., jūsų įrašai apie servisus.' : 'Duomenys yra tik šioje naršyklėje.'}
          Ją išvalius ar pametus telefoną, jie dingsta. Kopijos faile yra vardai, telefonai, numeriai ir nuotraukos – laikykite jį saugiai.</p>
        <button type="button" class="mygtukas pilnas antrinis" id="kopija">Atsisiųsti kopiją</button>
        <form id="atkurti"><label>Atkurti iš kopijos failo<input type="file" name="failas" accept="application/json,.json"></label>
          <label class="varnele"><input type="checkbox" name="supratau">Supratau: visi dabartiniai duomenys šioje naršyklėje bus pakeisti kopijos duomenimis.</label>
          <button class="mygtukas pilnas antrinis">Atkurti</button></form>
      </details>
      <p class="pastaba"><a href="#/">Kaip tai veikia</a></p>
      <p class="pastaba"><a href="#/serveris">${ctx.serveris ? 'Serverio nustatymai ir raktai' : 'Vietinis serveris (bandymams)'}</a></p>`,
    susieti(el) {
      const { kopijos } = ctx;
      el.querySelector('#kopija')!.addEventListener('click', async () => {
        try {
          const dabar = new Date();
          atsisiusti(`mechanikas-kopija-${vietineData(dabar)}.json`, iKopija(await kopijos.viskas(), dabar), 'application/json');
        } catch (e) {
          // Labai daug nuotraukų gali netilpti į vieną failą – apie tai turi būti pasakyta, o ne patylėta.
          console.error(e);
          ctx.pranesti('Kopijos padaryti nepavyko: duomenų per daug vienam failui. Išsisaugokite svarbių bylų suvestines.');
        }
      });
      forma(ctx, el, '#atkurti', async (d) => {
        const failas = d.get('failas');
        if (!(failas instanceof File) || !failas.size) throw new DalykineKlaida('Pasirinkite kopijos failą.');
        if (!d.get('supratau')) throw new DalykineKlaida('Pažymėkite, kad suprantate, jog duomenys bus pakeisti.');
        if (failas.size > 500_000_000) throw new DalykineKlaida('Failas per didelis.');
        await kopijos.pakeistiViska(skaitytiKopija(await failas.text()));
        await ctx.perpiesti(true);
        ctx.pranesti('Duomenys atkurti.');
      });
    },
  };
}

export async function naujas(ctx: Ctx): Promise<Vaizdas> {
  return {
    skirtukas: 'klientas',
    antraste: 'Aprašyti gedimą',
    atgal: '#/klientas',
    turinys: html`<form id="nauja" class="korta" novalidate>
      <label>Kas negerai?<textarea name="aprasymas" rows="4" placeholder="Kada girdisi, ką rodo prietaisų skydelis…"></textarea></label>
      <label>Sritis<select name="specializacija">${Object.entries(SPEC).map(([v, t]) =>
        html`<option value="${v}" ${v === 'kita' ? 'selected' : ''}>${t}</option>`)}</select></label>
      ${fotoLaukas('foto', 'Nuotraukos (nebūtina)')}
      <label>Valstybinis numeris<input name="nr" autocapitalize="characters" maxlength="12"></label>
      <div class="du"><label>Markė<input name="marke" maxlength="40"></label><label>Modelis<input name="modelis" maxlength="60"></label></div>
      <div class="du"><label>Metai<input name="metai" inputmode="numeric" maxlength="4"></label>
        <label>VIN (nebūtina)<input name="vin" maxlength="17" autocapitalize="characters"></label></div>
      <label>Miestas<select name="miestas"><option value="">— pasirinkite —</option>${Object.keys(MIESTAI).map((m) => html`<option>${m}</option>`)}</select></label>
      <label>Jūsų vardas<input name="vardas" autocomplete="given-name" maxlength="60"></label>
      <label>Telefonas (nebūtina)<input name="telefonas" type="tel" autocomplete="tel" maxlength="20"></label>
      <p class="pastaba">Tiekėjas vardą, telefoną ir valstybinį numerį pamato tik tada, kai patvirtinate jo sąmatą.</p>
      <button class="mygtukas pilnas">Siųsti užklausą</button>
    </form>`,
    susieti(el) {
      forma(ctx, el, '#nauja', async (d, f) => {
        const metaiT = tekstas(d, 'metai');
        const metai = metaiT ? Number(metaiT) : undefined;
        if (metai !== undefined && !(Number.isInteger(metai) && metai >= 1900 && metai <= new Date().getFullYear() + 1)) {
          throw new DalykineKlaida('Patikrinkite automobilio metus.');
        }
        const n = {
          klientas: { vardas: tekstas(d, 'vardas'), telefonas: tekstas(d, 'telefonas') },
          automobilis: {
            valstybinisNr: tekstas(d, 'nr'), marke: tekstas(d, 'marke'), modelis: tekstas(d, 'modelis'),
            metai, vin: tekstas(d, 'vin'),
          },
          miestas: tekstas(d, 'miestas'),
          specializacija: tekstas(d, 'specializacija') as Specializacija,
          aprasymas: tekstas(d, 'aprasymas'),
        };
        sukurtiByla({ ...n, nuotraukos: fotoVietos(f, 'foto') }, new Date()); // patikra prieš įrašant nuotraukas
        const b = await suNuotraukomis(ctx.p, f, ['foto'], ([foto]) => ctx.p.sukurtiByla({ ...n, nuotraukos: foto! }));
        if (!f.isConnected && location.hash !== '#/klientas/naujas') {
          ctx.pranesti('Užklausa išsiųsta.');
          return ctx.perpiesti();
        }
        ctx.eiti(`#/klientas/byla/${b.id}`, true);
      });
    },
  };
}

function pakeitimoKorta(p: Pakeitimas, pradineCt: number): Html {
  const v = vertintiPakeitima(p.ankstesnesEilutes, p.eilutes, p.ankstesnePabaigosData, p.pabaigosData);
  return html`<section class="korta svarbu" id="pakeitimas">
    <h2>Reikia jūsų patvirtinimo</h2>
    <p>${laisvas(p.priezastis)}</p>
    ${p.nuotraukos.length ? nuotraukos(p.nuotraukos, 'Pakeitimo nuotrauka') : ''}
    <ul class="priezastys">${v.priezastys.map((x) => html`<li>${x}</li>`)}</ul>
    <dl class="skirtumai">
      <dt>Buvo patvirtinta</dt><dd>${eurai(p.ankstesneSumaCt)}</dd>
      <dt>Būtų</dt><dd><b>${eurai(p.naujaSumaCt)}</b></dd>
      <dt>Skirtumas nuo dabartinės</dt><dd>${skirtumoTekstas(p.naujaSumaCt - p.ankstesneSumaCt)}</dd>
      <dt>Skirtumas nuo pradinės (${eurai(pradineCt)})</dt><dd>${skirtumoTekstas(p.naujaSumaCt - pradineCt)}</dd>
      <dt>Baigti iki</dt><dd>${p.pabaigosData}${p.pabaigosData !== p.ankstesnePabaigosData ? ` (buvo ${p.ankstesnePabaigosData})` : ''}</dd>
    </dl>
    <details><summary>Visos eilutės po pakeitimo</summary>${eiluciuSarasas(p.eilutes)}</details>
    <form data-pakeitimas="${p.id}" data-suma="${p.naujaSumaCt}">
      <button class="mygtukas pilnas" name="ats" value="taip">Patvirtinu ${eurai(p.naujaSumaCt)}</button>
      <button class="mygtukas pilnas pavojus" name="ats" value="ne">Nesutinku, lieka ${eurai(p.ankstesneSumaCt)}</button>
    </form>
  </section>`;
}

/** Tik faktai greta: nei „geriausios“, nei pigiausios neišskiriame. */
function samatuPalyginimas(samatos: Samata[], tiekejai: Map<string, Tiekejas>): Html {
  const raide = (n: number) => String.fromCharCode(65 + n);
  const dalys = (s: Samata) => s.eilutes.filter((e) => e.rusis === 'dalis');
  const darbai = (s: Samata) => s.eilutes.filter((e) => e.rusis === 'darbas');
  const tipai = (s: Samata) => Object.entries(DALIES_TIPAS)
    .map(([v, t]) => [t.toLowerCase(), dalys(s).filter((e) => e.daliesTipas === v).length] as const)
    .filter(([, n]) => n > 0)
    .map(([t, n]) => html`<div>${t}: ${n}</div>`);
  const men = (x: number | undefined) => (x === undefined ? 'nenurodyta' : `${x} mėn.`);
  const siandien = vietineData(new Date());
  const eil: [string, (s: Samata) => unknown][] = [
    ['Suma', (s) => html`<b>${eurai(suma(s.eilutes))}</b>`],
    ['Dalys', (s) => eurai(suma(dalys(s)))],
    ['Darbas', (s) => eurai(suma(darbai(s)))],
    ['Darbo valandos', (s) => skaicius(darbai(s).reduce((x, e) => x + e.valandosX100, 0))],
    ['Dalių tipas', (s) => (dalys(s).length ? tipai(s) : 'be dalių')],
    ['Žada baigti', (s) => s.pabaigosData],
    ['Galioja iki', (s) => (arGalioja(s, new Date()) ? s.galiojaIki : `nebegalioja (${s.galiojaIki < siandien ? s.galiojaIki : s.pabaigosData})`)],
    ['Garantija dalims', (s) => men(s.garantija?.dalimsMen)],
    ['Garantija darbui', (s) => men(s.garantija?.darbuiMen)],
  ];
  return html`<section class="korta"><h3 id="palyginimas">Palyginimas</h3>
    <ul class="pastaba">${samatos.map((s, n) => html`<li><b>${raide(n)}</b> – ${tiekejai.get(s.tiekejasId)!.pavadinimas}</li>`)}</ul>
    <div class="slinkti" role="region" aria-labelledby="palyginimas" tabindex="0"><table class="palyginti">
      <thead><tr><td></td>${samatos.map((_, n) => html`<th scope="col">${raide(n)}</th>`)}</tr></thead>
      <tbody>${eil.map(([pav, f]) => html`<tr><th scope="row">${pav}</th>${samatos.map((s) => html`<td>${f(s)}</td>`)}</tr>`)}</tbody>
    </table></div>
    <p class="pastaba">Servisai gali siūlyti skirtingus darbus – palyginkite ir diagnozes bei eilutes žemiau.</p>
  </section>`;
}

async function samatosKorta(ctx: Ctx, b: Byla, s: Samata, t: Tiekejas): Promise<Html> {
  const viso = suma(s.eilutes);
  const siandien = vietineData(new Date());
  const negalioja = s.galiojaIki < siandien ? 'Sąmatos galiojimas baigėsi.'
    : s.pabaigosData < siandien ? 'Žadėta pabaigos data jau praėjo – reikia atnaujintos sąmatos.' : '';
  return html`<section class="korta samata">
    <div class="eile"><div>${tiekejoVardas(t)}</div></div>
    ${faktaiTrumpai(await ctx.p.faktai(t.id))}
    <h3>Diagnozė</h3><p>${laisvas(s.diagnoze)}</p>
    ${eiluciuSarasas(s.eilutes)}
    <p class="pastaba">Galioja iki ${s.galiojaIki} · žada baigti iki ${s.pabaigosData}</p>
    <p class="pastaba">Žadama garantija: ${garantijaZodziais(s.garantija)}.</p>
    ${b.busena === 'atvira' && s.busena === 'aktyvi' && (negalioja
      ? html`<p class="klaida">${negalioja}</p>`
      : html`<form id="tvirtinti-${s.id}" data-tvirtinti="${s.id}" data-suma="${viso}">
          <label class="varnele"><input type="checkbox" name="sutinku">Patvirtinu ${eurai(viso)} ir pabaigą iki ${s.pabaigosData}. Brangiau – tik man dar kartą patvirtinus.</label>
          <label class="varnele"><input type="checkbox" name="senos">Noriu atgauti senas dalis</label>
          <button class="mygtukas pilnas">Patvirtinti sąmatą</button>
        </form>`)}
    ${b.busena === 'atvira' && s.busena === 'aktyvi' && b.antraNuomone?.samataId !== s.id && html`<form id="antra-${s.id}" data-antra="${s.id}">
      <details><summary>Prašyti antros nuomonės</summary>
        <label class="varnele"><input type="checkbox" name="rodyti" checked>Rodyti kitiems šią sąmatą (be serviso pavadinimo)</label>
        <button class="mygtukas pilnas antrinis">Prašyti antros nuomonės</button>
      </details></form>`}
  </section>`;
}

function garantinisSkyrius(b: Byla): Html {
  const atviras = atviraGarantija(b);
  const t = garantijosTerminai(b);
  const siandien = vietineData(new Date());
  const terminas = (kam: string, iki: string | undefined) =>
    iki && html`<li>${kam}: iki ${iki}${iki < siandien ? ' (pasibaigė)' : ''}</li>`;
  return html`<section class="korta${atviras ? ' svarbu' : ''}"><h2>Gedimas po remonto</h2>
    ${(b.garantiniai ?? []).map(kreipinioEiga)}
    ${atviras ? html`<form id="kreipinio-zinute" data-kreipinys="${atviras.id}">
        <label>Papildyti<textarea name="tekstas" rows="2"></textarea></label>
        <button class="mygtukas pilnas antrinis">Siųsti servisui</button></form>
      <form id="kreipinio-uzdarymas" data-kreipinys="${atviras.id}">
        <button class="mygtukas pilnas antrinis">Problema išspręsta – uždaryti</button></form>`
    : html`<details><summary>Pranešti servisui apie gedimą</summary>
      ${(t.dalimsIki || t.darbuiIki) ? html`<p class="pastaba">Serviso nurodyta garantija:</p>
        <ul class="pastaba">${terminas('dalims', t.dalimsIki)}${terminas('darbui', t.darbuiIki)}${t.kmIki !== undefined && html`<li>rida iki ${t.kmIki} km</li>`}</ul>`
        : html`<p class="pastaba">Servisas garantijos nenurodė.</p>`}
      <p class="pastaba">Pranešti galite ir pasibaigus šiam terminui: įstatyminės teisės gali būti platesnės (patikrinti).</p>
      <form id="garantinis" novalidate>
        <label>Kas negerai?<textarea name="aprasymas" rows="3"></textarea></label>
        <label>Rida dabar, km (nebūtina)<input name="rida" inputmode="numeric"></label>
        ${fotoLaukas('foto', 'Nuotraukos (nebūtina, iki 4)')}
        <button class="mygtukas pilnas">Pranešti servisui</button>
      </form></details>`}
  </section>`;
}

export async function bylosVaizdas(ctx: Ctx, id: string): Promise<Vaizdas> {
  const b = await ctx.p.byla(id, 'klientas');
  if (b.nuasmeninta) {
    return {
      skirtukas: 'klientas', antraste: 'Duomenys ištrinti', atgal: '#/klientas',
      turinys: html`<p>Šios bylos asmens duomenys ištrinti ${data(b.nuasmeninta)}.</p>`,
    };
  }
  const raktas = ctx.serveris?.klientoRaktai()[b.id];
  const tiekejai = new Map((await ctx.p.tiekejai()).map((t) => [t.id, t]));
  const g = galiojanti(b);
  const laukia = b.pakeitimai.find((p) => p.busena === 'laukia');
  const vykdytojas = b.patvirtinimas && tiekejai.get(b.patvirtinimas.tiekejasId);
  const aktyvios = b.samatos.filter((s) => s.busena === 'aktyvi').sort((x, y) => suma(x.eilutes) - suma(y.eilutes));
  const samatos = await Promise.all(aktyvios.map((s) => samatosKorta(ctx, b, s, tiekejai.get(s.tiekejasId)!)));
  const i = b.irodymai;
  const u = b.uzbaigimas;
  const istorija = (await ctx.p.klientoBylos()).filter((x) =>
    x.id !== b.id && x.busena === 'uzbaigta'
    && normalizuotiNr(x.automobilis.valstybinisNr) === b.automobilis.valstybinisNr);

  return {
    skirtukas: 'klientas',
    antraste: `${b.automobilis.marke} ${b.automobilis.modelis}`,
    atgal: '#/klientas',
    turinys: html`
      <div class="eile">${busena(b, true)}<small>${b.automobilis.valstybinisNr} · ${b.miestas}${b.demo ? ' · DEMO' : ''}</small></div>
      ${laukiaKliento(b, new Date()) === 'samata' && html`<div class="korta svarbu"><p><b>Laukia jūsų patvirtinimo:</b> gauta sąmata.
        Kol nepatvirtinote, servisas darbų neturėtų pradėti.</p>
        <button type="button" class="mygtukas pilnas antrinis" data-prie-samatu>Peržiūrėti sąmatą</button></div>`}
      ${laukia && pakeitimoKorta(laukia, b.patvirtinimas!.sumaCt)}
      ${sumuJuosta(b)}

      <section class="korta"><h2>Gedimas</h2><p>${laisvas(b.aprasymas)}</p>${b.nuotraukos.length ? nuotraukos(b.nuotraukos, 'Gedimo nuotrauka') : ''}</section>

      ${b.busena === 'atvira' && html`<h2 id="samatos" tabindex="-1">Sąmatos</h2>
        ${aktyvios.length > 1 && samatuPalyginimas(aktyvios, tiekejai)}
        ${samatos.length ? samatos
        : html`<p class="pastaba">Dar niekas nepateikė sąmatos. Ją gali pateikti tiekėjas iš skirtuko „Darbų lenta“.</p>`}`}

      ${b.antraNuomone && html`<section class="korta"><h2>Antra nuomonė</h2>
        ${b.nuomones.length ? b.nuomones.map((n) => {
          const apie = b.samatos.find((s) => s.id === n.samataId);
          return html`<div class="nuomone">${tiekejoVardas(tiekejai.get(n.tiekejasId)!)}
            ${apie && html`<small>Dėl ${tiekejai.get(apie.tiekejasId)?.pavadinimas} sąmatos</small>`}<p>${laisvas(n.tekstas)}</p></div>`;
        })
          : html`<p class="pastaba">Paprašyta, atsakymų dar nėra.</p>`}</section>`}

      ${b.daliuPasiulymai.length > 0 && html`<section class="korta"><h2>Dalių pasiūlymai</h2>
        <ul class="eilutes">${b.daliuPasiulymai.map((d) => html`<li><div><strong>${d.pavadinimas}</strong>
          <small>${tiekejai.get(d.tiekejasId)?.pavadinimas} · ${d.daliesTipas === 'originali' ? 'nauja originali' : d.daliesTipas}${d.daliesNumeris ? ` · nr. ${d.daliesNumeris}` : ''}</small></div>
          <span class="suma">${eurai(d.kainaCt)}</span></li>`)}</ul></section>`}

      ${g && vykdytojas && html`<section class="korta"><h2>Patvirtinti darbai</h2>
        <div>${tiekejoVardas(vykdytojas)}</div>
        ${eiluciuSarasas(g.eilutes, i.daliuNumeriai)}
        <p class="pastaba">Patvirtinta ${laikas(b.patvirtinimas!.laikas)} · baigti iki ${g.pabaigosData}</p>
        ${b.patvirtinimas!.garantija && html`<p class="pastaba">Sąmatoje žadėta garantija: ${garantijaZodziais(b.patvirtinimas!.garantija)}.</p>`}
        ${b.patvirtinimas!.noriSenuDaliu && html`<p class="pastaba">Paprašėte grąžinti senas dalis.</p>`}</section>

        <section class="korta"><h2>Įrodymai</h2>
          <h3>Prieš</h3>${nuotraukos(i.pries, 'Nuotrauka prieš remontą')}<h3>Po</h3>${nuotraukos(i.po, 'Nuotrauka po remonto')}
          <dl class="skirtumai"><dt>Rida</dt><dd>${i.rida !== undefined ? `${i.rida} km` : '—'}</dd>
            <dt>Senos dalys</dt><dd>${i.senosDalys ? SENOS_DALYS[i.senosDalys] : '—'}</dd></dl>
        </section>`}

      ${u && html`<section class="korta garantija"><h2>Garantijos kortelė</h2>
        <dl class="skirtumai">
          <dt>Užbaigta</dt><dd>${data(u.laikas)}${u.laiku ? ' (laiku)' : ' (vėliau, nei žadėta)'}</dd>
          <dt>Dalims</dt><dd>${u.garantija.dalimsMen ? `${u.garantija.dalimsMen} mėn.` : 'nesuteikta'}</dd>
          <dt>Darbui</dt><dd>${u.garantija.darbuiMen ? `${u.garantija.darbuiMen} mėn.` : 'nesuteikta'}</dd>
          ${u.garantija.kmRiba ? html`<dt>Ridos riba</dt><dd>${u.garantija.kmRiba} km</dd>` : ''}
        </dl>
        <p>${laisvas(u.garantija.salygos)}</p>
        ${trumpesneUzZadeta(b).length > 0 && html`<p class="palyginimas blogai">Trumpesnė, nei žadėta sąmatoje – ${trumpesneUzZadeta(b).join('; ')}.</p>`}
        ${b.patvirtinimas!.noriSenuDaliu && html`<p class="${i.senosDalys === 'negrazintos' ? 'palyginimas blogai' : ''}">Prašėte senų dalių. Servisas nurodė: ${
          i.senosDalys ? SENOS_DALYS[i.senosDalys].toLowerCase() : '—'}.</p>`}
        <p class="pastaba">Tai tiekėjo nurodytos sąlygos. Įstatyminės teisės gali būti platesnės (patikrinti).</p>
      </section>

      ${garantinisSkyrius(b)}

      <section class="korta"><h2>Kiek paprašė sumokėti?</h2>
        <p class="pastaba">${u.klientoNurodytaSumaCt === undefined ? 'Jei suma skiriasi nuo nurodytos aukščiau, įrašykite.'
          : `Jūs nurodėte: ${eurai(u.klientoNurodytaSumaCt)}.`}</p>
        <form id="sumoketa"><label>Suma, €<input name="suma" inputmode="decimal"></label><button class="mygtukas pilnas antrinis">Išsaugoti</button></form>
      </section>

      <section class="korta"><h2>Komentaras</h2>
        ${b.atsiliepimas?.tekstas ? html`<p>${laisvas(b.atsiliepimas.tekstas)}</p>`
          : html`<form id="komentaras"><label>Faktai apie šį darbą<textarea name="tekstas" rows="3"></textarea></label><button class="mygtukas pilnas antrinis">Paskelbti</button></form>`}
        ${b.atsiliepimas?.atsakymas && html`<blockquote><small>Tiekėjo atsakymas</small>${laisvas(b.atsiliepimas.atsakymas.tekstas)}</blockquote>`}
      </section>`}

      ${istorija.length > 0 && html`<section class="korta"><h2>Automobilio istorija</h2><ul class="eilutes">${istorija.map((x) => html`<li>
        <div><a href="#/klientas/byla/${x.id}">${data(x.uzbaigimas!.laikas)} · ${SPEC[x.specializacija]}</a>
          <small>${x.irodymai.rida} km · ${x.aprasymas}</small></div>
        <span class="suma">${eurai(x.uzbaigimas!.galutineSumaCt)}</span></li>`)}</ul></section>`}

      <a class="mygtukas pilnas" href="#/spausdinti/${b.id}">Įrodymų suvestinė ginčui</a>
      ${bylosIvykiai(b).length > 0 && html`<button class="mygtukas pilnas antrinis" id="kalendorius">Įtraukti į kalendorių (.ics)</button>`}
      ${b.busena === 'atvira' && html`<form id="atsaukti"><button class="nuoroda">Atšaukti užklausą</button></form>`}
      ${raktas && html`<details class="korta"><summary>Bylos raktas</summary>
        <p class="pastaba">Juo šią bylą atidarysite kitame įrenginyje. Niekam jo nesiųskite – su juo galima patvirtinti sumas.</p>
        <label>Raktas<input readonly value="${raktas}" spellcheck="false"></label></details>`}
      <details class="korta"><summary>Bylos žurnalas</summary>${zurnalas(b)}</details>
      <details class="korta"><summary>Mano duomenys</summary>
        <button type="button" class="mygtukas pilnas antrinis" id="eksportas">Atsisiųsti bylos duomenis</button>
        <p class="pastaba">Faile – viskas, kas yra byloje, su nuotraukomis (JSON).</p>
        ${b.busena === 'vykdoma' ? html`<p class="pastaba">Darbas dar vykdomas. Ištrinti duomenis galėsite jį užbaigus.</p>`
          : html`<form id="istrinti">
            <p>${b.busena === 'uzbaigta'
              ? 'Bus ištrinti jūsų vardas, telefonas, numeris, VIN, aprašymai, komentarai ir nuotraukos. Sumos ir datos liks – iš jų skaičiuojami serviso faktai.'
              : 'Bus ištrinta visa byla su nuotraukomis ir gautomis sąmatomis.'}
              Po to šios bylos ginčui ar garantijai panaudoti nebegalėsite – pirma atsisiųskite kopiją.</p>
            <label class="varnele"><input type="checkbox" name="supratau">Supratau, kad atkurti nebus galima.</label>
            <button class="mygtukas pilnas pavojus">${b.busena === 'uzbaigta' ? 'Ištrinti mano asmens duomenis' : 'Ištrinti bylą'}</button>
          </form>`}
      </details>`,

    susieti(el) {
      el.querySelector('[data-prie-samatu]')?.addEventListener('click', () => {
        const h = el.querySelector<HTMLElement>('#samatos')!;
        h.scrollIntoView();
        h.focus({ preventScroll: true });
      });
      forma(ctx, el, '[data-tvirtinti]', async (d, f) => {
        if (!d.get('sutinku')) throw new DalykineKlaida('Pažymėkite, kad patvirtinate sumą.');
        await ctx.p.patvirtintiSamata(b.id, f.dataset.tvirtinti!, Number(f.dataset.suma), d.get('senos') !== null);
        ctx.pranesti('Sąmata patvirtinta.');
        await ctx.perpiesti();
        window.scrollTo(0, 0);
      });
      forma(ctx, el, '[data-antra]', async (d, f) => {
        await ctx.p.prasytiAntrosNuomones(b.id, f.dataset.antra!, Boolean(d.get('rodyti')));
        await ctx.perpiesti();
      });
      forma(ctx, el, '[data-pakeitimas]', async (_, f, ats) => {
        await ctx.p.atsakytiIPakeitima(b.id, f.dataset.pakeitimas!, ats === 'taip', Number(f.dataset.suma));
        await ctx.perpiesti();
        window.scrollTo(0, 0);
      });
      forma(ctx, el, '#sumoketa', async (d) => {
        const s = skaitytiX100(tekstas(d, 'suma'));
        if (s === null) throw new DalykineKlaida('Įrašykite sumą, pvz., 85,00.');
        await ctx.p.nurodytiSumoketaSuma(b.id, s);
        await ctx.perpiesti();
      });
      forma(ctx, el, '#komentaras', async (d) => {
        await ctx.p.palikti(b.id, tekstas(d, 'tekstas'));
        await ctx.perpiesti();
      });
      forma(ctx, el, '#garantinis', async (d, f) => {
        const ridaT = tekstas(d, 'rida').replace(/\s/g, '');
        if (ridaT && !/^\d{1,7}$/.test(ridaT)) throw new DalykineKlaida('Rida – tik skaičius kilometrais.');
        const n = { aprasymas: tekstas(d, 'aprasymas'), rida: ridaT ? Number(ridaT) : undefined };
        pranestiGarantini(b, { ...n, nuotraukos: fotoVietos(f, 'foto') }, new Date()); // patikra prieš įrašant nuotraukas
        await suNuotraukomis(ctx.p, f, ['foto'], ([foto]) => ctx.p.pranestiGarantini(b.id, { ...n, nuotraukos: foto! }));
        ctx.pranesti('Kreipinys išsiųstas servisui.');
        await ctx.perpiesti();
      });
      forma(ctx, el, '#kreipinio-zinute', async (d, f) => {
        await ctx.p.papildytiGarantini(b.id, f.dataset.kreipinys!, tekstas(d, 'tekstas'));
        await ctx.perpiesti();
      });
      forma(ctx, el, '#kreipinio-uzdarymas', async (_, f) => {
        if (!(await patvirtinti('Uždaryti kreipinį?', 'Uždaryti'))) return ctx.leistiKartoti();
        await ctx.p.uzdarytiGarantini(b.id, f.dataset.kreipinys!);
        await ctx.perpiesti();
      });
      forma(ctx, el, '#atsaukti', async () => {
        if (!(await patvirtinti('Atšaukti užklausą? Atkurti jos nebus galima.', 'Atšaukti užklausą'))) return ctx.leistiKartoti();
        await ctx.p.atsaukti(b.id);
        await ctx.perpiesti();
      });
      el.querySelector('#eksportas')!.addEventListener('click', async () => {
        try {
          const nuotraukos = await Promise.all(bylosNuotraukos(b).map((n) => ctx.p.nuotraukaPagalId(n)));
          atsisiusti(`mechanikas-byla-${b.id}.json`, JSON.stringify({
            sukurta: new Date().toISOString(), byla: b, nuotraukos,
            tiekejai: [...new Set(b.samatos.map((s) => s.tiekejasId))].map((t) => ({ id: t, pavadinimas: tiekejai.get(t)?.pavadinimas })),
          }, null, 2), 'application/json');
        } catch (e) {
          ctx.pranesti(e instanceof Error ? e.message : String(e));
        }
      });
      forma(ctx, el, '#istrinti', async (d) => {
        if (!d.get('supratau')) throw new DalykineKlaida('Pažymėkite, kad suprantate, jog atkurti nebus galima.');
        const budas = await ctx.p.istrintiDuomenis(b.id);
        // Perėjimas išvalo pranešimus, todėl rodoma jau kitame vaizde.
        addEventListener('hashchange', () => ctx.pranesti(budas === 'istrinti' ? 'Byla ištrinta.' : 'Asmens duomenys ištrinti.'), { once: true });
        ctx.eiti('#/klientas', true);
      });
      el.querySelector('#kalendorius')?.addEventListener('click', () =>
        atsisiusti(`mechanikas-${b.automobilis.valstybinisNr}.ics`, ics([b], new Date()), 'text/calendar'));
    },
  };
}
