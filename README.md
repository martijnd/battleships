# Battleships

Two-player Battleships in the browser. Create a game, send the link, place your fleet, sink theirs.

## Layout
- `packages/protocol`: shared message schemas (zod) and pure game rules. Used by both apps.
- `apps/server`: Node WebSocket server. The server owns all game logic: turn order, hit/sunk detection, win condition. Clients only see what they're allowed to.
- `apps/client`: Vue 3 + Pinia + Tailwind.

## Rules
- Fleet: carrier (5), battleship (4), cruiser (3), submarine (3), destroyer (2) on a 10×10 board.
- A hit gives you another shot; a miss passes the turn.
- First to sink the whole enemy fleet wins.
- Refreshing the page rejoins your game (session token in `localStorage`).

## Languages
Dutch (default) and English, switchable in the header; the choice is remembered in `localStorage`.
Texts live in `apps/client/src/i18n/`: `en.ts` defines the shape, `nl.ts` must match it (the compiler and a test enforce this).
To add a language, add a file next to them and register it in `i18n/index.ts`.

## Develop
```sh
pnpm install
pnpm dev        # server on :3004, client on :5173 (proxies /api and /ws)
pnpm test       # rules, game state machine, and an end-to-end game over real sockets
pnpm typecheck
```

## Deploy
See [docs/DEPLOY.md](docs/DEPLOY.md).
