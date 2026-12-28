import type { TrynimoBudas } from '../domain/duomenys';
import type { GarantinisSprendimas } from '../domain/tipai';
import type { Kaip, Komandos, Komentaras } from '../app/komandos';
import { Paslauga } from '../app/paslauga';
import { bylosNuotraukos, type NaujaByla, type NaujasKreipinys, type NaujaSamata, type NaujasPakeitimas, type NaujiIrodymai, type Uzbaigti } from '../domain/byla';
import type { Faktai } from '../domain/faktai';
import { DalykineKlaida, naujasId, PasenesVaizdas, reikia } from '../domain/pagalbines';
import type { Byla, DaliesPasiulymas, Nuotrauka, Samata, Tiekejas } from '../domain/tipai';

class ServerioAtsakymas extends DalykineKlaida {
  constructor(pranesimas: string, readonly kodas: number) {
    super(pranesimas);
  }
}

/** localStorage arba testų pakaitalas. */
export interface Atmintine {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

const TIEKEJO = 'mechanikas.serveris.tiekejas';
const BYLU = 'mechanikas.serveris.bylos';

type Json = Record<string, any>;

/**
 * Sąsajos režimas su vietiniu API serveriu. Raktai keliauja tik Authorization antraštėje –
 * niekada adrese. Taisykles tikrina serveris.
 */
export class ServerioPaslauga implements Komandos {
  /** Nuotraukos, kurios dar neišsiųstos serveriui. */
  private laikinos = new Map<string, string>();
  /** Kurios bylos ir kieno raktu nuotrauką galima parsisiųsti. */
  private foto = new Map<string, { bylaId: string; kaip: Kaip }>();

  constructor(private atm: Atmintine, private baze = '') {}

  /* ---------- Raktai ---------- */

  klientoRaktai(): Record<string, string> {
    return JSON.parse(this.atm.getItem(BYLU) ?? '{}') as Record<string, string>;
  }

  private irasytiBylosRakta(bylaId: string, raktas: string): void {
    this.atm.setItem(BYLU, JSON.stringify({ ...this.klientoRaktai(), [bylaId]: raktas }));
  }

  get turiTiekejoRakta(): boolean {
    return this.atm.getItem(TIEKEJO) !== null;
  }

  /** Patikrina raktą serveryje ir įsimena. */
  async prijungti(raktas: string): Promise<{ bylaId?: string; tiekejas?: Tiekejas }> {
    reikia(/^[\w-]{20,100}$/.test(raktas), 'Tai nepanašu į raktą. Nukopijuokite jį visą.');
    const kas = await this.kviesti('GET', '/api/as', raktas);
    if (kas.tiekejas) {
      this.atm.setItem(TIEKEJO, raktas);
      return { tiekejas: tiekejas(kas.tiekejas) };
    }
    this.irasytiBylosRakta(kas.bylaId, raktas);
    return { bylaId: kas.bylaId };
  }

  atsijungti(): void {
    this.atm.removeItem(TIEKEJO);
    this.atm.removeItem(BYLU);
  }

  async manoTiekejas(): Promise<Tiekejas | undefined> {
    const raktas = this.atm.getItem(TIEKEJO);
    return raktas === null ? undefined : tiekejas((await this.kviesti('GET', '/api/as', raktas)).tiekejas);
  }

  private raktas(kaip: Kaip, bylaId?: string): string {
    const r = kaip === 'tiekejas' ? this.atm.getItem(TIEKEJO) : this.klientoRaktai()[bylaId!];
    reikia(r, kaip === 'tiekejas' ? 'Įveskite tiekėjo raktą.' : 'Šioje naršyklėje nėra šios bylos rakto.');
    return r;
  }

  /* ---------- HTTP ---------- */

  private async kviesti(metodas: string, kelias: string, raktas?: string, kunas?: unknown): Promise<any> {
    let r: Response;
    let d: any;
    try {
      r = await fetch(this.baze + kelias, {
        method: metodas,
        cache: 'no-store',
        headers: {
          ...(raktas && { Authorization: `Bearer ${raktas}` }),
          ...(kunas !== undefined && { 'Content-Type': 'application/json' }),
        },
        body: kunas === undefined ? undefined : JSON.stringify(kunas),
      });
      d = await r.json();
    } catch {
      throw new DalykineKlaida('Nepavyko pasiekti serverio. Ar jis paleistas (npm run serveris)?');
    }
    if (r.ok) return d;
    const pranesimas = typeof d?.klaida === 'string' ? d.klaida : `Serverio klaida (${r.status}).`;
    if (r.status === 409) throw new PasenesVaizdas(pranesimas);
    throw new ServerioAtsakymas(r.status === 401 ? 'Raktas netinka arba nebegalioja.' : pranesimas, r.status);
  }

  /** Serverio vaizdas (gali būti nepilnas) paverčiamas byla, kurią moka rodyti sąsaja. */
  private is(d: Json, kaip: Kaip): Byla {
    const an = d.antraNuomone;
    const samatos: Samata[] = [...(d.samatos ?? [])];
    // Kito tiekėjo sąmata antrai nuomonei ateina be pavadinimo ir datų.
    if (an?.samata && !samatos.some((s) => s.id === an.samataId)) {
      samatos.push({
        id: an.samataId, tiekejasId: '', sukurta: '', diagnoze: an.samata.diagnoze, eilutes: an.samata.eilutes,
        galiojaIki: '9999-12-31', pabaigosData: '9999-12-31', busena: 'aktyvi',
      });
    }
    const b = {
      versija: 0, klientas: { vardas: '', telefonas: '' }, pakeitimai: [], nuomones: [], daliuPasiulymai: [], zurnalas: [],
      irodymai: { pries: [], po: [], daliuNumeriai: {} },
      ...d,
      automobilis: { valstybinisNr: '', ...d.automobilis },
      samatos,
      antraNuomone: an && { samataId: an.samataId, laikas: an.laikas ?? '', rodytiSamata: an.rodytiSamata },
    } as unknown as Byla;
    for (const id of bylosNuotraukos(b)) this.foto.set(id, { bylaId: b.id, kaip });
    return b;
  }

  private sarasas(d: Json[], kaip: Kaip): Byla[] {
    return d.map((x) => this.is(x, kaip)).sort((a, b) => b.sukurta.localeCompare(a.sukurta));
  }

  /* ---------- Skaitymas ---------- */

  async klientoBylos(): Promise<Byla[]> {
    const rastos = await Promise.all(Object.entries(this.klientoRaktai()).map(([id, raktas]) =>
      this.kviesti('GET', `/api/bylos/${id}`, raktas).catch((e) => {
        // Praleidžiama tik tai, ko šis raktas nebeatidaro. Nutrūkus ryšiui sąrašas neturi „ištuštėti“.
        if (!(e instanceof ServerioAtsakymas && (e.kodas === 401 || e.kodas === 404))) throw e;
        console.warn(`Byla ${id} nepasiekiama: ${e.message}`);
        return undefined;
      })));
    return this.sarasas(rastos.filter((x) => x !== undefined), 'klientas');
  }

  async lentosBylos(_tiekejasId: string): Promise<Byla[]> {
    return this.sarasas(await this.kviesti('GET', '/api/lenta', this.raktas('tiekejas')), 'tiekejas');
  }

  /** Vykdomi darbai ir lentos užklausos (tarp jų – kur jūsų sąmata dar laukia). */
  async tiekejoBylos(_tiekejasId: string): Promise<Byla[]> {
    const raktas = this.raktas('tiekejas');
    const [darbai, lenta] = await Promise.all([
      this.kviesti('GET', '/api/darbai', raktas), this.kviesti('GET', '/api/lenta', raktas),
    ]);
    return this.sarasas([...darbai, ...lenta], 'tiekejas');
  }

  async byla(id: string, kaip: Kaip = 'klientas'): Promise<Byla> {
    return this.is(await this.kviesti('GET', `/api/bylos/${encodeURIComponent(id)}`, this.raktas(kaip, id)), kaip);
  }

  async tiekejai(): Promise<Tiekejas[]> {
    return ((await this.kviesti('GET', '/api/tiekejai')) as Json[]).map(tiekejas);
  }

  async tiekejas(id: string): Promise<Tiekejas> {
    return tiekejas(await this.kviesti('GET', `/api/tiekejai/${encodeURIComponent(id)}`));
  }

  async faktai(id: string): Promise<Faktai> {
    return (await this.kviesti('GET', `/api/tiekejai/${encodeURIComponent(id)}`)).faktai;
  }

  async komentarai(id: string): Promise<Komentaras[]> {
    return (await this.kviesti('GET', `/api/tiekejai/${encodeURIComponent(id)}`)).komentarai;
  }

  /* ---------- Nuotraukos ---------- */

  async nuotrauka(dataUrl: string): Promise<string> {
    Paslauga.tikrintiDataUrl(dataUrl);
    const id = `laikina-${naujasId()}`;
    this.laikinos.set(id, dataUrl);
    return id;
  }

  async nuotraukaPagalId(id: string): Promise<Nuotrauka | undefined> {
    const vieta = this.foto.get(id);
    if (!vieta) return undefined;
    return this.kviesti('GET', `/api/bylos/${vieta.bylaId}/nuotraukos/${encodeURIComponent(id)}`, this.raktas(vieta.kaip, vieta.bylaId));
  }

  private async ikelti(ids: string[]): Promise<string[]> {
    const rez: string[] = [];
    for (const id of ids) {
      const dataUrl = this.laikinos.get(id);
      rez.push(dataUrl ? (await this.kviesti('POST', '/api/nuotraukos', this.raktas('tiekejas'), { dataUrl })).id : id);
    }
    return rez;
  }

  /* ---------- Komandos ---------- */

  private async siusti(kaip: Kaip, bylaId: string, kelias: string, kunas: unknown): Promise<Byla> {
    return this.is(await this.kviesti('POST', `/api/bylos/${bylaId}/${kelias}`, this.raktas(kaip, bylaId), kunas), kaip);
  }

  async sukurtiByla(n: NaujaByla): Promise<Byla> {
    const nuotraukos = n.nuotraukos.map((id) => this.laikinos.get(id)!);
    const d = await this.kviesti('POST', '/api/bylos', undefined, { ...n, nuotraukos });
    this.irasytiBylosRakta(d.byla.id, d.klientoRaktas);
    return this.is(d.byla, 'klientas');
  }
  pateiktiSamata(bylaId: string, _t: string, s: NaujaSamata) {
    return this.siusti('tiekejas', bylaId, 'samata', s);
  }
  patvirtintiSamata(bylaId: string, samataId: string, sumaCt: number, noriSenuDaliu = false) {
    return this.siusti('klientas', bylaId, 'patvirtinimas', { samataId, sumaCt, noriSenuDaliu });
  }
  async siulytiPakeitima(bylaId: string, _t: string, p: NaujasPakeitimas) {
    return this.siusti('tiekejas', bylaId, 'pakeitimai', { ...p, nuotraukos: await this.ikelti(p.nuotraukos) });
  }
  atsakytiIPakeitima(bylaId: string, pakeitimasId: string, patvirtinti: boolean, sumaCt: number) {
    return this.siusti('klientas', bylaId, `pakeitimai/${pakeitimasId}`, { patvirtinti, sumaCt });
  }
  async irasytiIrodymus(bylaId: string, _t: string, i: NaujiIrodymai) {
    return this.siusti('tiekejas', bylaId, 'irodymai', { ...i, pries: await this.ikelti(i.pries), po: await this.ikelti(i.po) });
  }
  uzbaigti(bylaId: string, _t: string, u: Uzbaigti) {
    return this.siusti('tiekejas', bylaId, 'uzbaigimas', u);
  }
  nurodytiSumoketaSuma(bylaId: string, sumaCt: number) {
    return this.siusti('klientas', bylaId, 'sumoketa', { sumaCt });
  }
  atsaukti(bylaId: string) {
    return this.siusti('klientas', bylaId, 'atsaukimas', {});
  }
  pranestiGarantini(bylaId: string, n: NaujasKreipinys) {
    const nuotraukos = n.nuotraukos.map((id) => this.laikinos.get(id) ?? id);
    return this.siusti('klientas', bylaId, 'garantinis', { ...n, nuotraukos });
  }
  atsakytiGarantini(bylaId: string, _t: string, id: string, a: { sprendimas: GarantinisSprendimas; tekstas: string }) {
    return this.siusti('tiekejas', bylaId, `garantinis/${id}/atsakymas`, a);
  }
  papildytiGarantini(bylaId: string, id: string, tekstas: string) {
    return this.siusti('klientas', bylaId, `garantinis/${id}/zinute`, { tekstas });
  }
  uzdarytiGarantini(bylaId: string, id: string) {
    return this.siusti('klientas', bylaId, `garantinis/${id}/uzdarymas`, {});
  }
  async istrintiDuomenis(bylaId: string): Promise<TrynimoBudas> {
    const { budas } = await this.kviesti('DELETE', `/api/bylos/${bylaId}`, this.raktas('klientas', bylaId));
    // Raktas serveryje nebegalioja – nebelaikomas ir šioje naršyklėje.
    const { [bylaId]: _, ...like } = this.klientoRaktai();
    this.atm.setItem(BYLU, JSON.stringify(like));
    return budas as TrynimoBudas;
  }
  prasytiAntrosNuomones(bylaId: string, samataId: string, rodytiSamata: boolean) {
    return this.siusti('klientas', bylaId, 'antra-nuomone', { samataId, rodytiSamata });
  }
  pateiktiNuomone(bylaId: string, _t: string, tekstas: string) {
    return this.siusti('tiekejas', bylaId, 'nuomone', { tekstas });
  }
  pasiulytiDali(bylaId: string, _t: string, p: Omit<DaliesPasiulymas, 'id' | 'tiekejasId' | 'laikas'>) {
    return this.siusti('tiekejas', bylaId, 'dalys', p);
  }
  palikti(bylaId: string, tekstas: string) {
    return this.siusti('klientas', bylaId, 'komentaras', { tekstas });
  }
  atsakyti(bylaId: string, _t: string, tekstas: string) {
    return this.siusti('tiekejas', bylaId, 'atsakymas', { tekstas });
  }
  async registruotiTiekeja(): Promise<Tiekejas> {
    throw new DalykineKlaida('Serverio režime tiekėjus registruoja administratorius.');
  }
}

/** Viešame sąraše patikrinimo duomenų nėra – tik tai, ar žyma suteikta. */
function tiekejas(x: Json): Tiekejas {
  const { patikrinta, faktai: _f, komentarai: _k, ...t } = x;
  return {
    ...(t as Tiekejas),
    ...(patikrinta && { patikrinimas: { data: 'serveryje', kasTikrino: 'serveryje', saltinis: 'serveryje', irasas: 'serveryje' } }),
  };
}
