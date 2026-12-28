// Savarankiška vairuotojo byla: nuo pradžios ekrano iki suvestinės, be jokio serviso programoje.
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { irasuSkaicius, paleisti, padejejai, prieinamumas, atsakyti } from './bendra.mjs';

const EKRANAI = new URL('./ekranai/', import.meta.url).pathname;
await mkdir(EKRANAI, { recursive: true });
const t = await paleisti(4180);
const SERVISAS = 'Garažas prie turgaus';
try {
  const page = await t.naujasLangas();
  const h = padejejai(page, t.baze);
  const { eiti, tekstas, mygtukas, patikrintiPloti, foto } = h;
  const uzklausos = [];
  page.on('request', (r) => uzklausos.push(`${r.url()} ${r.postData() ?? ''}`));
  const ekranas = async (v) => {
    await prieinamumas(page, v);
    await patikrintiPloti(v);
    await page.screenshot({ path: `${EKRANAI}mano-${v}.png`, fullPage: true });
  };
  const forma = (id) => page.locator(`#${id}`);
  /** Atskleidžia suskleistą skyrių, jei jis dar suskleistas. */
  const atskleisti = async (pavadinimas) => {
    const d = page.locator('details', { has: page.getByText(pavadinimas, { exact: true }) }).first();
    if (!(await d.evaluate((x) => x.open))) await d.locator('summary').click();
  };

  // Vienas aiškus mygtukas pradžios ekrane
  await eiti('#/');
  await page.getByRole('link', { name: 'Atiduodu automobilį į servisą' }).click();
  const nf = forma('mano-nauja');
  await nf.waitFor();
  await mygtukas('Išsaugoti').click();
  await nf.locator('.klaida', { hasText: 'pavadinimą' }).waitFor();
  await nf.locator('[name=servisas]').fill(SERVISAS);
  await nf.locator('[name=tel]').fill('+370 600 00000');
  await nf.locator('[name=automobilis]').fill('VW Golf TEST001');
  await nf.locator('[name=darbas]').fill('Cypia priekiniai stabdžiai.');
  await nf.locator('[name=senos]').check();
  await nf.locator('[name=suma]').fill('120');
  await nf.locator('[name=samatos-foto]').setInputFiles(await foto('sąmata'));
  await ekranas('nauja');
  await mygtukas('Išsaugoti').click();
  await tekstas('Įrašė vairuotojas, servisas nepatvirtino. Tik šiame telefone.');
  const id = page.url().split('/').pop();

  // Perdavimas (atskleistas iš karto)
  const pf = forma('mano-perdavimas');
  await pf.locator('[name=rida]').fill('150 000');
  await pf.locator('[name=kuras]').selectOption('puse');
  await pf.locator('[name=foto]').setInputFiles(await foto('kėbulas'));
  await pf.getByRole('button', { name: 'Įrašyti perdavimą' }).click();
  await pf.waitFor({ state: 'detached' });
  await tekstas('Servise');

  // Skambutis: be atsakymo neįrašoma; įrašius „dar neatsakiau“ – atsakoma vėliau
  await atskleisti('Servisas siūlo papildomą darbą ar didina kainą');
  const sf = forma('mano-skambutis');
  await sf.locator('[name=prase]').fill('Keisti priekinius diskus');
  await sf.locator('[name=suma]').fill('80');
  await sf.getByRole('button', { name: 'Įrašyti siūlymą' }).click();
  await sf.locator('.klaida', { hasText: 'ką atsakėte' }).waitFor();
  await sf.getByLabel('Dar neatsakiau').check();
  await sf.getByRole('button', { name: 'Įrašyti siūlymą' }).click();
  await tekstas('Neatsakytų siūlymų: 1.');
  // Sutikimas vienu netyčiniu bakstelėjimu neįrašomas
  const langas = page.locator('dialog.patvirtinimas');
  await page.getByRole('button', { name: 'Sutinku', exact: true }).dblclick();
  await page.waitForTimeout(300);
  assert.equal(await langas.count(), 1, 'dvigubas bakstelėjimas neturi atsakyti už vairuotoją');
  await prieinamumas(page, 'patvirtinimo langas');
  await atsakyti(page, 'Ne, grįžti');
  await tekstas('Neatsakytų siūlymų: 1.');
  await page.getByRole('button', { name: 'Sutinku', exact: true }).click();
  assert.match(await langas.innerText(), /SUTIKOTE su „Keisti priekinius diskus“, papildomai 80,00/);
  await atsakyti(page, 'Taip, sutikau');
  await page.locator('[data-atsakymas]').waitFor({ state: 'detached' });
  const zinute = page.locator('.zinute', { has: page.locator('textarea') }).first();
  await zinute.locator('summary').click();
  assert.match(await zinute.locator('textarea').inputValue(), /sutinku su „Keisti priekinius diskus“, papildomai 80,00/);
  assert.match(await zinute.getByRole('link', { name: 'Atidaryti SMS' }).getAttribute('href'), /^sms:\+37060000000\?&body=D/);

  // Sąskaita ir skirtumas; automobilis dar neatsiimtas
  await atskleisti('Gavau sąskaitą');
  const cf = forma('mano-saskaita');
  await cf.locator('[name=suma]').fill('250');
  await cf.locator('[name=foto]').setInputFiles(await foto('sąskaita'));
  await cf.getByRole('button', { name: 'Įrašyti sąskaitą' }).click();
  await tekstas('didesnė, nei sutarėte');
  assert.match(await page.locator('.palyginimas').innerText(), /50,00/);
  assert.equal(await page.locator('.zyma', { hasText: 'Atsiimtas' }).count(), 0);

  // Pamirštas skambutis be kainos: permoka nebeskelbiama, kol kaina neįrašyta
  await atskleisti('Servisas siūlo papildomą darbą ar didina kainą');
  await sf.locator('[name=prase]').fill('Stabdžių skystis');
  await sf.getByLabel('Sutikau', { exact: true }).check();
  await sf.getByRole('button', { name: 'Įrašyti siūlymą' }).click();
  await tekstas('iš šių įrašų spręsti negalima');
  assert.equal(await page.locator('.palyginimas').count(), 0);
  const be = page.locator('article', { hasText: 'Stabdžių skystis' }).locator('.papildymas');
  await be.locator('summary').click();
  await be.locator('[name=suma]').fill('20');
  await be.getByRole('button', { name: 'Papildyti' }).click();
  await tekstas('didesnė, nei sutarėte');
  assert.match(await page.locator('.palyginimas').innerText(), /30,00/);

  // Atsiėmimas. Pusiau įvesta data netampa tyliai „dabar“.
  await atskleisti('Atsiimu automobilį');
  await forma('mano-atsiemimas').getByLabel('Negavau').check();
  await forma('mano-atsiemimas').locator('[name=kada]').click({ position: { x: 20, y: 10 } });
  await page.keyboard.type('12');
  await forma('mano-atsiemimas').getByRole('button', { name: 'Įrašyti atsiėmimą' }).click();
  await forma('mano-atsiemimas').locator('.klaida', { hasText: 'ne iki galo' }).waitFor();
  await page.reload();
  await tekstas('Sumos pagal jūsų įrašus');
  await atskleisti('Atsiimu automobilį');
  const af = forma('mano-atsiemimas');
  await af.getByLabel('Negavau').check();
  await af.getByRole('button', { name: 'Įrašyti atsiėmimą' }).click();
  await af.waitFor({ state: 'detached' });
  await ekranas('byla');

  // Suklydus telefono numeriu duomenis galima pataisyti, sena reikšmė lieka
  await atskleisti('Taisyti serviso ar automobilio duomenis');
  await forma('mano-taisyti').locator('[name=tel]').fill('+370 611 11111');
  await forma('mano-taisyti').getByRole('button', { name: 'Išsaugoti pataisymą' }).click();
  await tekstas('Telefonas buvo: „+370 600 00000“');

  // Klaidingas įrašas atšaukiamas, bet lieka matomas ir nebeskaičiuojamas
  await page.locator('article', { hasText: 'Prašoma sumokėti' }).getByRole('button', { name: /atšaukti/ }).click();
  await atsakyti(page, 'Atšaukti įrašą');
  await tekstas('Atšaukta');
  assert.equal(await page.locator('.palyginimas').count(), 0);
  await atskleisti('Gavau sąskaitą');
  await cf.locator('[name=suma]').fill('230');
  await cf.getByRole('button', { name: 'Įrašyti sąskaitą' }).click();
  await tekstas('didesnė, nei sutarėte');

  // Suvestinė ginčui
  await page.getByRole('link', { name: 'Suvestinė ginčui' }).click();
  await mygtukas('Spausdinti / išsaugoti PDF').waitFor();
  const s = await page.locator('.suvestine').innerText();
  for (const x of [SERVISAS, 'servisas nepatvirtino', 'Keisti priekinius diskus', 'Atšaukta', '230,00', '150000 km', 'pagal šio telefono laikrodį', 'Telefonas buvo']) assert.ok(s.includes(x), x);
  assert.ok(await page.locator('.suvestine img').evaluateAll((a) => a.length >= 3 && a.every((i) => i.naturalWidth > 0)));
  await ekranas('suvestine');

  // Išlieka perkrovus; matoma „Klientas“ skirtuke; eksportas
  await eiti('#/klientas');
  await tekstas(SERVISAS);
  await ekranas('sarasas');
  await eiti(`#/mano/byla/${id}`);
  const [f] = await Promise.all([page.waitForEvent('download'), page.locator('#eksportas').click()]);
  const json = JSON.parse(await readFile(await f.path(), 'utf8'));
  assert.equal(json.byla.servisas, SERVISAS);
  assert.ok(json.nuotraukos.length >= 3 && json.nuotraukos.every(Boolean));

  // Niekur kitur šio remonto nėra
  await eiti('#/lenta');
  assert.ok(!(await page.locator('main').innerText()).includes('Golf'));
  await eiti('#/servisas');
  assert.ok(!(await page.locator('main').innerText()).includes(SERVISAS));
  assert.deepEqual(uzklausos.filter((u) => /Gara|Golf/.test(decodeURIComponent(u))), [], 'serviso pavadinimas niekur nesiunčiamas');

  // Serverio režimas: įrašai lieka vietoje ir prie serverio nesikreipiama dėl jų
  await page.evaluate(() => localStorage.setItem('mechanikas.rezimas', 'serveris'));
  uzklausos.length = 0;
  await page.reload();
  await eiti(`#/mano/byla/${id}`);
  await tekstas('didesnė, nei sutarėte');
  await page.locator('article img[src^="data:"]').first().waitFor();
  assert.deepEqual(uzklausos.filter((u) => u.includes('/api/')), []);
  await page.evaluate(() => localStorage.removeItem('mechanikas.rezimas'));
  await page.reload();

  // Atsarginė kopija apima ir šiuos įrašus: ištrynus atkuriama su nuotraukomis
  await eiti('#/klientas');
  await atskleisti('Atsarginė kopija');
  const [k] = await Promise.all([page.waitForEvent('download'), mygtukas('Atsisiųsti kopiją').click()]);
  const kopija = await readFile(await k.path());

  // Ištrynimas
  await eiti(`#/mano/byla/${id}`);
  await atskleisti('Ištrinti bylą');
  await mygtukas('Ištrinti bylą').click();
  await forma('mano-istrinti').locator('.klaida', { hasText: 'atkurti nebus galima' }).waitFor();
  await page.locator('#mano-istrinti [name=supratau]').check();
  await mygtukas('Ištrinti bylą').click();
  await tekstas('Įrašų dar nėra.');

  await eiti('#/klientas');
  await atskleisti('Atsarginė kopija');
  await page.locator('#atkurti [name=failas]').setInputFiles({ name: 'kopija.json', mimeType: 'application/json', buffer: kopija });
  await page.locator('#atkurti [name=supratau]').check();
  await page.getByRole('button', { name: 'Atkurti', exact: true }).click();
  await tekstas('Duomenys atkurti.');
  await eiti(`#/mano/byla/${id}`);
  await tekstas('didesnė, nei sutarėte');
  await page.locator('article img[src^="data:"]').first().waitFor();

  // Senos versijos duomenų bazė (be savarankiškų bylų) atnaujinama neprarandant įrašų
  const sena = await (await t.kitaNarsykle()).newPage();
  sena.on('pageerror', (e) => t.klaidos.push(e.message));
  await sena.goto(`${t.baze}manifest.webmanifest`);
  await sena.evaluate(() => new Promise((ok, klaida) => {
    const r = indexedDB.open('mechanikas', 1);
    r.onupgradeneeded = () => ['bylos', 'tiekejai', 'nuotraukos'].forEach((l) => r.result.createObjectStore(l, { keyPath: 'id' }));
    r.onerror = () => klaida(r.error);
    r.onsuccess = () => {
      const tx = r.result.transaction('tiekejai', 'readwrite');
      tx.objectStore('tiekejai').put({
        id: 'senas', pavadinimas: 'Sena paskyra', vaidmuo: 'autoservisas', miestas: 'Kaunas', spindulysKm: 10, specializacijos: ['stabdziai'], demo: true,
      });
      tx.oncomplete = () => { r.result.close(); ok(); };
    };
  }));
  await sena.goto(`${t.baze}#/mano/nauja`);
  await sena.locator('[name=servisas]').fill('Kitas garažas');
  await sena.locator('[name=automobilis]').fill('Testas');
  await sena.locator('[name=darbas]').fill('Tepalai.');
  await sena.getByRole('button', { name: 'Išsaugoti' }).click();
  await sena.getByText('servisas nepatvirtino').first().waitFor();
  await sena.goto(`${t.baze}#/servisas`);
  await sena.locator('main').getByText('Sena paskyra').first().waitFor();

  // Antras bakstelėjimas, kol naujas vaizdas dar nenupieštas, nesukuria antros bylos; eilučių lūžiai lieka
  const dvigubas = await t.naujasLangas(await t.kitaNarsykle());
  await dvigubas.goto(`${t.baze}#/mano`);
  await dvigubas.goto(`${t.baze}#/mano/nauja`);
  await dvigubas.locator('[name=servisas]').fill('Garažas');
  await dvigubas.locator('[name=automobilis]').fill('Testas');
  await dvigubas.locator('[name=darbas]').fill('- tepalai\n- filtrai');
  await dvigubas.evaluate(() => addEventListener('hashchange', () => document.querySelector('#mano-nauja button')?.click(), { once: true }));
  await dvigubas.getByRole('button', { name: 'Išsaugoti' }).click();
  await dvigubas.getByText('servisas nepatvirtino').first().waitFor();
  await dvigubas.waitForTimeout(300);
  assert.equal(await irasuSkaicius(dvigubas, 'manoBylos'), 1);
  assert.match(await dvigubas.locator('main .laisvas').first().innerText(), /- tepalai\n- filtrai/);
  // „Atgal“ negrąžina į jau išsiųstą formą
  await dvigubas.goBack();
  await dvigubas.waitForFunction(() => location.hash === '#/mano');

  // Užsienyje terminas ir data skaičiuojami pagal telefono, o ne Vilniaus laiką
  const londonas = await t.kitaNarsykle({ timezoneId: 'Europe/London' });
  await londonas.clock.setFixedTime(new Date('2026-06-15T22:30:00Z'));
  const uz = await t.naujasLangas(londonas);
  await uz.goto(`${t.baze}#/mano/nauja`);
  await uz.locator('[name=servisas]').fill('Garažas');
  await uz.locator('[name=automobilis]').fill('Testas');
  await uz.locator('[name=darbas]').fill('Tepalai');
  await uz.locator('[name=terminas]').fill('2026-06-15');
  await uz.getByRole('button', { name: 'Išsaugoti' }).click();
  await uz.getByText('servisas nepatvirtino').first().waitFor();
  assert.equal(await uz.getByText('Žadėtas terminas praėjo.').count(), 0);
  await uz.goto(`${t.baze}#/mano`);
  await uz.getByText('2026-06-15 · jūsų įrašai').waitFor();

  assert.deepEqual(t.klaidos, []);
  console.log('Gerai: savarankiška vairuotojo byla 360×640 ekrane.');
} finally {
  await t.baigti();
}
