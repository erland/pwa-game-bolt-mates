# Bolt Mates

Rutnätsbaserat samarbetspussel: två små robotar får igång en nedstängd fabrik.
Det här är en webbprototyp (PWA) för att testa idén före en version för Apple TV.

Spela: https://erland.github.io/tvos-game-bolt-mates/

## Kontroller

| | Handkontroll | Tangentbord, 1 spelare | Tangentbord, 2 spelare | Touch |
|---|---|---|---|---|
| Gå | styrkors / spak | pilar / WASD | P1: WASD, P2: pilar | styrkors (1 spelare: även svep) |
| Använd modul | A | mellanslag | P1: E, P2: Enter | Använd |
| Byt robot | X, Y, L1, R1 | Tab / Q | – | Byt robot |
| Ångra | B | Z / backsteg | samma | Ångra |
| Börja om | Share/View | R | samma | Börja om |
| Meny | Menu/Options | Esc | samma | Meny |

Antalet spelare väljs i menyn. Med två handkontroller styr den första robot 1 och den andra robot 2.

## Utveckling

```sh
npm install
npm run dev      # lokal server
npm test         # regler + att varje bana går att lösa
npm run build    # produktionsbygge i dist/
```

## Publicering

GitHub Actions testar och bygger vid varje push. Push till `main` publicerar till GitHub Pages.
En gång måste Pages slås på: **Settings → Pages → Source: GitHub Actions**.

Teknik, regler och nya banor: se [docs/design.md](docs/design.md).
