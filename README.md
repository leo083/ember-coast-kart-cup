# Ember Coast Kart Cup

A complete kart racer that plays offline in a desktop browser from its
own static files — no build step, no network requests, no libraries.

Eight karts line up on the Lantern Bay circuit at dusk: a lantern-lit
asphalt ribbon around the harbour, a grandstand, festival stalls, a
signposted dirt shortcut across the hairpin, and item boxes on the
racing line. Three laps, first across the checkered line wins.

## Play

Open `game/index.html` in Chrome, or serve it:

```sh
node serve.ts   # http://localhost:8080
```

- **Arrows / WASD** — drive
- **SHIFT** (hold in corners) — drift; release for a boost, longer
  drifts charge a bigger one (white → blue → orange sparks)
- **SPACE / E / click** — use the held item
- **P** — pause · **R** — restart · touch buttons on coarse pointers

## Items

The further back you are, the stronger the box:

- **Pepper Pod** — instant boost
- **Bubble Shield** — blocks one hit
- **Moon Peel** — drops a slick peel behind you
- **Ember Orb** — homes in on the kart ahead and spins it once
- **Comet Star** — five seconds fast and untouchable

## How it is built

- `game/src/track.js` — the circuit as a sampled spline: lap progress,
  lateral offset, bend measurement, grid slots, the shortcut
- `game/src/kart.js` — arcade physics with a real drift state
  (heading and velocity are separate, so drifting is a held slip angle)
- `game/src/ai.js` — seven rival drivers: racing line, corner braking,
  drifting, item use, gentle rubber-banding
- `game/src/items.js` — item boxes, comeback-weighted rolls, effects
- `game/src/render.js` — the dusk festival circuit, karts, HUD, minimap
- `game/src/audio.js` — WebAudio synth: engine, chimes, fanfare
- `game/src/main.js` — race director: countdown, laps, standings,
  collisions, particles, results

Lap counting unwraps the spline index, so cutting across the infield
can never fake a lap; the dirt shortcut is legal, slower without a
boost, and signposted — finding it is part of the race.

MIT licensed. Original idea, art, sounds and names.
