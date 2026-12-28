// Vairuotojas neturi prarasti to, ką surašė: išėjus iš vaizdo, su daug didelių nuotraukų, pilnoje saugykloje, dviejuose skirtukuose.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { atsakyti, irasuSkaicius, padejejai, paleisti, prieinamumas } from './bendra.mjs';

const t = await paleisti(4181);
await mkdir(new URL('./ekranai/', import.meta.url).pathname, { recursive: true });
const aplankas = await mkdtemp(join(tmpdir(), 'mechanikas-foto-'));
const visi = (page, lentele) => page.evaluate((l) => new Promise((ok) => {
  indexedDB.open('mechanikas').onsuccess = (e) => {
    const r = e.target.result.transaction(l).objectStore(l).getAll();
    r.onsuccess = () => { ok(r.result); e.target.result.close(); };
  };
}), lentele);
const irasai = async (page, tipas) => (await visi(page, 'manoBylos')).flatMap((b) => b.irasai).filter((x) => x.tipas === tipas);

async function langas(kontekstas = undefined) {
  const page = await t.naujasLangas(kontekstas ?? await t.kitaNarsykle());
  return { page, ...padejejai(page, t.baze) };
}
/** Perėjimas programos viduje (be puslapio perkrovimo), kaip paspaudus nuorodą. */
async function pereiti(page, hash, laukas) {
  await page.evaluate((h) => { location.hash = h; }, hash);
  await page.locator(laukas).first().waitFor({ state: 'attached' });
}
async function naujaByla(l, automobilis = 'VW TEST001') {
  await l.eiti('#/mano/nauja');
  const nf = l.page.locator('#mano-nauja');
  await nf.locator('[name=servisas]').fill('Garažas');
  await nf.locator('[name=tel]').fill('+370 600 00000');
  await nf.locator('[name=automobilis]').fill(automobilis);
  await nf.locator('[name=darbas]').fill('Stabdžiai.');
  await l.mygtukas('Išsaugoti').click();
  await l.page.locator('#mano-perdavimas').waitFor();
  return l.page.url().split('/').pop();
}
const atskleisti = async (page, pavadinimas) => {
  const d = page.locator('details', { has: page.getByText(pavadinimas, { exact: true }) }).first();
  if (!(await d.evaluate((x) => x.open))) await d.locator('summary').click();
};
const failuSk = (vieta) => vieta.evaluate((i) => i.files.length);
const ispetaPrisUzdarant = (page) => page.evaluate(() => {
  const e = new Event('beforeunload', { cancelable: true });
  dispatchEvent(e);
  return e.defaultPrevented;
});

try {
  /* ---------- (13) Neišsaugota forma išlieka ---------- */
  {
    const l = await langas();
    const { page, foto, tekstas, mygtukas } = l;
    await l.eiti('#/mano/nauja');
    assert.equal(await ispetaPrisUzdarant(page), false, 'tuščios formos saugoti nereikia');
    const nf = page.locator('#mano-nauja');
    await nf.locator('[name=servisas]').fill('Pusiau įrašytas garažas');
    await nf.locator('[name=darbas]').fill('Pirma eilutė\nantra eilutė');
    await nf.locator('[name=senos]').check();
    await nf.locator('[name=samatos-foto]').setInputFiles(await foto('pirma'));
    await pereiti(page, '#/lenta', 'header h1');
    await pereiti(page, '#/klientas', 'a[href="#/klientas/naujas"]');
    assert.equal(await ispetaPrisUzdarant(page), true, 'atidėta įvestis – perspėjama prieš uždarant');
    await page.goBack();
    await page.goBack();
    await nf.waitFor();
    assert.equal(await nf.locator('[name=servisas]').inputValue(), 'Pusiau įrašytas garažas');
    assert.equal(await nf.locator('[name=darbas]').inputValue(), 'Pirma eilutė\nantra eilutė');
    assert.ok(await nf.locator('[name=senos]').isChecked());
    assert.equal(await failuSk(nf.locator('[name=samatos-foto]')), 1);

    // Antras pasirinkimas telefone neturi išmesti pirmos nuotraukos
    await nf.locator('[name=samatos-foto]').setInputFiles(await foto('antra'));
    assert.equal(await failuSk(nf.locator('[name=samatos-foto]')), 2);
    await tekstas('Pasirinkta nuotraukų: 2.');
    await prieinamumas(page, 'forma su nuotraukomis');
    await page.locator('.foto-pasirinkta:visible').scrollIntoViewIfNeeded();
    await page.screenshot({ path: new URL('./ekranai/patvarumas-nuotraukos.png', import.meta.url).pathname });
    await nf.locator('[name=automobilis]').fill('VW TEST001');
    await mygtukas('Išsaugoti').click();
    await page.locator('#mano-perdavimas').waitFor();
    assert.equal((await visi(page, 'nuotraukos')).length, 2);
    // Išsaugota – juodraščio nebėra
    await pereiti(page, '#/mano/nauja', '#mano-nauja');
    assert.equal(await nf.locator('[name=servisas]').inputValue(), '');
    assert.equal(await ispetaPrisUzdarant(page), false);
    await page.goBack();

    // Bylos forma: į suvestinę ginčui ir atgal
    await atskleisti(page, 'Gavau sąskaitą');
    const sf = page.locator('#mano-saskaita');
    await sf.locator('[name=suma]').fill('155,50');
    await sf.locator('[name=pastaba]').fill('Dar neišsaugota pastaba');
    await sf.locator('[name=foto]').setInputFiles(await foto('sąskaita'));
    await page.getByRole('link', { name: 'Suvestinė ginčui' }).click();
    await tekstas('Vairuotojo įrašai apie remontą');
    await page.getByRole('link', { name: 'Atgal' }).click();
    await sf.waitFor();
    assert.ok(await sf.isVisible(), 'skyrius lieka atskleistas');
    assert.equal(await sf.locator('[name=suma]').inputValue(), '155,50');
    assert.equal(await sf.locator('[name=pastaba]').inputValue(), 'Dar neišsaugota pastaba');
    assert.equal(await failuSk(sf.locator('[name=foto]')), 1);
    await sf.getByRole('button', { name: 'Pašalinti pasirinktas' }).click();
    assert.equal(await failuSk(sf.locator('[name=foto]')), 0);
    await sf.getByRole('button', { name: 'Įrašyti sąskaitą' }).click();
    await sf.waitFor({ state: 'detached' });
    assert.equal((await irasai(page, 'saskaita'))[0].sumaCt, 15550);

    // Užklausa programoje
    await pereiti(page, '#/klientas/naujas', '#nauja');
    await page.locator('#nauja textarea').first().fill('Neišsiųstas gedimo aprašymas');
    await pereiti(page, '#/', 'header h1');
    await pereiti(page, '#/klientas/naujas', '#nauja');
    assert.equal(await page.locator('#nauja textarea').first().inputValue(), 'Neišsiųstas gedimo aprašymas');

    // Perjungus DEMO tiekėją vairuotojo juodraštis lieka, o kito tiekėjo formoje svetimo teksto nėra
    await pereiti(page, '#/mano/nauja', '#mano-nauja');
    await nf.locator('[name=darbas]').fill('Lieka ir perjungus tiekėją');
    await pereiti(page, '#/servisas', '[data-tiekejas]');
    await page.locator('[data-tiekejas]').selectOption({ index: 1 });
    await page.waitForFunction(() => document.querySelector('[data-tiekejas]').selectedIndex === 1);
    await pereiti(page, '#/mano/nauja', '#mano-nauja');
    assert.equal(await nf.locator('[name=darbas]').inputValue(), 'Lieka ir perjungus tiekėją');
    await page.close();
  }

  /* ---------- (14) Daug didelių nuotraukų ---------- */
  const didelis = await langas();
  const failai = [];
  {
    const { page } = didelis;
    await page.goto(`${t.baze}manifest.webmanifest`);
    for (let n = 0; n < 8; n++) {
      const url = await page.evaluate((nr) => {
        const c = document.createElement('canvas');
        c.width = 4000; c.height = 3000;
        const x = c.getContext('2d');
        // Triukšmas, kad failas būtų kelių MB, kaip tikros nuotraukos
        const p = x.createImageData(4000, 3000);
        for (let i = 0, s = nr + 1; i < p.data.length; i += 4) {
          s = (s * 48271) % 2147483647;
          const v = (i / 16000 % 200) + (s % 56);
          p.data[i] = v; p.data[i + 1] = v + nr * 8; p.data[i + 2] = 255 - v; p.data[i + 3] = 255;
        }
        x.putImageData(p, 0, 0);
        return c.toDataURL('image/jpeg', 0.92);
      }, n);
      const kelias = join(aplankas, `didele-${n}.jpg`);
      await writeFile(kelias, Buffer.from(url.split(',')[1], 'base64'));
      failai.push(kelias);
    }
  }
  const dydisMB = (await Promise.all(failai.map((f) => readFile(f)))).reduce((s, b) => s + b.length, 0) / 1e6;

  {
    const { page, mygtukas, tekstas } = didelis;
    await naujaByla(didelis);
    await atskleisti(page, 'Gavau sąskaitą');
    const sf = page.locator('#mano-saskaita');
    await sf.locator('[name=suma]').fill('200');
    // Devynios – per daug: niekas neįrašoma, įvestis lieka
    const devinta = join(aplankas, 'devinta.jpg');
    await writeFile(devinta, await readFile(failai[0]));
    await sf.locator('[name=foto]').setInputFiles([...failai, devinta]);
    await sf.getByRole('button', { name: 'Įrašyti sąskaitą' }).click();
    await sf.locator('.klaida', { hasText: 'iki 8 nuotraukų' }).waitFor();
    assert.equal((await visi(page, 'nuotraukos')).length, 0);
    await sf.getByRole('button', { name: 'Pašalinti pasirinktas' }).click();
    await sf.locator('[name=foto]').setInputFiles(failai);
    const pradzia = Date.now();
    await sf.getByRole('button', { name: 'Įrašyti sąskaitą' }).click();
    await page.locator('.uzdanga').waitFor();
    await sf.waitFor({ state: 'detached', timeout: 60_000 });
    const sekundes = (Date.now() - pradzia) / 1000;
    await page.locator('.uzdanga').waitFor({ state: 'detached' });
    assert.equal((await irasai(page, 'saskaita'))[0].nuotraukos.length, 8);
    await page.reload();
    await tekstas('Prašoma sumokėti');
    await page.waitForFunction(() => document.querySelectorAll('article img[src^="data:"]').length === 8);

    // Kopija su didelėmis nuotraukomis atkuriama kitoje naršyklėje
    await pereiti(page, '#/klientas', 'a[href="#/klientas/naujas"]');
    await page.locator('summary', { hasText: 'Atsarginė kopija' }).click();
    const [atsisiuntimas] = await Promise.all([page.waitForEvent('download'), mygtukas('Atsisiųsti kopiją').click()]);
    const kopija = join(aplankas, 'kopija.json');
    await atsisiuntimas.saveAs(kopija);
    const kitas = await langas();
    await kitas.eiti('#/klientas');
    await kitas.page.locator('summary', { hasText: 'Atsarginė kopija' }).click();
    await kitas.page.locator('#atkurti [name=failas]').setInputFiles(kopija);
    await kitas.page.locator('#atkurti [name=supratau]').check();
    await kitas.page.getByRole('button', { name: 'Atkurti', exact: true }).click();
    await kitas.tekstas('Duomenys atkurti.');
    assert.equal(await irasuSkaicius(kitas.page, 'nuotraukos'), 8);
    console.log(`  8 nuotraukos (${dydisMB.toFixed(0)} MB) įrašytos per ${sekundes.toFixed(1)} s`);
    await kitas.page.close();
    await page.close();
  }

  /* ---------- (14) Pilna saugykla ---------- */
  {
    const l = await langas();
    const { page } = l;
    await naujaByla(l);
    // Tikros kvotos headless naršyklėje apriboti nepavyksta, todėl imituojama: viršijus biudžetą transakcija
    // nutraukiama (viskas joje atšaukiama) su ta pačia QuotaExceededError klaida.
    await page.evaluate(() => {
      const tikras = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (v, ...kiti) {
        const r = tikras.call(this, v, ...kiti);
        if (window.likoBaitu !== undefined && this.name === 'nuotraukos') {
          window.likoBaitu -= v.dataUrl.length;
          if (window.likoBaitu < 0) {
            const tx = this.transaction;
            Object.defineProperty(tx, 'error', { configurable: true, get: () => new DOMException('pilna', 'QuotaExceededError') });
            // Kaip tikroje naršyklėje – ne iš karto per put, o įrašant transakciją.
            queueMicrotask(() => { try { tx.abort(); } catch { /* jau nutraukta */ } });
          }
        }
        return r;
      };
    });
    const likoVietos = (baitu) => page.evaluate((n) => { window.likoBaitu = n ?? undefined; }, baitu ?? null);
    await atskleisti(page, 'Gavau sąskaitą');
    const sf = page.locator('#mano-saskaita');
    await sf.locator('[name=suma]').fill('200');
    await sf.locator('[name=pastaba]').fill('Neturi dingti');
    await sf.locator('[name=foto]').setInputFiles(failai);
    await likoVietos(150_000); // tilptų tik dalis iš aštuonių
    const pries = JSON.stringify(await visi(page, 'manoBylos'));
    await sf.getByRole('button', { name: 'Įrašyti sąskaitą' }).click();
    await sf.locator('.klaida', { hasText: 'saugykla pilna' }).waitFor({ timeout: 60_000 });
    assert.equal((await visi(page, 'nuotraukos')).length, 0, 'nepavykus neturi likti nė vienos nuotraukos');
    assert.equal(JSON.stringify(await visi(page, 'manoBylos')), pries);
    assert.equal(await sf.locator('[name=suma]').inputValue(), '200');
    assert.equal(await sf.locator('[name=pastaba]').inputValue(), 'Neturi dingti');
    assert.equal(await failuSk(sf.locator('[name=foto]')), 8);

    // Ir užklausoje programoje: jau įrašytos nuotraukos pašalinamos
    await likoVietos();
    await pereiti(page, '#/klientas/naujas', '#nauja');
    const nauja = page.locator('#nauja');
    await nauja.locator('[name=aprasymas]').fill('Cypia');
    for (const [vardas, reiksme] of [['vardas', 'Testas'], ['nr', 'TEST001'], ['marke', 'M'], ['modelis', 'N']]) {
      await nauja.locator(`[name=${vardas}]`).fill(reiksme);
    }
    for (const s of await nauja.locator('select').all()) await s.selectOption({ index: 1 });
    await nauja.locator('[name=foto]').setInputFiles(failai);
    const bylu = await irasuSkaicius(page, 'bylos');
    await likoVietos(150_000);
    await nauja.locator('button:not([type=button])').click();
    await nauja.locator('.klaida', { hasText: 'saugykla pilna' }).waitFor({ timeout: 60_000 });
    assert.equal((await visi(page, 'nuotraukos')).length, 0);
    assert.equal(await irasuSkaicius(page, 'bylos'), bylu);

    // Atlaisvinus vietos tas pats mygtukas įrašo – vieną kartą
    await likoVietos();
    await page.goBack();
    await sf.waitFor();
    assert.equal(await sf.locator('[name=pastaba]').inputValue(), 'Neturi dingti');
    assert.equal(await failuSk(sf.locator('[name=foto]')), 8);
    await sf.getByRole('button', { name: 'Įrašyti sąskaitą' }).click();
    await sf.waitFor({ state: 'detached', timeout: 60_000 });
    assert.equal((await irasai(page, 'saskaita')).length, 1);
    assert.equal((await visi(page, 'nuotraukos')).length, 8);

    // Išėjus kitur, kol dar įrašoma, niekas nedingsta ir nepasidubliuoja
    await atskleisti(page, 'Pridėti pastabą ar nuotrauką');
    await page.locator('#mano-pastaba [name=pastaba]').fill('Įrašoma išeinant');
    await page.locator('#mano-pastaba [name=foto]').setInputFiles(failai);
    await page.locator('#mano-pastaba button:not([type=button])').click();
    const adresas = await page.evaluate(() => location.hash);
    await page.evaluate(() => { location.hash = '#/klientas'; });
    await page.locator('.uzdanga').waitFor({ state: 'detached', timeout: 60_000 });
    await pereiti(page, adresas, '#mano-pastaba');
    assert.equal(await page.locator('#mano-pastaba [name=pastaba]').inputValue(), '', 'išsiųsta forma neatkuriama');
    assert.equal((await irasai(page, 'pastaba')).length, 1);
    await page.close();
  }

  /* ---------- (14) Du skirtukai ---------- */
  {
    const kontekstas = await t.kitaNarsykle();
    const a = await langas(kontekstas);
    const id = await naujaByla(a);
    const b = await langas(kontekstas);
    await b.eiti(`#/mano/byla/${id}`);
    const pastaba = async (l, tekstas) => {
      await atskleisti(l.page, 'Pridėti pastabą ar nuotrauką');
      await l.page.locator('#mano-pastaba [name=pastaba]').fill(tekstas);
    };
    const irasyti = (l) => l.page.locator('#mano-pastaba button:not([type=button])').click();
    const tekstai = async () => (await irasai(a.page, 'pastaba')).map((x) => x.pastaba).sort();

    // Sename skirtuke surašyta pastaba nepakeičia kito skirtuko įrašo – lieka abu
    await pastaba(a, 'Iš pirmo');
    await pastaba(b, 'Iš antro');
    await irasyti(b);
    await b.tekstas('Iš antro');
    await irasyti(a);
    await a.tekstas('Iš pirmo');
    assert.deepEqual(await tekstai(), ['Iš antro', 'Iš pirmo']);

    // Abu paspaudžia tą pačią akimirką: arba įrašyta, arba aiškiai pasakyta, kad ne
    await pastaba(a, 'Kartu A');
    await pastaba(b, 'Kartu B');
    await Promise.all([a, b].map((l) => l.page.evaluate(() => document.querySelector('#mano-pastaba').requestSubmit())));
    await a.page.waitForTimeout(800);
    const irasyta = await tekstai();
    for (const [l, x] of [[a, 'Kartu A'], [b, 'Kartu B']]) {
      if (irasyta.includes(x)) continue;
      assert.equal(await l.page.locator('#mano-pastaba [name=pastaba]').inputValue(), x, 'neįrašytas tekstas turi likti formoje');
    }

    // Atidaryta sena taisymo forma tyliai negrąžina seno telefono
    for (const l of [a, b]) {
      await l.page.reload();
      await atskleisti(l.page, 'Taisyti serviso ar automobilio duomenis');
    }
    await b.page.locator('#mano-taisyti [name=tel]').fill('+370 611 11111');
    await b.mygtukas('Išsaugoti pataisymą').click();
    await b.tekstas('Telefonas buvo');
    await a.page.locator('#mano-taisyti [name=automobilis]').fill('VW TEST002');
    await a.mygtukas('Išsaugoti pataisymą').click();
    await a.tekstas('Automobilis buvo');
    const byla = (await visi(a.page, 'manoBylos'))[0];
    assert.equal(byla.servisoTel, '+370 611 11111');
    assert.equal(byla.automobilis, 'VW TEST002');

    // Kitame skirtuke jau įrašyta sąskaita: pradėta forma išnyksta, bet tai, kas surašyta, parodoma
    await atskleisti(a.page, 'Gavau sąskaitą');
    await a.page.locator('#mano-saskaita [name=suma]').fill('231');
    await a.page.locator('#mano-saskaita [name=foto]').setInputFiles(await a.foto('mano'));
    await b.page.reload();
    await atskleisti(b.page, 'Gavau sąskaitą');
    await b.page.locator('#mano-saskaita [name=suma]').fill('200');
    await b.page.locator('#mano-saskaita button:not([type=button])').click();
    await b.tekstas('Prašoma sumokėti');
    await a.mygtukas('Atnaujinti').click();
    const dingo = a.page.locator('[data-neirasyta]');
    await dingo.waitFor();
    assert.match(await dingo.innerText(), /231[\s\S]*pasirinkta nuotraukų – 1/);
    await prieinamumas(a.page, 'neįrašyta forma');
    await a.page.evaluate(() => scrollTo(0, 0));
    await a.page.screenshot({ path: new URL('./ekranai/patvarumas-neirasyta.png', import.meta.url).pathname });
    await a.mygtukas('Atnaujinti').click();
    await a.page.waitForTimeout(300);
    assert.equal(await dingo.count(), 1, 'pranešimas lieka, kol vartotojas jo neuždaro');
    await a.mygtukas('Supratau').click();
    assert.equal(await dingo.count(), 0);

    // Kitame skirtuke byla ištrinta: surašytas tekstas lieka ekrane
    await pastaba(a, 'Po ištrynimo');
    await atskleisti(b.page, 'Ištrinti bylą');
    await b.page.locator('#mano-istrinti [name=supratau]').check();
    await b.page.locator('#mano-istrinti button').click();
    if (await b.page.locator('dialog.patvirtinimas').count()) await atsakyti(b.page, 'Ištrinti bylą');
    await b.page.waitForFunction(() => location.hash === '#/mano');
    await irasyti(a);
    await a.page.locator('#mano-pastaba .klaida', { hasText: 'Byla nerasta' }).waitFor();
    assert.equal(await a.page.locator('#mano-pastaba [name=pastaba]').inputValue(), 'Po ištrynimo');
  }

  /* ---------- (13) Išėjus ir grįžus, kol dar įrašoma ---------- */
  {
    const l = await langas();
    const { page, foto, tekstas } = l;
    const id = await naujaByla(l);
    const byla = `#/mano/byla/${id}`;
    // Lėtas telefonas: nuotrauka apdorojama ilgai; prireikus įrašymas nutraukiamas kaip pilnoje saugykloje.
    await page.evaluate(() => {
      const bmp = window.createImageBitmap.bind(window);
      window.createImageBitmap = async (...a) => { await new Promise((ok) => setTimeout(ok, 1500)); return bmp(...a); };
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (v, ...kiti) {
        const r = put.call(this, v, ...kiti);
        if (window.pilna && this.name === 'nuotraukos') {
          const tx = this.transaction;
          Object.defineProperty(tx, 'error', { configurable: true, get: () => new DOMException('pilna', 'QuotaExceededError') });
          queueMicrotask(() => { try { tx.abort(); } catch { /* jau nutraukta */ } });
        }
        return r;
      };
    });
    /** Išsiunčia formą ir, kol įrašoma, išeina bei grįžta (naršyklės mygtukai uždangos neblokuojami). */
    const siustiIrGrizti = async (forma) => {
      await page.locator(`${forma} button:not([type=button])`).first().click();
      await page.locator('.uzdanga').waitFor();
      await pereiti(page, '#/lenta', '[data-tiekejas]');
      await pereiti(page, byla, '#mano-pastaba');
    };
    const baigta = () => page.locator('.uzdanga').waitFor({ state: 'detached' });
    const skambutis = page.locator('#mano-skambutis');
    const pildytiSkambuti = async () => {
      await atskleisti(page, 'Servisas siūlo papildomą darbą ar didina kainą');
      await skambutis.locator('[name=prase]').fill('Keisti diskus');
      await skambutis.locator('[name=suma]').fill('100');
      await skambutis.locator('[name=atsakymas][value=sutikau]').check();
      await skambutis.locator('[name=foto]').setInputFiles(await foto('žinutė'));
    };

    // Nepavykus: forma vėl aktyvi, įvestis ir nuotrauka vietoje
    await pildytiSkambuti();
    await page.evaluate(() => { window.pilna = true; });
    await siustiIrGrizti('#mano-skambutis');
    assert.ok(await skambutis.locator('button:not([type=button])').isDisabled(), 'dar įrašoma – antrą kartą siųsti negalima');
    await baigta();
    await tekstas('Neįrašyta: Naršyklės saugykla pilna');
    assert.ok(await skambutis.locator('button:not([type=button])').isEnabled());
    assert.equal(await skambutis.locator('[name=suma]').inputValue(), '100');
    assert.equal(await failuSk(skambutis.locator('[name=foto]')), 1);
    assert.equal((await irasai(page, 'skambutis')).length, 0);

    // Pavykus: forma išvaloma, įrašas vienas
    await page.evaluate(() => { window.pilna = false; });
    await siustiIrGrizti('#mano-skambutis');
    await baigta();
    await tekstas('Sutikau papildomai');
    await page.waitForFunction(() => document.querySelector('#mano-skambutis [name=suma]').value === '');
    assert.equal((await irasai(page, 'skambutis')).length, 1);
    assert.equal(await ispetaPrisUzdarant(page), false);

    // Vienkartinė forma: įrašius nėra klaidingo „Neįrašyta“
    await atskleisti(page, 'Gavau sąskaitą');
    await page.locator('#mano-saskaita [name=suma]').fill('231');
    await page.locator('#mano-saskaita [name=foto]').setInputFiles(await foto('kvitas'));
    await siustiIrGrizti('#mano-saskaita');
    await baigta();
    await tekstas('Prašoma sumokėti');
    await page.waitForTimeout(300);
    assert.equal(await page.locator('[data-neirasyta]').count(), 0);
    assert.equal((await irasai(page, 'saskaita')).length, 1);

    // Išėjus negrįžus: įrašyta, ir uždarant neperspėjama be reikalo
    await atskleisti(page, 'Pridėti pastabą ar nuotrauką');
    await page.locator('#mano-pastaba [name=foto]').setInputFiles(await foto('ratas'));
    await page.locator('#mano-pastaba button:not([type=button])').click();
    await page.locator('.uzdanga').waitFor();
    await pereiti(page, '#/lenta', '[data-tiekejas]');
    await baigta();
    assert.equal(await ispetaPrisUzdarant(page), false);

    // Kitas DEMO tiekėjas nemato svetimo juodraščio, o grįžus jis tebėra
    const uzklausa = await page.locator('a[href^="#/lenta/byla/"]').first().getAttribute('href');
    const pirmas = await page.locator('[data-tiekejas]').inputValue();
    await pereiti(page, uzklausa, '[name=diagnoze]');
    await page.locator('[name=diagnoze]').fill('Pirmo tiekėjo juodraštis');
    const kitas = await page.locator('[data-tiekejas] option').evaluateAll(
      (o, p) => o.map((x) => x.value).find((v) => v !== p), pirmas);
    const perjungti = async (v) => {
      await page.locator('[data-tiekejas]').selectOption(v);
      await page.waitForFunction((x) => document.querySelector('[data-kas]')?.dataset.kas === x, v);
    };
    await perjungti(kitas);
    for (const x of await page.locator('textarea').all()) assert.notEqual(await x.inputValue(), 'Pirmo tiekėjo juodraštis');
    await pereiti(page, '#/lenta', '[data-tiekejas]');
    await pereiti(page, uzklausa, '[data-tiekejas]');
    await perjungti(pirmas);
    assert.equal(await page.locator('[name=diagnoze]').inputValue(), 'Pirmo tiekėjo juodraštis');
    await page.close();
  }

  assert.deepEqual(t.klaidos, []);
  console.log('Gerai: įvestis ir įrašai nedingsta (vaizdų kaita, didelės nuotraukos, pilna saugykla, du skirtukai).');
} finally {
  await rm(aplankas, { recursive: true, force: true });
  await t.baigti();
}
