# mechanikas
mechanikas

Skaidraus automobilio remonto įrankis: kiekvienas darbas turi **remonto bylą** – sąmatą, kliento patvirtinimus,
nuotraukas, galutinės sumos palyginimą, garantiją ir suvestinę ginčui. Planas: [PLANAS.md](PLANAS.md).

> Prototipas. Visi tiekėjai su žyma **DEMO** yra išgalvoti. Teisiniai klausimai pažymėti „patikrinti“.

## Paleidimas

Reikia [Node.js](https://nodejs.org) 22.13 ar naujesnio.

```bash
git clone https://github.com/tteo80195-afk/mechanikas.git
```

```bash
cd mechanikas && npm install
```

```bash
npm run dev
```

Atidarykite rodomą adresą (paprastai <http://localhost:5173>).

**Telefone** (tame pačiame Wi-Fi tinkle) – paleiskite taip ir atidarykite rodomą „Network“ adresą:

```bash
npm run dev -- --host
```

## Kaip išbandyti visą srautą

Viename naršyklės lange esate ir klientas, ir tiekėjas.

1. **Klientas** → „Aprašyti gedimą“ (miestas Kaunas, sritis Stabdžiai).
2. **Darbų lenta** → „DEMO Autoservisas“ → atidarykite užklausą → pateikite sąmatą.
3. **Klientas** → byla → pažymėkite varnelę → „Patvirtinti sąmatą“.
4. **Servisas** → byla → „Reikia papildomo darbo“ → pridėkite eilutę ir nuotrauką.
5. **Klientas** → patvirtinkite arba atmeskite pakeitimą.
6. **Servisas** → įrodymai → „Užbaigti darbą“.
7. Antra nuomonė: iki patvirtinimo kliento byloje; atsakoma darbų lentoje kitu tiekėju.
8. Byloje → „Įrodymų suvestinė ginčui“ → spausdinti arba išsaugoti PDF.

## API serveris (atskiri duomenys nuo naršyklės)

```bash
npm run serveris -- demo
```

```bash
npm run serveris
```

Raktai ir pavyzdžiai – [docs/INTEGRACIJOS.md](docs/INTEGRACIJOS.md).

## Patikros

```bash
npm test
```

```bash
npm run build
```

Visas srautas naršyklėje 360×640 ekrane (pirmą kartą reikia `npx playwright install chromium`):

```bash
npm run e2e
```

## Sandara

| Aplankas | Kas jame |
|---|---|
| `src/domain/` | taisyklės: sumos, patvirtinimai, atranka, faktai (be sąsajos) |
| `src/app/` | komandos virš saugyklos, bendros naršyklei ir serveriui |
| `src/data/` | `Saugykla` sąsaja, IndexedDB ir atminties realizacijos, DEMO duomenys |
| `src/ui/` | kliento, darbų lentos, serviso ir suvestinės vaizdai |
| `src/integrations/` | `.ics`, CSV, būsimų integracijų sąsajos |
| `server/` | SQLite schema ir sluoksnis, API, webhook |
| `docs/` | [INTEGRACIJOS](docs/INTEGRACIJOS.md), [KO_REIKIA](docs/KO_REIKIA.md), [openapi.yaml](docs/openapi.yaml) |

## Svarbiausi apribojimai

- Sąsaja saugo duomenis tik šioje naršyklėje ir **nėra prijungta prie serverio**.
- Nėra prisijungimo: tiekėjas pasirenkamas iš sąrašo, todėl vaidmenų atskyrimas sąsajoje nėra apsauga.
- SMS ir el. laiškai nesiunčiami.
- Galutinę sumą įrašo pats tiekėjas; klientas gali nurodyti, kiek iš jo iš tikrųjų paprašė.
