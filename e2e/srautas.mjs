// Visas srautas 1–8 telefono ekrane (360×640). Paleidimas: npm run build && npm run e2e
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { preview } from 'vite';
import { prieinamumas, atsakyti } from './bendra.mjs';

const EKRANAI = new URL('./ekranai/', import.meta.url).pathname;
await mkdir(EKRANAI, { recursive: true });
const serveris = await preview({ preview: { port: 4173 } });
const narsykle = await chromium.launch();
const kontekstas = await narsykle.newContext({
  viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  locale: 'lt-LT', acceptDownloads: true,
});
const page = await kontekstas.newPage();
const klaidos = [];
page.on('pageerror', (e) => klaidos.push(e.message));
page.on('console', (m) => m.type() === 'error' && klaidos.push(m.text()));

const baze = serveris.resolvedUrls.local[0];
let nr = 0;

async function patikrintiPloti(vieta) {
  const plotis = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(plotis <= 360, `${vieta}: puslapis platesnis už ekraną (${plotis}px)`);
}
async function ekranas(vardas, visas = false) {
  await prieinamumas(page, vardas);
  await patikrintiPloti(vardas);
  await page.screenshot({ path: `${EKRANAI}${String(++nr).padStart(2, '0')}-${vardas}.png`, fullPage: visas });
}
async function eiti(hash) {
  await page.goto(baze + hash);
  await page.locator('main').waitFor();
}
const tekstas = (t) => page.getByText(t).first().waitFor();
const pranesimas = () => page.locator('#pranesimas').textContent();
const mygtukas = (t) => page.getByRole('button', { name: t });

async function foto(pavadinimas) {
  const url = await page.evaluate((t) => {
    const c = document.createElement('canvas');
    c.width = 800; c.height = 600;
    const x = c.getContext('2d');
    x.fillStyle = '#8fa3bd'; x.fillRect(0, 0, 800, 600);
    x.fillStyle = '#14263d'; x.font = 'bold 64px sans-serif'; x.fillText('DEMO ' + t, 60, 320);
    return c.toDataURL('image/png');
  }, pavadinimas);
  return { name: `${pavadinimas}.png`, mimeType: 'image/png', buffer: Buffer.from(url.split(',')[1], 'base64') };
}

async function kaip(id) {
  await page.locator('[data-tiekejas]').selectOption(id);
  await page.waitForFunction((v) => document.querySelector('[data-tiekejas]')?.value === v, id);
}

async function eilute(forma, rusis, laukai) {
  await forma.getByRole('button', { name: rusis === 'dalis' ? '+ Dalis' : '+ Darbas' }).click();
  const fs = forma.locator('fieldset.eilute').last();
  await fs.locator('[name=pavadinimas]').fill(laukai.pavadinimas);
  if (laukai.tipas) await fs.locator('[name=daliesTipas]').selectOption(laukai.tipas);
  if (laukai.kiekis) await fs.locator('[name=kiekis]').fill(laukai.kiekis);
  await fs.locator('[name=kaina]').fill(laukai.kaina);
}

const poDienu = (n) => {
  const d = new Date(Date.now() + n * 864e5);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

try {
  // 1. Klientas aprašo gedimą
  await eiti('#/klientas');
  await tekstas('DEMO užklausa');
  await ekranas('pradzia');
  await page.getByRole('link', { name: 'Aprašyti gedimą' }).click();
  await mygtukas('Siųsti užklausą').click();
  await tekstas('Įrašykite vardą.');
  await page.locator('[name=aprasymas]').fill('Stabdant vibruoja vairas ir girdėti cypimas.');
  await page.locator('[name=specializacija]').selectOption('stabdziai');
  await page.locator('[name=foto]').setInputFiles(await foto('gedimas'));
  await page.locator('[name=nr]').fill('tst 001');
  await page.locator('[name=marke]').fill('Bandomasis');
  await page.locator('[name=modelis]').fill('Modelis <b>x</b>');
  await page.locator('[name=metai]').fill('2012');
  await page.locator('[name=miestas]').selectOption('Kaunas');
  await page.locator('[name=vardas]').fill('Testas');
  await ekranas('nauja-uzklausa', true);
  await mygtukas('Siųsti užklausą').click();
  await page.waitForURL(/klientas\/byla\//);
  await tekstas('Dar niekas nepateikė sąmatos');
  assert.equal(await page.locator('h1 b').count(), 0, 'vartotojo tekstas neturi virsti HTML');
  const id = page.url().split('/').pop();

  // 2. Servisas pateikia sąmatą
  await eiti('#/lenta');
  await kaip('demo-pagalba');
  await tekstas('atvirų užklausų nėra');
  await kaip('demo-servisas');
  await ekranas('darbu-lenta');
  await eiti(`#/lenta/byla/${id}`);
  assert.ok(!(await page.locator('main').innerText()).includes('TST001'), 'numeris neturi būti matomas lentoje');
  const sf = page.locator('#samata');
  await sf.locator('[name=diagnoze]').fill('Susidėvėję priekiniai diskai ir kaladėlės.');
  await eilute(sf, 'dalis', { pavadinimas: 'Priekinės kaladėlės', tipas: 'analogas', kaina: '40' });
  await eilute(sf, 'darbas', { pavadinimas: 'Kaladėlių keitimas', kiekis: '1,5', kaina: '30' });
  await sf.locator('[name=pabaiga]').fill(poDienu(3));
  await sf.locator('[name=gd]').fill('12');
  await sf.locator('[name=gw]').fill('6');
  await ekranas('samatos-forma', true);
  await sf.getByRole('button', { name: 'Pateikti sąmatą' }).click();
  await tekstas('Keisti sąmatą');

  // Klientas iš pradžios ekrano mato, kad laukiama jo patvirtinimo
  await eiti('#/');
  await page.getByRole('link', { name: /Laukia jūsų patvirtinimo: 1/ }).click();
  await page.locator('.zyma.laukia').first().waitFor();
  await ekranas('klientas-laukia', true);

  // 7. Antra nuomonė ir dalių pasiūlymas
  await eiti(`#/klientas/byla/${id}`);
  await page.getByText('Prašyti antros nuomonės').first().click();
  await mygtukas('Prašyti antros nuomonės').click();
  await tekstas('atsakymų dar nėra');
  await eiti(`#/lenta/byla/${id}`);
  await kaip('demo-mobilus');
  await tekstas('Kito tiekėjo diagnozė');
  assert.ok(!(await page.locator('#nuomone').locator('..').innerText()).includes('Pavyzdys'), 'pirmo serviso pavadinimas nerodomas');
  await page.locator('#nuomone textarea').fill('Siūlyčiau prieš keičiant išmatuoti diskų storį.');
  await mygtukas('Pateikti nuomonę').click();
  await tekstas('Jūsų pateikta nuomonė');
  await kaip('demo-dalys');
  await page.locator('#dalis [name=pavadinimas]').fill('Stabdžių diskas');
  await page.locator('#dalis [name=tipas]').selectOption('naudota');
  await page.locator('#dalis [name=kaina]').fill('15');
  await mygtukas('Siūlyti').click();
  await page.waitForFunction(() => document.querySelector('#dalis [name=pavadinimas]')?.value === '');
  // Antra sąmata – tada klientas mato palyginimą be jokio „geriausia“
  await kaip('demo-mobilus');
  const sf2 = page.locator('#samata');
  await sf2.locator('[name=diagnoze]').fill('Tik kaladėlės.');
  await eilute(sf2, 'darbas', { pavadinimas: 'Keitimas vietoje', kiekis: '2', kaina: '35' });
  await sf2.locator('[name=pabaiga]').fill(poDienu(5));
  await sf2.getByRole('button', { name: 'Pateikti sąmatą' }).click();
  await tekstas('Keisti sąmatą');

  // 3. Klientas patvirtina
  await eiti(`#/klientas/byla/${id}`);
  await tekstas('išmatuoti diskų storį');
  await ekranas('samatos-pas-klienta', true);
  const palyginimas = await page.locator('table.palyginti').innerText();
  for (const x of ['Suma', 'Dalių tipas', 'Darbo valandos', 'Žada baigti', 'Garantija dalims', '12 mėn.', 'nenurodyta', 'be dalių', '1,5']) {
    assert.ok(palyginimas.includes(x), `palyginime nėra „${x}“`);
  }
  assert.doesNotMatch(await page.locator('main').innerText(), /geriaus|pigiaus|rekomenduoj/i);
  const pirma = page.locator('section.samata', { hasText: 'Pavyzdys' });
  await pirma.getByRole('button', { name: 'Patvirtinti sąmatą' }).click();
  await tekstas('Pažymėkite, kad patvirtinate sumą.');
  await pirma.locator('[name=sutinku]').check();
  await pirma.getByLabel('Noriu atgauti senas dalis').check();
  await pirma.getByRole('button', { name: 'Patvirtinti sąmatą' }).click();
  await tekstas('Patvirtinti darbai');

  // 4. Papildomas darbas su nuotrauka
  await eiti('#/servisas');
  await kaip('demo-servisas');
  await eiti(`#/servisas/byla/${id}`);
  await page.getByText('Reikia papildomo darbo').click();
  const pf = page.locator('#pakeitimas');
  await eilute(pf, 'dalis', { pavadinimas: 'Priekiniai diskai', tipas: 'originali', kiekis: '2', kaina: '35,50' });
  await tekstas('Reikės kliento patvirtinimo ir nuotraukos');
  await pf.locator('[name=priezastis]').fill('Diskai plonesni už leistiną ribą.');
  await pf.getByRole('button', { name: 'Siųsti klientui' }).click();
  await tekstas('būtina nuotrauka');
  // Klaida – tik po mygtuku (nieko neuždengia) ir dingsta pradėjus taisyti
  assert.equal(await pranesimas(), '');
  assert.match(await pf.locator('.klaida').innerText(), /būtina nuotrauka/);
  await pf.locator('[name=priezastis]').fill('Diskai plonesni už ribą.');
  assert.equal(await pf.locator('.klaida').innerText(), '');
  await eiti(`#/klientas/byla/${id}`);
  await tekstas('Patvirtinti darbai');
  assert.equal(await pranesimas(), '', 'klaidos pranešimas turi dingti pakeitus vaizdą');
  await eiti(`#/servisas/byla/${id}`);
  // Neišsiųsta forma išliko: atskleista, su pridėta eilute ir priežastimi
  await pf.locator('[name=priezastis]').waitFor();
  assert.equal(await pf.locator('[name=priezastis]').inputValue(), 'Diskai plonesni už ribą.');
  assert.equal(await pf.locator('fieldset.eilute [name=pavadinimas]').last().inputValue(), 'Priekiniai diskai');
  await pf.locator('[name=priezastis]').fill('Diskai plonesni už leistiną ribą.');
  await pf.locator('[name=foto]').setInputFiles(await foto('diskas'));
  await pf.getByRole('button', { name: 'Siųsti klientui' }).click();
  await tekstas('Laukiama, kol klientas atsakys');

  await eiti(`#/klientas/byla/${id}`);
  await tekstas('Reikia jūsų patvirtinimo');
  await ekranas('pakeitimas-klientui');
  await mygtukas(/Patvirtinu 156,00/).click();
  await page.locator('#pakeitimas').waitFor({ state: 'detached' });
  await tekstas('+71,00');

  // 5. Įrodymai ir 6. užbaigimas
  await eiti(`#/servisas/byla/${id}`);
  const uf = page.locator('#uzbaigti');
  await tekstas('Klientas prašo grąžinti senas dalis.');
  assert.equal(await uf.locator('[name=gd]').inputValue(), '12', 'įrašyta tai, kas žadėta sąmatoje');
  await uf.locator('[name=gd]').fill('6');
  await uf.locator('[name=gw]').fill('3');
  await uf.getByRole('button', { name: 'Užbaigti darbą' }).click();
  await tekstas(/Trūksta: nuotraukos/);
  const ir = page.locator('#irodymai');
  await ir.locator('[name=pries]').setInputFiles(await foto('prieš'));
  await ir.locator('[name=po]').setInputFiles(await foto('po'));
  await ir.locator('[name=rida]').fill('182000');
  await ir.getByLabel('Grąžintos klientui').check();
  for (const [i, laukas] of (await ir.locator('input[name^="nr-"]').all()).entries()) await laukas.fill(`DEMO-${i + 1}`);
  await ir.getByRole('button', { name: 'Išsaugoti įrodymus' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.foto img').length >= 2);
  await uf.locator('[name=gd]').fill('6');
  await uf.locator('[name=gw]').fill('3');
  await uf.locator('[name=suma]').fill('160');
  await tekstas(/Viršija patvirtintą 4,00/);
  // Išėjus ir grįžus su neišsiųsta per didele suma perspėjimas lieka matomas
  await page.evaluate(() => { location.hash = '#/lenta'; });
  await page.locator('#uzbaigti').waitFor({ state: 'detached' });
  await page.goBack();
  await tekstas(/Viršija patvirtintą 4,00/);
  assert.equal(await uf.locator('[name=suma]').inputValue(), '160');
  await uf.locator('[name=suma]').fill('156');
  await uf.getByRole('button', { name: 'Užbaigti darbą' }).click();
  await tekstas('Galutinė suma neviršija patvirtintos.');
  await ekranas('servisas-uzbaigta', true);

  await eiti(`#/klientas/byla/${id}`);
  await tekstas('Garantijos kortelė');
  await tekstas('Trumpesnė, nei žadėta sąmatoje – dalims: žadėta 12 mėn., suteikta 6 mėn.');
  await tekstas('Prašėte senų dalių. Servisas nurodė: grąžintos klientui.');
  await page.locator('#komentaras textarea').fill('Darbas atliktas, kaina keitėsi vieną kartą.');
  await mygtukas('Paskelbti').click();
  await page.locator('#komentaras').waitFor({ state: 'detached' });
  await ekranas('klientas-uzbaigta', true);
  const [kal] = await Promise.all([page.waitForEvent('download'), page.locator('#kalendorius').click()]);
  assert.match(await readFile(await kal.path(), 'utf8'), /BEGIN:VEVENT/);

  await eiti(`#/servisas/byla/${id}`);
  await page.locator('#atsakymas textarea').fill('Ačiū, kad patvirtinote pakeitimą.');
  await mygtukas('Atsakyti').click();
  await page.locator('#atsakymas').waitFor({ state: 'detached' });
  await eiti('#/tiekejas/demo-servisas');
  await tekstas('1 iš 1');
  await ekranas('tiekejo-faktai', true);

  await eiti('#/servisas');
  const [csv] = await Promise.all([page.waitForEvent('download'), page.locator('#csv').click()]);
  assert.match(await readFile(await csv.path(), 'utf8'), /Priekiniai diskai/);
  // Žymos „patikrinta“ tiekėjas pats sau užsidėti negali
  assert.equal(await page.getByText('Rankinis patikrinimas').count(), 0, 'patikrinimo forma neturi būti serviso vaizde');
  assert.equal(await page.locator('#patikrinimas').count(), 0);
  assert.equal(await page.locator('.zyma.patikrinta').count(), 0);
  await ekranas('servisas', true);
  await page.getByText('Naujas tiekėjas').click();
  await page.locator('#naujas [name=pavadinimas]').fill('DEMO Naujas „Bandomasis“');
  await page.locator('#naujas input[value=stabdziai]').check();
  await mygtukas('Registruoti').click();
  await tekstas('Tiekėjas įregistruotas');
  await page.getByText('Naujas tiekėjas').click();
  await mygtukas('Registruoti').click();
  await page.locator('#naujas .klaida', { hasText: 'Įrašykite pavadinimą' }).waitFor();
  await kaip('demo-servisas');
  await page.locator('#naujas .klaida').waitFor({ state: 'detached' });
  assert.equal(await pranesimas(), '', 'klaidos pranešimas turi dingti pakeitus tiekėją');

  await eiti(`#/servisas/spausdinti/${id}`);
  await mygtukas('Spausdinti / išsaugoti PDF').waitFor();
  assert.ok(!(await page.locator('main').innerText()).includes('Testas“'), 'serviso suvestinėje nėra kitų tiekėjų');

  // 8. Suvestinė ginčui
  await eiti(`#/klientas/byla/${id}`);
  await page.getByRole('link', { name: 'Įrodymų suvestinė ginčui' }).click();
  await mygtukas('Spausdinti / išsaugoti PDF').waitFor();
  assert.ok(await page.locator('.suvestine img').evaluateAll((a) => a.length >= 4 && a.every((i) => i.naturalWidth > 0)));
  await ekranas('suvestine', true);
  await page.pdf({ path: `${EKRANAI}suvestine.pdf`, format: 'A4', margin: { top: '12mm', bottom: '12mm', left: '12mm', right: '12mm' } });

  // Duomenys išlieka perkrovus
  await page.reload();
  await mygtukas('Spausdinti / išsaugoti PDF').waitFor();

  // Garantinis kreipinys: klientas praneša, servisas atsako, klientas uždaro
  await eiti(`#/klientas/byla/${id}`);
  await page.getByText('Pranešti servisui apie gedimą').click();
  await tekstas('Serviso nurodyta garantija');
  const gf = page.locator('#garantinis');
  await gf.getByRole('button', { name: 'Pranešti servisui' }).click();
  await gf.locator('.klaida', { hasText: 'Aprašykite' }).waitFor();
  await gf.locator('[name=aprasymas]').fill('Po savaitės vėl cypia.');
  await gf.locator('input[type=file]').setInputFiles(await foto('po savaitės'));
  await gf.getByRole('button', { name: 'Pranešti servisui' }).click();
  await tekstas('Laukia serviso atsakymo');
  await eiti('#/servisas');
  await tekstas('Garantinis kreipinys');
  await eiti(`#/servisas/byla/${id}`);
  const af = page.locator('form[id^=kreipinys-]');
  await af.locator('select').selectOption('apziura');
  await af.locator('textarea').fill('Atvažiuokite pirmadienį 9 val.');
  await prieinamumas(page, 'garantinis: servisas');
  await af.getByRole('button', { name: 'Atsakyti į kreipinį' }).click();
  await tekstas('Kviečia apžiūrai');
  await eiti(`#/klientas/byla/${id}`);
  await tekstas('Atvažiuokite pirmadienį');
  await page.locator('#kreipinio-zinute textarea').fill('Atvažiuosiu.');
  await mygtukas('Siųsti servisui').click();
  await tekstas('Atvažiuosiu.');
  await prieinamumas(page, 'garantinis: klientas');
  await patikrintiPloti('garantinis');
  await ekranas('klientas-garantinis', true);
  await mygtukas('Problema išspręsta').click();
  await atsakyti(page, 'Uždaryti');
  await tekstas('Uždarytas');

  // Duomenų ištrynimas
  await eiti('#/klientas');
  await page.locator('#isvalyti').click();
  await atsakyti(page, 'Ištrinti viską');
  await page.getByText('Bandomasis').first().waitFor({ state: 'detached' });
  await tekstas('DEMO užklausa');

  assert.deepEqual(klaidos, []);
  console.log(`Gerai: visas srautas 1–8 praėjo 360×640 ekrane, ${nr} ekrano kopijos – e2e/ekranai/`);
} catch (e) {
  await page.screenshot({ path: `${EKRANAI}klaida.png`, fullPage: true });
  console.error('Naršyklės klaidos:', klaidos);
  throw e;
} finally {
  await narsykle.close();
  await serveris.close();
}
