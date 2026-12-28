// Kraštiniai atvejai 360×640 ekrane (ne „laimingas“ kelias).
import assert from 'node:assert/strict';
import { irasuSkaicius, padejejai, paleisti, poDienu } from './bendra.mjs';

const t = await paleisti(4174);
const page = await t.naujasLangas();
const h = padejejai(page, t.baze);

async function naujaByla(marke = 'Testas', foto) {
  await h.eiti('#/klientas/naujas');
  await page.locator('[name=aprasymas]').fill('Cypia stabdžiai.');
  await page.locator('[name=specializacija]').selectOption('stabdziai');
  await page.locator('[name=nr]').fill('KMP001');
  await page.locator('[name=marke]').fill(marke);
  await page.locator('[name=modelis]').fill(marke);
  await page.locator('[name=miestas]').selectOption('Kaunas');
  await page.locator('[name=vardas]').fill('Testas');
  if (foto) await page.locator('[name=foto]').setInputFiles(foto);
  await h.mygtukas('Siųsti užklausą').click();
  await page.waitForURL(/klientas\/byla\//);
  return page.url().split('/').pop();
}

async function samata(id) {
  await h.eiti(`#/lenta/byla/${id}`);
  await h.kaip('demo-servisas');
  const f = page.locator('#samata');
  await f.locator('[name=diagnoze]').fill('Kaladėlės.');
  await h.eilute(f, 'darbas', { pavadinimas: 'Keitimas', kiekis: '1', kaina: '30' });
  await f.locator('[name=pabaiga]').fill(poDienu(3));
  await f.getByRole('button', { name: 'Pateikti sąmatą' }).click();
  await h.tekstas('Keisti sąmatą');
}

async function patvirtinti(id) {
  await h.eiti(`#/klientas/byla/${id}`);
  await page.locator('[data-tvirtinti] input[type=checkbox]').check();
  await h.mygtukas('Patvirtinti sąmatą').click();
  await h.tekstas('Patvirtinti darbai');
}

try {
  // Pradinis puslapis: abu keliai, patarimai, o teisiniai dalykai pažymėti „patikrinti“
  await page.goto(t.baze);
  await h.tekstas('Prieš atiduodant automobilį');
  await h.patikrintiPloti('pradinis puslapis');
  for (const sakinys of await page.locator('main p, main li').allInnerTexts()) {
    if (/įstatym|privalo|teisinis įrodymas|instituci/i.test(sakinys)) assert.match(sakinys, /patikrinti/, sakinys);
  }
  await page.screenshot({ path: new URL('./ekranai/pradzia.png', import.meta.url).pathname, fullPage: true });
  await page.getByRole('link', { name: 'Esu servisas ar meistras' }).click();
  await h.tekstas('Darbų lenta');
  await page.getByRole('link', { name: 'Pradžia: kaip tai veikia' }).click();
  await page.getByRole('link', { name: 'Aprašyti gedimą' }).click();
  await page.locator('[name=aprasymas]').waitFor();

  // Ilgas pavadinimas neužima viso ekrano; permatoma nuotrauka netampa juoda
  await h.eiti('#/klientas');
  const id = await naujaByla('A'.repeat(200), await h.foto('permatoma', true));
  await page.waitForFunction(() => document.querySelector('.foto img')?.naturalWidth > 0);
  assert.ok((await page.locator('header.virsus').boundingBox()).height < 120, 'antraštė per aukšta');
  await h.patikrintiPloti('ilgas pavadinimas');
  const spalva = await page.locator('.foto img').first().evaluate((i) => {
    const c = document.createElement('canvas');
    c.width = i.naturalWidth; c.height = i.naturalHeight;
    c.getContext('2d').drawImage(i, 0, 0);
    return [...c.getContext('2d').getImageData(2, 2, 1, 1).data];
  });
  assert.ok(spalva[0] > 240 && spalva[1] > 240, `permatomas fonas turi būti baltas, o yra ${spalva}`);

  // Atšaukimas prašo patvirtinimo
  page.once('dialog', (d) => d.dismiss());
  await h.mygtukas('Atšaukti užklausą').click();
  await page.waitForTimeout(300);
  await h.tekstas('Laukia sąmatos');

  // Dalių tiekėjas mato savo pasiūlymą
  await h.eiti(`#/lenta/byla/${id}`);
  await h.kaip('demo-dalys');
  await page.locator('#dalis [name=pavadinimas]').fill('Mano kaladėlės');
  await page.locator('#dalis [name=tipas]').selectOption('analogas');
  await page.locator('#dalis [name=kaina]').fill('12');
  await h.mygtukas('Siūlyti').click();
  await h.tekstas('Jūsų pasiūlymai');
  await h.tekstas('Mano kaladėlės');

  // Du skirtukai: sąmata pakeista prieš patvirtinimą – rodoma nauja
  await samata(id);
  const klientas = await t.naujasLangas();
  const k = padejejai(klientas, t.baze);
  await k.eiti(`#/klientas/byla/${id}`);
  await klientas.locator('[data-tvirtinti] input[type=checkbox]').check();
  await h.eiti(`#/lenta/byla/${id}`);
  await page.locator('#samata fieldset.eilute [name=kaina]').fill('50');
  await h.mygtukas('Atnaujinti sąmatą').click();
  await h.tekstas('50,00');
  await k.mygtukas('Patvirtinti sąmatą').click();
  await klientas.locator('#pranesimas.matomas').waitFor();
  await klientas.locator('.samata .suma', { hasText: '50,00' }).first().waitFor();
  await klientas.close();
  await patvirtinti(id);

  // Nepavykęs pakeitimas nepalieka nuotraukų
  await h.eiti(`#/servisas/byla/${id}`);
  await page.getByText('Reikia papildomo darbo').click();
  const pf = page.locator('#pakeitimas');
  await h.eilute(pf, 'dalis', { pavadinimas: 'Diskas', tipas: 'originali', kaina: '40' });
  await pf.locator('[name=foto]').setInputFiles(await h.foto('diskas'));
  const pries = await irasuSkaicius(page, 'nuotraukos');
  await pf.getByRole('button', { name: 'Siųsti klientui' }).click();
  await h.tekstas('Paaiškinkite');
  assert.equal(await irasuSkaicius(page, 'nuotraukos'), pries);

  // Netinkamas skaičius peržiūroje nevirsta „išbraukta“
  await pf.locator('fieldset.eilute [name=kaina]').last().fill('1.200,50');
  await h.tekstas('Patikrinkite skaičius');
  assert.ok(!(await pf.locator('#vertinimas').innerText()).includes('Išbraukta'));
  await pf.locator('fieldset.eilute [name=kaina]').last().fill('40');

  // Vienos formos išsaugojimas neištrina kitų neišsiųstų
  await page.locator('#uzbaigti [name=gd]').fill('6');
  await page.locator('#uzbaigti [name=salygos]').fill('Mano sąlygos');
  await page.locator('#irodymai [name=rida]').fill('1000');
  await h.mygtukas('Išsaugoti įrodymus').click();
  await h.tekstas('Įrodymai išsaugoti');
  assert.equal(await page.locator('#uzbaigti [name=gd]').inputValue(), '6');
  assert.equal(await page.locator('#uzbaigti [name=salygos]').inputValue(), 'Mano sąlygos');
  assert.equal(await page.locator('#pakeitimas fieldset.eilute').count(), 2, 'neišsiųstos pakeitimo eilutės lieka');
  assert.equal(await page.locator('#pakeitimas [name=foto]').evaluate((i) => i.files.length), 1);

  // Servisas mato, kad klientas nesutiko
  await pf.locator('[name=priezastis]').fill('Diskas');
  await pf.getByRole('button', { name: 'Siųsti klientui' }).click();
  await h.tekstas('Laukiama, kol klientas atsakys');

  // Pasenęs serviso skirtukas neužbaigia sena suma
  await h.eiti(`#/klientas/byla/${id}`);
  await h.mygtukas(/Nesutinku/).click();
  await page.locator('#pakeitimas').waitFor({ state: 'detached' });
  await h.eiti(`#/servisas/byla/${id}`);
  await h.tekstas('Klientas nesutiko');

  await page.getByText('Reikia papildomo darbo').click();
  await h.eilute(pf, 'darbas', { pavadinimas: 'Papildomai', kiekis: '1', kaina: '10' });
  await pf.locator('[name=priezastis]').fill('Dar darbas');
  await pf.locator('[name=foto]').setInputFiles(await h.foto('darbas'));
  await pf.getByRole('button', { name: 'Siųsti klientui' }).click();
  await h.tekstas('Laukiama, kol klientas atsakys');
  const ir = page.locator('#irodymai');
  await ir.locator('[name=pries]').setInputFiles(await h.foto('pries'));
  await ir.locator('[name=po]').setInputFiles(await h.foto('po'));
  await ir.getByLabel('Netaikoma').check();
  await h.mygtukas('Išsaugoti įrodymus').click();
  await h.tekstas('Įrodymai išsaugoti');
  const senas = await t.naujasLangas();
  const s = padejejai(senas, t.baze);
  await s.eiti(`#/servisas/byla/${id}`);
  await senas.locator('#uzbaigti [name=gd]').fill('0');
  await senas.locator('#uzbaigti [name=gw]').fill('0');
  await h.eiti(`#/klientas/byla/${id}`);
  await h.mygtukas(/Patvirtinu 60,00/).click();
  await page.locator('#pakeitimas').waitFor({ state: 'detached' });
  await senas.getByRole('button', { name: 'Užbaigti darbą' }).click();
  await senas.locator('#pranesimas.matomas', { hasText: 'pasikeitė' }).waitFor();
  assert.equal(await senas.locator('#uzbaigti [name=suma]').inputValue(), '60,00');
  await senas.close();

  // Pasibaigusi sąmata matoma kaip nebegaliojanti
  const id2 = await naujaByla('Antras');
  await samata(id2);
  await page.clock.setFixedTime(Date.now() + 30 * 864e5);
  await h.eiti('#/klientas');
  await h.tekstas('Sąmata nebegalioja');
  await h.eiti(`#/lenta/byla/${id2}`);
  await h.tekstas('Jūsų sąmata nebegalioja');
  assert.ok(await page.locator('#samata [name=galioja]').inputValue() > poDienu(30));

  assert.deepEqual(t.klaidos, []);
  console.log('Gerai: kraštiniai atvejai praėjo 360×640 ekrane.');
} catch (e) {
  await page.screenshot({ path: new URL('./ekranai/klaida.png', import.meta.url).pathname, fullPage: true });
  console.error('Naršyklės klaidos:', t.klaidos);
  throw e;
} finally {
  await t.baigti();
}
