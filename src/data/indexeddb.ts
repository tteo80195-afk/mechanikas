import { bylosNuotraukos } from '../domain/byla';
import { DalykineKlaida } from '../domain/pagalbines';
import type { Byla, Nuotrauka, Tiekejas } from '../domain/tipai';
import type { Atkuriama, Duomenys } from './atsargine';
import { manoNuotraukos, type ManoByla } from '../domain/mano';
import { VersijosKonfliktas, type ManoSaugykla, type Saugykla } from './saugykla';

const LENTELES = ['tiekejai', 'bylos', 'nuotraukos', 'manoBylos'] as const;
type Lentele = (typeof LENTELES)[number];

function laukti<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((ok, klaida) => {
    r.onsuccess = () => ok(r.result);
    r.onerror = () => klaida(r.error);
  });
}

function baigta(tx: IDBTransaction): Promise<void> {
  return new Promise((ok, klaida) => {
    tx.oncomplete = () => ok();
    // Klausoma tik „abort“: per „error“ tx.error dar tuščias.
    tx.onabort = () => klaida(tx.error?.name === 'QuotaExceededError'
      ? new DalykineKlaida('Naršyklės saugykla pilna – neįrašyta. Atlaisvinkite vietos įrenginyje ir bandykite dar kartą.')
      : tx.error ?? new Error('Nepavyko įrašyti.'));
  });
}

export class IndexedDbSaugykla implements Saugykla, Atkuriama, ManoSaugykla {
  private constructor(private db: IDBDatabase) {}

  static async atidaryti(vardas = 'mechanikas'): Promise<IndexedDbSaugykla> {
    // 2 versija – pridėtos vairuotojo savarankiškos bylos.
    const r = indexedDB.open(vardas, 2);
    r.onupgradeneeded = () => {
      for (const l of LENTELES) {
        if (!r.result.objectStoreNames.contains(l)) r.result.createObjectStore(l, { keyPath: 'id' });
      }
    };
    const db = await laukti(r);
    // Kitame lange trinant duomenis, šis ryšys turi užsidaryti, kad trynimas neužstrigtų.
    db.onversionchange = () => {
      db.close();
      location.reload();
    };
    return new IndexedDbSaugykla(db);
  }

  private skaityti<T>(l: Lentele, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    return laukti(f(this.db.transaction(l).objectStore(l)));
  }

  /** Viena transakcija: kopija nuosekli net jei kitas skirtukas tuo metu rašo. */
  async viskas(): Promise<Duomenys> {
    const tx = this.db.transaction(LENTELES);
    const [tiekejai, bylos, nuotraukos, manoBylos] = await Promise.all(LENTELES.map((l) => laukti(tx.objectStore(l).getAll())));
    return { tiekejai: tiekejai!, bylos: bylos!, nuotraukos: nuotraukos!, manoBylos: manoBylos! };
  }
  async pakeistiViska(d: Duomenys) {
    const tx = this.db.transaction(LENTELES, 'readwrite');
    for (const l of LENTELES) {
      const s = tx.objectStore(l);
      s.clear();
      for (const x of d[l]) s.put(x);
    }
    await baigta(tx);
  }
  bylos() {
    return this.skaityti<Byla[]>('bylos', (s) => s.getAll());
  }
  byla(id: string) {
    return this.skaityti<Byla | undefined>('bylos', (s) => s.get(id));
  }
  /** Versijos patikra ir pakeitimas – vienoje transakcijoje. */
  private async keisti(byla: Byla, trinamos: string[], trintiPacia = false) {
    const tx = this.db.transaction(trinamos.length ? ['bylos', 'nuotraukos'] : ['bylos'], 'readwrite');
    const s = tx.objectStore('bylos');
    const esama = await laukti<Byla | undefined>(s.get(byla.id));
    if ((esama?.versija ?? 0) !== byla.versija) throw new VersijosKonfliktas();
    const nauja = { ...byla, versija: byla.versija + 1 };
    if (trintiPacia) s.delete(byla.id);
    else s.put(nauja);
    for (const id of trinamos) tx.objectStore('nuotraukos').delete(id);
    await baigta(tx);
    return nauja;
  }
  issaugotiByla(byla: Byla) {
    return this.keisti(byla, []);
  }
  async trintiByla(byla: Byla) {
    await this.keisti(byla, bylosNuotraukos(byla), true);
  }
  nuasmenintiByla(byla: Byla, trinamos: string[]) {
    return this.keisti(byla, trinamos);
  }
  manoBylos() {
    return this.skaityti<ManoByla[]>('manoBylos', (s) => s.getAll());
  }
  manoByla(id: string) {
    return this.skaityti<ManoByla | undefined>('manoBylos', (s) => s.get(id));
  }
  private async keistiMano(b: ManoByla, trinti: boolean, naujos: Nuotrauka[] = []) {
    const tx = this.db.transaction(['manoBylos', 'nuotraukos'], 'readwrite');
    const s = tx.objectStore('manoBylos');
    const esama = await laukti<ManoByla | undefined>(s.get(b.id));
    if ((esama?.versija ?? 0) !== b.versija) throw new VersijosKonfliktas();
    const nauja = { ...b, versija: b.versija + 1 };
    if (trinti) {
      s.delete(b.id);
      for (const id of manoNuotraukos(b)) tx.objectStore('nuotraukos').delete(id);
    } else {
      s.put(nauja);
      for (const n of naujos) tx.objectStore('nuotraukos').put(n);
    }
    await baigta(tx);
    return nauja;
  }
  issaugotiManoByla(b: ManoByla, naujos?: Nuotrauka[]) {
    return this.keistiMano(b, false, naujos);
  }
  async salintiNuotraukas(ids: string[]) {
    const tx = this.db.transaction('nuotraukos', 'readwrite');
    for (const id of ids) tx.objectStore('nuotraukos').delete(id);
    await baigta(tx);
  }
  async trintiManoByla(b: ManoByla) {
    await this.keistiMano(b, true);
  }
  tiekejai() {
    return this.skaityti<Tiekejas[]>('tiekejai', (s) => s.getAll());
  }
  async issaugotiTiekeja(t: Tiekejas) {
    const tx = this.db.transaction('tiekejai', 'readwrite');
    tx.objectStore('tiekejai').put(t);
    await baigta(tx);
  }
  nuotrauka(id: string) {
    return this.skaityti<Nuotrauka | undefined>('nuotraukos', (s) => s.get(id));
  }
  async pridetiNuotrauka(n: Nuotrauka) {
    const tx = this.db.transaction('nuotraukos', 'readwrite');
    tx.objectStore('nuotraukos').put(n);
    await baigta(tx);
  }
}
