// Ekrano kopijos į docs/ekranai/ (npm run ekranai). Visi duomenys išgalvoti, tiekėjai – DEMO.
import { mkdir } from 'node:fs/promises';
import { paleisti, padejejai, poDienu } from './bendra.mjs';

const EKRANAI = new URL('../docs/ekranai/', import.meta.url).pathname;
await mkdir(EKRANAI, { recursive: true });
const t = await paleisti(4179);
try {
  const page = await t.naujasLangas();
  const { eiti, tekstas, mygtukas, kaip, eilute, foto } = padejejai(page, t.baze);
  /** virsus – elementas, kuris turi būti ekrano viršuje (po antrašte). */
  const ekranas = async (vardas, virsus) => {
    await page.waitForTimeout(100);
    await page.evaluate(() => { document.getElementById('pranesimas').classList.remove('matomas'); window.scrollTo(0, 0); });
    if (virsus) await page.locator(virsus).first().evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top - 70));
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${EKRANAI}${vardas}.png` });
  };

  await eiti('#/');
  await ekranas('pradzia');

  await eiti('#/klientas/naujas');
  await page.locator('[name=aprasymas]').fill('Stabdant cypia priekiniai ratai.');
  await page.locator('[name=specializacija]').selectOption('stabdziai');
  await page.locator('[name=nr]').fill('DEM001');
  await page.locator('[name=marke]').fill('Pavyzdys');
  await page.locator('[name=modelis]').fill('Universalas');
  await page.locator('[name=miestas]').selectOption('Kaunas');
  await page.locator('[name=vardas]').fill('Vairuotojas');
  await mygtukas('Siųsti užklausą').click();
  await tekstas('Dar niekas nepateikė sąmatos');
  const id = page.url().split('/').pop();

  await eiti(`#/lenta/byla/${id}`);
  await kaip('demo-servisas');
  const sf = page.locator('#samata');
  await sf.locator('[name=diagnoze]').fill('Susidėvėjusios priekinės kaladėlės.');
  await eilute(sf, 'dalis', { pavadinimas: 'Priekinės kaladėlės', tipas: 'analogas', kaina: '40' });
  await eilute(sf, 'darbas', { pavadinimas: 'Kaladėlių keitimas', kiekis: '1,5', kaina: '30' });
  await sf.locator('[name=pabaiga]').fill(poDienu(3));
  await sf.getByRole('button', { name: 'Pateikti sąmatą' }).click();
  await tekstas('Keisti sąmatą');

  await eiti(`#/klientas/byla/${id}`);
  await ekranas('samata-klientui');
  await eiti(`#/lenta/byla/${id}`);
  await kaip('demo-mobilus');
  await sf.locator('[name=diagnoze]').fill('Tik kaladėlės, keitimas vietoje.');
  await eilute(sf, 'dalis', { pavadinimas: 'Priekinės kaladėlės', tipas: 'naudota', kaina: '20' });
  await eilute(sf, 'darbas', { pavadinimas: 'Keitimas vietoje', kiekis: '2', kaina: '28' });
  await sf.locator('[name=pabaiga]').fill(poDienu(5));
  await sf.locator('[name=gd]').fill('3');
  await sf.getByRole('button', { name: 'Pateikti sąmatą' }).click();
  await tekstas('Keisti sąmatą');
  await eiti(`#/klientas/byla/${id}`);
  await ekranas('samatu-palyginimas', 'table.palyginti');
  const pirma = page.locator('section.samata', { hasText: 'Pavyzdys' });
  await pirma.locator('[name=sutinku]').check();
  await pirma.locator('[name=senos]').check();
  await pirma.getByRole('button', { name: 'Patvirtinti sąmatą' }).click();
  await tekstas('Patvirtinti darbai');

  await eiti('#/servisas');
  await kaip('demo-servisas');
  await eiti(`#/servisas/byla/${id}`);
  await page.getByText('Reikia papildomo darbo').click();
  const pf = page.locator('#pakeitimas');
  await eilute(pf, 'dalis', { pavadinimas: 'Priekiniai diskai', tipas: 'originali', kiekis: '2', kaina: '35,50' });
  await pf.locator('[name=priezastis]').fill('Diskai plonesni už leistiną ribą.');
  await pf.locator('[name=foto]').setInputFiles(await foto('diskas'));
  await pf.getByRole('button', { name: 'Siųsti klientui' }).click();
  await tekstas('Laukiama, kol klientas atsakys');

  await eiti(`#/klientas/byla/${id}`);
  await ekranas('pakeitimas-klientui');
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: /^Patvirtinu/ }).click();
  await page.locator('[name=ats]').first().waitFor({ state: 'detached' });

  await eiti(`#/servisas/byla/${id}`);
  const ir = page.locator('#irodymai');
  await ir.locator('[name=pries]').setInputFiles(await foto('prieš'));
  await ir.locator('[name=po]').setInputFiles(await foto('po'));
  await ir.locator('[name=rida]').fill('150000');
  await ir.getByText('Grąžintos klientui').click();
  for (const nr of await ir.locator('input[name^=nr-]').all()) await nr.fill('DEMO-123');
  await ir.getByRole('button', { name: 'Išsaugoti įrodymus' }).click();
  await tekstas('Įrodymai išsaugoti');
  const uf = page.locator('#uzbaigti');
  await uf.locator('[name=gd]').fill('12');
  await uf.locator('[name=gw]').fill('6');
  await uf.getByRole('button', { name: 'Užbaigti darbą' }).click();
  await tekstas('Darbas užbaigtas');

  await eiti(`#/klientas/byla/${id}`);
  await ekranas('garantijos-kortele', '.garantija');
  await page.getByText('Pranešti servisui apie gedimą').click();
  await page.locator('#garantinis textarea').fill('Po savaitės vėl cypia.');
  await page.locator('#garantinis button').click();
  await tekstas('Laukia serviso atsakymo');
  await ekranas('garantinis-kreipinys', '.kreipinys');

  await eiti(`#/spausdinti/${id}`);
  await mygtukas('Spausdinti / išsaugoti PDF').waitFor();
  await ekranas('suvestine');

  // Servisas, kuris programa nesinaudoja
  await eiti('#/mano/nauja');
  const nf = page.locator('#mano-nauja');
  await nf.locator('[name=servisas]').fill('Meistras iš gretimos gatvės');
  await nf.locator('[name=automobilis]').fill('Pavyzdys Universalas');
  await nf.locator('[name=darbas]').fill('Keisti priekines kaladėles.');
  await nf.locator('[name=senos]').check();
  await nf.locator('[name=suma]').fill('90');
  await mygtukas('Išsaugoti').click();
  await tekstas('servisas nepatvirtino');
  const mano = page.url().split('/').pop();
  const perd = page.locator('#mano-perdavimas');
  await perd.locator('[name=rida]').fill('150000');
  await perd.locator('[name=kuras]').selectOption('puse');
  await perd.getByRole('button', { name: 'Įrašyti perdavimą' }).click();
  await perd.waitFor({ state: 'detached' });
  await page.getByText('Servisas siūlo papildomą darbą ar didina kainą').click();
  const sk = page.locator('#mano-skambutis');
  await sk.locator('[name=prase]').fill('Keisti priekinius diskus');
  await sk.locator('[name=suma]').fill('60');
  await sk.getByLabel('Nesutikau').check();
  await sk.getByRole('button', { name: 'Įrašyti siūlymą' }).click();
  await tekstas('Serviso siūlymas');
  await page.getByText('Gavau sąskaitą').click();
  await page.locator('#mano-saskaita [name=suma]').fill('150');
  await page.getByRole('button', { name: 'Įrašyti sąskaitą' }).click();
  await tekstas('didesnė, nei sutarėte');
  await eiti(`#/mano/byla/${mano}`);
  await ekranas('savarankiska-byla', '.savi');
  await eiti('#/mano/suvestine/' + mano);
  await mygtukas('Spausdinti / išsaugoti PDF').waitFor();
  await ekranas('savarankiska-suvestine');

  if (t.klaidos.length) throw new Error(t.klaidos.join('\n'));
  console.log('Ekrano kopijos – docs/ekranai/');
} finally {
  await t.baigti();
}
