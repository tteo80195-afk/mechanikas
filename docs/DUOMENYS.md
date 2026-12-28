# Kliento duomenys: kas saugoma, kiek ir kaip ištrinama

Tai prototipo aprašas, ne privatumo politika. Visi teisiniai teiginiai – **patikrinti** prieš naudojant su tikrais žmonėmis.

## Kas saugoma

| Duomenys | Kam matoma |
| --- | --- |
| Vardas, telefonas, valstybinis numeris | Klientui ir tik tam tiekėjui, kurio sąmatą klientas patvirtino |
| VIN | Kaip ir numeris |
| Gedimo aprašymas ir nuotraukos | Tiekėjams, kuriems byla rodoma darbų lentoje |
| Įrodymų nuotraukos, rida, dalių numeriai | Klientui ir darbą atliekančiam tiekėjui |
| Garantinis kreipinys, jo nuotraukos ir žinutės | Klientui ir darbą atlikusiam tiekėjui |
| Komentaras ir tiekėjo atsakymas | Viešai, be vardo ir automobilio duomenų |

Nuotraukose gali būti veidų, dokumentų ar numerių. Serveris pašalina nuotraukos metaduomenis (vietą, aparatą), bet ne tai, kas matyti vaizde.

## Kur

- Naršyklės režimas: tik šios naršyklės saugykla. Kopijos failas – ten, kur jį išsaugojo klientas.
- Serverio režimas: SQLite failas serveryje ir jo atsarginės kopijos (`npm run serveris -- kopija`).

## Savarankiškos vairuotojo bylos

Serviso pavadinimas ir telefonas, automobilis, įrašai, sumos ir nuotraukos saugomi **tik šioje naršyklėje**, serveriui
nesiunčiami ir niekam nerodomi. Jos patenka į atsarginę kopiją, ištrinamos po vieną arba kartu su visais naršyklės duomenimis.
Serviso telefonas ir vardas yra trečiojo asmens duomenys (**patikrinti**, ar vairuotojui asmeniniam naudojimui to užtenka).

## Ką gali klientas

- **Atsisiųsti bylos duomenis** (bylos apačioje, „Mano duomenys“): visa byla su nuotraukomis, JSON.
- **Ištrinti bylą**, kol darbas nesutartas: dingsta byla, nuotraukos, gautos sąmatos, raktai ir neišsiųsti pranešimai.
- **Ištrinti asmens duomenis** užbaigtoje byloje: dingsta vardas, telefonas, numeris, VIN, laisvas tekstas,
  komentaras, garantiniai kreipiniai, nuotraukos ir žurnalas. Lieka eilučių pavadinimai, sumos, datos, rida, dalių numeriai ir garantijos sąlygos,
  nes iš jų skaičiuojami tiekėjo faktai ir jie yra tiekėjo atlikto darbo įrašas (**patikrinti**, ar to pakanka ir ar leidžiama).
- **Vykdomos** bylos ištrinti negalima, kol darbas neužbaigtas (**patikrinti**).
- Naršyklės režime – visų duomenų **atsarginė kopija ir atkūrimas**.

## Ko trynimas nepasiekia

- Atsarginių kopijų, padarytų anksčiau: jas reikia trinti atskirai. Atkūrus seną kopiją, ištrinti duomenys grįžtų.
- To, ką tiekėjas jau pamatė, nusirašė ar gavo per API, webhook ar CSV.
- Teksto, kurį tiekėjas pats įrašė į eilučių pavadinimus ar garantijos sąlygas.

## Saugojimo terminai

Automatinio trynimo **nėra**. Terminus turi nustatyti platformos savininkas (žr. `docs/KO_REIKIA.md`). Siūlymas apsvarstyti:

| Kas | Siūlomas terminas | Pastaba |
| --- | --- | --- |
| Byla, dėl kurios nesutarta | 6 mėn. po paskutinio veiksmo | **patikrinti** |
| Užbaigta byla | garantijos terminas ir ginčo pareiškimo laikas | **patikrinti** teisės aktų terminus, taip pat buhalterinius |
| Serverio atsarginės kopijos | 30 dienų | **patikrinti** |
| Pranešimų eilė | 30 dienų po išsiuntimo | **patikrinti** |
