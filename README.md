# Peta Bara — Lantern Tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/firmansyahgavine/peta-bara-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/firmansyahgavine/peta-bara-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

A complete turn-based tactics game for the make.fun bounty
**Make the best turn-based tactics game**
(`best-turn-based-tactics-game-20261213-1600`).

Four lantern-bearers hold a river crossing against five ash-raiders.
Dawn is 12 rounds away. The map is the plan: pine forest gives cover but
slows you, hills extend an archer's range, the river funnels everyone onto
two stone bridges, and ember shrines empower whoever starts a turn on them.

## How it plays

- **Grid & terrain** — 10×8 map; movement is Dijkstra over terrain costs
  (forest/hills cost 2, river impassable), blue tiles show every legal move.
- **Units with moves and ranges** — Sari the Warden (shield), Bima the
  Archer (range 3, 4 from a hill), Laras the Mender (heals), Jaka the
  Lancer (move 6, charge bonus) against five raiders with distinct roles.
- **Turn order** — speed-ordered panel, always visible, with HP and
  who has already acted.
- **No blind swings** — every strike previews its exact damage and why:
  power, shrine ember, forest cover, shield absorption, finishing blows.
- **Abilities that combine** — Bulwark shield, Ember Arrow (ignores cover),
  Rekindle heal, Charge (+5 after moving 3+). Positioning sets them up.
- **Enemy AI** — raiders advance on the weakest reachable bearer, prefer
  finishing blows, keep archers at range, and take cover when it is free.
- **An ending** — defeat all five raiders before round 12 ends, or the
  crossing goes dark. Victory and defeat both get a proper banner.
- Keyboard and mouse: click to select/move/strike, Tab cycles units,
  Q ability, E end turn, arrows + Enter also play. WebAudio sound effects,
  no assets, no network.

## Layout

- `game/index.html` — the playable game (static files, no build step)
- `game/src/data.js` — map, terrain rules, both war-bands
- `game/src/engine.js` — movement, combat, abilities, enemy AI, win/lose
- `game/src/render.js` — grid, highlights, turn order, unit card, log
- `game/src/main.js` — input, sound, game flow, screenshot presets
- `screenshots/` — real renders of the game (start, mid-battle, victory)

Open `game/index.html` in a desktop browser to play.
