# Ko reikia toliau

Čia tai, ko nepadariau, nes reikia jūsų sprendimo, paskyros ar mokamos paslaugos.

## Trumpai: ko reikia iš jūsų, pagal svarbą

1. **Išbandyti telefone** (iPhone ir Android): įdiegti, sukurti bylą, fotografuoti kamera. Tai patikrinta tik naršyklėje, ne tikruose įrenginiuose.
2. **Parodyti 2–3 vairuotojams** „Atiduodu automobilį į servisą“ ir pažiūrėti, ar jie tai užpildytų tikro apsilankymo metu. Tai svarbiausias bandymas: jam nereikia nei servisų, nei serverio.
3. **Nuspręsti, ar skelbti internete** (GitHub Pages). Be to kiti programos neišbandys.
4. Sprendimai lentelėje žemiau – pirmiausia prisijungimas ir kas yra platformos valdytojas.

## Jūsų sprendimai

| Klausimas | Kodėl svarbu | Mano siūlymas |
|---|---|---|
| Kaip žmonės prisijungia? (SMS kodas, el. pašto nuoroda, slaptažodis, el. parašas) | Be to sąsajos negalima prijungti prie serverio, o patvirtinimas neįrodo, kas jį paspaudė | SMS kodas klientui, el. paštas servisui |
| Ar patvirtinimas mygtuku pakankamas? | Tai visos sistemos esmė ginčo atveju | Pasiklausti teisininko; bent SMS kodas |
| Kas yra platformos valdytojas (įmonė, asmuo)? | Privatumo politika, sąlygos, atsakomybė | Nuspręsti prieš renkant tikrus duomenis |
| Kas ranka tikrina tiekėjus ir kada žyma nuimama? | Žymos „patikrinta“ vertė | Raštiška tvarka ir patikrinimo galiojimo terminas |
| Kiek laiko saugomos bylos ir nuotraukos? Kaip trinama kliento prašymu? | BDAR. Dabar bazė neleidžia trinti žurnalo ir nuotraukų | Terminas + atskira administratoriaus trynimo procedūra |
| Kaip uždirbama? | Už vietą sąraše mokėti negalima | Abonementas servisų programoms |
| Kodo licencija | Repozitorija vieša, be licencijos kiti teisės naudoti neturi | Jei norite apsaugoti, palikti be licencijos |
| Ar skelbti prototipą internete (pvz., GitHub Pages)? | Bus matomas visiems | Įjungti, kai peržiūrėsite tekstus |

## Paskyros, raktai, mokamos paslaugos

| Kas | Kam | Pastaba |
|---|---|---|
| Serveris (hostingas) ir domenas | API ir bendri duomenys tarp klientų ir servisų | Duomenys ES |
| SMS ir el. pašto teikėjas | pranešimai, patvirtinimo kodai | mokama |
| Nuotraukų saugykla | dabar nuotraukos yra duomenų bazėje | reikės augant |
| VIN dekodavimo paslauga | automobilio duomenys pagal VIN | dažniausiai mokama |
| Dalių katalogo prieiga | dalių numeriai ir suderinamumas | licencija |
| Licencijuotas mokėjimų teikėjas | mokėjimai, platformai nelaikant pinigų | sutartis |

Raktų nedėkite į repozitoriją – ji vieša. Jiems skirtos aplinkos arba hostingo „secrets“ nuostatos.

## Patikrinti su teisininku ar oficialiuose šaltiniuose

Sąrašas – [PLANAS.md](../PLANAS.md#patikrinti-prieš-paleidžiant-teisiniai-ir-faktiniai-klausimai).

## Techniniai darbai prieš tikrus vartotojus (galiu padaryti, kai bus sprendimai)

- Tikros paskyros. Serverio režimas sąsajoje veikia su raktais; raktai laikomi naršyklės `localStorage`.
- Disko vieta: bylą be rakto gali sukurti bet kas (30 per val. vienam IP, iki 16 MB nuotraukų). Viešai reikia patvirtinimo (pvz., SMS) ir bendros kvotos.
- Darbų lenta, CSV ir nuotraukų panaudojimo patikra skaito visas bylas – dideliam kiekiui reikės tikrų užklausų į bazę.
- HTTPS per tarpinį serverį. Dažnio ribos atmintyje (vienas procesas); keliems serveriams reikės bendros saugyklos.
- Webhook pakartojimai ir apsauga nuo DNS perrišimo (riboti serverio išeinantį tinklą).
- Automatinės, šifruotos kopijos į kitą vietą (rankinė `kopija` komanda jau yra); perėjimas prie PostgreSQL, jei reikės.
- Komentarų moderavimas: dabartinis žodžių filtras tik pirmas barjeras.

## Sąžiningumo taisyklės: jūsų sprendimai (iš nepriklausomos peržiūros)

Šios spragos atkartotos, bet jų taisymas keičia produkto taisykles, todėl nedaryta:

1. **Neužbaigta byla nepatenka į faktus.** Servisas, pavėlavęs ar paėmęs daugiau, gali tiesiog nespausti „Užbaigti“, o klientas tada negali nei įrašyti sumos, nei komentuoti. Siūlymas: praėjus terminui leisti klientui įrašyti „automobilį atsiėmiau, sumokėjau X“ arba viešai rodyti „patvirtinta, terminas praėjo, neužbaigta“.
2. **Kliento delsimas atsakyti į pakeitimą skaičiuojamas kaip serviso vėlavimas** (neatsakius darbo užbaigti negalima). Siūlymas: laukimo laiką pridėti prie termino.
3. **Praleistą terminą galima pavėlinti su kliento sutikimu** ir darbas skaičiuojamas „laiku“. Siūlymas: atskiras faktas „baigta iki pradinio termino“.
4. **Kliento paprašytą sumą galima keisti bet kada ir daug kartų**, o servisas po savo atsakymo į tai atsakyti nebegali. Siūlymas: įrašyti vieną kartą ir leisti atskirą atsakymą.
5. **Servisas gali pats sau susikurti darbų istoriją**, apsimetęs klientu. Kol klientas nepatikrinamas (pvz., SMS kodu), viešų faktų skelbti realiems servisams negalima.
6. **Antrą nuomonę gali rašyti ir konkurentas, pateikęs sąmatą tai pačiai bylai.** Reikia nuspręsti, ar tai leisti.
7. **Raktų galiojimo terminai** – dabar tiekėjo raktas galioja 365 d., bylos raktas 730 d. (garantija gali būti ilgesnė). Nuspręskite, ar tiek tinka ir kaip klientas gautų naują raktą (dabar išduoda tik administratorius komanda).
8. **Užklausų ribos** (600/min, 20 blogų raktų/min, 30 naujų bylų/val. vienam IP) parinktos bandymams. Už tarpininko ar bendro tinklo visi turės tą patį IP – prieš viešą paleidimą reikia nurodyti patikimą tarpininką.

## Savarankiška vairuotojo byla

- *Patikrinti su teisininku:* kiek tokie paties vairuotojo įrašai ir SMS sveria ginče; ar pokalbio telefonu galima nefiksuoti kitaip.
- Įrašai yra tik telefone: pametus jį be atsarginės kopijos, dingsta. Automatinės kopijos reikalautų paskyrų ir serverio.
- **Išbandyti tikrame telefone (ypač iPhone):** kelios nuotraukos iš kameros iš eilės, pilna atmintis, programos uždarymas
  pildant formą. Automatiškai tikrinta tik Chromium naršyklėje, pilna saugykla imituota.
- Labai daug nuotraukų (šimtai MB) gali netilpti į vieną atsarginės kopijos failą – programa tai pasako, bet tada
  reikėtų kopijos dalimis.
- **Jūsų sprendimas:** ar vėliau leisti servisui patvirtinti vairuotojo įrašą (pvz., nuoroda žinutėje). Tam reikia viešo serverio.

## Garantiniai kreipiniai

- Be SMS ar el. pašto servisas apie kreipinį sužino tik atidaręs programą (serverio režime – dar per webhook `garantinis.pranesta`).
- *Patikrinti:* per kiek laiko servisas privalo atsakyti ir ar programa turėtų skaičiuoti „neatsakyta“.
- **Jūsų sprendimas:** ar rodyti viešai, kiek kreipinių servisas gavo ir kiek priėmė. Dabar nerodoma: kreipinys dar neįrodo, kad darbas buvo blogas.

## Kliento duomenys (žr. DUOMENYS.md)

- [ ] **Jūsų sprendimas:** saugojimo terminai ir ar trinti automatiškai.
- [ ] **Jūsų sprendimas:** ką palikti nuasmenintoje užbaigtoje byloje (dabar – eilutės, sumos, datos, rida, garantija).
- [ ] *Patikrinti su teisininku:* BDAR teisė reikalauti ištrinti, kai byla reikalinga ginčui ar buhalterijai; ar vykdomos bylos trynimą galima atidėti.
- [ ] Privatumo pranešimas ir duomenų valdytojo kontaktai – reikia juridinio asmens.

