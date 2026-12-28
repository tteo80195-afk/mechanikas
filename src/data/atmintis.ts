import { bylosNuotraukos } from '../domain/byla';
import type { Atkuriama, Duomenys } from './atsargine';
import type { Byla, Nuotrauka, Tiekejas } from '../domain/tipai';
import { manoNuotraukos, type ManoByla } from '../domain/mano';
import { VersijosKonfliktas, type ManoSaugykla, type Saugykla } from './saugykla';

export class AtmintiesSaugykla implements Saugykla, Atkuriama, ManoSaugykla {
  private m = new Map<string, ManoByla>();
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
  async manoBylos() {
    return structuredClone([...this.m.values()]);
  }
  async manoByla(id: string) {
    return structuredClone(this.m.get(id));
  }
  async salintiNuotraukas(ids: string[]) {
    for (const id of ids) this.n.delete(id);
  }
  async issaugotiManoByla(b: ManoByla, naujos: Nuotrauka[] = []) {
    if ((this.m.get(b.id)?.versija ?? 0) !== b.versija) throw new VersijosKonfliktas();
    const nauja = { ...structuredClone(b), versija: b.versija + 1 };
    this.m.set(nauja.id, nauja);
    for (const n of naujos) this.n.set(n.id, structuredClone(n));
    return structuredClone(nauja);
  }
  async trintiManoByla(b: ManoByla) {
    if (this.m.get(b.id)?.versija !== b.versija) throw new VersijosKonfliktas();
    this.m.delete(b.id);
    for (const id of manoNuotraukos(b)) this.n.delete(id);
  }
  async viskas() {
    return structuredClone({
      tiekejai: [...this.t.values()], bylos: [...this.b.values()], nuotraukos: [...this.n.values()], manoBylos: [...this.m.values()],
    });
  }
  async pakeistiViska(d: Duomenys) {
    const k = structuredClone(d);
    this.t = new Map(k.tiekejai.map((x) => [x.id, x]));
    this.b = new Map(k.bylos.map((x) => [x.id, x]));
    this.n = new Map(k.nuotraukos.map((x) => [x.id, x]));
    this.m = new Map(k.manoBylos.map((x) => [x.id, x]));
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
