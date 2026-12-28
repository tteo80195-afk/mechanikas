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
- [ ] GitHub repozitorija „mechanikas“ (dar nesukurta; kol kas tik vietinis git)

## Prototipo sprendimai (pakeiskite, jei netinka)

- „Patvirtina telefonu“ suprasta kaip patvirtinimas mygtuku telefono ekrane, matant sumą. SMS kodas ar parašas – vėlesniame etape.
- Patvirtinimas galioja tik tai sąmatos versijai, kurią klientas matė. Servisui pakeitus sąmatą, reikia tvirtinti iš naujo.
- Naujo patvirtinimo reikia, jei atsiranda nauja eilutė, kas nors brangsta, padidėja kiekis ar valandos, keičiasi pavadinimas ar dalies tipas, arba vėlinamas terminas. Grynas atpiginimas pritaikomas iš karto ir įrašomas žurnale.
- Atstumas skaičiuojamas tiesia linija tarp miestų centrų.
- Užbaigimo laiką įrašo sistema, ne servisas.
- Visos sumos saugomos centais (sveikais skaičiais).

## Patikrinti prieš paleidžiant (teisiniai ir faktiniai klausimai)

- *Patikrinti:* kaip vartotojams turi būti nurodomos kainos (PVM, galutinė kaina).
- *Patikrinti:* ar patvirtinimas mygtuku yra pakankamas sutarties ar jos pakeitimo įrodymas.
- *Patikrinti:* garantijos terminai ir pareigos remonto paslaugoms bei dalims (įskaitant naudotas).
- *Patikrinti:* klientų teisė susigrąžinti senas dalis ir atliekų tvarkymo reikalavimai.
- *Patikrinti:* asmens duomenų apsauga (BDAR): valstybinis numeris, telefonas, nuotraukos, saugojimo terminai.
- *Patikrinti:* atsakomybė už klientų komentarus ir jų moderavimo tvarka.
- *Patikrinti:* GPAIS sąrašo naudojimo sąlygos žymai „patikrinta“.

## Kas toliau (Etapas 2, siūlymas)

Serveris ir duomenų bazė, tikros paskyros ir teisės, SMS patvirtinimas, nuotraukų saugojimas serveryje su laiko žymomis, pranešimai, API.
