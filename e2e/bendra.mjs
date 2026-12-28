// Bendra naršyklės testų dalis: build peržiūros serveris, telefono ekranas 360×640.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import { preview } from 'vite';

export async function paleisti(port, nustatymai = {}) {
  const serveris = await preview({ preview: { port, strictPort: true, ...nustatymai.preview } });
  const narsykle = await chromium.launch();
  const telefonas = {
    viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    locale: 'lt-LT', acceptDownloads: true,
  };
  const kontekstas = await narsykle.newContext(telefonas);
  const baze = serveris.resolvedUrls.local[0];
  const klaidos = [];
  /** kur – kitas kontekstas, t. y. tarsi kita naršyklė. */
  const naujasLangas = async (kur = kontekstas) => {
    const page = await kur.newPage();
    page.on('pageerror', (e) => klaidos.push(e.message));
    page.on('console', (m) => m.type() === 'error' && klaidos.push(m.text()));
    return page;
  };
  return {
    baze, klaidos, kontekstas, naujasLangas,
    kitaNarsykle: (kiti = {}) => narsykle.newContext({ ...telefonas, ...kiti }),
    async baigti() {
      await narsykle.close();
      await serveris.close();
    },
  };
}

const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');

/** WCAG A ir AA patikra (kontrastas, etiketės, pavadinimai). Vykdoma per evaluate, todėl CSP neliečiama. */
export async function prieinamumas(page, vieta) {
  // Du tokie patys id: įvykis prisikabintų ne prie to mygtuko (taip buvo su „Atsisiųsti kopiją“).
  const kartojasi = await page.evaluate(() => [...document.querySelectorAll('[id]')].map((e) => e.id).filter((id, n, a) => a.indexOf(id) !== n));
  assert.deepEqual(kartojasi, [], `${vieta}: pasikartojantys id`);
  await page.evaluate(`if (!window.axe) { ${AXE} }`);
  const radiniai = await page.evaluate(async () => (await window.axe.run(document, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] },
  })).violations.map((v) => `${v.id}: ${v.help} → ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(', ')}`));
  assert.deepEqual(radiniai, [], `${vieta}: prieinamumo pažeidimai`);
}

export function padejejai(page, baze) {
  const tekstas = (t) => page.getByText(t).first().waitFor();
  const mygtukas = (t) => page.getByRole('button', { name: t });
  return {
    tekstas,
    mygtukas,
    pranesimas: () => page.locator('#pranesimas').textContent(),
    async eiti(hash) {
      await page.goto(baze + hash);
      await page.locator('main h1, header h1').first().waitFor();
    },
    async kaip(id) {
      await page.locator('[data-tiekejas]').selectOption(id);
      await page.waitForFunction((v) => document.querySelector('[data-tiekejas]')?.value === v, id);
    },
    async eilute(forma, rusis, laukai) {
      await forma.getByRole('button', { name: rusis === 'dalis' ? '+ Dalis' : '+ Darbas' }).click();
      const fs = forma.locator('fieldset.eilute').last();
      await fs.locator('[name=pavadinimas]').fill(laukai.pavadinimas);
      if (laukai.tipas) await fs.locator('[name=daliesTipas]').selectOption(laukai.tipas);
      if (laukai.kiekis) await fs.locator('[name=kiekis]').fill(laukai.kiekis);
      await fs.locator('[name=kaina]').fill(laukai.kaina);
    },
    async patikrintiPloti(vieta) {
      const plotis = await page.evaluate(() => document.documentElement.scrollWidth);
      assert.ok(plotis <= 360, `${vieta}: puslapis platesnis už ekraną (${plotis}px)`);
    },
    async foto(pavadinimas, permatoma = false) {
      const url = await page.evaluate(([t, p]) => {
        const c = document.createElement('canvas');
        c.width = 320; c.height = 240;
        const x = c.getContext('2d');
        if (!p) { x.fillStyle = '#8fa3bd'; x.fillRect(0, 0, 320, 240); }
        x.fillStyle = '#14263d'; x.font = 'bold 32px sans-serif'; x.fillText('DEMO ' + t, 20, 130);
        return c.toDataURL('image/png');
      }, [pavadinimas, permatoma]);
      return { name: `${pavadinimas}.png`, mimeType: 'image/png', buffer: Buffer.from(url.split(',')[1], 'base64') };
    },
  };
}

/** Atsako į programos patvirtinimo langą. */
export async function atsakyti(page, mygtukas) {
  const d = page.locator('dialog.patvirtinimas');
  await d.waitFor();
  await page.waitForTimeout(550); // žmogus pirma perskaito; greitesnis paspaudimas laikomas dvigubu bakstelėjimu
  await d.getByRole('button', { name: mygtukas, exact: true }).click();
  await d.waitFor({ state: 'detached' });
  await page.waitForTimeout(450); // tiek pat laiko ignoruojamas antras bakstelėjimas į tą pačią vietą
}

export const poDienu = (n) => {
  const d = new Date(Date.now() + n * 864e5);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Vilnius' }).format(d);
};

export const irasuSkaicius = (page, lentele) => page.evaluate((l) => new Promise((ok) => {
  const r = indexedDB.open('mechanikas');
  r.onsuccess = () => {
    const q = r.result.transaction(l).objectStore(l).count();
    q.onsuccess = () => { r.result.close(); ok(q.result); };
  };
}), lentele);
