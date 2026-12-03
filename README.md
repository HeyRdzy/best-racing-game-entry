# APEX DRIFT: THREE CIRCUITS

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/rank/HeyRdzy/best-racing-game-entry.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/reward/HeyRdzy/best-racing-game-entry.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A complete 2D top-down racing game that runs in a desktop browser from
static files — no network, no libraries, all art drawn in code. Built for
the make.fun **"Make the best racing game"** bounty
(`best-racing-game-20261202-2000`).

## How to play

Serve `game/` with any static server (or run `node serve.ts`) and open
`http://localhost:8080`. On the title screen pick a track (click or press
`1`/`2`/`3`) and a car (click or press `Tab`), then press **Enter** or click
**RACE**.

- **3 laps, 4 cars.** You against three AI rivals (VEX, NOVA, JUNO). Cross
  the checkered finish line on lap 3 and the race ends with a results table:
  positions, total times, your best lap.
- **Countdown start lights** — 3-2-1-GO. Jump the lights and you sit still;
  the lights are the start.
- **Corners reward braking early.** The hairpin on Ember Ring and the
  switchbacks on Harbor punish late braking: run wide and you bog down on
  grass/gravel while the AI — which brakes for the same corners — drives past.

## Controls

| Key | Action |
| --- | --- |
| ↑ / W | Accelerate |
| ↓ / S | Brake / reverse |
| ← → / A D | Steer |
| Enter | Race / confirm |
| 1 / 2 / 3 | Pick a track |
| Tab | Cycle car |
| R | Restart race |
| Esc | Pause |
| T | Back to title |

Mouse works on every title-screen card and button.

## Tracks

1. **EMBER RING** — fast oval with one brutal hairpin; red barriers,
   grandstands, tyre stacks. Late brakers run wide onto the gravel.
2. **HARBOR SWITCHBACKS** — tight S-curves and a container chicane under
   dock cranes. Grip beats power here.
3. **NEON LOOP** — long sweepers under the neon bridge, cars passing under
   the gantry. Carry speed or lose a second a lap.

## Cars

| Car | Top speed | Character |
| --- | --- | --- |
| **COMET** | 312 km/h | Fastest, loose rear — drifts everywhere |
| **TURTLE GT** | 262 km/h | Glued to the road, brakes latest |
| **BALANCED** | 287 km/h | Does everything, forgives mistakes |
| **PHANTOM** | 296 km/h | Rival-only prototype (AI drives it) |

Each car has a distinct silhouette and colour, so you can tell them apart
at a glance — and they genuinely handle differently.

## Feel

Drift slides leave skid marks and tyre smoke, wall scrapes spark and shake
the screen, speed lines streak the edges when you are flat out, and the
field rubber-bands so the race stays close for all three laps. HUD sits in
a top bar (lap, position, time, best lap, speed) with a live minimap in the
corner — nothing overlaps the road.

## Structure

```
game/
  index.html        page shell (canvas + status line)
  src/main.js       boot, screens, race logic, lap/finish, shot staging
  src/tracks.js     the 3 circuits: waypoints, spline, curvature, scenery
  src/car.js        the 4 cars + driving physics (drift, off-track, walls)
  src/ai.js         AI rivals: racing line, corner braking, rubber-banding
  src/render.js     canvas drawing: track, cars, particles, lights, menus
  src/hud.js        top bar + minimap (interface off the road)
  src/input.js      keyboard + mouse
```

## Screenshots

Real renders of the game, taken in a headless browser: `1-cover.jpg`
(solo hero shot — the red Comet alone, mid-drift on the run to the finish
line, lap 2), `2-start.jpg` (start lights), `3-battle.jpg`
(close racing on Neon Loop — four cars a car-length apart through the
bottom sweeper, lap 2, chasing VEX), `4-results.jpg` (results screen).

## License

SPDX-License-Identifier: MIT
