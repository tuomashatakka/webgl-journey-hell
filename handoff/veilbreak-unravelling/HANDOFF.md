# Handoff: veilbreak, the unravelling

Branch: `veilbreak-unravelling` (from `main` at a33681a). Continue on this branch. Do not push to `main`; open a PR only if the owner asks.

Delete this whole `handoff/` folder in the last commit before the work is merged.

## First, read

`AGENTS.md`, `README.md`, `docs/architecture.md`, `docs/design-system.md`, `gotchas.md`, `docs/journeys/veilbreak.md`, then every file under `src/journeys/veilbreak/`. The rules that bite:

* GLSL lives in JS template literals: never a backtick in a GLSL comment. `pow(x, ...)` with a possibly negative x is a black frame.
* The map is sphere-traced at 0.92 of the distance: nothing may return more than the true distance. Bent or cut shapes divide by the bound of their slope. One chapter and one cell is asked per sample; a thing stays inside its cell less the clearance the function hands back for its neighbours.
* The simulation's `step` is deterministic; `snapshot()` carries everything `step` carries.
* No dead code, no barrels, no semicolons, single quotes, aligned assignments. bun, not npm.
* Commits: small, per phase, plain messages, **no co-author trailers**.
* When behaviour, a constant or a path changes, the doc that describes it changes in the same commit.
* Do not trust a delegate's verification: run the gate yourself.

## What the owner asked for (all of it, in their words, condensed)

Reference pictures are in `handoff/veilbreak-unravelling/refs/`.

1. Maggots should occasionally climb on the screen, like the walking fly (`crawler`, the LENS slip). Ref `01-maggot-tide.jpg`.
2. Tentacles should move way more, occasionally almost getting in the way but always moving away; mostly single coloured; shaped like an octopus's.
3. Goo should look like goo: a little translucent, dripping, a bit bulging. Structures should melt into goo instead of having it painted on their surfaces. Ref `02-goo-on-surfaces.jpg`.
4. Tentacles coming from the clouds are cut off abruptly at their top; some horizon buildings look like 2D cardboard. Ref `03-cut-off-tentacles-cardboard-skyline.jpg`. (The message had an unfinished line after this: "also, the". Nobody knows what it was; tell the owner it was left open.)
5. Lightning bolts should sometimes make a part of the floor crack and fall down.
6. The tentacle entity (the mourner: the crescent-headed, nine-eyed thing at the end) should never be shown. Instead things should constantly get more and more confusing.
7. Titles get a pre-title "at [n]th hour" with the roman numeral for [n]; the number is not in the title itself.
8. Pillars beside and above the walking path are too square.
9. All tentacles hanging from a roof should drip goo.
10. The pillars that turn people-like should end up more human-shaped, move a bit more, and their surroundings should be a bit darker.
11. Sudden glitch movements of all objects should come with digital glitching (colour offset, bit decay and such).
12. A cliff like `04-cliff-reference.jpg` (a huge flat-topped slab of rock with a jagged, icicle-like underside, black ringed tentacles rising from below) dwarfing the walkway. In the second lap it breaks and falls as one huge piece, just missing the camera. Straight after it has fallen and taken half the walkway with it, multiple HUGE tentacles emerge from the missing side.
13. The tunnel (brood hall) should have translucent huge maggots, roaches, slugs and other gross things sludging over its floor, walls and ceiling. Also flying whale-looking entities that digitally glitch out and in after swimming in the sky a moment. Ref `05-whale-reference.jpg`.

## Done on this branch

`state/before-any-change.jpg` and `state/after-agents-merged.jpg` are contact sheets of the journey before and now.

| item | commit | state |
| --- | --- | --- |
| 6 (half) | e879e9f | mourner removed from the scene; new uniforms `uLost`, `uFall`, `uBreak`, `uJolt` driven by the simulation; camera roll and wander grow with `uLost`; last hour renamed `NO HOUR ANSWERS TO ITS NAME` |
| 7 | c828001 | `pretitleText` in `src/packages/journey/label.ts`, drawn above the title by `glitchTitle.ts`. **Never seen rendered on the real page**: look at it (`#journey-section-heading`) |
| 6 | fca3302 | mourner removed from `preview.ts`. Never seen rendered (no tool renders a preview) |
| 11 | cc3fc0c | `src/journeys/veilbreak/glitch.ts`: a display effect pass, energy `max(uJolt, twitchAt(t, uLost), ending floor)`. Force it: `--u.uLost=0 --u.uJolt=0.6`. Its stuck-channel blocks are pure green, which is loud: consider toning down |
| 10 (form, motion) | 9077112 | `addStanding` in `glsl/brood.ts` is a person. "Surroundings a bit darker" is NOT done |
| 8 | 31a7ddc | `glsl/city.ts`: round columns with capitals, arcade for the beams, arched mouths, pointed portals, tapered gantry legs, octagonal pylons with pointed arches, shouldered stelae |
| 4, part of 2 and 9 | d565fc3 | `glsl/far.ts`: far towers have a side face, strands taper and curl, far hanging strands drip, everything melts into the veil |
| 13 (whales) | 980a008 | `glsl/whale.ts`. First whale of lap 1 is at about 110 s: consider one earlier |
| 13 (vermin) | a81c453 | `glsl/vermin.ts`. Crown creatures read as pale shapes floating on black, and everything leans green: could use the hall's light, not only glow |

Gates when last run (before the vermin commit, which then compiled): `wjh glsl veilbreak` ok, tsc clean outside stale `.next/`, eslint only the `light.ts` max-lines warning (it predates this branch), knip clean, `bun test` 417 pass and 1 expected failure: `veilbreak sounds the same graph` (the audio baseline, see Finishing). `bun run check`, `bun run build` and the probe/evals/digest/stats baselines have NOT been run or updated.

## What the simulation already gives the shader (e879e9f)

`uniforms.ts`, `kinematics.ts`, `timeline.ts`:

* `uLost` 0..1: how far the picture has lost its way (`lostAt`): 0.72 of it over the laps, the rest over 22 s of the ending.
* `uFall`: seconds since the cliff's shelf let go, 0 before. Starts when the walk is `VEILBREAK_FALL.at` = 206 m into lap index 1, which is 12 m into the ring road's band. Capped at 120, so it stays "fallen" for the rest of the journey. `FALL_LANDS = 3.6` s: the simulation sets `uJolt = 1` as the count crosses it. The walk slows to 0.42 of its speed until 5 s, looks up-left and follows the fall down, and afterwards keeps 2.4 m right of the centre line between lap metres 214 and 296 (`GAP_FROM`, `GAP_TO`, `GAP_SHIFT`): ring road band z 20 to 102, full shift over z 34 to 86.
* `uBreak` = (x across the route, metres past the first gate, seconds since, count; count 0 = none yet): the floor a lightning strike breaks. Begun on a storm strike with a chance rising with the rot, 15 to 27 m ahead of the walk, only in `BREAK_ZONES` (ring road past the cliff, quay, long span), x = ±(3.9..5.4). Sets `uJolt` to 0.8.
* `uJolt`: 1 when a slip begins and when the shelf lands, decays with tau 0.3 s.
* `uEnd.x` is `unravel` (was `stoop`): 0..1 over the ending.
* `gJump` (shader global, `glsl/twitch.ts`): `twitchAt(gT, uLost)`, non-zero for 0.07 to 0.24 s now and then, more often with `uLost`. **Nothing in the scene reads it yet**: objects do not jump on a twitch, only the glitch pass fires. Item 11 needs both.

Nothing in the shader reads `uFall` or `uBreak` yet.

## Still to do, with the design already worked out

Work through these in order; after each, `wjh glsl veilbreak`, a contact sheet, a commit.

### A. The cliff, its fall, the gap, the huge tentacles (item 12)

In `glsl/city.ts` (`cliffTop`, `sdCliff`, `hungAt`, `sdChunks`, `sdHung`, `sdRingRoad`), `glsl/brood.ts` (`broodRingRoad`), `glsl/light.ts` (`arcsNow` k < 2, `stripOn`, the rock branch of `shade`). The cliff is on the left of the ring road's cells 0 to 3 (band z 2 to 94), asked whole (not per cell) while `ci < 3.5`.

* Make the wall tower: top about 50 to 68 m (e.g. `50 + 12 tri(z/41+0.2) + 5 tri(z/12.7) + 1.6 tri(z/3.3)`, slope bound 2.34, divide by 2.55), face as now with the lean cut to about 0.08 per metre so its top stays left of x = -9, end ramps of slope 8 (divide by 8.06) so it is at full height from z 10 to 86.
* On it, a shelf: a flat-topped slab from inside the wall (x = -34) out over the left half of the road to a ragged lip near x = -3.2 (tri-wave cut), band z 27 to 86, top y = 74, underside about y = 52 with stalactite spikes down to about 38 (a product or min of two tri waves; divide by the bound, about 4.2, and also take `max(d, 38.0 - q.y)` so rays from far below still stride). Ask it through a box. Before it falls, no hung tower may be let down through it (`hungAt` for cells 1 to 3 only once it is gone; let them down over about 20 s of `uFall`).
* The fall, on f = `uFall`: 0 to 0.8 s it cracks (a violet line where it joins the wall, a shudder of a few centimetres); then it drops under about 9.8 m/s² with a small tilt about the z axis, hinged at the wall (rigid motion of the sample point, so the distance stays exact). The spikes reach the road at f = 3.6. It goes on down and is not asked once it is under y = -120.
* From f >= 3.6 the deck's left part is gone over band z 30 to 84 where x < about -1.2 (ragged): `max(deck, -hole)` in `sdRingRoad`, not in `sdDeck` (the long span shares it). The left strip is off there (`stripOn`), the parapet with it. The jolt and the glitch pass cover the pop.
* Five huge tentacles in the gap, their own lattice of pitch 11 m (band z 34, 45, 56, 67, 78; one asked per sample, stand-in `5.5 - abs(lz) + 1.0`): base x about -6.5, radius 3 to 3.4 at the root, from y = -45 up to 35 to 60 m, emerging one after another over f = 4.3 to 10 and staying for lap 3. Their tips sway out over the road; at eye height they stay left of x = -2.5 (the walk is at x >= 1.7 there).
* `sdChunks` goes from the new `cliffTop` to what hangs; the arcs k < 2 start from the shelf's spikes before the fall and from the hung towers' spires after.

### B. The floor a bolt breaks (item 5)

`uBreak`. For age < 0.3 s a fifth arc from the veil straight down to (x, 0, `nearZ(uBreak.y)`) and a violet blaze in the cracks round it; a hole about 1.5 m half-size with a ragged edge cut out of the deck or the ground there (`max(d, -hole)`, matched with `lapDz(zw, uBreak.y)`, in the ring road, quay and long span); the piece itself, a slab asked through a ball, tumbling down and gone in about 2 s. Only one break exists at a time (the uniform holds the latest), so an old hole closes when the next opens: acceptable, or keep two in the simulation.

### C. Tentacles (items 2, 9)

`sdStalk`, `sdLimb` in `glsl/brood.ts`, the `M_COIL` branch of `shade`.

* Faster: the sway's clock is `gT * 0.31` (a 20 s period); make it about three times that and add a quicker wave running down toward the tip. Speed does not change the 0.62 bound; amplitude does (tip strays at most a fifth of the length).
* Add a lean toward the route that comes and goes per tentacle and reverses as the walk gets within about 12 m: almost in the way, always moving away. Callers know the tentacle's place; `sdStalk` needs it passed in.
* `sdLimb` multiplies its wander by `unseen(at)` (still while looked at, through lap 2). The owner wants more movement: keep at least about half of it when looked at, and say so in the doc's "What wakes".
* Octopus: a smooth taper to a thin tip, two rows of suckers down one side (the cosine of the angle round the axis is nearly free: `v.x / length(v)`, pack it into `gCoil.y` for stalks, which is -2 today), one dark colour: no pale plates, no lit grooves.
* On a twitch (`gJump` > 0) offset them (and other woken things) by a hash of `gTwitch` times `gJump`, inside their cell clearance.
* Every hanging tentacle drips: the concourse's skylight stalks, the ring road's let-down stalks, the quay's hoist, the long span's hangers. A thread from the tip with a drop that swells, lets go and falls on its own clock, `M_GOO`. `sdDrips` is the model. The concourse's beam is now an arcade: its soffit is `8.8 - R + sqrt(R*R - u*u)` (nave, |x| < 10.5: u = |x|, R = 31.53; aisle: u = |x| - 17.75, R = 15.5), always at or below 8.8, so the existing drips still hang from stone but could start on the soffit.

### D. Goo (item 3)

Today the black is a colour swap in `shade` ("the rot": `taken` patches with a violet edge, and `ooze` runs on upright faces). Make it matter: in the map, a cheap lumpy field (sines, no noise) that swells surfaces outward and sags them downward where the rot has taken them, scaled only near a surface, shared with `shade` so the two agree; in `shade`, a jelly: thickness from the view angle, the material under it showing through thin edges, a rim, high gloss, drips at the lower edge of every patch. The banded black pillars with violet edges in `02-goo-on-surfaces.jpg` are what to get away from.

### E. Maggots on the glass (item 1)

Like `crawler` in `glsl/light.ts`, called from `main()` in `shader.ts`: grubs climbing the lens from the bottom, a few at a time on their own clock while the grub tide is on (`uRot.x > 0.9`, see `matOf`) and more through the ending (`uEnd.x`). Sharp, pale, with a little shadow, segmented, working their way up and sometimes dropping off.

### F. More and more confusing, and the ending (item 6)

Use `uLost` and `uEnd.x` in the shader: ray warps that breathe, a focal length that drifts, instants where the picture is mirrored or the chapters' looks swap, objects that jump on the twitch (C). No entity is revealed at the end: the walk stops, the tide comes up the lens, the picture comes apart. Check `docs/journeys/veilbreak.md` "The ending" against what the code now does and rewrite it.

### G. Smaller things

* Marched things that reach the veil (the let-down stalks from `VEIL_Y + 4`, the hangers, hung towers) still end in a hard line: blend hits above about `VEIL_Y - 26` into `veilAt` in `main()`, as `far.ts` now does.
* The mourning: ambient a little darker round the standing (`shade`, chapter 5).
* `glsl/light.ts` is over the lint's max-lines: split it (the arcs to `glsl/storm.ts`, the glass and the grubs to their own files) and register the chunks in `shader.ts`.

## Finishing

1. Docs: `docs/journeys/veilbreak.md` needs a full pass (the mourner is gone, new uniforms, the shelf's fall and its timing, the slips, the ending, the brood hall's vermin, the whales, the glitch pass, the pre-title, the figures, the pillars, costs and the film's timings: the fall slows lap 2 by a few seconds). The README's veilbreak row still says something walks on the horizon. Check `docs/the-attendant.md`, `docs/runtime.md`, `docs/pipeline.md`.
2. Baselines, deliberately and only at the end: `bun run wjh probe veilbreak --update` (and the `--evals` one), `bun tools/shader-digest.ts --write`, `bun run wjh stats` against `perf/budgets.json`, `AUDIO_GATE_UPDATE=1 bun test src/journeys/audio.test.mjs`, the poster if it is stale (`bun run wjh posters veilbreak`; the poster instant is t = 262).
3. `bun run check`, `bun run build`.
4. Look at all of it: `bun run wjh contact veilbreak --at=... --cols=4 --w=480 --h=300 --out=<abs>.jpg`. Laps at 1x: about 0 to 153 s, 153 to 308 s, 308 to 466 s, then the ending.
5. Delete `handoff/`.

## Tooling notes

* `bun run wjh glsl veilbreak` after every shader edit; `wjh shot veilbreak --t=<s> --pointer=<x>,<y> --out=<abs.png>`; `--u.<name>=<v>` overrides a uniform; `wjh probe veilbreak --evals --from= --to= --step=` for the map's cost.
* The tools need a Chromium. If none is cached, `node tools/doctor.mjs` says so: install Playwright's, or set `JOURNEY_CHROMIUM` to a Chrome binary.
* `bunx tsc --noEmit` may print errors under `.next/` from stale generated types: ignore those or run a build.
* The archive films are Git LFS (`assets/archive/**/*.gif`); the scheduled-run filming in `AGENTS.md` does not apply to this work unless the owner asks.
