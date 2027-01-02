# Teknik och design

## Koncept

Rutnätsbaserat samarbetspussel, Sokoban-inspirerat, med enkel grafik. Två små robotar får igång
en nedstängd fabrik: få kraftcellerna på plats och ta er till varsin utgång.

- 1–2 spelare. Ensam växlar man robot med en knapp.
- Två spelare kräver varsitt styrdon: två handkontroller, eller på Apple TV en handkontroll och
  fjärrkontrollen. Annars erbjuds inte valet. Man delar varken tangentbord eller pekskärm.
- Ingen ångra: ett misstag rättas genom att börja om banan. Ångra fanns först, men gjorde spelet för
  enkelt och mer komplicerat.
- Målplattform är Apple TV. Det normala är handkontroll, men det går även att spela med Siri-fjärrkontrollen.

### Moduler

En modul per robot, och vilka de får varierar mellan banorna. Knappen som använder modulen heter **Använd**.

| Modul | Verkan | Finns |
|---|---|---|
| Magnet | drar lådor | ja |
| Kolv | skjuter lådor flera rutor, tills de tar emot | ja |
| Lykta | lyser fram dolda golv, alltid tänd | ja |
| Isstråle | fryser golv och gropar | ja |
| Lyft | bär medspelaren över hinder | ja |

**Verkstad:** på vissa banor kan man byta modul mitt i banan, en robot åt gången, och ordningen
ska spela roll.

### Världar och banor

Tanken är världar med cirka tio banor, där varje värld introducerar en modul och sedan kombinerar den
med tidigare. Än finns inga världar i spelet, bara banorna nedan i en följd.

| # | Bana | Idé | Status |
|---|---|---|---|
| 1 | Hej, kollega | utan moduler; knappar öppnar varandras dörrar | klar |
| 2 | Dragkampen | magneten drar loss en låda, den andra knuffar den till en knapp | klar |
| 3 | Rörposten | magneten drar fram en kraftcell, kolven skjuter in den i ett rör | klar |
| 4 | Stoppklossen | medspelaren står så att en skjuten låda stannar på knappen | klar |
| 5 | Verkstaden | byte till lyft medan den andra håller strömknappen | klar |
| 6 | Brandvakten | en låda kväver elden | klar |
| 7 | Halkan | kollegan stoppar cellen på isen | klar |
| 8 | Laserljuset | skydda kollegan innan plattan trampas ner | klar |
| 9 | Krymparen | liten genom den smala gången, stor igen för att knuffa | klar |
| 10 | Teleporten | skicka cellen till kollegan på andra sidan | klar |
| 11 | Sprickorna | liten först över sprickan, sedan cellen | klar |
| 12 | Blinkljuset | tajma förbi lasern och öppna för varandra | klar |
| 13 | Hissen | den ena kör hissarna medan den andra åker genom tunneln | klar |
| 14 | Spegeln | flytta och vrid spegeln så att ljuset håller dörren öppen | klar |
| 15 | Rullbandet | bandet hämtar cellen där ingen kommer åt den | klar |
| 16 | Lyktan | lys upp golvet åt kollegan | klar |
| 17 | Isstrålen | frys en bro och skicka cellen över den | klar |
| 18 | Kameran | skymma kameran med en låda | klar |
| 19 | Vakten | den ena vrider kameran medan den andra smyger förbi | klar |
| 20 | Skottet | skjut en låda genom röret så att den skymmer sikten | klar |
| 21 | Radarn | stå still när svepet går över | klar |
| 22 | Tyst last | knuffa cellen i etapper, för den som knuffar märks också | klar |
| 23 | Smygaren | en liten robot syns inte, och knapparna öppnar åt varandra | klar |

### Ledtexter

Ledtexter nämner aldrig knappar på en viss enhet, eftersom samma banfiler används överallt.

### Kraftceller

Kraftcellerna är egna föremål, skilda från lådorna. De ska in i särskilda uttag, och banans
utgång får ström först när alla uttag har en cell. Lådorna är verktyg (till exempel för att
hålla ner knappar), cellerna är målet. Bana 3 är den första med en cell.

Bana 6–15 använder inga moduler utan varsitt hinder i fabriken.

## Teknik

Spelkärnan skrivs **en gång**, i TypeScript, och delas:

- **Webbprototypen** (Vite, Canvas 2D, PWA) lever kvar för att prova banor och regler.
  Den går att spela med enbart pekskärm.
- **tvOS-appen** (Swift, SpriteKit, GameController) kör samma `src/core` och `src/levels`
  i JavaScriptCore. Swift innehåller inga spelregler; bara grafik, menyer och inmatning.

```
src/core/     spellogik utan webbkod: typer, banläsning, regler, lösare, ljudval, tips
src/levels/   en JSON-fil per bana + index.ts (ordningen)
src/native/   bryggan mot tvOS: kommandon in, en ritbar bild (JSON) ut
src/render/   ritar tillståndet på canvas (webben)
src/input/    tangentbord, handkontroll, touch -> gemensamma InputAction (webben)
src/audio.ts  spelar upp ljuden (webben)
src/main.ts   menyer och koppling mellan delarna (webben)
art/          grafiken, en SVG per bild (webben och tvOS)
scripts/      bygger PNG-bilder, ikoner och ljud
tvos/         Xcode-projektet
tests/        tester för regler, banor, ljud, grafik, bryggan och core.js
```

### core.js

`npm run build:core` bygger `src/native/bridge.ts` med hela kärnan och banorna till
`tvos/BoltMates/Resources/core.js`. Filen är incheckad, så Xcode behöver inte Node.
**Bygg om och checka in den när `src/core`, `src/levels` eller `src/native` ändras** –
GitHub Actions stoppar annars. En ny eller ändrad bana behöver också en lösning i
`tvos/BoltMatesTests/solutions.json` (en rad per bana; varje drag är robot och `u`, `d`, `l`, `r`, `a` (Använd), `w` (blinkande lasrar
slår om), `t` (rullbanden går ett steg) eller `s` (radarns stråle vrider sig 30°)).

Kärnan får inte använda webb- eller Node-API:er; JavaScriptCore har bara själva språket.

När `Module` får nya värden eller en ny sorts ruta införs: uppdatera `bridge.ts`,
`tvos/BoltMates/GameView.swift` och `BoardNode.swift` samt webbens `renderer.ts`.

### tvOS

- `GameViewController` är en `GCEventViewController`, så knapptryck går bara till spelet och inte
  till tvOS fokusmotor. Menyerna ritas därför i SpriteKit (`MenuNode`).
- Första handkontrollen är spelare 1, andra spelare 2. Siri-fjärrkontrollen tar nästa lediga plats.
- Fjärrkontrollen går på klick, inte svep, så att en snudd på ytan inte flyttar roboten.
- Under spelet öppnar Bakåt/Meny pausmenyn. På startskärmen släpps trycket till systemet, så att
  Bakåt går till hemskärmen, vilket Apple brukar kräva.
- Appikonen är lagrad i tre lager (golv, kraftcell, robotar) för tvOS parallax, och ritas tillsammans
  med Top Shelf-bilderna av `scripts/appicon.cjs`.
- `PrivacyInfo.xcprivacy` anger att appen använder `UserDefaults` för sina egna inställningar, och
  inget samlas in. `Info.plist` anger att appen inte använder kryptering.

## Skärmar

Webben och tvOS har samma flöde:

- **Startskärm:** Spela (eller Fortsätt och Nytt spel), Välj bana, antal spelare (när det går att välja),
  Ljud, Så spelar man.
- **Pausmeny:** Fortsätt, Välj bana, Så spelar man, antal spelare, Ljud, Till startskärmen (på tvOS även
  Börja om, eftersom fjärrkontrollen saknar egen knapp för det).
- **Så spelar man:** reglerna i korthet, och Visa tipsen igen.
- På pekskärm har webbens startskärm och pausmeny även **Skärmknappar**.
- **Förstörd robot:** vad som hände, och Börja om.
- **Banan klar:** efter robotarnas firande, Nästa bana eller spela igen.
- **Slutskärm** efter sista banan. Därefter börjar spelet om från bana 1.

## Regler (nuvarande tolkning)

- En robot går en ruta och kan knuffa **en** låda om rutan bakom är ledig.
- Ett tryck i en ny riktning vänder bara roboten, så att man kan sikta utan att köra. Håller man in
  börjar den gå efter en kort stund. Ett tryck på en ruta längre bort kör dit utan att vänta.
- Går man mot något blockerat vänder sig roboten bara. Det räknas inte som ett drag.
- En dörr mellan två väggar ritas som en skjutdörr. Kan den nås från fler håll ritas den som en
  kloss som sjunker ner i golvet. Reglerna är desamma.
- En knapp håller dörrarna med samma bokstav öppna så länge en robot eller låda står på den.
  En dörr stängs inte medan något står i den.
- **Magnet:** drar första lådan rakt framför roboten en ruta närmare, även över en grop (`~`),
  men inte genom väggar, stängda dörrar eller robotar. Står lådan intill backar roboten och drar den med sig.
- **Kraftcell:** knuffas och dras som en låda och trycker också ner knappar. Den kan tas ur
  sitt uttag igen. En låda i ett uttag räknas inte.
- Utgången är öppen när alla uttag har en cell (eller banan saknar uttag). Man kan stå på en
  stängd utgång, men banan blir inte klar.
- **Kolv:** skjuter iväg lådan eller cellen direkt framför roboten. Den glider tills nästa ruta
  inte är ledig: vägg, grop, stängd dörr, robot eller annan låda. Den stannar inte av sig själv
  på ett uttag eller en knapp.
- **Rör** (`=`): lådor och celler får plats, robotar inte. Magneten når in i röret.
- **Eld** (`!`): en robot som går in brinner upp. En trälåda eller glaslåda som hamnar i elden
  förbrukas och släcker den. En kraftcell går inte att knuffa in.
- **Is** (`-`): en robot som går in på is, eller en låda som knuffas dit, glider tills den lämnar
  isen eller nästa ruta är upptagen. Magneten drar bara en ruta, även på is.
- **Laser** (`>` `<` `v` `n`): lyser medan rätt robot står på sin platta (`3` för robot 1, `4` för
  robot 2). Plattan öppnar samtidigt dörr D. Väggar, stängda dörrar, lådor och celler stoppar
  ljuset, men inte glaslådor (`G`). En robot i strålen förstörs.
- **Blinkande laser** (`}` `{` `W` `M`): släckt i 2 sekunder, tänd i 2, om och om igen, och börjar
  släckt. Släckt syns ingen stråle; strax innan den tänds blinkar själva lasern. Den som står i strålen
  när den tänds förstörs. Annars stoppas ljuset som för andra lasrar. Tiden står still i menyer.
- **Hiss** (`P` `Q` `R` `S` för knapp a–d): står i golvnivå, och är nere i tunnelnivå så länge
  knappen hålls ned. Den som står på hissen följer med.
- **Tunnel** (`u`): går under golv och väggar. Robotar rullar bara mellan rutor i samma nivå, så
  tunneln nås bara från en nedsänkt hiss. Lådor och celler kommer inte in i hissar eller tunnlar,
  moduler fungerar inte där nere, och laserljus når inte dit.
- **Spegel** (`/` `\`): en låda med spegel som vänder laserljus ett kvarts varv. Knuffas och dras
  som en låda. **Använd** vänd mot spegeln vrider den, oavsett modul.
- **Ljusmottagare** (`Y` för knapp a, `Z` för b): när laserljus når den räknas knappen som
  nedtryckt. Ljuset själv stoppas av dörrar som bara öppnats på det sättet.
- **Rullband** (`(` `)` `[` `]` åt vänster, höger, upp, ner): flyttar robotar, lådor och celler en
  ruta var 0,7 sekund om rutan framför är ledig. Med `belts` i banfilen går banden bara medan den
  knappen hålls ned. Tiden står still i menyer.
- **Lykta** och **dolt golv** (`?`): dolt golv finns bara medan en lykta lyser på det eller något
  står på det; annars är det en grop. Lyktan lyser rakt fram till vägg, stängd dörr eller låda.
- **Isstråle:** Använd fryser de tre rutorna rakt fram: golv blir is, gropar blir broar av is och
  eld slocknar. Strålen stoppas av lådor, robotar och allt annat än golv, grop, sprucket golv, eld och
  dolt golv, till exempel väggar, knappar och dörrar. Isen ligger kvar tills man börjar om.
- **Kamera** (`7` `8` `9` `0` åt höger, vänster, ner, upp): en stolpe som tittar fyra rutor framåt, tre
  rutor i bredd, även de två snett framför linsen. Så länge den ser en robot är dörr C stängd (en dörr med
  någon i sig stängs ändå inte). Väggar, stängda dörrar, lådor och celler skymmer, men inte
  glaslådor, och en låda mot linsen gör kameran blind. Synfältet ritas som en kon från linsen, avskuren
  i varje rad där något står i vägen. Ingen syns nere i en tunnel. Med `turns` i
  banfilen vrids alla kameror ett kvarts varv medsols medan den knappen hålls ned. På banor med
  kamera används bokstaven C inte till något annat.
- **Radar** (`@`): en stolpe som vaktar rutorna högst tre steg bort med en 80° bred stråle. Strålen går
  medsols, 10° var 0,1 sekund (ett varv på 3,6 sekunder), och en ruta vaktas när dess mitt ligger under
  den. Bara strålen ritas, fram till där räckvidden tar slut. En robot som rör sig från, till eller mellan vaktade rutor
  upptäcks, även om den fortfarande rullar när strålen kommer. En stillastående robot ger bara ett eko
  (en ring och ett pip) när strålen når den. Vid upptäckt blir strålen röd, en stråle pekar ut roboten, och banan
  börjas om. Att vända sig är ingen rörelse.
  En liten robot syns inte, och ingen syns nere i en tunnel. Radarn ser över lådor och väggar.
  Tiden står still i menyer.
- **Krympmaskin** (`m`): varje gång en robot går dit byter den storlek. En liten robot kommer genom
  smala gångar (`:`) och bräcker inte sprucket golv, men kan inte knuffa eller använda sin modul.
- **Teleport** (`o`, två stycken): **Använd** på plattan skickar roboten till den andra, och
  **Använd** vänd mot en platta skickar det som står på den (en låda, en cell eller kollegan). Den
  andra plattan måste vara ledig. Även en liten robot kan använda den. En buren kollega följer med,
  och teleporten går före modulen.
- **Sprucket golv** (`x`): rasar till en grop när en stor robot, en låda eller en cell lämnar det.
  Följer en robot direkt efter en skjuten låda håller golvet tills roboten lämnar det. En stor robot
  som står still på sprickan har 1,5 sekunder på sig, sedan rasar golvet och banan får börjas om.
  Tiden står still i menyer.
- Förstörs en robot spelas det upp (bränd, sprängd av lasern eller störtad), och banan börjas om.
- Banan är klar när utgången är öppen och båda robotarna står på sin egen utgång, märkt med robotens
  nummer och färg. En buren robot räknas inte. Robotarna firar en kort stund innan frågan om nästa
  bana kommer.
- **Lyft:** Använd plockar upp kollegan framför roboten, och nästa gång sätts den ner framför.
  Lyften når över en låg spärr, både för att plocka upp och sätta ner. Den burna roboten kan
  inte göra något.
- **Låg spärr** (`^`): varken robotar, lådor eller celler kommer förbi. Magneten når över.
- **Smal gång** (`:`): bara små robotar kommer in, inga lådor eller celler. Magneten når igenom.
- **Verkstadsbänk** (`&`): roboten som står på bänken och trycker Använd byter modul med den som
  ligger där. Den som bär någon sätter ner kollegan i stället för att byta.
- Börja om är gemensamt för båda spelarna.

## Ljud

Syntetiserade effekter (`scripts/sounds.py`), samma filer på båda plattformarna. Kärnan säger vad
som hörs (`src/core/sounds.ts`), så att båda låter lika. Knappar har inget eget ljud: dörren de
styr hörs ändå. Ingen musik än.

## Ny bana

Alla steg (banfil, ordning, lösning, tester, CI och bantabellen) står i
[AGENTS.md](../AGENTS.md#lägga-till-en-bana). Teckenförklaring för raderna i banfilen:

```
' ' tomt   '#' vägg   '.' golv   '~' grop   '5' '6' utgång för robot 1 eller 2
'1' '2' robotarnas start   '$' låda
'a'-'d' knapp   'A'-'D' dörr för knappen med samma bokstav
'P' 'Q' 'R' 'S' hiss för knapp a, b, c eller d   'u' tunnel
'(' ')' '[' ']' rullband åt vänster, höger, upp, ner   '?' dolt golv
'/' '\' spegel (skrivs "\\" i JSON)   'Y' 'Z' ljusmottagare för knapp a eller b
'%' kraftcell   '+' uttag (lika många som celler)
'=' rör (bara lådor och celler)
'^' låg spärr   '&' verkstadsbänk (modulen anges i "benches", i läsordning)
'!' eld   '-' is   'x' sprucket golv   'G' glaslåda
'm' krympmaskin   ':' smal gång   'o' teleport (två stycken)
'>' '<' 'v' 'n' laser åt det hållet   '3' '4' platta för robot 1 eller 2
'}' '{' 'W' 'M' blinkande laser åt höger, vänster, ner eller upp
'7' '8' '9' '0' kamera åt höger, vänster, ner eller upp
'@' radar
```

`npm test` visar att banan går att lösa. `solve(board, state, allow)` kan förbjuda vissa drag
för att bevisa att ett visst knep verkligen krävs, se `tests/levels.test.ts`.

## Hjälp för nya spelare

Korta tips ersätter banans ledtext medan de visas, ett i taget. De finns i `src/core/tutorial.ts`,
så att webben och tvOS säger samma sak. Ett tips om att göra något försvinner när det är gjort,
övriga efter tio drag. Vilka som setts sparas. Menyvalet **Så spelar man** sammanfattar och kan visa
tipsen igen. Tipsen och **Så spelar man** är de enda texter som nämner knappar på en viss enhet.
