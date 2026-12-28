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

  assert.deepEqual(t.klaidos, []);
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
