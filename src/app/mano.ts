import type { ManoSaugykla } from '../data/saugykla';
import { naujasId, reikia } from '../domain/pagalbines';
import * as mano from '../domain/mano';
import { Paslauga } from './paslauga';

/** Savarankiškos bylos. Visada vietinėje saugykloje – ir serverio režime: jos niekam kitam neskirtos. */
export class ManoPaslauga {
  constructor(private s: ManoSaugykla, private laikrodis: () => Date = () => new Date()) {}

  async sarasas(): Promise<mano.ManoByla[]> {
    return (await this.s.manoBylos()).sort((a, b) => b.sukurta.localeCompare(a.sukurta));
  }
  async byla(id: string): Promise<mano.ManoByla> {
    const b = await this.s.manoByla(id);
    reikia(b, 'Byla nerasta.');
    return b;
  }
  sukurti(n: mano.NaujaManoByla) {
    return this.s.issaugotiManoByla(mano.sukurtiManoByla(n, this.laikrodis()));
  }
  async irasyti(id: string, n: mano.NaujasIrasas) {
    for (const nid of n.nuotraukos) reikia(await this.s.nuotrauka(nid), 'Nuotrauka nerasta.');
    return this.s.issaugotiManoByla(mano.pridetiIrasa(await this.byla(id), n, this.laikrodis()));
  }
  async atsaukti(id: string, irasoId: string) {
    return this.s.issaugotiManoByla(mano.atsauktiIrasa(await this.byla(id), irasoId, this.laikrodis()));
  }
  async atsakyti(id: string, irasoId: string, atsakymas: 'sutikau' | 'nesutikau') {
    return this.s.issaugotiManoByla(mano.atsakytiSkambuti(await this.byla(id), irasoId, atsakymas, this.laikrodis()));
  }
  async trinti(id: string) {
    await this.s.trintiManoByla(await this.byla(id));
  }
  async nuotrauka(dataUrl: string): Promise<string> {
    Paslauga.tikrintiDataUrl(dataUrl);
    const id = naujasId();
    await this.s.pridetiNuotrauka({ id, dataUrl, ikelta: this.laikrodis().toISOString() });
    return id;
  }
  nuotraukaPagalId(id: string) {
    return this.s.nuotrauka(id);
  }
}
