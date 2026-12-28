// Serverio režimas naršyklėje: tikras API procesas su laikina baze, sąsaja per Vite tarpininką.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';
import { padejejai, paleisti, poDienu } from './bendra.mjs';

const APL = mkdtempSync(join(tmpdir(), 'mechanikas-'));
const env = { ...process.env, MECHANIKAS_DB: join(APL, 'db.sqlite'), PORT: '8798', HOST: '127.0.0.1' };
await build({ logLevel: 'warn', build: { ssr: 'server/main.ts', outDir: 'dist-server' } });
const cli = (...a) => execFileSync('node', ['dist-server/main.js', ...a], { env, encoding: 'utf8' });
cli('demo');
const tiekejoRaktas = cli('raktas', 'demo-servisas').split(': ')[1].trim();
const api = spawn('node', ['dist-server/main.js'], { env });
let zurnalas = '';
api.stdout.on('data', (d) => (zurnalas += d));
api.stderr.on('data', (d) => (zurnalas += d));
await new Promise((ok, ne) => {
  api.stdout.once('data', ok);
  api.once('exit', ne);
});

const t = await paleisti(4175, { preview: { proxy: { '/api': 'http://127.0.0.1:8798' } } });
const page = await t.naujasLangas();
const h = padejejai(page, t.baze);
const adresai = [];
page.on('request', (r) => adresai.push(r.url()));

/** Dvi atskiros „naršyklės“: klientas laukia tame pačiame puslapyje, servisas dirba savo. */
async function atsinaujinimas() {
  const kliento = await t.naujasLangas(await t.kitaNarsykle());
  const k = padejejai(kliento, t.baze);
  const griztaILanga = (p) => p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

  await k.eiti('#/serveris');
  await k.mygtukas('Jungtis prie vietinio serverio').click();
  await k.tekstas('Įjungtas');
  await k.eiti('#/klientas/naujas');
  await kliento.locator('[name=aprasymas]').fill('Laukiu sąmatos.');
  await kliento.locator('[name=specializacija]').selectOption('stabdziai');
  await kliento.locator('[name=nr]').fill('SRV003');
  await kliento.locator('[name=marke]').fill('Testas');
  await kliento.locator('[name=modelis]').fill('Trečias');
  await kliento.locator('[name=miestas]').selectOption('Kaunas');
  await kliento.locator('[name=vardas]').fill('Antras');
  await k.mygtukas('Siųsti užklausą').click();
  await k.tekstas('Dar niekas nepateikė sąmatos');
  const id = kliento.url().split('/').pop();

  const samata = async (kaina) => {
    await h.eiti(`#/lenta/byla/${id}`);
    const f = page.locator('#samata');
    if (await f.locator('fieldset.eilute').count() === 0) {
      await f.locator('[name=diagnoze]').fill('Diskai.');
      await h.eilute(f, 'darbas', { pavadinimas: 'Diskų keitimas', kiekis: '1', kaina });
      await f.locator('[name=pabaiga]').fill(poDienu(3));
    } else {
      await f.locator('fieldset.eilute [name=kaina]').fill(kaina);
    }
    await f.locator('button.pilnas').click();
    await h.tekstas('Sąmata išsiųsta');
    await page.locator('#samata .pastaba', { hasText: `${kaina},00` }).waitFor();
  };

  // Mygtukas „Atnaujinti“
  await samata('40');
  assert.equal(await kliento.locator('.samata').count(), 0, 'pats savaime (be grįžimo į langą) nesikeičia');
  await k.mygtukas('Atnaujinti').click();
  await kliento.locator('.samata', { hasText: '40,00' }).waitFor();

  // Grįžus į langą; pažymėta, bet neišsiųsta forma nedingsta, kol sąmata ta pati
  await kliento.locator('[data-tvirtinti] input[type=checkbox]').check();
  await griztaILanga(kliento);
  await k.mygtukas('Atnaujinti').click();
  await k.tekstas('Naujų pakeitimų nėra');
  assert.ok(await kliento.locator('[data-tvirtinti] input[type=checkbox]').isChecked());
  // Pasikeitus sąmatai, senas sutikimas neperkeliamas
  await samata('45');
  await griztaILanga(kliento);
  await kliento.locator('.samata', { hasText: '45,00' }).waitFor();
  assert.ok(!(await kliento.locator('[data-tvirtinti] input[type=checkbox]').isChecked()));

  // Tas pats apatinis skirtukas perskaito iš naujo
  await k.eiti('#/klientas');
  await k.tekstas('Laukiu sąmatos.');
  await samata('50');
  await kliento.locator('.apacia a', { hasText: 'Klientas' }).click();
  await kliento.locator('.korta', { hasText: 'Trečias' }).locator('.zyma', { hasText: 'Laukia jūsų patvirtinimo' }).waitFor();
  await kliento.locator('.korta', { hasText: 'Trečias' }).click();
  await kliento.locator('[data-tvirtinti] input[type=checkbox]').check();
  await k.mygtukas('Patvirtinti sąmatą').click();
  await k.tekstas('Patvirtinti darbai');
  await h.eiti(`#/servisas/byla/${id}`);

  // Serviso neišsiųsta forma (tekstas, pridėtos eilutės, failas) išlieka, kai ateina naujiena
  const pf = page.locator('#pakeitimas');
  await page.getByText('Reikia papildomo darbo').click();
  await h.eilute(pf, 'dalis', { pavadinimas: 'Diskas', tipas: 'originali', kaina: '40' });
  await pf.locator('[name=priezastis]').fill('Įskilęs diskas');
  await pf.locator('[name=foto]').setInputFiles(await h.foto('diskas'));
  await page.locator('#irodymai [name=rida]').fill('12345');
  await pf.locator('[name=priezastis]').focus();
  // Failo parinkiklis atidarytas: grįžimas į langą neturi pakeisti laukelio, prie kurio jis pririštas
  const rinkiklis = page.waitForEvent('filechooser');
  await page.locator('#irodymai [name=pries]').click();
  const pasirinkimas = await rinkiklis;
  // Kitas langas tuo metu keičia bylą
  const kitas = await t.naujasLangas();
  const kl = padejejai(kitas, t.baze);
  await kl.eiti(`#/servisas/byla/${id}`);
  await kitas.locator('#irodymai [name=po]').setInputFiles(await h.foto('po'));
  await kl.mygtukas('Išsaugoti įrodymus').click();
  await kl.tekstas('Įrodymai išsaugoti');
  await griztaILanga(page);
  await page.waitForTimeout(500);
  await pasirinkimas.setFiles(await h.foto('pries'));
  assert.equal(await page.locator('#irodymai [name=pries]').evaluate((i) => i.files.length), 1, 'parinkta nuotrauka nedingsta');

  await griztaILanga(page);
  await h.tekstas('Duomenys atnaujinti');
  await page.waitForFunction(() => document.querySelectorAll('.foto img').length >= 1);
  assert.equal(await pf.locator('[name=priezastis]').inputValue(), 'Įskilęs diskas');
  assert.equal(await pf.locator('fieldset.eilute').count(), 2);
  assert.equal(await pf.locator('fieldset.eilute [name=pavadinimas]').last().inputValue(), 'Diskas');
  assert.equal(await pf.locator('[name=foto]').evaluate((i) => i.files.length), 1);
  assert.equal(await page.locator('#irodymai [name=pries]').evaluate((i) => i.files.length), 1);
  assert.equal(await page.locator('#irodymai [name=rida]').inputValue(), '12345');
  assert.ok(await pf.isVisible(), 'suskleidžiama forma lieka atskleista');

  // Nutrūkus ryšiui atnaujinimas neištrina to, kas ekrane
  await page.route('**/api/**', (r) => r.abort());
  await h.mygtukas('Atnaujinti').click();
  await h.tekstas('Nepavyko pasiekti serverio');
  assert.equal(await pf.locator('[name=priezastis]').inputValue(), 'Įskilęs diskas');
  await page.unroute('**/api/**');
  await kitas.close();
  await kliento.context().close();
}

try {
  await h.eiti('#/serveris');
  await h.mygtukas('Jungtis prie vietinio serverio').click();
  await h.tekstas('Įjungtas');
  await h.tekstas('serverio režimas (vietinis API)');
  await page.locator('#rakto-laukas').fill(tiekejoRaktas);
  await h.mygtukas('Įsiminti raktą').click();
  await h.tekstas('Tiekėjo raktas įvestas.');

  await h.eiti('#/klientas/naujas');
  await page.locator('[name=aprasymas]').fill('Cypia stabdžiai (serveris).');
  await page.locator('[name=specializacija]').selectOption('stabdziai');
  await page.locator('[name=nr]').fill('SRV002');
  await page.locator('[name=marke]').fill('Testas');
  await page.locator('[name=modelis]').fill('Antras');
  await page.locator('[name=miestas]').selectOption('Kaunas');
  await page.locator('[name=vardas]').fill('Klientas');
  await page.locator('[name=foto]').setInputFiles(await h.foto('gedimas'));
  await h.mygtukas('Siųsti užklausą').click();
  await page.waitForURL(/klientas\/byla\//);
  const id = page.url().split('/').pop();
  await page.waitForFunction(() => document.querySelector('.foto img')?.naturalWidth > 0);

  await h.eiti(`#/lenta/byla/${id}`);
  await h.tekstas('Prisijungta:');
  const f = page.locator('#samata');
  await f.locator('[name=diagnoze]').fill('Kaladėlės.');
  await h.eilute(f, 'darbas', { pavadinimas: 'Keitimas', kiekis: '1', kaina: '30' });
  await f.locator('[name=pabaiga]').fill(poDienu(3));
  await f.getByRole('button', { name: 'Pateikti sąmatą' }).click();
  await h.tekstas('Keisti sąmatą');

  await h.eiti(`#/klientas/byla/${id}`);
  await page.locator('[data-tvirtinti] input[type=checkbox]').check();
  await h.mygtukas('Patvirtinti sąmatą').click();
  await h.tekstas('Patvirtinti darbai');

  await h.eiti(`#/servisas/byla/${id}`);
  await page.locator('#irodymai [name=pries]').setInputFiles(await h.foto('pries'));
  await page.locator('#irodymai [name=po]').setInputFiles(await h.foto('po'));
  await page.locator('#irodymai [name=rida]').fill('5000');
  await page.locator('#irodymai').getByLabel('Netaikoma').check();
  await h.mygtukas('Išsaugoti įrodymus').click();
  await h.tekstas('Įrodymai išsaugoti');
  await page.locator('#uzbaigti [name=gd]').fill('0');
  await page.locator('#uzbaigti [name=gw]').fill('6');
  await h.mygtukas('Užbaigti darbą').click();
  await h.tekstas('Jūsų atsakymas (viešas)');
  await h.patikrintiPloti('serviso byla');
  await h.eiti(`#/spausdinti/${id}`);
  await page.waitForFunction(() => [...document.querySelectorAll('.foto img')].length === 3
    && [...document.querySelectorAll('.foto img')].every((i) => i.naturalWidth > 0));
  await h.patikrintiPloti('suvestinė');

  await atsinaujinimas();

  // Raktai tik antraštėse: nei adresuose, nei serverio žurnale
  const klientoRaktas = await page.evaluate((b) => JSON.parse(localStorage.getItem('mechanikas.serveris.bylos'))[b], id);
  for (const r of [tiekejoRaktas, klientoRaktas]) {
    assert.ok(!adresai.join('\n').includes(r), 'raktas adrese');
    assert.ok(!zurnalas.includes(r), 'raktas serverio žurnale');
  }

  // Grįžus į naršyklės režimą serverio bylos nematyti
  await h.eiti('#/serveris');
  await h.mygtukas('Grįžti į naršyklės režimą').click();
  await h.tekstas('tik šioje naršyklėje');
  await h.eiti('#/klientas');
  assert.equal(await page.getByText('Cypia stabdžiai (serveris).').count(), 0);

  // Nutrauktos užklausos aukščiau sukelia tik naršyklės tinklo pranešimus
  assert.deepEqual(t.klaidos.filter((k) => !/ERR_FAILED|Failed to load resource|nepasiekiama/.test(k)), []);
  console.log('Gerai: serverio režimas praėjo 360×640 ekrane.');
} catch (e) {
  await page.screenshot({ path: new URL('./ekranai/klaida.png', import.meta.url).pathname, fullPage: true });
  console.error('Naršyklės klaidos:', t.klaidos, zurnalas);
  throw e;
} finally {
  await t.baigti();
  api.kill();
  rmSync(APL, { recursive: true, force: true });
}
