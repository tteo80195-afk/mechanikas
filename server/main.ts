import { Paslauga } from '../src/app/paslauga';
import { uzpildytiDemo } from '../src/data/demo';
import { sukurtiServeri } from './api';
import { SqliteSaugykla } from './sqlite';

const kelias = process.env.MECHANIKAS_DB ?? 'mechanikas.db';
const saugykla = new SqliteSaugykla(kelias);
const paslauga = new Paslauga(saugykla);
const [komanda, ...a] = process.argv.slice(2);

async function vykdyti(): Promise<void> {
  if (!komanda) {
    const host = process.env.HOST ?? '127.0.0.1';
    const port = Number(process.env.PORT ?? 8787);
    sukurtiServeri({ saugykla, leistiVietiniusWebhook: process.env.MECHANIKAS_VIETINIAI_WEBHOOK === '1' })
      .listen(port, host, () => console.log(`Mechanikas API: http://${host}:${port}/api (bazė ${kelias})`));
    return;
  }
  if (komanda === 'demo') {
    await uzpildytiDemo(saugykla, new Date());
    console.log('DEMO tiekėjai įrašyti (jei bazėje dar nebuvo tiekėjų).');
  } else if (komanda === 'tiekejai') {
    for (const t of await paslauga.tiekejai()) console.log(`${t.id}\t${t.vaidmuo}\t${t.pavadinimas}`);
  } else if (komanda === 'raktas' && a[0]) {
    await paslauga.tiekejas(a[0]);
    console.log(`Raktas (rodomas tik kartą): ${saugykla.tiekejoRaktas(a[0])}`);
  } else if (komanda === 'patikrinti' && a.length === 4) {
    const [id, kasTikrino, saltinis, irasas] = a as [string, string, string, string];
    await paslauga.pazymetiPatikrinta(id, { data: new Date().toISOString().slice(0, 10), kasTikrino, saltinis, irasas });
    console.log('Pažymėta „patikrinta“.');
  } else {
    console.log('Komandos: (be nieko – serveris) | demo | tiekejai | raktas <tiekejoId> | patikrinti <id> <kas> <šaltinis> <įrašas>');
    process.exitCode = 1;
  }
  saugykla.uzdaryti();
}

vykdyti().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
