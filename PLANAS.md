# Mechanikas: planas

**Tikslas:** svetainė, kad autoservisai neapgaudinėtų klientų.

Tai ne dar vienas servisų katalogas (tokių jau yra, pvz., Nevažiuoja.lt, Paslaugos.lt), o skaidraus remonto įrankis:
kiekvienas darbas turi **remonto bylą**.

## Srautas

1. Klientas aprašo gedimą, įkelia nuotraukas, nurodo automobilį ir miestą.
2. Servisas pateikia sąmatą: diagnozė, kiekviena dalis (nauja originali / analogas / naudota), darbo valandos × įkainis, galiojimas.
3. Klientas patvirtina telefonu.
4. Kiekvienas papildomas darbas ar brangimas reikalauja naujo patvirtinimo su nuotrauka; rodomas skirtumas nuo pradinės sumos.
5. Įrodymai: nuotraukos prieš / po, dalies numeris, rida, ar grąžinti senas dalis.
6. Užbaigimas: galutinė suma automatiškai palyginama su patvirtinta, garantijos kortelė, automobilio istorija.
7. Antros nuomonės prašymas dėl sąmatos.
8. Ginčui: vienu mygtuku visų įrodymų suvestinė spausdinti.

## Sąžiningumo taisyklės

- Reitingas tik iš užbaigtų darbų ir rodo faktus (kiek darbų neviršijo sąmatos, kiek baigta laiku).
- Servisas turi teisę atsakyti.
- Platforma niekada nevadina serviso sukčiumi.
- Už vietą sąraše mokėti negalima.

## Vaidmenys (kas gali imti darbus)

| Vaidmuo | Ką gali |
|---|---|
| Autoservisas | sąmata, darbai, antra nuomonė |
| Mobilus mechanikas | sąmata, darbai, antra nuomonė |
| Diagnostikos specialistas | sąmata, darbai, antra nuomonė |
| Techninė pagalba / evakuatorius | sąmata, darbai, antra nuomonė |
| Dalių tiekėjas | tik siūlo dalis |

- Paskyra gauna žymą „patikrinta“ tik po rankinio patikrinimo viešame paslaugų teikėjų sąraše (GPAIS deklaracijos). *Patikrinti:* koks tai tiksliai sąrašas, ar jis viešas ir kam deklaracija privaloma.
- Darbų lentoje tiekėjas mato tik savo specializacijos ir atstumo užklausas.

## Integracijos

Pirmame etape paruošiamos tik sąsajos ir aprašas `docs/INTEGRACIJOS.md`:

- API ir webhook serviso programoms
- kalendorius (`.ics` veikia iš karto)
- sąskaitų CSV eksportas
- el. paštas / SMS
- vėliau: VIN dekodavimas, dalių katalogai, mokėjimai per licencijuotą teikėją (platforma pinigų nelaiko)

## Etapas 1 (dabar)

- [x] Veikiantis prototipas lietuviškai, pirmiausia telefonui
- [x] TypeScript + Vite, be serverio, duomenys naršyklėje
- [x] Duomenų sluoksnis atskirtas (`src/data/saugykla.ts`), kad vėliau būtų galima prijungti duomenų bazę
- [x] Kliento, serviso ir darbų lentos vaizdai, visas srautas 1–8
- [x] Demonstraciniai servisai aiškiai išgalvoti ir pažymėti „DEMO“; jokių tikrų įmonių ar sugalvotų atsiliepimų apie jas
- [x] Jokių išgalvotų „rinkos kainų“
- [x] Teisiniai teiginiai neteikiami kaip faktai, pažymėti „patikrinti“
- [x] Testai sumų skaičiavimui ir patvirtinimo logikai
- [x] Patikra telefono ekrane 360×640
- [x] GitHub repozitorija „mechanikas“

## Padaryta po 1 etapo

- [x] Kliento duomenų eksportas, trynimas ar nuasmeninimas, atsarginė kopija ([docs/DUOMENYS.md](docs/DUOMENYS.md))
- [x] Garantinis kreipinys po užbaigto darbo: klientas praneša, servisas atsako, viskas byloje
- [x] Įdiegiama telefone, naršyklės režimu veikia be ryšio
- [x] Aiški žyma „Laukia jūsų patvirtinimo“
- [x] Serverio ir sąsajos saugumo bei prieinamumo patikros
- [x] Vairuotojo savarankiška byla: veikia su bet kuriuo servisu
- [x] Sąmatų palyginimas (be „geriausios“), senų dalių susigrąžinimas, žadėta garantija sąmatoje
- [x] Neišsiųsta forma išlieka pereinant tarp vaizdų (atmintyje, iki puslapio perkrovimo)
- [x] Patikrinta: du skirtukai, 8 didelės nuotraukos viename įraše, pilna saugykla (`e2e/patvarumas.mjs`)

## Prototipo sprendimai (pakeiskite, jei netinka)

- „Patvirtina telefonu“ suprasta kaip patvirtinimas mygtuku telefono ekrane, matant sumą. SMS kodas ar parašas – vėlesniame etape.
- Patvirtinimas galioja tik tai sąmatos versijai, kurią klientas matė. Servisui pakeitus sąmatą, reikia tvirtinti iš naujo.
- Naujo patvirtinimo reikia, jei atsiranda nauja eilutė, kas nors brangsta, padidėja kiekis ar valandos, keičiasi pavadinimas ar dalies tipas, arba vėlinamas terminas. Nuotrauka privaloma papildomam darbui ir brangimui.
- Patvirtinimo reikia ir mažinant darbo apimtį (išbraukta eilutė, mažesnis kiekis ar valandos), nuotraukos nereikia. Iš karto, be patvirtinimo, pritaikomas tik kainos ar įkainio sumažinimas (ir paankstinta data).
- Atstumas skaičiuojamas tiesia linija tarp miestų centrų.
- Užbaigimo laiką įrašo sistema, ne servisas.
- Garantinį kreipinį uždaro tik klientas. Pranešti galima ir pasibaigus serviso nurodytam terminui (programa nesprendžia, ar garantija taikoma).
  Vienu metu – vienas atviras kreipinys byloje.
- Savarankiška byla visada lieka tik telefone (ir serverio režime). Įrašai tik pridedami; klaidingas atšaukiamas, bet lieka matomas.
  Sutikus su darbu be kainos, programa neteigia, kad paprašyta per daug.
- Suteikus trumpesnę garantiją, nei žadėta sąmatoje, darbą užbaigti leidžiama, bet tai aiškiai parodoma (kaip ir viršyta suma).
- Visos sumos saugomos centais (sveikais skaičiais).

## Patikrinti prieš paleidžiant (teisiniai ir faktiniai klausimai)

- *Patikrinti:* kaip vartotojams turi būti nurodomos kainos (PVM, galutinė kaina).
- *Patikrinti:* ar patvirtinimas mygtuku yra pakankamas sutarties ar jos pakeitimo įrodymas.
- *Patikrinti:* garantijos terminai ir pareigos remonto paslaugoms bei dalims (įskaitant naudotas).
- *Patikrinti:* klientų teisė susigrąžinti senas dalis ir atliekų tvarkymo reikalavimai.
- *Patikrinti:* asmens duomenų apsauga (BDAR): valstybinis numeris, telefonas, nuotraukos, saugojimo terminai.
- *Patikrinti:* atsakomybė už klientų komentarus ir jų moderavimo tvarka.
- *Patikrinti:* GPAIS sąrašo naudojimo sąlygos žymai „patikrinta“.

## Etapai 2–4

*Pradiniame plane buvo aprašytas tik 1 etapas. Žemiau – mano siūlomas suskirstymas iš to, kas plane paminėta kaip „vėliau“; pakeiskite, jei įsivaizdavote kitaip.*

### Etapas 2: serveris ir duomenų bazė

- [x] Duomenų bazės schema (`server/schema.sql`) ir saugyklos sluoksnis (SQLite)
- [x] API serviso programoms ir klientui, raktai, aprašas `docs/openapi.yaml`
- [ ] Paskyros ir prisijungimas (reikia sprendimo)
- [x] Sąsajos prijungimas prie vietinio serverio su raktais (pasirenkamas režimas)
- [ ] Sąsaja su tikromis paskyromis (po sprendimo)
- [ ] Hostingas ir domenas (reikia paskyros)

### Etapas 3: integracijos

- [x] Kalendorius `.ics`
- [x] Sąskaitų CSV eksportas
- [x] Webhook (vietoje, be pakartojimų)
- [x] Pranešimų eilė klientui
- [ ] SMS ir el. pašto siuntimas (reikia teikėjo)

### Etapas 4: išoriniai duomenys ir mokėjimai

- [x] Sąsajos VIN dekodavimui, dalių katalogams, mokėjimams; VIN formato patikra
- [ ] VIN dekodavimas (mokama paslauga)
- [ ] Dalių katalogai (licencija)
- [ ] Mokėjimai per licencijuotą teikėją (sutartis; platforma pinigų nelaiko)

Ko tam reikia – [docs/KO_REIKIA.md](docs/KO_REIKIA.md).
