# mechanikas
mechanikas

Skaidraus automobilio remonto įrankis: kiekvienas darbas turi **remonto bylą** – sąmatą, kliento patvirtinimus,
nuotraukas, galutinės sumos palyginimą, garantiją ir suvestinę ginčui. Planas: [PLANAS.md](PLANAS.md).

> Prototipas. Visi tiekėjai su žyma **DEMO** yra išgalvoti. Teisiniai klausimai pažymėti „patikrinti“.

## Kaip atrodo

| Pradžia | Sąmata klientui | Papildomas darbas |
|---|---|---|
| <img src="docs/ekranai/pradzia.png" width="240" alt="Pradinis puslapis"> | <img src="docs/ekranai/samata-klientui.png" width="240" alt="Gauta sąmata laukia patvirtinimo"> | <img src="docs/ekranai/pakeitimas-klientui.png" width="240" alt="Papildomo darbo prašymas su nuotrauka ir skirtumu"> |
| **Sąmatų palyginimas** | **Servisas be programos** | **Vairuotojo suvestinė** |
| <img src="docs/ekranai/samatu-palyginimas.png" width="240" alt="Dviejų sąmatų palyginimo lentelė"> | <img src="docs/ekranai/savarankiska-byla.png" width="240" alt="Vairuotojo įrašai: sutarta suma, sąskaita ir skirtumas"> | <img src="docs/ekranai/savarankiska-suvestine.png" width="240" alt="Vairuotojo įrašų suvestinė ginčui"> |
| **Garantijos kortelė** | **Garantinis kreipinys** | **Suvestinė ginčui** |
| <img src="docs/ekranai/garantijos-kortele.png" width="240" alt="Garantijos kortelė"> | <img src="docs/ekranai/garantinis-kreipinys.png" width="240" alt="Garantinis kreipinys"> | <img src="docs/ekranai/suvestine.png" width="240" alt="Įrodymų suvestinė"> |

## Kas veikia ir kas ne

**Veikia:**

- **su bet kuriuo servisu, net jei jis programa nesinaudoja:** vairuotojas įsirašo sutartą sumą ir sąmatos nuotrauką,
  automobilio perdavimą, papildomų darbų siūlymus ir atsakymus, sąskaitą; mato skirtumą ir spausdina suvestinę.
  Tai jo paties įrašai, servisas jų nepatvirtina, ir niekam kitam jie nerodomi;
- sąmatų palyginimas, prašymas grąžinti senas dalis, žadėtos garantijos palyginimas su suteikta;
- visas remonto bylos kelias: gedimas → sąmata → patvirtinimas → pakeitimai su nuotrauka → įrodymai → užbaigimas →
  garantija → garantinis kreipinys → suvestinė ginčui;
- antra nuomonė, dalių pasiūlymai, faktai apie tiekėją iš užbaigtų darbų;
- pusiau užpildyta forma išlieka nuėjus į kitą vaizdą ir grįžus; nepavykus įrašyti (pvz., pilna saugykla), tai pasakoma,
  o įvestis ir nuotraukos lieka formoje. Uždarius ar perkrovus puslapį neišsiųsta forma dingsta;
- žyma „Laukia jūsų patvirtinimo“ pradžios ekrane, sąraše ir byloje;
- įdiegiama telefone ir naršyklės režimu veikia be ryšio;
- kliento duomenų atsisiuntimas, trynimas ar nuasmeninimas, atsarginė kopija;
- vietinis API serveris (SQLite, raktai, webhook) ir serverio režimas sąsajoje; `.ics`, CSV.

**Neveikia (dar nėra):**

- tikrų paskyrų ir prisijungimo – naršyklės režime tiekėjas pasirenkamas iš sąrašo;
- SMS, el. laiškų ir „push“ pranešimų – apie naują sąmatą ar kreipinį sužinoma tik atidarius programą;
- viešo serverio: duomenys tarp kliento ir serviso telefonų šiuo metu nekeliauja;
- mokėjimų, VIN dekodavimo, dalių katalogų.

Ko reikia, kad tai atsirastų – [docs/KO_REIKIA.md](docs/KO_REIKIA.md).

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

Atidarykite rodomą adresą (paprastai <http://localhost:5173>). Pradiniame puslapyje paaiškinta, kaip tai veikia.

**Telefone** (tame pačiame Wi-Fi tinkle) – paleiskite taip ir atidarykite rodomą „Network“ adresą:

```bash
npm run dev -- --host
```

## Kaip išbandyti visą srautą

**Servisas, kuris programa nesinaudoja:** pradžios ekrane „Atiduodu automobilį į servisą“.

**Servisas programoje** (viename naršyklės lange esate ir klientas, ir tiekėjas):

1. **Klientas** → „Aprašyti gedimą“ (miestas Kaunas, sritis Stabdžiai).
2. **Darbų lenta** → „DEMO Autoservisas“ → atidarykite užklausą → pateikite sąmatą.
3. **Klientas** → byla → pažymėkite varnelę → „Patvirtinti sąmatą“.
4. **Servisas** → byla → „Reikia papildomo darbo“ → pridėkite eilutę ir nuotrauką.
5. **Klientas** → patvirtinkite arba atmeskite pakeitimą.
6. **Servisas** → įrodymai → „Užbaigti darbą“.
7. Antra nuomonė: iki patvirtinimo kliento byloje; atsakoma darbų lentoje kitu tiekėju.
8. Byloje → „Įrodymų suvestinė ginčui“ → spausdinti arba išsaugoti PDF.
9. Po užbaigimo: **Klientas** → byla → „Pranešti servisui apie gedimą“; **Servisas** → byla → atsakykite.

## Vietinis API serveris ir serverio režimas (nebūtina)

Numatytasis režimas – duomenys tik naršyklėje. Serverio režimas skirtas bandymams su bendra SQLite baze.

```bash
npm run serveris -- demo
```

```bash
npm run serveris -- raktas demo-servisas
```

```bash
npm run serveris
```

Kitame terminale paleiskite `npm run dev`, atidarykite **Klientas → „Vietinis serveris (bandymams)“**,
paspauskite „Jungtis“ ir įklijuokite tiekėjo raktą. Kliento raktas atsiranda pats sukūrus bylą.
Sąsaja API pasiekia per tą patį adresą (`/api`, Vite tarpininkas), o raktai keliauja tik `Authorization` antraštėje.
Raktų galiojimas ir atšaukimas, atsarginė kopija (kopijoje yra asmens duomenų):

```bash
npm run serveris -- raktai
```

```bash
npm run serveris -- atsaukti-rakta RAKTO_ID
```

```bash
npm run serveris -- kopija
```

Atkūrimas: sustabdykite serverį ir nurodykite kopiją, pvz. `MECHANIKAS_DB=kopijos/FAILAS.db npm run serveris`.

Serveris klauso tik `127.0.0.1`; viešai jo nestatykite, kol neatlikta tai, kas surašyta [docs/KO_REIKIA.md](docs/KO_REIKIA.md).

API ir webhook aprašas – [docs/INTEGRACIJOS.md](docs/INTEGRACIJOS.md).
Kliento duomenų eksportas, trynimas ir saugojimas – [docs/DUOMENYS.md](docs/DUOMENYS.md).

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

Šio puslapio ekrano kopijos atnaujinamos taip:

```bash
npm run ekranai
```

Įdiegimą ir veikimą be ryšio galima išbandyti tik su surinkta programa (`npm run build`, tada `npm run preview`)
per `localhost` arba HTTPS.

Vieno failo versija privačiai peržiūrai ribotame rėmelyje (be spausdinimo, atsisiuntimo ir darbo be ryšio):

```bash
npm run perziura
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
| `docs/` | [INTEGRACIJOS](docs/INTEGRACIJOS.md), [DUOMENYS](docs/DUOMENYS.md), [KO_REIKIA](docs/KO_REIKIA.md), [openapi.yaml](docs/openapi.yaml) |

## Svarbiausi apribojimai

- Numatytuoju režimu duomenys yra tik šioje naršyklėje.
- Nėra tikro prisijungimo: naršyklės režime tiekėjas pasirenkamas iš sąrašo (tai ne apsauga), serverio režime – tik raktai.
- SMS ir el. laiškai nesiunčiami.
- Galutinę sumą įrašo pats tiekėjas; klientas gali nurodyti, kiek iš jo iš tikrųjų paprašė.
