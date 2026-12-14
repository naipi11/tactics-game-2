# Last Tram: Midnight Line

[![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261214-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261214-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261214-1600/naipi11/tactics-game-2/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261214-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261214-1600/naipi11/tactics-game-2/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261214-1600)

A turn-based tactics game about a rain-soaked tram crossing at midnight. Two tracks
cross an 8×8 street block. Every round one track is announced in advance — the red
row — and when you end your turn, the last tram runs it and deals 13 damage to
anyone standing there. Your four-person night crew wins by shoving, dragging and
swapping the street gang onto the rails. The gang knows the timetable too, and
steps off if it can.

![Cover](screenshots/1-cover.jpg)

## How to play

- **Crew (mint):** Conductor (shoves enemies 2 tiles), Signalist (drags enemies
  toward her), Switchkeeper (swaps places with any unit), Station Medic (heals
  and shields). Each has movement, attack range, damage and a skill cooldown.
- **The tram:** the forecast panel always shows which row runs at end of turn.
  Stand on a **switch stand** to throw the points and flip the announced row —
  once per round. That one button wins and loses games.
- **Terrain:** platforms give +2 damage, kiosks give cover against shots,
  puddles cost extra movement, crates and kiosks block pushes (crash damage).
- **The gang (coral):** brawlers, runners who shove your crew toward the rails,
  gunners, and on Hard a brute. They focus the weakest crew member, take high
  ground, and refuse to sleep on the announced track.
- Win by clearing the gang; your shift grade (S/A/B/C) counts rounds, survivors
  and tram kills. Three difficulties.

Controls: click to select / move / target, **Tab** next crew, **S** skill,
**Space** wait, **Enter** end turn, **R** restart, **M** mute. Push and drag
previews draw the landing tile — red when it is on the rails.

## Run it

```sh
node serve.ts          # http://localhost:8080
MAKEFUN_OUTPUT_DIR=out node main.ts   # hand-in bundle + dossier.json
```

No build step, no dependencies, no network: plain ES modules and canvas, with
WebAudio-synthesized rain, tram bell and impacts.

## Structure

- `game/index.html` — stage shell
- `game/src/rules.js` — board, units, pathfinding, combat, tram, switch stands, enemy AI
- `game/src/render.js` — all canvas drawing (street, crew, tram, panels)
- `game/src/main.js` — input, turn sequencing, staged screenshot scenes (`?shot=cover|move|push|victory`)
- `game/src/audio.js` — synthesized sound
- `main.ts` / `serve.ts` — hand-in program and local static server
- `vendor/makefun-game.ts` — make.fun dossier library (vendored as provided)
- `screenshots/` — 1280×720 captures of the real game

MIT licensed.
