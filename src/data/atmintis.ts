import type { Byla, Nuotrauka, Tiekejas } from '../domain/tipai';
import { VersijosKonfliktas, type Saugykla } from './saugykla';

export class AtmintiesSaugykla implements Saugykla {
  private b = new Map<string, Byla>();
  private t = new Map<string, Tiekejas>();
  private n = new Map<string, Nuotrauka>();

  async bylos() {
    return structuredClone([...this.b.values()]);
  }
  async byla(id: string) {
    return structuredClone(this.b.get(id));
  }
  async issaugotiByla(byla: Byla) {
    if ((this.b.get(byla.id)?.versija ?? 0) !== byla.versija) throw new VersijosKonfliktas();
    const nauja = { ...structuredClone(byla), versija: byla.versija + 1 };
    this.b.set(nauja.id, nauja);
    return structuredClone(nauja);
  }
  async tiekejai() {
    return structuredClone([...this.t.values()]);
  }
  async issaugotiTiekeja(t: Tiekejas) {
    this.t.set(t.id, structuredClone(t));
  }
  async nuotrauka(id: string) {
    return this.n.get(id);
  }
  async pridetiNuotrauka(n: Nuotrauka) {
    if (!this.n.has(n.id)) this.n.set(n.id, { ...n });
  }
}
