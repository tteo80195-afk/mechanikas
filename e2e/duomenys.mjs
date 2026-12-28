// Kliento duomenys 360×640: bylos atsisiuntimas, atsarginė kopija, atkūrimas, trynimas ir nuasmeninimas.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { irasuSkaicius, padejejai, paleisti, poDienu, prieinamumas } from './bendra.mjs';

const t = await paleisti(4177);
const page = await t.naujasLangas();
const h = padejejai(page, t.baze);
const LAIKINAS = new URL('./ekranai/', import.meta.url).pathname;

async function atsisiuntimas(mygtukas) {
  const [d] = await Promise.all([page.waitForEvent('download'), h.mygtukas(mygtukas).click()]);
  return readFile(await d.path(), 'utf8');
}
const atidaryti = (pavadinimas) => page.locator('summary', { hasText: pavadinimas }).click();

async function naujaByla(nr) {
  await h.eiti('#/klientas/naujas');
  await page.locator('[name=aprasymas]').fill('Slaptas aprašymas');
  await page.locator('[name=specializacija]').selectOption('stabdziai');
  await page.locator('[name=nr]').fill(nr);
  await page.locator('[name=marke]').fill('Testas');
  await page.locator('[name=modelis]').fill(nr);
  await page.locator('[name=miestas]').selectOption('Kaunas');
  await page.locator('[name=vardas]').fill('Slaptavardis');
  await page.locator('[name=foto]').setInputFiles(await h.foto('a'));
  await h.mygtukas('Siųsti užklausą').click();
  await page.waitForURL(/klientas\/byla\//);
  return page.url().split('/').pop();
}

try {
  const trinama = await naujaByla('TRN001');

  // Bylos duomenų failas
  await atidaryti('Mano duomenys');
  await h.patikrintiPloti('mano duomenys');
  await prieinamumas(page, 'mano duomenys');
  const failas = JSON.parse(await atsisiuntimas('Atsisiųsti bylos duomenis'));
  assert.equal(failas.byla.id, trinama);
  assert.match(failas.nuotraukos[0].dataUrl, /^data:image\//);

  // Atsarginė kopija
  await h.eiti('#/klientas');
  await atidaryti('Atsarginė kopija');
  await prieinamumas(page, 'atsarginė kopija');
  let failu = 0;
  const skaiciuoti = () => failu++;
  page.on('download', skaiciuoti);
  const kopija = await atsisiuntimas('Atsisiųsti kopiją');
  await page.waitForTimeout(500);
  page.off('download', skaiciuoti);
  assert.equal(failu, 1, 'vienas paspaudimas – vienas failas');
  await writeFile(`${LAIKINAS}kopija.json`, kopija);
  await writeFile(`${LAIKINAS}bloga.json`, '{"programa":"kita"}');
  const bylu = await irasuSkaicius(page, 'bylos');

  // Trynimas: be varnelės nieko nevyksta, su ja byla ir nuotrauka dingsta
  await h.eiti(`#/klientas/byla/${trinama}`);
  await atidaryti('Mano duomenys');
  await h.mygtukas('Ištrinti bylą').click();
  await h.tekstas('Pažymėkite, kad suprantate');
  assert.equal(await irasuSkaicius(page, 'bylos'), bylu);
  const nuotrauku = await irasuSkaicius(page, 'nuotraukos');
  await page.locator('#istrinti [name=supratau]').check();
  await h.mygtukas('Ištrinti bylą').click();
  await page.waitForURL(/#\/klientas$/);
  await h.tekstas('Byla ištrinta.');
  assert.equal(await irasuSkaicius(page, 'bylos'), bylu - 1);
  assert.equal(await irasuSkaicius(page, 'nuotraukos'), nuotrauku - 1);
  assert.equal(await page.getByText('TRN001').count(), 0);

  // Atkūrimas: blogas failas nieko nekeičia, geras grąžina bylą
  await atidaryti('Atsarginė kopija');
  await page.locator('#atkurti [name=failas]').setInputFiles(`${LAIKINAS}bloga.json`);
  await page.locator('#atkurti [name=supratau]').check();
  await page.getByRole('button', { name: 'Atkurti', exact: true }).click();
  await h.tekstas('Niekas nepakeista');
  assert.equal(await irasuSkaicius(page, 'bylos'), bylu - 1);
  await page.locator('#atkurti [name=failas]').setInputFiles(`${LAIKINAS}kopija.json`);
  await page.getByRole('button', { name: 'Atkurti', exact: true }).click();
  await h.tekstas('Duomenys atkurti.');
  await h.tekstas('TRN001');
  assert.equal(await irasuSkaicius(page, 'bylos'), bylu);
  await h.eiti(`#/klientas/byla/${trinama}`);
  await page.locator('img[alt="Gedimo nuotrauka 1 iš 1"][src^="data:"]').waitFor();

  // Vykdomos bylos trinti negalima, užbaigta – nuasmeninama
  await h.eiti(`#/lenta/byla/${trinama}`);
  const f = page.locator('#samata');
  await f.locator('[name=diagnoze]').fill('Kaladėlės.');
  await h.eilute(f, 'darbas', { pavadinimas: 'Keitimas', kiekis: '1', kaina: '30' });
  await f.locator('[name=pabaiga]').fill(poDienu(3));
  await f.getByRole('button', { name: 'Pateikti sąmatą' }).click();
  await h.tekstas('Keisti sąmatą');
  await h.eiti(`#/klientas/byla/${trinama}`);
  await page.locator('[data-tvirtinti] input[name=sutinku]').check();
  await h.mygtukas('Patvirtinti sąmatą').click();
  await h.tekstas('Patvirtinti darbai');
  await atidaryti('Mano duomenys');
  await h.tekstas('Darbas dar vykdomas. Ištrinti');
  assert.equal(await page.locator('#istrinti').count(), 0);

  await h.eiti(`#/servisas/byla/${trinama}`);
  await page.locator('[name=pries]').setInputFiles(await h.foto('pries'));
  await page.locator('[name=po]').setInputFiles(await h.foto('po'));
  await page.locator('[name=rida]').fill('1000');
  await page.getByLabel('Netaikoma').check();
  await h.mygtukas('Išsaugoti įrodymus').click();
  await h.tekstas('Įrodymai išsaugoti');
  await page.locator('#uzbaigti [name=suma]').fill('30');
  await page.getByLabel('Garantija dalims').fill('0');
  await page.getByLabel('Garantija darbui').fill('3');
  await h.mygtukas('Užbaigti darbą').click();
  await h.tekstas('Užbaigta');
  await h.eiti(`#/klientas/byla/${trinama}`);
  await atidaryti('Mano duomenys');
  await page.locator('#istrinti [name=supratau]').check();
  await h.mygtukas('Ištrinti mano asmens duomenis').click();
  await h.tekstas('Asmens duomenys ištrinti.');
  assert.equal(await page.getByText('TRN001').count(), 0);
  await h.eiti(`#/klientas/byla/${trinama}`);
  await h.tekstas('Šios bylos asmens duomenys ištrinti');
  await h.eiti(`#/servisas/byla/${trinama}`);
  await h.tekstas('(ištrinta)');
  const matoma = await page.locator('main').innerText();
  assert.ok(!/Slaptavardis|Slaptas aprašymas/.test(matoma), 'tiekėjas nebemato kliento duomenų');
  assert.match(matoma, /30,00/);

  assert.deepEqual(t.klaidos, []);
  console.log('Gerai: kliento duomenys (atsisiuntimas, kopija, trynimas) 360×640 ekrane.');
} catch (e) {
  await page.screenshot({ path: `${LAIKINAS}klaida.png`, fullPage: true });
  console.error('Naršyklės klaidos:', t.klaidos);
  throw e;
} finally {
  await t.baigti();
}
