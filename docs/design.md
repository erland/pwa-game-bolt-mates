# Teknik och design

## Teknik

TypeScript, Vite, Canvas 2D, Vitest och `vite-plugin-pwa`. Ingen spelmotor: ett rutnätspussel behöver ingen.

## Struktur

```
src/core/     spellogik utan webbkod: typer, banläsning, regler, ångra, lösare
src/levels/   en JSON-fil per bana + index.ts (ordningen)
src/render/   ritar tillståndet på canvas
src/input/    tangentbord, handkontroll, touch -> gemensamma InputAction
src/main.ts   menyer och koppling mellan delarna
tests/        regeltester och bantester
```

## Vägen till Apple TV

tvOS har ingen webbvy, så PWA:n kan inte paketeras som app. Spelet skrivs om i Swift
(SpriteKit, GameController). Det som återanvänds är banfilerna, reglerna och testfallen:
`src/core` är liten, deterministisk och utan webbberoenden för att kunna översättas rakt av.

## Regler (nuvarande tolkning)

- En robot går en ruta och kan knuffa **en** låda om rutan bakom är ledig.
- Går man mot något blockerat vänder sig roboten bara. Det räknas inte som ett drag.
- En knapp håller dörrarna med samma bokstav öppna så länge en robot eller låda står på den.
  En dörr stängs inte medan något står i den.
- **Magnet:** drar första lådan rakt framför roboten en ruta närmare, även över en grop (`~`),
  men inte genom väggar, stängda dörrar eller robotar. Står lådan intill backar roboten och drar den med sig.
- Banan är klar när båda robotarna står på en utgång.
- Ångra och börja om är gemensamma för båda spelarna. Även en omstart kan ångras.

## Ny bana

Lägg en JSON-fil i `src/levels/` och lägg till den i `src/levels/index.ts`.

```
' ' tomt   '#' vägg   '.' golv   '~' grop   '*' utgång
'1' '2' robotarnas start   '$' låda
'a'-'d' knapp   'A'-'D' dörr för knappen med samma bokstav
```

`npm test` visar att banan går att lösa. `solve(board, state, allow)` kan förbjuda vissa drag
för att bevisa att ett visst knep verkligen krävs, se `tests/levels.test.ts`.

## Kommande

- Bana 3–5: kolv (Rörposten, Stoppklossen), verkstad och lyft (Verkstaden), kraftceller.
- Kraftceller behövs inte i bana 1–2 och är inte införda än.
- Verkstaden: modulen ligger redan i tillståndet, så ett byte kan ångras som allt annat.
