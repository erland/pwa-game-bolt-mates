# Bolt Mates

Rutnätsbaserat samarbetspussel: två små robotar får igång en nedstängd fabrik.
Spelet byggs för Apple TV (`tvos/`). Webbprototypen (PWA) finns kvar för att prova banor och
regler; båda kör samma spelkärna.

Spela: https://erland.github.io/tvos-game-bolt-mates/

## Tips för nya spelare

Korta tips visas under banan, ett i taget, tills man gjort det de beskriver eller kört en stund.
De visas en gång. **Så spelar man** i menyn sammanfattar reglerna och kan visa tipsen igen.

## Kontroller i webbversionen

| | Handkontroll | Tangentbord | Touch |
|---|---|---|---|
| Gå | styrkors / spak | pilar / WASD | svep från roboten, eller tryck dit |
| Använd modul | A | mellanslag, E eller Enter | tryck på den valda roboten, eller Använd |
| Byt robot | X, Y, L1, R1 | Tab / Q | tryck på den andra roboten, eller Byt robot |
| Börja om | Share/View | R | Börja om |
| Meny | Menu/Options | Esc | Meny |

Ett tryck i en ny riktning vänder bara roboten; tryck igen, eller håll in, för att gå. På
teleporten skickar **Använd** dig, och vänd mot den det som står där.

Ett svep som börjar på en robot kör just den, och väljer den om man spelar ensam. Ett svep någon
annanstans kör den valda. Ett tryck en bit bort kör den valda roboten rakt fram dit, längs den längsta
riktningen, tills något stoppar. Den knuffar lådor på vägen och kör rakt in i eld och laser, så se upp.
Med två spelare kan man också svepa från eller trycka på en robot för att styra just den, och ett
tryck en bit bort kör den som står i samma rad eller kolumn.
Styrkors och knappar på skärmen är dolda, men kan slås på i menyn (**Skärmknappar**).
Två spelare kräver två anslutna handkontroller. Först då går antalet spelare att välja i menyn, och
den första styr robot 1 och den andra robot 2. Kopplas en ifrån spelar man ensam tills den är
tillbaka. Webbläsaren ser en handkontroll först när man har tryckt på en knapp på den. Skärmknapparna
visas bara för en spelare.

Raden under spelplanen visar vilken modul varje robot har, och om den är liten eller buren.

## Ljud

Ljudeffekterna slås av och på med **Ljud** i menyn. I webbläsaren hörs de först efter ett tryck
eller en tangent (det räcker inte med handkontrollen), och en iPhone i ljudlöst läge är tyst.

## Apple TV

Du behöver en Mac med **Xcode 16 eller senare** och ett Apple-ID. Node behövs inte för att bygga appen.

### En gång

1. Öppna `tvos/BoltMates.xcodeproj`. Ladda ner tvOS-plattformen om Xcode ber om det
   (**Settings → Components**).
2. Lägg till ditt Apple-ID under **Xcode → Settings → Accounts**.
3. Projektet är inställt på ett visst team (**Signing & Capabilities**) och bundle-ID:t
   `info.isaksson.erland.BoltMates`. Bygger du med ett annat konto, välj ditt eget **Team** och ett
   eget bundle-ID.
4. Para ihop Apple TV:n. Mac och TV ska vara på samma nätverk. På TV:n: öppna
   **Inställningar → Fjärrkontroller och enheter → Fjärrappen och enheter** och låt skärmen vara framme.
   I Xcode: **Window → Devices and Simulators**, välj din Apple TV, **Pair**, och skriv in koden.
5. Om TV:n ber om det: slå på **Utvecklarläge** (Inställningar → Integritet och säkerhet) och starta om.

### Bygg och kör

Välj din Apple TV som mål högst upp i Xcode och tryck **⌘R**. **⌘U** kör testerna.
En simulator går också bra för att se grafiken, men prova styrningen på en riktig Apple TV.

Hackar något? Lägg till `-timing YES` under **Product → Scheme → Edit Scheme → Run → Arguments**,
så visar ett Debug-bygge mätvärden för den senaste sekunden: längsta bildrutan (17 ms vid 60 Hz, 20 ms
vid 50 Hz), långsammaste steget, längsta stoppet mellan två rörelser, tiden mellan stegen och vilket
styrdon som användes.

Med ett gratis Apple-ID slutar appen att starta efter sju dagar; kör den från Xcode igen.
Med ett betalt utvecklarkonto håller den ett år.

### Kontroller på Apple TV

| | Handkontroll | Siri-fjärrkontrollen |
|---|---|---|
| Gå | styrkors / vänster spak | klicka i kanten (upp, ner, vänster, höger) |
| Använd modul | A | klicka i mitten |
| Byt robot | X, Y, L1, R1 | Spela/Paus |
| Börja om | Share/View | i menyn |
| Meny | Menu/Options | Bakåt/Meny |

Två spelare: välj **Spelare: 2** i menyn. Valet visas när två styrdon är anslutna; en handkontroll
plus fjärrkontrollen räcker.
Para handkontroller med TV:n under **Inställningar → Fjärrkontroller och enheter → Bluetooth**.

## Utveckling

```sh
npm install
npm run dev      # lokal server
npm test         # regler + att varje bana går att lösa
npm run build    # produktionsbygge i dist/
npm run build:core  # spelkärnan till tvOS-appen (checka in resultatet)
```

## Publicering

Vid varje push testar och bygger GitHub Actions på Linux: regler, banor, webben och att `core.js`
är aktuell och klarar alla banor. Push till `main` publicerar till GitHub Pages.

tvOS-appen byggs på macOS (`.github/workflows/tvos.yml`) bara när Swift-koden eller det den läser
har ändrats (`tvos/`, `src/native/`, `src/core/types.ts`), vid release (en tagg `v*`, t.ex. `v0.2`)
och för hand under **Actions → tvOS → Run workflow**. Skärmbilder från simulatorn tas bara vid
release och när man kryssar i **Take screenshots** vid en körning för hand; de sparas som artefakten
*screenshots*. Ibland saknar GitHub lediga macOS-maskiner: jobbet avbryts då efter 15
minuter utan att ha startat, och går att köra om med **Re-run failed jobs**.

En gång måste Pages slås på: **Settings → Pages → Source: GitHub Actions**.

Teknik, regler och nya banor: se [docs/design.md](docs/design.md).
