import { bylosNuotraukos } from '../domain/byla';
import type { Atkuriama, Duomenys } from './atsargine';
import type { Byla, Nuotrauka, Tiekejas } from '../domain/tipai';
import { VersijosKonfliktas, type Saugykla } from './saugykla';

export class AtmintiesSaugykla implements Saugykla, Atkuriama {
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
    this.tikrintiVersija(byla);
    const nauja = { ...structuredClone(byla), versija: byla.versija + 1 };
    this.b.set(nauja.id, nauja);
    return structuredClone(nauja);
  }
  async trintiByla(byla: Byla) {
    this.tikrintiVersija(byla);
    this.b.delete(byla.id);
    for (const id of bylosNuotraukos(byla)) this.n.delete(id);
  }
  async nuasmenintiByla(byla: Byla, trinamos: string[]) {
    const nauja = await this.issaugotiByla(byla);
    for (const id of trinamos) this.n.delete(id);
    return nauja;
  }
  private tikrintiVersija(byla: Byla) {
    if ((this.b.get(byla.id)?.versija ?? 0) !== byla.versija) throw new VersijosKonfliktas();
  }
  async viskas() {
    return structuredClone({ tiekejai: [...this.t.values()], bylos: [...this.b.values()], nuotraukos: [...this.n.values()] });
  }
  async pakeistiViska(d: Duomenys) {
    const k = structuredClone(d);
    this.t = new Map(k.tiekejai.map((x) => [x.id, x]));
    this.b = new Map(k.bylos.map((x) => [x.id, x]));
    this.n = new Map(k.nuotraukos.map((x) => [x.id, x]));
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
