# AGENTS.md

Vägledning för kodagenter (Claude, ChatGPT/Codex med flera) som arbetar i det här repot.

## Projektet

Bolt Mates är ett rutnätsbaserat samarbetspussel för 1–2 spelare. Målplattformen är Apple TV.
En webbprototyp (PWA) finns kvar för att prova banor och regler. Båda kör **samma spelkärna**.

- [README.md](README.md): kontroller, bygga och köra, publicering.
- [docs/design.md](docs/design.md): koncept, beslut, regler och banlista. Läs den före ändringar
  i regler eller banor, och uppdatera den när de ändras.

Projektet skrivs på svenska: texter i spelet, dokumentation, testnamn där det passar och
commit-meddelanden. Kod och kodkommentarer är på engelska.

## Struktur

```
src/core/       all spellogik: types.ts, level.ts (banläsning), rules.ts, session.ts (ett försök på en bana), solver.ts,
                sounds.ts (vad som hörs), tutorial.ts (tips och Så spelar man)
src/levels/     en JSON-fil per bana + index.ts, som bestämmer ordningen
src/native/     bridge.ts: bryggan mot tvOS (kommandon in, ritbar bild som JSON ut)
src/render/     webbens canvas-ritning
src/input/      webbens tangentbord, handkontroll och touch -> gemensamma InputAction
src/audio.ts    webbens ljuduppspelning
src/main.ts     webbens menyer och sammankoppling
art/            spelets grafik, en SVG per bild, sedd rakt uppifrån (webben och tvOS)
tvos/BoltMates/       Swift: SpriteKit och GameController
tvos/BoltMates/Sound/ ljudeffekter som wav (webben och tvOS)
tvos/BoltMatesTests/  tvOS-tester och solutions.json
tests/          Vitest: regler, banor, ljud, grafik, brygga och core.js
```

## Kommandon

```sh
npm ci
npm run dev          # webbversionen lokalt
npm test             # regler, banor, ljud, grafik, brygga och core.js
npm run build        # typkontroll (tsc) + webbygge
npm run build:core   # bygger tvos/BoltMates/Resources/core.js
npm run build:art    # ritar art/*.svg till tvos/BoltMates/Art/*.png (kräver Playwright)
npm run build:sound  # syntetiserar ljuden till tvos/BoltMates/Sound (kräver Python och numpy)
npm run build:appicon  # ritar appikon och Top Shelf-bilder till tvos/BoltMates/Assets.xcassets (kräver Playwright)
```

Kör `npm test` och `npm run build` före commit.

## Regler för ändringar

- **Spelregler finns bara i `src/core`.** Swift ritar, visar menyer och tar emot inmatning.
- Kärnan får inte använda webb- eller Node-API:er, eftersom den körs i JavaScriptCore.
- **`core.js` är genererad och incheckad.** Redigera den aldrig för hand. Kör `npm run build:core`
  och checka in resultatet när `src/core`, `src/levels` eller `src/native` ändras. CI stoppar annars.
- **PNG-filerna i `tvos/BoltMates/Art` är genererade.** Ändra SVG-filen i `art/`, kör
  `npm run build:art` och checka in även `art/rendered.json`. Ett test säger till annars.
- **Appikonen och Top Shelf-bilderna** i `tvos/BoltMates/Assets.xcassets` är genererade av
  `scripts/appicon.cjs` ur grafiken i `art/`. Kör `npm run build:appicon` om robotarna eller golvet ändras.
- Webben och tvOS ska se likadana ut: ändras ritningen på ena stället ändras den även på det andra.
- **Ljuden i `tvos/BoltMates/Sound` är genererade** av `scripts/sounds.py`. Vilka som hörs när
  bestäms i `src/core/sounds.ts`; 'spricka' startas av den som sköter klockan.
- Modulknappen heter **Använd**. Ledtexter nämner aldrig knappar på en viss enhet; bara tipsen och
  Så spelar man (`src/core/tutorial.ts`) gör det.
- Webbversionen ska gå att spela med enbart pekskärm.
- tvOS ska gå att spela med handkontroll, och även med Siri-fjärrkontrollen.
- Kringgå inte ett rött test genom att hoppa över eller ta bort det.

## Lägga till en bana

1. Skapa `src/levels/NN-namn.json`. Teckenförklaringen finns överst i `src/core/level.ts`.
   Banan ska ha sten (`#`) runt hela kanten, även utanför lasrar och mottagare. Ett test kontrollerar det.
2. Lägg till den i `src/levels/index.ts`.
3. Lägg till en lösning i `tvos/BoltMatesTests/solutions.json`, i samma ordning som banorna.
   Varje drag är robot (`0`/`1`) och `u`, `d`, `l`, `r`, `a` (Använd), `w` (vänta tills de
   blinkande lasrarna slår om), `t` (rullbanden går ett steg) eller `s` (radarns stråle vrider sig 30°).
4. I `tests/levels.test.ts`: lägg till ett test som visar att banan inte går att lösa utan det
   den ska lära ut. `solve()` i `solver.ts` tar ett filter som förbjuder drag.
5. Uppdatera antalet banor i `tests/bridge.test.ts` och skärmbildsslingan i
   `.github/workflows/tvos.yml`.
6. Uppdatera bantabellen i `docs/design.md` och kör `npm run build:core`.

## Lägga till en ruta, ett föremål eller en modul

Uppdatera alla dessa:

- `src/core/types.ts`, `level.ts` och `rules.ts`
- `src/core/solver.ts`: allt nytt tillstånd måste ingå i nyckeln, annars blir lösningarna fel
- `src/native/bridge.ts`
- `art/` (ny bild) och `src/render/renderer.ts`
- `tvos/BoltMates/GameView.swift` och `BoardNode.swift`
- `src/core/tutorial.ts`, så att en ny spelare får veta vad det gör
- `tests/rules.test.ts` och `docs/design.md`

## tvOS och CI

- Xcode-projektet använder synkroniserade mappar (Xcode 16+): nya Swift-filer i `tvos/BoltMates`
  följer med utan att `project.pbxproj` ändras.
- Swift kan inte byggas på Linux. Verifiera med workflowet **tvOS**: det körs vid pull requests
  och `main` när Swift-sidan har ändrats, vid taggar `v*` och för hand (`workflow_dispatch`).
  En ren bana eller regeländring startar det inte automatiskt.
- Skärmbilder tas bara vid taggar `v*` och när man ber om det, eftersom de fördubblar tiden.
- Vill du se tvOS-grafiken utan Mac: starta workflowet med `log_screenshots`, så tas bilderna och
  små versioner skrivs ut i loggen som `SCREENSHOT <namn> <base64 jpg>`.
- GitHub saknar ibland lediga macOS-maskiner. Ett jobb utan körda steg säger inget om koden;
  kör om det. Maskintypen kan bytas med repovariabeln `MAC_RUNNER`.
- Workflowet **Test and deploy** kör på Linux vid varje push och publicerar `main` till GitHub Pages.
