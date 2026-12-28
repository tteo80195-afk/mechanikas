# Integracijos

| Integracija | Būsena | Kur |
|---|---|---|
| Kalendorius `.ics` | veikia | `src/integrations/ics.ts`, mygtukai sąsajoje, `GET /api/kalendorius.ics` |
| Sąskaitų CSV eksportas | veikia | `src/integrations/csv.ts`, „Servisas“ skirtukas, `GET /api/saskaitos.csv` |
| API serviso programoms | veikia vietoje | `server/api.ts`, aprašas [openapi.yaml](openapi.yaml) |
| Webhook | veikia vietoje, be pakartojimų | `server/pranesimai.ts` |
| El. paštas / SMS | tik eilė ir sąsaja | lentelė `pranesimai`, `PranesimuSiuntejas` |
| VIN dekodavimas | tik formato patikra ir sąsaja | `VinDekoderis` |
| Dalių katalogai | tik sąsaja | `DaliuKatalogas` |
| Mokėjimai | tik sąsaja | `MokejimuTeikejas` |

Sąsajos aprašytos `src/integrations/sasajos.ts`.

## API serviso programoms

```bash
npm run serveris -- demo
```

```bash
npm run serveris -- raktas demo-servisas
```

```bash
npm run serveris
```

Raktas parodomas tik vieną kartą (bazėje lieka jo SHA-256 santrauka):

```bash
curl -H "Authorization: Bearer RAKTAS" http://127.0.0.1:8787/api/lenta
```

Yra dviejų rūšių raktai:

- **serviso raktas** – išduodamas komanda `raktas`;
- **kliento raktas** – grąžinamas sukūrus bylą (`POST /api/bylos`) ir galioja tik tai bylai.

Raktų atšaukimo ir galiojimo termino dar nėra.

## Žyma „patikrinta“

Ją suteikia tik platformos administratorius komanda, po rankinio patikrinimo. Nei sąsajoje, nei API tokios galimybės nėra.

```bash
npm run serveris -- patikrinti TIEKEJO_ID "Kas tikrino" "Šaltinis" "Rastas įrašas"
```

## Webhook

`PUT /api/webhook {"url": "https://..."}` grąžina paslaptį. Webhook siunčiamas tik tol, kol galioja jį užregistravęs
raktas: atšaukus ar pasibaigus raktui, registruokite iš naujo su nauju. Kiekvienas pranešimas yra `{"ivykis","bylaId","laikas"}`,
be asmens duomenų; daugiau informacijos gavėjas pasiima per API su savo raktu.

Parašo tikrinimas (Node):

```js
const tikras = 'sha256=' + createHmac('sha256', paslaptis)
  .update(`${req.headers['x-mechanikas-timestamp']}.${kunas}`).digest('hex');
// lyginti su X-Mechanikas-Signature per crypto.timingSafeEqual; seną laiką atmesti
```

Kuriant vietoje, `http://localhost` adresą leidžia `MECHANIKAS_VIETINIAI_WEBHOOK=1`.

## Kalendorius

Vykdomam darbui – visos dienos įvykis nuo patvirtinimo iki žadėtos pabaigos. Užbaigtam – garantijų pabaigos dienos.
Tai failo atsisiuntimas, ne gyva prenumerata.

## CSV

Kabliataškiu skiriami stulpeliai, dešimtainis kablelis, UTF-8 su BOM. Tai duomenys apskaitai, **ne sąskaita faktūra**
(*patikrinti:* privalomi sąskaitos rekvizitai ir i.SAF reikalavimai).
