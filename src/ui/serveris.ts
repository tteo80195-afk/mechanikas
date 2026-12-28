import { patvirtinti } from './patvirtinti';
import { ServerioPaslauga } from '../data/serveris';
import { reikia } from '../domain/pagalbines';
import { forma, type Ctx, type Vaizdas } from './bendri';
import { html } from './html';

export const REZIMAS = 'mechanikas.rezimas';

/** Persijungimas tarp naršyklės ir vietinio serverio režimų bei raktų įvedimas. */
export async function serveris(ctx: Ctx): Promise<Vaizdas> {
  const s = ctx.serveris;
  return {
    skirtukas: 'klientas',
    antraste: 'Vietinis serveris',
    atgal: '#/klientas',
    turinys: !s
      ? html`<section class="korta"><p>Dabar duomenys saugomi <b>tik šioje naršyklėje</b>.</p>
          <p class="pastaba">Serverio režimas skirtas bandymams su vietiniu API (<code>npm run serveris</code>).
            Naršyklės duomenys į serverį neperkeliami ir niekur nedingsta.</p>
          <form id="jungtis" method="post"><button class="mygtukas pilnas">Jungtis prie vietinio serverio</button></form></section>`
      : html`<section class="korta"><p>Įjungtas <b>serverio režimas</b>.</p>
          <form id="raktas" method="post" autocomplete="off">
            <label>Tiekėjo arba bylos raktas<input type="password" id="rakto-laukas" autocomplete="off" spellcheck="false"></label>
            <button class="mygtukas pilnas">Įsiminti raktą</button></form>
          <p class="pastaba">${s.turiTiekejoRakta ? 'Tiekėjo raktas įvestas.' : 'Tiekėjo raktas neįvestas.'}
            Bylų raktų šioje naršyklėje: ${Object.keys(s.klientoRaktai()).length}.</p>
          <p class="pastaba">Raktai saugomi šioje naršyklėje. Bendrame kompiuteryje baigę juos pamirškite.</p>
          <form id="pamirsti" method="post"><button class="mygtukas pilnas antrinis">Pamiršti raktus</button></form>
          <form id="isjungti" method="post"><button class="nuoroda">Grįžti į naršyklės režimą</button></form></section>`,
    susieti(el) {
      forma(ctx, el, '#jungtis', async () => {
        await new ServerioPaslauga(localStorage).tiekejai(); // ar serveris pasiekiamas
        localStorage.setItem(REZIMAS, 'serveris');
        location.reload();
      });
      forma(ctx, el, '#raktas', async (_, f) => {
        const laukas = f.querySelector<HTMLInputElement>('#rakto-laukas')!;
        const raktas = laukas.value.trim();
        reikia(raktas, 'Įklijuokite raktą.');
        const kas = await s!.prijungti(raktas);
        laukas.value = '';
        await ctx.perpiesti(true);
        ctx.pranesti(kas.tiekejas ? `Prisijungta kaip ${kas.tiekejas.pavadinimas}.` : 'Byla pridėta.');
      });
      forma(ctx, el, '#pamirsti', async () => {
        if (!(await patvirtinti('Pamiršti visus raktus šioje naršyklėje? Be bylos rakto jos nebeatidarysite.', 'Pamiršti raktus'))) return ctx.leistiKartoti();
        s!.atsijungti();
        await ctx.perpiesti(true);
      });
      forma(ctx, el, '#isjungti', async () => {
        localStorage.removeItem(REZIMAS);
        location.reload();
      });
    },
  };
}
