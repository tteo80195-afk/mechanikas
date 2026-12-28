import { Paslauga } from '../src/app/paslauga';
import { uzpildytiDemo } from '../src/data/demo';
import { reikia } from '../src/domain/pagalbines';
import { sukurtiServeri } from './api';
import { SqliteSaugykla, TIEKEJO_RAKTO_DIENOS } from './sqlite';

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
    const dienos = a[1] === undefined ? TIEKEJO_RAKTO_DIENOS : Number(a[1]);
    reikia(Number.isInteger(dienos) && dienos >= 1 && dienos <= 3650, 'Dienų skaičius: 1–3650.');
    console.log(`Raktas (rodomas tik kartą, galioja ${dienos} d.): ${saugykla.tiekejoRaktas(a[0], new Date(), dienos)}`);
  } else if (komanda === 'bylos-raktas' && a[0]) {
    await paslauga.byla(a[0]);
    console.log(`Raktas (rodomas tik kartą): ${saugykla.klientoRaktas(a[0])}`);
  } else if (komanda === 'raktai') {
    for (const r of saugykla.raktai()) {
      const busena = r.atsauktas ? 'atšauktas' : r.galiojaIki && r.galiojaIki <= new Date().toISOString() ? 'pasibaigęs' : 'galioja';
      console.log(`${r.id}\t${r.tipas}\t${r.kam}\t${r.galiojaIki?.slice(0, 10) ?? 'be termino'}\t${busena}`);
    }
  } else if (komanda === 'atsaukti-rakta' && a[0]) {
    reikia(saugykla.atsauktiRakta(a[0]), 'Tokio galiojančio rakto nėra (ID rodo komanda „raktai“).');
    console.log('Raktas atšauktas.');
  } else if (komanda === 'atsaukti-bylos-raktus' && a[0]) {
    console.log(`Atšaukta raktų: ${saugykla.atsauktiBylosRaktus(a[0])}`);
  } else if (komanda === 'kopija') {
    const failas = a[0] ?? `kopijos/mechanikas-${new Date().toISOString().replace(/[:.]/g, '-')}.db`;
    saugykla.kopija(failas);
    console.log(`Atsarginė kopija: ${failas}\nJoje yra asmens duomenų – saugokite kaip pačią bazę.`);
  } else if (komanda === 'patikrinti' && a.length === 4) {
    const [id, kasTikrino, saltinis, irasas] = a as [string, string, string, string];
    await paslauga.pazymetiPatikrinta(id, { data: new Date().toISOString().slice(0, 10), kasTikrino, saltinis, irasas });
    console.log('Pažymėta „patikrinta“.');
  } else {
    console.log([
      'Komandos: (be nieko – serveris) | demo | tiekejai | patikrinti <id> <kas> <šaltinis> <įrašas>',
      '  raktas <tiekejoId> [dienos] | bylos-raktas <bylaId> | raktai | atsaukti-rakta <id> | atsaukti-bylos-raktus <bylaId>',
      '  kopija [failas]',
    ].join('\n'));
    process.exitCode = 1;
  }
  saugykla.uzdaryti();
}

vykdyti().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
