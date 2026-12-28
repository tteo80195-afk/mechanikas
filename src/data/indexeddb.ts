import { DalykineKlaida } from '../domain/pagalbines';
import type { Byla, Nuotrauka, Tiekejas } from '../domain/tipai';
import { VersijosKonfliktas, type Saugykla } from './saugykla';

type Lentele = 'bylos' | 'tiekejai' | 'nuotraukos';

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

export class IndexedDbSaugykla implements Saugykla {
  private constructor(private db: IDBDatabase) {}

  static async atidaryti(vardas = 'mechanikas'): Promise<IndexedDbSaugykla> {
    const r = indexedDB.open(vardas, 1);
    r.onupgradeneeded = () => {
      for (const l of ['bylos', 'tiekejai', 'nuotraukos'] satisfies Lentele[]) {
        r.result.createObjectStore(l, { keyPath: 'id' });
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

  bylos() {
    return this.skaityti<Byla[]>('bylos', (s) => s.getAll());
  }
  byla(id: string) {
    return this.skaityti<Byla | undefined>('bylos', (s) => s.get(id));
  }
  async issaugotiByla(byla: Byla) {
    const tx = this.db.transaction('bylos', 'readwrite');
    const s = tx.objectStore('bylos');
    const esama = await laukti<Byla | undefined>(s.get(byla.id));
    if ((esama?.versija ?? 0) !== byla.versija) throw new VersijosKonfliktas();
    const nauja = { ...byla, versija: byla.versija + 1 };
    s.put(nauja);
    await baigta(tx);
    return nauja;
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
