import { bylosNuotraukos } from '../domain/byla';
import { DalykineKlaida } from '../domain/pagalbines';
import type { Byla, Nuotrauka, Tiekejas } from '../domain/tipai';
import type { Atkuriama, Duomenys } from './atsargine';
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

export class IndexedDbSaugykla implements Saugykla, Atkuriama {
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

  /** Viena transakcija: kopija nuosekli net jei kitas skirtukas tuo metu rašo. */
  async viskas(): Promise<Duomenys> {
    const tx = this.db.transaction(['tiekejai', 'bylos', 'nuotraukos']);
    const [tiekejai, bylos, nuotraukos] = await Promise.all(
      (['tiekejai', 'bylos', 'nuotraukos'] as const).map((l) => laukti(tx.objectStore(l).getAll())));
    return { tiekejai: tiekejai!, bylos: bylos!, nuotraukos: nuotraukos! };
  }
  async pakeistiViska(d: Duomenys) {
    const tx = this.db.transaction(['tiekejai', 'bylos', 'nuotraukos'], 'readwrite');
    for (const l of ['tiekejai', 'bylos', 'nuotraukos'] as const) {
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
