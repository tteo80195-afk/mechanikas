// Įdiegiama programa: naršyklė ją laiko tinkama diegti, o atidaryta kartą ji veikia be ryšio.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { paleisti, padejejai, prieinamumas } from './bendra.mjs';

const EKRANAI = new URL('./ekranai/', import.meta.url).pathname;
await mkdir(EKRANAI, { recursive: true });
const t = await paleisti(4178);
try {
  const page = await t.naujasLangas();
  const { eiti, tekstas, mygtukas, patikrintiPloti } = padejejai(page, t.baze);
  await eiti('#/');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));

  const cdp = await t.kontekstas.newCDPSession(page);
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
  // „in-incognito“ – tik todėl, kad bandymų kontekstas neišsaugomas.
  assert.deepEqual(installabilityErrors.map((e) => e.errorId).filter((e) => e !== 'in-incognito'), []);

  await t.kontekstas.setOffline(true);
  await page.reload();
  await tekstas('Remonto byla: kas sutarta');
  await prieinamumas(page, 'pradžia be ryšio');
  await patikrintiPloti('pradžia be ryšio');
  await page.screenshot({ path: `${EKRANAI}programa-be-rysio.png` });

  // Be ryšio galima sukurti bylą ir ją rasti perkrovus
  await eiti('#/klientas/naujas');
  await page.locator('[name=aprasymas]').fill('Be ryšio: neužsiveda.');
  await page.locator('[name=marke]').fill('Testas');
  await page.locator('[name=modelis]').fill('Neprisijungęs');
  await page.locator('[name=nr]').fill('OFF001');
  await page.locator('[name=vardas]').fill('Bandytojas');
  await page.locator('[name=miestas]').selectOption('Kaunas');
  await mygtukas('Siųsti užklausą').click();
  await tekstas('Dar niekas nepateikė sąmatos');
  await page.reload();
  await tekstas('Be ryšio: neužsiveda.');

  // Podėlyje – tik pačios programos failai
  const podelis = await page.evaluate(async () => (await Promise.all((await caches.keys())
    .map(async (k) => (await (await caches.open(k)).keys()).map((r) => new URL(r.url).pathname)))).flat());
  assert.ok(podelis.length >= 6 && podelis.every((p) => /^\/($|assets\/|ikona|manifest)/.test(p)), podelis.join(', '));

  assert.deepEqual(t.klaidos, []);
  console.log('Gerai: programa įdiegiama ir veikia be ryšio.');
} finally {
  await t.baigti();
}
