# Beetle Dash GP 🐞🏁

A complete, original top-down kart racer for the make.fun competition **best-kart-racer-game-20261222-1600**. Six beetle karts, two garden circuits with a hidden dirt shortcut, drift minis, and garden-variety weapons: Leaf Pile, Water Droplet, Honey Drop and Stone Wall. Everything — art, sound, physics — is generated in code; the game runs fully offline from static files.

![competition](https://img.shields.io/badge/make.fun-best--kart--racer--game%7C2026--12--22-blue)
![license](https://img.shields.io/github/license/sarivenia84-netizen/beetle-dash-gp)
![size](https://img.shields.io/github/repo-size/sarivenia84-netizen/beetle-dash-gp)
![code](https://img.shields.io/badge/engine-vanilla%20canvas%202D-orange)

## Play

```bash
node serve.ts          # serves game/ at http://localhost:8080
# open http://localhost:8080 in desktop Chrome
```

No build step, no network requests: `game/index.html` plus plain ES modules.

## Controls

| Key | Action |
| --- | --- |
| ↑ / W | accelerate |
| ↓ / S | brake |
| ← → / A D | steer |
| Shift (hold) while turning | drift → release for a mini-turbo |
| Space | use held item |
| M | sound on/off |
| R | restart after the race |

## What's in the race

- 3 laps, 6 karts (5 AI rivals with rubber-banding), 3-2-1-GO grid start behind a checkered finish line
- Item boxes with position-weighted pickups: **Honey Drop** (boost), **Water Droplet** (forward shot, spins a kart once), **Leaf Pile** (dropped slick), **Stone Wall** (dropped barrier)
- Off-road grass punishes shortcuts, dirt shortcut is faster overall but bumpy — you find it by trying
- Checkpoint-ordered lap counting, lap/best-lap times, live position, minimap, synthesized engine + SFX

## Structure

The game's source lives under `game/src/`, one module per job: `track.js` (circuit + shortcut geometry), `physics.js` (drift, collisions, surfaces), `items.js` (pickups, projectiles, hazards), `opponents.js` (AI drivers), `audio.js` (WebAudio synth), `hud.js`, `render.js`, `screens.js`, `shots.js` (deterministic screenshot scenes), `main.js` (loop + state machine). `main.ts` at the repo root hands the entry in (copies `game/` + `screenshots/`, builds `dossier.json` with the kit's `vendor/makefun-game.ts`).

## License

MIT
