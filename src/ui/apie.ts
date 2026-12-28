import { laukiaKliento } from '../domain/byla';
import type { Ctx, Vaizdas } from './bendri';
import { html } from './html';

/*
 * Pradinis puslapis. Rašoma tik tai, ką sistema iš tikrųjų daro, ir pasakoma, ko ji negali.
 * Teisiniai teiginiai – tik su žyma „patikrinti“.
 */
export async function apie(ctx: Ctx): Promise<Vaizdas> {
  // Įdiegta programa atsidaro čia, todėl laukiantys patvirtinimai matomi iš karto. Nepasiekus serverio – tiesiog nerodomi.
  const bylos = await ctx.p.klientoBylos().catch(() => []);
  const dabar = new Date();
  const laukia = bylos.filter((b) => laukiaKliento(b, dabar)).length;
  const manu = (await ctx.mano.sarasas().catch(() => [])).length;
  return {
    skirtukas: 'pradzia',
    antraste: 'Mechanikas',
    turinys: html`
      <h2 class="didelis">Remonto byla: kas sutarta, kas padaryta ir kiek kainuoja</h2>
      <p>Sąmata, jūsų patvirtinimai, nuotraukos ir galutinė suma – vienoje vietoje.</p>
      ${laukia > 0 && html`<a class="korta svarbu" href="#/klientas"><b>Laukia jūsų patvirtinimo: ${laukia}</b> – atidaryti bylas</a>`}
      <a class="mygtukas pilnas" href="${manu ? '#/mano' : '#/mano/nauja'}">Atiduodu automobilį į servisą</a>
      <p class="pastaba">Veikia su bet kuriuo servisu: įsirašote, ką ir kada sutarėte, su nuotraukomis. Įrašai lieka tik šiame telefone.</p>
      <a class="mygtukas pilnas antrinis" href="#/klientas/naujas">Aprašyti gedimą</a>
      <a class="mygtukas pilnas antrinis" href="#/lenta">Esu servisas ar meistras</a>
      <p class="pastaba">Tai bandomoji versija: tiekėjai su žyma DEMO išgalvoti, tikrų paskyrų nėra,
        SMS ir el. laiškai nesiunčiami, pinigai per šią programą nejuda.</p>

      <section class="korta"><h2>Servisas programa nesinaudoja</h2>
        <ol class="zingsniai">
          <li>Įsirašote serviso pavadinimą, pasakytą sumą ir terminą, nufotografuojate popierinę sąmatą.</li>
          <li>Perduodami automobilį nufotografuojate kėbulą, ridą ir kurą.</li>
          <li>Kai skambina dėl papildomo darbo – įrašote, ko prašė, kiek ir ką atsakėte. Programa paruošia žinutę, kurią išsiunčiate patys.</li>
          <li>Atsiimdami įrašote sąskaitą ir matote, kuo ji skiriasi nuo sutartos sumos.</li>
        </ol>
        <p class="pastaba">Tai jūsų įrašai, servisas jų nepatvirtina. Jie nerodomi niekam kitam – jokių vertinimų ar serviso pavadinimų neskelbiame.</p>
      </section>

      <section class="korta"><h2>Kai servisas naudojasi programa: vairuotojui</h2>
        <ol class="zingsniai">
          <li>Aprašote gedimą ir, jei norite, pridedate nuotraukas. Jas mato tiekėjai, todėl nefotografuokite dokumentų ar žmonių.</li>
          <li>Tiekėjas pateikia sąmatą: diagnozė, kiekviena dalis (nauja originali, analogas ar naudota) ir darbas (valandos × įkainis).</li>
          <li>Patvirtinate sumą telefone.</li>
          <li>Papildomas darbas ar didesnė kaina byloje neįsigalioja, kol jų nepatvirtinate. Prie prašymo turi būti nuotrauka.</li>
          <li>Pabaigoje matote galutinę sumą šalia patvirtintos, garantijos sąlygas ir galite atsispausdinti visą bylą.</li>
        </ol>
        <p class="pastaba">Programa negali sustabdyti darbų ar mokėjimo servise. Ji parodo, ką buvote patvirtinę, ir kuo skiriasi.</p>
      </section>

      <section class="korta"><h2>Servisui ir meistrui</h2>
        <ol class="zingsniai">
          <li>Matote užklausas pagal savo sritį ir atstumą. Kliento vardą, telefoną ir automobilio numerį – tik jam patvirtinus jūsų sąmatą.</li>
          <li>Pateikiate sąmatą su galiojimo ir pabaigos data.</li>
          <li>Pakeitimus siunčiate klientui patvirtinti – taip lieka įrašas, kad jis sutiko.</li>
          <li>Įkeliate nuotraukas „prieš“ ir „po“, ridą, dalių numerius ir užbaigiate darbą.</li>
          <li>Viešai rodomi skaičiai iš užbaigtų darbų: kiek neviršijo sumos, kiek baigta laiku ir kiek kartų klientas nurodė, kad paprašė daugiau. Balų ir mokamų vietų sąraše nėra. Į komentarą galite atsakyti.</li>
        </ol>
      </section>

      <section class="korta"><h2>Prieš atiduodant automobilį</h2>
        <ul class="zingsniai">
          <li>Turėkite raštišką sąmatą su suma, galiojimu ir pabaigos data.</li>
          <li>Susitarkite, kad be jūsų sutikimo nieko papildomo nedaroma.</li>
          <li>Nufotografuokite automobilį iš visų pusių, ridą ir kuro likutį.</li>
          <li>Iš anksto pasakykite, ar norite atgauti senas dalis.</li>
          <li>Išsiimkite vertingus daiktus.</li>
          <li>Paklauskite, kokia garantija dalims ir darbui ir ką daryti, jei gedimas pasikartos.</li>
          <li>Atsiimdami palyginkite sąskaitą su patvirtinta suma ir pasiimkite sąskaitą ar kvitą.</li>
        </ul>
      </section>

      <section class="korta"><h2>Telefone</h2>
        <p>Programą galima įdiegti: naršyklės meniu pasirinkite „Pridėti prie pradžios ekrano“ (ar „Įdiegti“).
          Atidaryta bent kartą, ji veikia ir be interneto – naršyklės režimu viskas saugoma telefone.</p>
        <p class="pastaba">Įsidiekite prieš pradėdami vesti bylas: kai kuriuose telefonuose įdiegta programa turi atskirą
          saugyklą (patikrinti). Duomenis galima perkelti per atsarginę kopiją.</p>
      </section>

      <section class="korta"><h2>Teisės ir ginčai</h2>
        <p>Ką servisas privalo pateikti raštu, kokia garantija priklauso pagal įstatymą ir ar senas dalis privaloma grąžinti – <b>(patikrinti)</b>.</p>
        <p>Ar patvirtinimas mygtuku yra pakankamas teisinis įrodymas – <b>(patikrinti)</b>.</p>
        <p>Į kokią instituciją ir kokia tvarka kreiptis kilus ginčui – <b>(patikrinti)</b>.</p>
        <p class="pastaba">Bylos suvestinė sudaroma iš šalių įvestų duomenų. Tai ne ekspertizės išvada ir ne teisinė konsultacija.</p>
      </section>`,
  };
}
