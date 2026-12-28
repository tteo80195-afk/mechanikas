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
  private async yraNuotraukos(ids: string[]) {
    for (const nid of ids) reikia(await this.s.nuotrauka(nid), 'Nuotrauka nerasta.');
  }
  /** Byla ir pirmas įrašas įrašomi vienu kartu – nepavykus nelieka pusinės bylos. */
  async sukurti(n: mano.NaujaManoByla, pirmas?: mano.NaujasIrasas) {
    let b = mano.sukurtiManoByla(n, this.laikrodis());
    if (pirmas) {
      await this.yraNuotraukos(pirmas.nuotraukos);
      b = mano.pridetiIrasa(b, pirmas, this.laikrodis());
    }
    return this.s.issaugotiManoByla(b);
  }
  async taisyti(id: string, n: mano.NaujaManoByla) {
    return this.s.issaugotiManoByla(mano.taisytiManoByla(await this.byla(id), n, this.laikrodis()));
  }
  async irasyti(id: string, n: mano.NaujasIrasas) {
    await this.yraNuotraukos(n.nuotraukos);
    return this.s.issaugotiManoByla(mano.pridetiIrasa(await this.byla(id), n, this.laikrodis()));
  }
  async papildyti(id: string, irasoId: string, n: { sumaCt?: number; terminas?: string }) {
    return this.s.issaugotiManoByla(mano.papildytiIrasa(await this.byla(id), irasoId, n, this.laikrodis()));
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
