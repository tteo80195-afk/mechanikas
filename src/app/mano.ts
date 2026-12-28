import type { Nuotrauka } from '../domain/tipai';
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
  private async yraNuotraukos(ids: string[], naujos: Nuotrauka[]) {
    for (const nid of ids) reikia(naujos.some((n) => n.id === nid) || await this.s.nuotrauka(nid), 'Nuotrauka nerasta.');
    return naujos.filter((n) => ids.includes(n.id));
  }
  /** Byla, pirmas įrašas ir jo nuotraukos įrašomi vienu kartu – nepavykus nelieka pusinės bylos. */
  async sukurti(n: mano.NaujaManoByla, pirmas?: mano.NaujasIrasas, naujos: Nuotrauka[] = []) {
    let b = mano.sukurtiManoByla(n, this.laikrodis());
    let saugoti: Nuotrauka[] = [];
    if (pirmas) {
      saugoti = await this.yraNuotraukos(pirmas.nuotraukos, naujos);
      b = mano.pridetiIrasa(b, pirmas, this.laikrodis());
    }
    return this.s.issaugotiManoByla(b, saugoti);
  }
  async taisyti(id: string, n: mano.NaujaManoByla) {
    return this.s.issaugotiManoByla(mano.taisytiManoByla(await this.byla(id), n, this.laikrodis()));
  }
  async irasyti(id: string, n: mano.NaujasIrasas, naujos: Nuotrauka[] = []) {
    const saugoti = await this.yraNuotraukos(n.nuotraukos, naujos);
    return this.s.issaugotiManoByla(mano.pridetiIrasa(await this.byla(id), n, this.laikrodis()), saugoti);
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
  /** Dar neįrašyta nuotrauka – įrašoma kartu su byla. */
  paruostaNuotrauka(dataUrl: string): Nuotrauka {
    Paslauga.tikrintiDataUrl(dataUrl);
    return { id: naujasId(), dataUrl, ikelta: this.laikrodis().toISOString() };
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
