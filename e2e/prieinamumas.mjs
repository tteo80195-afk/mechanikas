// Patogumas ir prieinamumas 360×640: visi vaizdai, klaviatūra, dvigubas paspaudimas, du skirtukai, pilna saugykla.
import assert from 'node:assert/strict';
import { irasuSkaicius, padejejai, paleisti, poDienu, prieinamumas } from './bendra.mjs';

const t = await paleisti(4176);
const page = await t.naujasLangas();
const h = padejejai(page, t.baze);

/** axe taisyklės ir pirštu pataikomi taikiniai (ne mažesni kaip 44 px aukščio; nuorodos tekste – išimtis). */
async function patikra(vieta) {
  await page.waitForLoadState('networkidle');
  await prieinamumas(page, vieta);
  const mazi = await page.evaluate(() => [...document.querySelectorAll(
    'button, input:not([type=checkbox], [type=radio]), select, textarea, summary, label.varnele, .apacia a, .atgal, .logo, a.mygtukas')]
    .filter((e) => e.getClientRects().length && e.getBoundingClientRect().height < (e.matches('.logo, .atnaujinti') ? 40 : 44))
    .map((e) => `${e.tagName} ${(e.textContent || e.getAttribute('name') || '').trim().slice(0, 30)}`));
  assert.deepEqual(mazi, [], `${vieta}: per maži liečiami taikiniai`);
  await h.patikrintiPloti(vieta);
}

const aktyvus = () => page.evaluate(() => {
  const e = document.activeElement;
  return { tag: e.tagName, vardas: e.getAttribute('name') ?? '', tekstas: e.textContent.trim().slice(0, 40), kontūras: getComputedStyle(e).outlineStyle };
});
/** Spaudžia Tab, kol pasiekiamas laukas; kartu patikrina, kad fokusas matomas. */
async function tabIki(salyga, ka) {
  for (let n = 0; n < 40; n++) {
    await page.keyboard.press('Tab');
    const a = await aktyvus();
    if (salyga(a)) {
      assert.notEqual(a.kontūras, 'none', `${ka}: fokusas nematomas`);
      return;
    }
  }
  assert.fail(`Klaviatūra nepasiekiama: ${ka}`);
}

const irasas = (id) => page.evaluate((b) => new Promise((ok) => {
  const r = indexedDB.open('mechanikas');
  r.onsuccess = () => {
    const q = r.result.transaction('bylos').objectStore('bylos').get(b);
    q.onsuccess = () => { r.result.close(); ok(q.result); };
  };
}), id);
const zurnaloIlgis = async (id) => (await irasas(id)).zurnalas.length;

try {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // kontrastas matuojamas ne animacijos viduryje
  await h.eiti('#/');
  await patikra('pradžia');

  // Visa užklausa vien klaviatūra
  await tabIki((a) => a.tag === 'A' && a.tekstas === 'Aprašyti gedimą', 'nuoroda „Aprašyti gedimą“');
  await page.keyboard.press('Enter');
  await page.locator('[name=aprasymas]').waitFor();
  assert.equal((await aktyvus()).tag, 'H1', 'perėjus į kitą vaizdą fokusas – antraštėje (ekrano skaitytuvui)');
  await patikra('nauja užklausa');
  const rasyti = async (vardas, tekstas) => {
    await tabIki((a) => a.vardas === vardas, vardas);
    await page.keyboard.type(tekstas);
  };
  await rasyti('aprasymas', 'Cypia klaviatūra.');
  await rasyti('specializacija', 'Stab');
  assert.equal(await page.locator('[name=specializacija]').inputValue(), 'stabdziai');
  await rasyti('nr', 'KLV001');
  await rasyti('marke', 'Testas');
  await rasyti('modelis', 'Klaviatūrinis');
  await rasyti('miestas', 'Kaunas');
  await rasyti('vardas', 'Testas');
  await tabIki((a) => a.tag === 'BUTTON' && a.tekstas === 'Siųsti užklausą', 'mygtukas „Siųsti užklausą“');
  await page.keyboard.press('Enter');
  await page.waitForURL(/klientas\/byla\//);
  await h.tekstas('Dar niekas nepateikė sąmatos');
  const id = page.url().split('/').pop();
  await patikra('byla be sąmatos');

  // Klaidos pranešimas perskaitomas ir susietas su forma
  await h.eiti('#/klientas/naujas');
  await h.mygtukas('Siųsti užklausą').click();
  await page.locator('#nauja .klaida[role=alert]', { hasText: 'Įrašykite vardą' }).waitFor();
  await patikra('forma su klaida');

  // Dvigubas paspaudimas siunčia vieną kartą
  await h.eiti(`#/lenta/byla/${id}`);
  const f = page.locator('#samata');
  await f.locator('[name=diagnoze]').fill('Kaladėlės.');
  await h.eilute(f, 'dalis', { pavadinimas: 'Kaladėlės', tipas: 'analogas', kaina: '20' });
  await h.eilute(f, 'darbas', { pavadinimas: 'Keitimas', kiekis: '1', kaina: '30' });
  await f.locator('[name=pabaiga]').fill(poDienu(3));
  await patikra('lentos byla');
  await f.getByRole('button', { name: 'Pateikti sąmatą' }).dblclick();
  await h.tekstas('Keisti sąmatą');
  await page.waitForTimeout(300);
  assert.equal((await irasas(id)).samatos.length, 1, 'dvigubas paspaudimas sukūrė kelias sąmatas');
  // Du greiti bakstelėjimai į tą pačią vietą (telefone „detail“ gali likti 1)
  await page.waitForTimeout(600); // žmogus greičiau formos nepataisytų
  await f.locator('[name=diagnoze]').fill('Kitas variantas.');
  const antrasMygtukas = f.getByRole('button', { name: 'Atnaujinti sąmatą' });
  await antrasMygtukas.scrollIntoViewIfNeeded();
  const vieta = await antrasMygtukas.boundingBox();
  const [x, y] = [vieta.x + vieta.width / 2, vieta.y + vieta.height / 2];
  const irasaiPries = await zurnaloIlgis(id);
  await page.mouse.click(x, y);
  await page.waitForTimeout(120);
  await page.mouse.click(x, y);
  await page.waitForTimeout(400);
  assert.equal(await zurnaloIlgis(id), irasaiPries + 1, 'du bakstelėjimai išsiuntė du kartus');
  await h.eiti('#/lenta');
  await patikra('darbų lenta');

  // Du skirtukai: kitame pakeistas tiekėjas neperkelia įvesto teksto į kito tiekėjo formą
  await h.eiti(`#/lenta/byla/${id}`);
  await page.locator('#samata [name=diagnoze]').fill('Tik pirmo serviso juodraštis');
  const antras = await t.naujasLangas();
  const a = padejejai(antras, t.baze);
  await a.eiti('#/lenta');
  await a.kaip('demo-mobilus');
  await page.getByRole('button', { name: 'Atnaujinti', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('[data-tiekejas]')?.value === 'demo-mobilus');
  assert.equal(await page.locator('#samata [name=diagnoze]').inputValue(), '');
  await a.kaip('demo-servisas');
  await antras.close();
  await page.getByRole('button', { name: 'Atnaujinti', exact: true }).click();
  await h.tekstas('Keisti sąmatą');

  await h.eiti(`#/klientas/byla/${id}`);
  await page.getByText('Prašyti antros nuomonės').first().click();
  await patikra('byla su sąmata');
  await page.locator('[data-tvirtinti] input[type=checkbox]').check();
  await h.mygtukas('Patvirtinti sąmatą').click();
  await h.tekstas('Patvirtinti darbai');
  await h.eiti(`#/servisas/byla/${id}`);
  await page.getByText('Reikia papildomo darbo').click();
  await patikra('serviso byla');
  await h.eiti('#/servisas');
  await page.getByText('Naujas tiekėjas').click();
  await patikra('servisas');
  await h.eiti('#/tiekejas/demo-servisas');
  await patikra('profilis');
  await h.eiti('#/klientas');
  await patikra('kliento sąrašas');
  await h.eiti('#/serveris');
  await patikra('serverio nustatymai');
  await h.eiti(`#/spausdinti/${id}`);
  await h.mygtukas('Spausdinti / išsaugoti PDF').waitFor();
  await patikra('suvestinė');

  // Nuotraukos turi prasmingus aprašus
  await h.eiti('#/klientas/naujas');
  await page.locator('[name=aprasymas]').fill('Su nuotrauka.');
  await page.locator('[name=nr]').fill('FOT001');
  await page.locator('[name=marke]').fill('Testas');
  await page.locator('[name=modelis]').fill('Foto');
  await page.locator('[name=miestas]').selectOption('Kaunas');
  await page.locator('[name=vardas]').fill('Testas');
  await page.locator('[name=foto]').setInputFiles(await h.foto('a'));

  // Pilna saugykla: aiškus pranešimas, įvesti duomenys ir nuotrauka lieka.
  // Chromium kvotos apribojimo čia netaiko, todėl imituojama: transakcija nutraukiama su ta pačia klaida.
  await page.evaluate(() => {
    const tikras = IDBObjectStore.prototype.put;
    window.atlaisvinti = () => { IDBObjectStore.prototype.put = tikras; };
    IDBObjectStore.prototype.put = function (...a) {
      const uzklausa = tikras.apply(this, a);
      const tx = this.transaction;
      Object.defineProperty(tx, 'error', { get: () => new DOMException('', 'QuotaExceededError') });
      tx.abort();
      return uzklausa;
    };
  });
  const pries = await irasuSkaicius(page, 'bylos');
  await h.mygtukas('Siųsti užklausą').click();
  await page.locator('#nauja .klaida', { hasText: 'saugykla pilna' }).waitFor();
  assert.equal(await page.locator('[name=aprasymas]').inputValue(), 'Su nuotrauka.');
  assert.equal(await page.locator('[name=foto]').evaluate((i) => i.files.length), 1);
  assert.equal(await irasuSkaicius(page, 'bylos'), pries);
  await page.evaluate(() => window.atlaisvinti());
  await h.mygtukas('Siųsti užklausą').click();
  await page.waitForURL(/klientas\/byla\//);
  await page.locator('img[alt="Gedimo nuotrauka 1 iš 1"]').waitFor();

  assert.deepEqual(t.klaidos, []);
  console.log('Gerai: prieinamumas ir patogumas 360×640 ekrane.');
} catch (e) {
  await page.screenshot({ path: new URL('./ekranai/klaida.png', import.meta.url).pathname, fullPage: true });
  console.error('Naršyklės klaidos:', t.klaidos);
  throw e;
} finally {
  await t.baigti();
}
