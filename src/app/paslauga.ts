import type { Saugykla } from '../data/saugykla';
import { arPatikrinta, matoLentoje, MIESTAI } from '../domain/atranka';
import * as byla from '../domain/byla';
import { nuasmeninti, trynimoBudas, type TrynimoBudas } from '../domain/duomenys';
import { faktai } from '../domain/faktai';
import { naujasId, reikia } from '../domain/pagalbines';
import type { Byla, Patikrinimas, Tiekejas } from '../domain/tipai';
import type { Kaip, Komentaras } from './komandos';

/**
 * Komandos virš saugyklos. Naršyklės sąsaja ir server/ naudoja tą pačią klasę,
 * todėl taisyklės abiejose vietose vienodos.
 */
export class Paslauga {
  constructor(private s: Saugykla, private laikrodis: () => Date = () => new Date()) {}

  get saugykla(): Saugykla {
    return this.s;
  }

  async bylos(): Promise<Byla[]> {
    return (await this.s.bylos()).sort((a, b) => b.sukurta.localeCompare(a.sukurta));
  }

  async byla(id: string, _kaip?: Kaip): Promise<Byla> {
    const b = await this.s.byla(id);
    reikia(b, 'Byla nerasta.');
    return b;
  }

  /* Naršyklės režime visos bylos yra vienoje vietoje – vaizdai atsirenka patys. */
  async klientoBylos(): Promise<Byla[]> {
    return (await this.bylos()).filter((b) => !b.nuasmeninta);
  }

  /** Kliento prašymu: nesutarta byla ištrinama, užbaigta – nuasmeninama, vykdoma – neliečiama. */
  async istrintiDuomenis(bylaId: string): Promise<TrynimoBudas> {
    const b = await this.byla(bylaId);
    const budas = trynimoBudas(b);
    if (budas === 'istrinti') await this.s.trintiByla(b);
    else await this.s.nuasmenintiByla(nuasmeninti(b, this.laikrodis()), byla.bylosNuotraukos(b));
    return budas;
  }
  async lentosBylos(tiekejasId: string): Promise<Byla[]> {
    const t = await this.tiekejas(tiekejasId);
    return (await this.bylos()).filter((b) => matoLentoje(b, t));
  }
  tiekejoBylos(_tiekejasId: string): Promise<Byla[]> {
    return this.bylos();
  }

  /** Vieši komentarai apie užbaigtus darbus – be kliento ir automobilio duomenų. */
  async komentarai(tiekejasId: string): Promise<Komentaras[]> {
    return (await (this.s.komentuotosBylos?.(tiekejasId) ?? this.bylos()))
      .filter((b) => b.busena === 'uzbaigta' && b.patvirtinimas?.tiekejasId === tiekejasId && b.atsiliepimas)
      .map((b) => ({
        uzbaigta: b.uzbaigimas!.laikas, specializacija: b.specializacija, tekstas: b.atsiliepimas!.tekstas,
        ...(b.atsiliepimas!.atsakymas && { atsakymas: b.atsiliepimas!.atsakymas.tekstas }),
      }));
  }

  nuotraukaPagalId(id: string) {
    return this.s.nuotrauka(id);
  }

  /** Abėcėlės tvarka: už vietą sąraše mokėti negalima. */
  async tiekejai(): Promise<Tiekejas[]> {
    return (await this.s.tiekejai()).sort((a, b) => a.pavadinimas.localeCompare(b.pavadinimas, 'lt'));
  }

  async tiekejas(id: string): Promise<Tiekejas> {
    const t = (await this.s.tiekejai()).find((x) => x.id === id);
    reikia(t, 'Tiekėjas nerastas.');
    return t;
  }

  async faktai(tiekejasId: string) {
    return faktai(await this.s.bylos(), tiekejasId);
  }

  static tikrintiDataUrl(dataUrl: string): void {
    reikia(/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(dataUrl), 'Netinkamas nuotraukos formatas.');
  }

  async nuotrauka(dataUrl: string): Promise<string> {
    Paslauga.tikrintiDataUrl(dataUrl);
    const id = naujasId();
    await this.s.pridetiNuotrauka({ id, dataUrl, ikelta: this.laikrodis().toISOString() });
    return id;
  }

  /** Nepavykus įrašyti bylos, jos nuotraukos neturi likti užimti saugyklos. Panaudotos netrinamos. */
  async trintiNepanaudotas(ids: string[]): Promise<void> {
    if (!ids.length || !this.s.salintiNuotraukas) return;
    const panaudotos = new Set((await this.s.bylos()).flatMap(byla.bylosNuotraukos));
    await this.s.salintiNuotraukas(ids.filter((id) => !panaudotos.has(id)));
  }

  /** Įrodymu gali būti tik įkelta ir dar niekur nepanaudota nuotrauka. */
  private async naujosNuotraukos(ids: string[]): Promise<void> {
    if (!ids.length) return;
    const panaudotos = new Set((await this.s.bylos()).flatMap(byla.bylosNuotraukos));
    for (const id of ids) {
      reikia(await this.s.nuotrauka(id), 'Nuotrauka nerasta.');
      reikia(!panaudotos.has(id), 'Ši nuotrauka jau panaudota. Įkelkite naują.');
      panaudotos.add(id);
    }
  }

  async sukurtiByla(n: byla.NaujaByla): Promise<Byla> {
    await this.naujosNuotraukos(n.nuotraukos);
    return this.s.issaugotiByla(byla.sukurtiByla(n, this.laikrodis()));
  }

  private async keisti(id: string, f: (b: Byla, dabar: Date) => Byla): Promise<Byla> {
    return this.s.issaugotiByla(f(await this.byla(id), this.laikrodis()));
  }

  async pateiktiSamata(bylaId: string, tiekejasId: string, s: byla.NaujaSamata) {
    const t = await this.tiekejas(tiekejasId);
    return this.keisti(bylaId, (b, d) => byla.pateiktiSamata(b, t, s, d));
  }
  patvirtintiSamata(bylaId: string, samataId: string, matytaSumaCt: number, noriSenuDaliu = false) {
    return this.keisti(bylaId, (b, d) => byla.patvirtintiSamata(b, samataId, matytaSumaCt, d, noriSenuDaliu));
  }
  async siulytiPakeitima(bylaId: string, tiekejasId: string, p: byla.NaujasPakeitimas) {
    await this.naujosNuotraukos(p.nuotraukos);
    return this.keisti(bylaId, (b, d) => byla.siulytiPakeitima(b, tiekejasId, p, d));
  }
  atsakytiIPakeitima(bylaId: string, pakeitimasId: string, taip: boolean, matytaSumaCt: number) {
    return this.keisti(bylaId, (b, d) => byla.atsakytiIPakeitima(b, pakeitimasId, taip, matytaSumaCt, d));
  }
  async irasytiIrodymus(bylaId: string, tiekejasId: string, i: byla.NaujiIrodymai) {
    await this.naujosNuotraukos([...i.pries, ...i.po]);
    return this.keisti(bylaId, (b, d) => byla.irasytiIrodymus(b, tiekejasId, i, d));
  }
  uzbaigti(bylaId: string, tiekejasId: string, u: Parameters<typeof byla.uzbaigti>[2]) {
    return this.keisti(bylaId, (b, d) => byla.uzbaigti(b, tiekejasId, u, d));
  }
  nurodytiSumoketaSuma(bylaId: string, sumaCt: number) {
    return this.keisti(bylaId, (b, d) => byla.nurodytiSumoketaSuma(b, sumaCt, d));
  }
  atsaukti(bylaId: string) {
    return this.keisti(bylaId, byla.atsaukti);
  }
  prasytiAntrosNuomones(bylaId: string, samataId: string, rodytiSamata: boolean) {
    return this.keisti(bylaId, (b, d) => byla.prasytiAntrosNuomones(b, samataId, rodytiSamata, d));
  }
  async pateiktiNuomone(bylaId: string, tiekejasId: string, tekstas: string) {
    const t = await this.tiekejas(tiekejasId);
    return this.keisti(bylaId, (b, d) => byla.pateiktiNuomone(b, t, tekstas, d));
  }
  async pasiulytiDali(bylaId: string, tiekejasId: string, p: Parameters<typeof byla.pasiulytiDali>[2]) {
    const t = await this.tiekejas(tiekejasId);
    return this.keisti(bylaId, (b, d) => byla.pasiulytiDali(b, t, p, d));
  }
  palikti(bylaId: string, tekstas: string) {
    return this.keisti(bylaId, (b, d) => byla.palikti(b, tekstas, d));
  }
  atsakyti(bylaId: string, tiekejasId: string, tekstas: string) {
    return this.keisti(bylaId, (b, d) => byla.atsakyti(b, tiekejasId, tekstas, d));
  }

  async pranestiGarantini(bylaId: string, n: byla.NaujasKreipinys) {
    await this.naujosNuotraukos(n.nuotraukos);
    return this.keisti(bylaId, (b, d) => byla.pranestiGarantini(b, n, d));
  }
  atsakytiGarantini(bylaId: string, tiekejasId: string, id: string, a: Parameters<typeof byla.atsakytiGarantini>[3]) {
    return this.keisti(bylaId, (b, d) => byla.atsakytiGarantini(b, tiekejasId, id, a, d));
  }
  papildytiGarantini(bylaId: string, id: string, tekstas: string) {
    return this.keisti(bylaId, (b, d) => byla.papildytiGarantini(b, id, tekstas, d));
  }
  uzdarytiGarantini(bylaId: string, id: string) {
    return this.keisti(bylaId, (b, d) => byla.uzdarytiGarantini(b, id, d));
  }

  async registruotiTiekeja(t: Omit<Tiekejas, 'id' | 'demo' | 'patikrinimas'>): Promise<Tiekejas> {
    reikia(t.pavadinimas.trim(), 'Įrašykite pavadinimą.');
    reikia(MIESTAI[t.miestas], 'Pasirinkite miestą.');
    reikia(t.specializacijos.length, 'Pažymėkite bent vieną specializaciją.');
    reikia(Number.isInteger(t.spindulysKm) && t.spindulysKm >= 1 && t.spindulysKm <= 500, 'Atstumas – sveikas skaičius nuo 1 iki 500 km.');
    const naujas: Tiekejas = { ...t, id: naujasId(), demo: false };
    await this.s.issaugotiTiekeja(naujas);
    return naujas;
  }

  /** Tik platformos administratoriui, po rankinio patikrinimo. */
  async pazymetiPatikrinta(tiekejasId: string, patikrinimas: Patikrinimas): Promise<void> {
    const t = { ...(await this.tiekejas(tiekejasId)), patikrinimas };
    reikia(arPatikrinta(t), 'Užpildykite visus patikrinimo laukus.');
    await this.s.issaugotiTiekeja(t);
  }
}
