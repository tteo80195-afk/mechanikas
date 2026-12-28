import { describe, expect, it } from 'vitest';
import { ManoPaslauga } from '../src/app/mano';
import { AtmintiesSaugykla } from '../src/data/atmintis';
import { iKopija, skaitytiKopija } from '../src/data/atsargine';
import {
  atsakytiSkambuti, atsauktiIrasa, manoBusena, manoSumos, papildytiIrasa, pridetiIrasa, sukurtiManoByla, taisytiManoByla, zinuteServisui,
  type ManoByla, type NaujasIrasas,
} from '../src/domain/mano';
import { FOTO } from './nuotraukos';
import { DABAR } from './pagalba';

const nauja = () => sukurtiManoByla({
  servisas: 'Garažas prie turgaus', servisoTel: '+370 600 00000', automobilis: 'VW Golf', darbas: 'Stabdžiai cypia', noriuSenuDaliu: true,
}, DABAR);
const bendra = { pastaba: '', nuotraukos: [] as string[] };
const samata: NaujasIrasas = { ...bendra, tipas: 'samata', sumaCt: 12000, terminas: '2026-01-15', budas: 'zodziu' };
const skambutis = (sumaCt: number | undefined, atsakymas: 'sutikau' | 'nesutikau' | 'neatsakiau', prase = 'keisti diskus'): NaujasIrasas =>
  ({ ...bendra, tipas: 'skambutis', prase, sumaCt, atsakymas });
const sudeti = (b: ManoByla, ...n: NaujasIrasas[]) => n.reduce((x, i) => pridetiIrasa(x, i, DABAR), b);

describe('savarankiška byla: taisyklės', () => {
  it('reikia serviso, automobilio ir darbo', () => {
    expect(() => sukurtiManoByla({ servisas: ' ', servisoTel: '', automobilis: 'a', darbas: 'b', noriuSenuDaliu: false }, DABAR)).toThrow(/pavadinimą/);
    expect(() => sukurtiManoByla({ servisas: 's', servisoTel: 'x?body=', automobilis: 'a', darbas: 'b', noriuSenuDaliu: false }, DABAR)).toThrow(/telefono/);
  });

  it('skirtumas: sąskaita prieš pradinę sumą ir sutiktus papildomus darbus', () => {
    const b = sudeti(nauja(), samata, skambutis(8000, 'sutikau'), skambutis(5000, 'nesutikau'), skambutis(undefined, 'neatsakiau'),
      { ...bendra, tipas: 'saskaita', sumaCt: 25000 });
    expect(manoBusena(b)).toBe('ruosiamasi');
    expect(manoBusena(sudeti(b, { ...bendra, tipas: 'atsiemimas', senosDalys: 'negavau' }))).toBe('atsiimta');
    expect(manoSumos(b)).toEqual({
      pradineCt: 12000, papildomaiCt: 8000, beKainos: 0, neatsakyta: 1, sutartaCt: 20000, galutineCt: 25000, skirtumasCt: 5000,
    });
  });

  it('sutikus su darbu be kainos permoka neskelbiama, kol kaina neįrašyta', () => {
    let b = sudeti(nauja(), samata, skambutis(undefined, 'sutikau'), { ...bendra, tipas: 'saskaita', sumaCt: 25000 });
    expect(manoSumos(b).skirtumasCt).toBeUndefined();
    b = papildytiIrasa(b, b.irasai[1]!.id, { sumaCt: 13000 }, DABAR);
    expect(manoSumos(b).skirtumasCt).toBe(0);
    expect(() => papildytiIrasa(b, b.irasai[1]!.id, { sumaCt: 1 }, DABAR)).toThrow(/jau įrašyta/);
  });

  it('trūkstamą sąmatos sumą ir terminą galima įrašyti vėliau', () => {
    const tik = sudeti(nauja(), { ...samata, sumaCt: undefined, terminas: undefined, nuotraukos: ['f'] } as NaujasIrasas);
    const b = papildytiIrasa(tik, tik.irasai[0]!.id, { sumaCt: 5000, terminas: '2026-01-20' }, DABAR);
    expect(b.irasai[0]).toMatchObject({ sumaCt: 5000, terminas: '2026-01-20', papildyta: DABAR.toISOString() });
  });

  it('duomenis taisyti galima, o senos reikšmės lieka', () => {
    const b = nauja();
    const t = taisytiManoByla(b, { ...b, servisoTel: '+370 611 11111' }, DABAR);
    expect(t.servisoTel).toBe('+370 611 11111');
    expect(t.taisymai).toEqual([{ laikas: DABAR.toISOString(), buvo: { servisoTel: '+370 600 00000' } }]);
    expect(() => taisytiManoByla(t, t, DABAR)).toThrow(/Niekas/);
  });

  it('be pradinės sumos skirtumas neskaičiuojamas; sutikta be kainos pažymima', () => {
    const b = sudeti(nauja(), skambutis(undefined, 'sutikau'), { ...bendra, tipas: 'saskaita', sumaCt: 100 });
    expect(manoSumos(b)).toEqual({ papildomaiCt: 0, beKainos: 1, neatsakyta: 0, galutineCt: 100 });
  });

  it('įrašai nekeičiami: atšaukiami ir lieka matomi', () => {
    let b = sudeti(nauja(), samata);
    expect(() => sudeti(b, samata)).toThrow(/jau įrašyta/);
    b = atsauktiIrasa(b, b.irasai[0]!.id, DABAR);
    expect(() => atsauktiIrasa(b, b.irasai[0]!.id, DABAR)).toThrow(/jau atšauktas/);
    b = sudeti(b, { ...samata, sumaCt: 13000 } as NaujasIrasas);
    expect(b.irasai).toHaveLength(2);
    expect(manoSumos(b).pradineCt).toBe(13000);
  });

  it('atsakymą į skambutį galima įrašyti vėliau tik kartą', () => {
    let b = sudeti(nauja(), skambutis(8000, 'neatsakiau'));
    const id = b.irasai[0]!.id;
    b = atsakytiSkambuti(b, id, 'nesutikau', DABAR);
    expect(b.irasai[0]).toMatchObject({ atsakymas: 'nesutikau', atsakyta: DABAR.toISOString() });
    expect(() => atsakytiSkambuti(b, id, 'sutikau', DABAR)).toThrow(/jau įrašytas/);
  });

  it('tušti ir ateities įrašai atmetami', () => {
    expect(() => sudeti(nauja(), { ...bendra, tipas: 'perdavimas' })).toThrow();
    expect(() => sudeti(nauja(), { ...bendra, tipas: 'pastaba' })).toThrow();
    expect(() => sudeti(nauja(), skambutis(1, 'sutikau', ' '))).toThrow(/ko paprašė/);
    expect(() => sudeti(nauja(), { ...skambutis(1, 'sutikau'), ivyko: '2026-02-01T10:00:00Z' } as NaujasIrasas)).toThrow(/ateityje/);
    expect(() => sudeti(nauja(), { ...samata, sumaCt: -1 } as NaujasIrasas)).toThrow(/suma/);
  });

  it('žinutė servisui atitinka atsakymą', () => {
    const b = sudeti(nauja(), samata, skambutis(8000, 'nesutikau'));
    expect(zinuteServisui(b, b.irasai[0]!)).toMatch(/120,00.*Baigti iki 2026-01-15.*Senas dalis noriu atgauti/);
    expect(zinuteServisui(b, b.irasai[1]!)).toMatch(/nesutinku su „keisti diskus“/);
  });

  it('sakiniai žinutėje nesulimpa, kai aprašymas be taško', () => {
    const b = sudeti({ ...nauja(), darbas: 'Cypia stabdžiai' }, samata);
    expect(zinuteServisui(b, b.irasai[0]!)).toContain('Cypia stabdžiai. Suma');
  });
});

describe('savarankiška byla: saugojimas', () => {
  it('įrašoma, patenka į atsarginę kopiją, ištrinama su nuotraukomis; kituose sąrašuose jos nėra', async () => {
    const s = new AtmintiesSaugykla();
    const p = new ManoPaslauga(s, () => DABAR);
    let b = await p.sukurti(nauja());
    const foto = await p.nuotrauka(FOTO);
    b = await p.irasyti(b.id, { ...bendra, tipas: 'perdavimas', rida: 1000, nuotraukos: [foto] });
    await expect(p.irasyti(b.id, { ...bendra, tipas: 'pastaba', nuotraukos: ['nera'] })).rejects.toThrow(/Nuotrauka nerasta/);
    expect(await s.bylos()).toEqual([]);

    const tuscia = new AtmintiesSaugykla();
    await tuscia.pakeistiViska(skaitytiKopija(iKopija(await s.viskas(), DABAR)));
    expect(await tuscia.manoByla(b.id)).toEqual(await s.manoByla(b.id));

    await p.trinti(b.id);
    expect(await p.sarasas()).toEqual([]);
    expect(await s.nuotrauka(foto)).toBeUndefined();
  });

  it('nepavykus pirmam įrašui byla nesukuriama', async () => {
    const p = new ManoPaslauga(new AtmintiesSaugykla(), () => DABAR);
    await expect(p.sukurti(nauja(), { ...samata, sumaCt: 2e9 } as NaujasIrasas)).rejects.toThrow(/suma/);
    expect(await p.sarasas()).toEqual([]);
  });

  it('atkuriant kopiją mano bylos tikrinamos; sena kopija be jų tinka', async () => {
    const s = new AtmintiesSaugykla();
    const p = new ManoPaslauga(s, () => DABAR);
    const b = await p.sukurti(nauja());
    await p.irasyti(b.id, samata);
    const kopija = JSON.parse(iKopija(await s.viskas(), DABAR));
    const sugadinta = (f: (x: Record<string, any>) => void) => {
      const k = structuredClone(kopija);
      f(k.manoBylos[0]);
      return () => skaitytiKopija(JSON.stringify(k));
    };
    expect(sugadinta((x) => { x.irasai[0].tipas = 'kitas'; })).toThrow(/netinka/);
    expect(sugadinta((x) => { x.sukurta = 'x'; })).toThrow(/netinka/);
    expect(sugadinta((x) => { x.irasai[0].ivyko = '2026-99-99'; })).toThrow(/netinka/);
    expect(sugadinta((x) => { x.irasai[0].sumaCt = '<img>'; })).toThrow(/netinka/);
    expect(sugadinta((x) => { x.id = '"><script>'; })).toThrow(/netinka/);
    delete kopija.manoBylos;
    expect(skaitytiKopija(JSON.stringify(kopija)).manoBylos).toEqual([]);
  });
});
