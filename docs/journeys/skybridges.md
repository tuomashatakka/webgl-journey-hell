# SKYBRIDGES — Scene Specification

A first-person sprint across glass skybridges strung between glass supertalls,
a cloud sea a hundred metres below. Everything here is glass and all of it is
failing: the deck crazes under every footfall and drops away behind you, the
towers' curtain walls spiderweb and shed their panes as the run goes past, and
at the end of the second lap something detonates on the horizon. The flash, a
fireball, a shockfront that crosses the cloud sea and blows the city's glass
out, and a mushroom cloud that climbs for most of a minute before the signal
goes.

One unbroken route, nine sections. Each section is its own place — its own
architecture, its own time of day, its own way of breaking — joined by the
physical moves between them (a climb, a jump, a train, a fall, a catch).
Implemented as a single-pass raymarched GLSL ES 3.00 fragment shader
(`shader.ts` and `glsl/`, each build assembled and converted with `es300`). The
index's channel is a separate ES 1.00 picture of about 4 KB (`preview.ts`): a
glass deck, its rails and the city in haze, self-driving from `iTime`. It does
not run this shader.

---

## 1. Conventions

| Quantity | Value | Notes |
|----------|-------|-------|
| Units | 1 unit = 1 metre | the blast is authored in km |
| Forward speed | `SPEED = 5` m/s | `kinematics.ts` exports it; the shader is built from it |
| Lap | `LOOP_Z = 540` m, 108 s | nine 60 m sections, 12 s each |
| Eye height | 1.6 m above the deck | first person |
| Deck | 3.2 m wide (half 1.6) unless a section says otherwise | three panes across |
| Pane | 1.07 × 1.5 m laminated glass, 0.16 m with its frame | the unit everything cracks in |
| Cloud sea | cloud tops 120 m below deck level | a lit heightfield, not a backdrop |
| Gravity | 18 m/s² | ~1.8 g, for game feel |

**Camera model — first person.** The camera is the runner:
`ro = (lateral sway, pathY(z) + bob, z)`. The world is authored straight along
+z (canonical space) and bent around the camera by `unbend`, which rotates every
point about the runner by the route's heading change between the runner and the
point. The camera yaws by the same heading change `LOOKAHEAD` metres ahead, so
it looks *into* each bend (it used to look away from it).

**The sky is world-fixed.** Sky, sun, clouds, skyline and the blast are looked
up in true-world directions: the render frame is rotated by the route's heading
at the camera. When the route turns, the sun swings across the sky with it.

**Route turns.** Placed between set pieces, never through one, so a radially
symmetric structure is never sheared by `unbend`. Net +360° a lap, so the lap
seam carries no yaw jump.

| Centre z | Turn | Where |
|----------|------|-------|
| 206 | −60° (left) | at the pylon of The Wire |
| 390 | +120° (right) | inside the Frost Gallery's tube |
| 450 | +180° (right) | the Night Helix, around its tower |
| 510 | +120° (right) | across the Crown's plaza |

**World-Z bands.** Each section's set piece lives in a fixed band of canonical z,
guarded by a cheap range test, so a sample only ever pays for the structures
near it. Generic towers repeat every 36 m along both flanks (two cells and one
side per sample) and are switched off where a set piece owns the flank.

---

## 2. Glass, everywhere

### The deck
Laminated panes in a steel frame: three panes across, 1.5 m long, on two
longitudinal stringers with a cross beam every 3 m. Frameless glass balustrades
(1.1 m) with a steel handrail and base shoe. Pane edges read green (iron in the
glass, Beer–Lambert through the edge).

- **Flat glass does not distort.** The transmitted ray carries on along the view
  ray; only a crack, a sag or frost bends it.
- **Reflection:** Fresnel (Schlick, n = 1.5) of the world-fixed sky, so the
  blast reflects in every pane once it exists.
- **See-through:** with heavy effects the ray continues through the pane into the
  scene behind it (stringers, decks below, towers: `facadeBehind`, with their
  floors, mullions and rooms, but not their cracks); without, the background is the
  sky and the cloud sea, which is most of what is under a skybridge anyway.

### How the deck breaks
Every pane the runner crosses cracks at the instant the foot lands on it:

- a **spiderweb** around the impact point (alternate feet, ±0.2 m): 7–12 jagged
  radial cracks that reach the frame in about 0.12 s, then concentric chords
  between neighbouring radials that keep appearing for seconds as the load
  creeps. A white crush zone at the impact.
- **Shards tilt.** Each cell between radials and chords gets its own small normal
  tilt, so the sky reflection breaks into facets — the cue that reads as broken
  glass rather than lines drawn on glass. The cracked pane sags a few
  centimetres towards the impact.
- **Running cracks.** In later sections a longitudinal crack outruns the
  runner along the deck, stalls, and runs again.
- **The panes fall.** About a second after cracking, each pane splits along a
  random line into two pieces that drop and tumble independently; the steel frame
  hangs on for a few more seconds and then goes as whole 9 m segments. Glance
  back and the bridge is a skeleton raining glass into the cloud sea.
- **Pressure.** Damage grows with the run: lap one starts pristine, lap two
  starts already crazed, and side panes crack sympathetically after the centre
  pane. Every crack pop under the foot jolts the camera.

### The towers
Glass supertalls: chamfered boxes with setbacks and crowns, in four glass tints.
The curtain wall is a mullion grid (1.5 m), floor lines and spandrels every
3.6 m, and *oil-canning* — every pane a fraction of a degree off true, so
reflections break up pane by pane the way real curtain walls do. Behind the
vision glass, **interior mapping** (`interior`): a room per three panes, lit or
dark, seen through the reflection at normal incidence and glowing at night. A
room has a ceiling of light panels, a door and a wall of files at the back, a
row of desks 1.1 to 2 m in with a screen to each place (some left on), and in
two rooms of five roller blinds; one in six is to let. Everything in it goes to
its mean before it is finer than a pixel. The phone builds (`LITE`) keep the
lights and the blinds and leave the furniture out.

The towers crack along the journey. As the runner approaches, a crack front
spreads across the facade facing the route from a point near bridge height;
panes inside it spiderweb, a fraction blow out (a hole onto the room, jagged
remnants at the frame), and the burst sheds glitter. Damage accumulates over
the laps, and the blast's shockfront finishes the job.

---

## 3. Light and sky

- A Rayleigh-ish sky gradient driven by the sun's elevation, a Mie glow around
  the sun, horizon haze, a sun disc; clouds above the horizon.
- **The cloud sea** is a field of cumulus tops 120 m below the deck
  (`seaH`, true-world metres): mounds a few hundred metres across, puffed into
  billows and turrets (abs-noise: rounded heads, tight creases), the highest
  heads at `SEA_Y` and the troughs `SEA_DEPTH` (34 m) under them, drifting. The
  view ray marches the slab of the tops in even steps (`SEA_STEPS`, 12; 7 on
  `LITE`, at most 900 m of it), refines the crossing with one secant step and
  takes a normal from the field, with the cauliflower (`seaFine`) in the normal
  only, within 700 m. Two taps towards the sun (22 and 70 m) shade a head that
  stands in the way of it, so a low sun lays long shadows across the field. The
  sun lights the sides of the heads that face it even when it is low (the
  relief is strongest at dawn and dusk), the sky fills the creases, the edges
  silver against the sun, the city burns orange through the troughs at night,
  and the haze closes over it with range. It is marched once per pixel in
  `main()` (`gViewSea`); a reflection meets the plane of the tops and shades
  the field there with no march (`cloudSea`). Tower bases sink into it.
- **The skyline** to the horizon: glass towers as a heightfield silhouette, haze
  graded, catching the sun.
- **Shadows** are analytic: tower boxes along the sun's projection (a ray–box
  test per nearby tower), balustrades and handrails as lines projected on the
  deck, the Crown's space frame as its two chord grids and its diagonals. No shadow march.
- **ACES** tone map (the film's, `look.ts`); exposure per section (the shader's,
  before it).

---

## 4. The nine sections

> Each entry: **place · light · structure · how it breaks · the move out.**

### 1 · DAWN APPROACH (z 0–60)
- **Place:** a long straight bridge between two rows of slender glass towers.
- **Light:** sun 4° up, ahead-left, gold; long tower shadows across the deck; the
  towers' west faces on fire with reflected dawn.
- **Structure:** the reference deck — clear panes, glass balustrades, stringers.
- **Breaks:** the first footfalls crack the centre panes; lap one barely, lap two
  everywhere.
- **Out:** flat, straight on into the Interchange.

### 2 · THE INTERCHANGE (z 60–120)
- **Place:** a round glass hall (r 8 m, z 82–98) where bridges meet: a glass
  rotunda with steel ribs every 15° and a glass dome, spokes leaving it at deck
  level at ±70°, one span crossing overhead (+6.5 m) and one below (−7.5 m).
- **Light:** cool white midday, sun 28°; prismatic dispersion — rainbow
  caustics on the hall floor, coloured fringes on every rib.
- **Breaks:** the dome panes crack in sequence over your head as you cross the
  hall; the overhead span shatters and rains.
- **Out:** straight through the far door.

### 3 · THE CURTAIN WALL (z 120–180)
- **Place:** a colossal tower's face, 4.5 m to the left, filling half the view —
  the run climbs a glass stair-ramp cantilevered from it on steel brackets, 10 m
  up over the section.
- **Light:** high and bright (sun 45°, from the right), so the facade is a mirror
  of the sky and of the bridge on it.
- **Breaks:** a crack front races across the facade beside you, panes blooming
  into spiderwebs in sequence and popping out to fall past you.
- **Out:** onto The Wire at the top of the climb.

### 4 · THE WIRE (z 180–240)
- **Place:** a narrow (1.4 m) cable-stayed catwalk at +10 m between tower crowns.
  A steel mast to the left at z 206 rises to +52 m, six stays fan down to the
  catwalk; a single cable handrail, nothing on the right. The route turns −60°
  at the mast.
- **Light:** thin high-altitude teal, sun 62°, deep blue zenith; the cloud sea
  far below.
- **Breaks:** each step spiderwebs the catwalk and a running crack outruns you;
  at z 225 the catwalk snaps. The crowns around shed their glass in sheets.
- **Out (jump):** off the broken end with a forward hop,
  `y(τ) = y₀ + v₀τ − ½gτ²`, pitch down to the lower deck at y 0, head-dip on
  landing.

### 5 · THE GLASS LINE (z 240–300)
- **Place:** a short landing deck, then a leap onto the roof of a train on a
  lower viaduct (−6.6 m) that runs *through* a glass tower's atrium station
  (z 262–284): a tall hall cut through the tower, floor slabs and lit balconies
  either side, then out the far facade to where the viaduct is sheared off.
  - **The viaduct** is a U-girder: its webs' tops are the −6.6 deck level, the
    track (sleepers every 0.65 m, rails at ±0.75) is down in the trough at
    −7.7, pier caps under it, board joints and a rust stain on the concrete,
    and the end at 288 is ragged.
  - **The train** is five stainless cars, 3.1 m from skirt (−7.0) to crown
    (−3.9, the roof the runner rides): rounded shoulders, a crowned and fluted
    roof with two air-conditioning units and a hatch, rubber bellows between
    the cars, a blue stripe, a ribbon of windows onto a lit saloon, two doors a
    side, and a raked cab glazed dark with two lamps on the end cars.
  - **The station:** a platform either side at the girder's level (x 1.6–9.0)
    in terrazzo with a yellow edge, three balconies above it at 4.2 m
    (x 6.2–9.0) with glass balustrades and a handrail on posts, a lamp line
    under every slab, a coffered ceiling with a lamp in each coffer. Its walls
    are inside: they take the hall's light (daylight from the open ends, warm
    lamps) and mirror the hall, not the sky, except along it.
- **Light:** low side light from the right (sun 12°), hard and dramatic; inside
  the hall the sun comes in only through the open end it faces; sparks thrown
  back from the wheels, streaking out from the vanishing point beside the cars
  (never over the roof).
- **Breaks:** the station's facade shatters outward as the train punches through.
- **Out (fall):** the train rolls off the sheared end at z 288; free fall,
  pitch hard down, the stub receding.

### 6 · THE CANYON (z 300–360)
- **Place:** a slot 14 m wide between two towers (z 282–340): the fall drops
  between their facades, window grids streaming up past you; a glass bridge
  sweeps up from below between them and takes you.
  - **The facades** are finned: an anodised bronze fin 0.35 m deep at every
    1.5 m mullion, the glass set back behind them. A ray reaching the fins'
    plane goes on to the recessed glass (its rooms seen with that parallax)
    or, where it crosses a mullion on the way, meets a fin's side, darker
    deeper in; once a bay is finer than a pixel it is averaged to the fins'
    share of it. Looking along the slot the faces close up into a wall of fins.
  - **The glass mirrors the other tower** (`canyonMirror`): a reflection off
    an inner face crosses the 14 m slot analytically and lands on the opposite
    face — its panes, rooms, spandrels, mullions and fins, the low sun on it
    where neither tower is in the way, faded by the haze over the crossing.
    Only rays past that tower's top or ends reflect the sky.
- **Light:** golden, sun 3° ahead-right, bounced between the facades.
- **Breaks:** the catch cracks the rising deck from end to end; the facades
  craze around the impact.
- **Out (catch):** the fall decelerates onto a deck that curves up under it
  (z 300–306), then climbs out of the slot to −20.

### 7 · FROST GALLERY (z 360–420)
- **Place:** an enclosed tube bridge (r 2.6 m, its axis 1.25 m over the deck,
  z 363–417), glazed, frosted and rimed; a snowstorm outside; the world beyond
  only blurred shapes. The tube curves +120°. It is all in `glsl/frost.ts`: the
  geometry (`mapTube`) and the light on it.
  - **The structure:** box-section steel hoops every 3 m (`TUBE_BAY`), ten
    glazing bars round (`TUBE_ARC`, 36°, one pane square on the crown), so a
    pane is 3 × 1.63 m; an arm from the deck's edge to every hoop, and a
    handrail each side (1.1 and 0.58 m, a post every pane) that carries the
    balustrades' line on through. Icicles hang from the crown of the hoops in
    clumps, to 0.45 m (not in the phone builds).
  - **The frost** is ice ferns (`𐕣/glsl/fern`): a stem, barbs at sixty degrees
    to it and barbs on those, because that is how water vapour freezes on
    glass. They grow out of all four edges of a pane (the steel is what is
    cold), large ones (a root every 0.21 m) and small ones over their roots
    (0.075 m), on a crust of rime at the steel that thins out under them, with
    a film of ice over the middle of the pane: nothing sharp is ever seen
    through it. They are longer lower down, where the cold air pools, and lengthen
    with the damage; their roots stay put. Each has a relief: slopes towards
    the light are bright, the others dark. Barbs finer than a pixel go to their mean.
  - **Through it** (`frostBeyond`): the storm, dark, and the towers outside as
    soft shapes, a ten-step march of the towers alone held as a cone of about
    0.2 rad (the soft-shadow trick, six steps on the phone builds), faded by
    the snow in the air within a few tens of metres, their floors smeared to
    warm bands. Frost is not seen through with the see-through march: it
    blurs, so it does not pay for one.
  - **Snow** has caught on the outside: all over the crown's pane, deep on the
    next one down and a wedge on the bar of the one under that, with a ragged
    edge. The day comes through it at the thin edge and hardly at all lower
    down, blue. What sweeps past outside is a soft flicker in the panes. The
    screen's falling snow stops inside the sealed tube (on the tube and
    within 6 m) and falls only past its open ends.
  - **The steel** is rimed (`rimed`; steel `cInfo.x` 6, `y` how much): the cold metal
    furred white in patches, thickest underneath, the handrails less than the hoops.
  - **The deck** has the same ferns on every pane (`frostedDeck`), shorter and
    fewer where the run goes; the cracks are newer than the ice and cut it.
- **Light:** overcast, cold, diffuse; the sun a pale smear, and no glint of its
  disc on anything (`glint` is damped as the disc is). The tube is lit through
  its own glass (`frostDay`): each point glows with the overcast outside it
  (`ambient` of the outward normal), and the side towards the sun with a little more.
- **Breaks:** white fracture lines run through the frost layer, crystalline, as
  the tube flexes in the wind: one star to a pane, on a third of the panes and
  on more as the damage grows.
- **Out:** level, storm sway in and out.

### 8 · NIGHT HELIX (z 420–480)
- **Place:** night. The route coils +180° around a cylindrical glass tower whose
  floors are lit; its facade is the wall on your right, the ramp climbs and banks
  into the curve. Aurora overhead, the moon, the city glowing orange through the
  cloud sea.
- **Light:** moonlight and the tower's own windows.
- **Breaks:** the lit panes beside you crack and the light spills through.
- **Out:** the ramp climbs from −20 to +8 and levels onto the Crown.

### 9 · THE CROWN (z 480–540)
- **Place:** the top of the city: a wide glass plaza (12 m) under a steel space
  frame, the rest of the towers far below. The plaza curves +120°.
  - **The space frame** (z 496–524, `CROWN_TOP` 7 m over the deck) is a
    double layer, square on offset square: top chords on a 2.4 m grid
    (`CROWN_BAY`, x ±1.2, ±3.6, ±6.0) carrying the glass roof, bottom chords
    1.4 m lower (`CROWN_DEPTH`) on the grid offset by half a bay and stopping
    at the last nodes (x ±4.8, z ±12), every bottom node braced to the four
    top nodes round it, a ball at every node. The cell round the nearest
    bottom node holds all of its members, so the map pays for one cell.
  - **Six tree columns** stand off the plaza's edges (x ±6.25, every 9.6 m)
    on brackets: a trunk to 4.6 m, a capital, and three branches, to the two
    top edge nodes beside it and to the bottom node inboard.
- **Light:** brilliant noon, sun 70°, the space frame's shadow on the glass —
  both chord grids and the diagonals, each where the sun puts it (`crownShade`);
  the light blooms towards white and fades to dawn across the lap seam.
- **Breaks:** the plaza's panes craze outward from your path in every direction.
- **Out:** down a last flight across the seam into the Dawn Approach.

---

## 5. Camera height `pathY(z)`

| z band | behaviour | curve |
|--------|-----------|-------|
| 0–120 | level (eye 1.6) | constant |
| 120–180 | climb to +10 | ease-in-out |
| 180–225 | level at +10 (eye 11.6) | constant |
| 225–240 | jump down to 0 | gravity from the edge |
| 240–248 | landing deck | constant |
| 248–260 | leap onto the train roof (eye −2.3) | gravity |
| 260–288 | ride | low-frequency sway |
| 288–300 | free fall to −24 | `−½g'τ²` |
| 300–306 | caught: the deck curves under the fall, bottoming at −34.9 | decelerating arc |
| 306–356 | climbing out of the canyon to −20 | ease-in-out |
| 356–420 | level in the tube; storm sway | constant |
| 420–480 | the helix climbs to +8, banked right | ease-in-out |
| 480–526 | level on the crown | constant |
| 526–540 | down to 0 across the seam, into the light | ease-in-out |

**Glances.** Look down at the cracking deck every ~9 s; look back at the
collapse every ~13 s; look down on every jump and the fall; up on the climbs;
bank into the helix. During the blast the head turns to the cloud and keeps
looking, tilting up as it climbs, and every scripted glance stands down.

---

## 6. The end: the detonation

The run laps forever, so like every looping journey it borrows a lap count as
its ending: `CONFIG.signal.lossLaps.skybridges = 2` (3 min 36 s). The lap-three
boundary is the detonation, `T0 = 2 × 108 s`, and the shader keys the whole
event off its own clock, `e = iTime − T0` — the route is a pure function of the
clock, so this seeks like everything else.

The picture holds at full quality while the event plays:
`CONFIG.signal.holdSeconds.skybridges = 40` delays the journey's `signalAge`,
so the signal starts going at e ≈ 48 s and is gone by e ≈ 63 s, with the cloud
still climbing.

Ground zero is 16 km out at a true-world heading of +24° (ahead-right for the
first 42 s, when the route still runs straight).

| e (s) | beat |
|-------|------|
| 0–1.6 | **the flash** — the double flash: a spike the shock cuts off within hundredths of a second, a dip, then the long second white-out; the whole scene lit from the blast side; glare and a streak round the fireball, colour gone from the picture for a few seconds and a dark afterimage burned where the fireball first was |
| 0–6 | **the fireball** — white, then yellow, then orange, rising, boiling in bright cells with soot blooming over it as it cools; a condensation ring flickers round it (0.5–3.5 s) |
| 1–10 | **the shockfront** crosses the cloud sea towards you at 1.6 km/s: a bright ring at its foot and a wall of dust and torn cloud on it, backlit, with a condensation crest while the air is wet, tall near ground zero and still hundreds of metres high when it arrives; it swallows the towers it passes, and their glass bursts as it reaches them |
| 10 | **arrival** — one hard shove that rolls the head and a ring-down, every pane on the deck cracks at once, facade glass crazes milky (a dense mesh, not a star) and blows out, glass glitters in the air, and the air behind the front is dust that hides everything past a few tens of metres and thins over the next ten seconds |
| 1– | **the fires** — rooms whose windows face the blast catch from the heat pulse, a few at first and whole floors within seconds, smoke banking under the slabs |
| 3–60 | **the mushroom cloud** — the fireball becomes the cap and keeps rising (to ~8 km, its top near 10), a stem of dust drawn up under it in streaks, the cap rolling outward as a torus of cauliflower turrets with an ice-cap pileus above (6–26 s), rust-red with nitrogen dioxide for its first half minute; a base surge spreads across the cloud sea; the cap's underside glows through gaps in the smoke and cools from orange to red to brown |
| 12– | **the aftermath** — ash falling, the sky browning under the spreading pall, the sun dimmed; the head stays on the cloud |
| 48–63 | the signal goes |

The pressure wave is a cylinder round ground zero of radius `1.6 km/s × e`,
met by the ray (the view's and every reflection's), drawn in front of the sky
and of any scene hit farther away than it.

The cloud is an impostor in the sky function: a 2D signed field (cap with
toroidal lobes and a concave underside, stem, base surge, pileus, condensation
ring) in the plane through ground zero, its edges displaced by domain-warped fbm
that rolls round the cap's lobes and climbs the stem. Lit from the sun with a
pseudo-normal from the field, self-lit from its hot core, graded into the haze.
Because it is in the sky, it shows in every reflection.

Things to keep true:

- **The flash is a pulse, not a step.** A step on the intensity multiplies every
  surface by the flash for the rest of the run.
- **Author the sky in the scene's exposure,** not the event's: this is a daylit
  scene whose whites already sit near 1.0.
- **Never `pow(x, y)` on a signed `x`** — undefined in GLSL, NaN on some GPUs,
  and a NaN frame is black, indistinguishable from a very dark explosion. Square
  by multiplication.

---

## 7. Performance

- The full build (route page, env map bound), then lighter builds tried in
  order until one links (`SKYBRIDGES_BUILDS` in `shader.ts`, from `builds()`): lite (48 steps to
  130 m, two octaves, no blast crazing), min (the index channel's budgets), glass (no
  crazing or burning floors: `PLAIN_GLASS`), plain (no pressure-wave wall,
  glare or afterimage, the cloud as reflections see it: `PLAIN_BLAST`), and as
  a last resort the index's budgets with no ending, `NO_BLAST` implying both
  plain switches so it carries none of the ending's code — and
  after it the same on 28 and then 12 march steps (`skybridgesLastResort`). A phone
  starts at lite. A build that fails with the context lost stops the chain and
  is skipped from then on (remembered across reloads), and if nothing links the
  failure screen lists every build's error and the GPU's name. An Adreno 722
  (Chrome, ANGLE over GLES 3.2) refused every build down to the last resort, with
  no info log, down to 12 march steps: not size. `?diag=1` links the probe
  builds instead (`skybridgesProbe`: the 12-step build with the sky, the
  shading or the scene map stubbed out, `STUB_SKY` / `STUB_SHADE` /
  `STUB_MAP`, and a trivial control; then the same with the view's event
  globals, the crack noise or the dust storm left out, `PROBE_NO_VIEW` /
  `PROBE_NO_CRACK` / `PROBE_NO_STORM`) and lists which link.
- **The checkerboard rung.** Skybridges opts in (`checkerboard: true` in `journey.ts`): below the resolution floor the governor takes it before `lod`, and a live frame marches half its pixels and moves the rest from the last (`docs/pipeline.md`). Three edits in `glsl/camera.ts`: `WJH_FRAGCOORD` for the pixel, `WJH_CAMERA(ro, rgt, upv, fwd, 1.25)` after `cameraRay`, and the alpha `WJH_ALPHA(t, 1.0)`: the hit distance where the rung is built, as ever 1.0 where it is not (`probe --check`: identical). The shockfront's shove of `uv` is not in the camera the pipeline reads, so for the second the wave passes the reprojection is off by that shove and the neighbours carry it. Measured with `wjh checker skybridges --seconds=3 --fps=30 --w=480 --h=270` (a sprint at 1/30 s, whole against checkerboard, PSNR of the finished picture): dawn approach (10 s) mean 31.1 dB, worst 28.3; the canyon (60 s) 30.1, worst 28.7; the wire (150 s) 27.6, worst 25.6; the interchange of the second lap (230 s) 30.2, worst 28.8 (MAE 1.9 to 2.5 of 255, worst frame 3.1). That is the cost of a run at this speed: thin rails, window rows and the deck's grid, a pixel wide and a frame apart, come back a little dotted and soft (the saved worst frames show it, and no ghosting at the towers' edges); the fresh half is exact. The reprojection earns about half a dB over averaging the four neighbours here (32.6 against 32.1 at 320x180); where the camera is slow (liminal) it earns more. Sharper resampling (Catmull-Rom) and averaging the history with the neighbours were both tried and moved the PSNR by under 0.1 dB, so the compose stays the plain one. The march runs on half the fragments: SwiftShader frames of 524, 504, 439 and 587 ms came to 316, 283, 250 and 326 (about 0.57 of whole; indicative only). The rung is off for a frozen `?t=` frame and in every tool.
- The finish. Every build hands the film linear light: the exposure and the
  ending are the shader's, before the tone curve, and the film does the ACES and
  the 2.2 encode (`look.ts`). The run's own falloff, `1 - r²/4`, is a display
  effect: the film's vignette is a smoothstep, and the two darken different
  amounts across the frame. The white-out and the crown's seam are mixes toward
  values the tone curve maps to white (aces(40) is 1) and to the seam's tint at
  1.0. The index's channel draws no film and has no build of its own
  (its preview is `preview.ts`, which finishes its own picture).
- Heavy effects (`uHeavy`) add the see-through continuation march; everything
  else is the same at every tier. Frost takes no see-through march (it
  blurs what is behind it with `frostBeyond`, towers only), which more than
  doubled the frost gallery's frame rate with heavy effects on.
- **The march arrives.** The bent world is not a distance field: `map` is a
  distance in canonical space, and `mapAlong(w, rd)` divides it by how much
  faster than the ray its image goes by there, `stretchAlong`: the length of
  `rd` under `unbend`'s derivative, `|rd.xz - a'(z) rd.z (r.y, -r.x), rd.y|`,
  averaged over the step's two ends (a step out of the straight into a bend
  began at 1 and ended at 6, and went through the tower there). The old bound,
  `1 + r a'` for any direction, spent the far side of a bend in tiny steps. The
  steps are auto-relaxed (the march kit's `relax`), and a ray out of steps within
  0.15 m of what it skims ends on it. Evals per pixel fell from 44.9 to 37.4 over
  the probe's instants (17 %; the phone build's, 56 to 104 s, from 33.8 to 30.0),
  against a picture that no longer has specks of sky in the canyon's walls, or,
  on 48 steps, bites out of the towers and no far deck at all.
- **A face is read off its box.** In a bend the normal the map gives leans until
  it points nearer another axis, a chamfer is a tie, and a direction is turned by
  the heading at the *render-space* z (`canonDir`, `w.z`), not the canonical one.
  `boxFace` names the face, `rayImage` is the ray as canonical space has it, and
  `ontoFace` carries the hit on to the glass: along a face the march stops
  centimetres short and the rooms are metres off. Before, towers round a bend had
  their windows smeared into stripes.
- **The see-through march** takes 44 steps to 90 m (32 to 60 m left towers torn, or
  cut off, behind the glass). A tower seen there costs no normal, which is four
  evaluations: over the probe's instants the mean is 38.0 (it was 37.4) a pixel.
- **A deck's edge is not a curtain.** Beside the deck `deckPanes` hands back the
  distance to the slab's edge, and the gaps in the deck a bound of at least
  0.25 m, which is more than a hit's distance at `MAX_DIST` (0.21 m). They were
  a flat 0.02 and 0.05, and stood as sheets of glass along both sides of every
  deck from 15 m off (`gotchas.md`).
- Set pieces sit behind band tests: each of the nine banded set-piece sub-maps returns a
  bound before its body when the point is outside its z band (the bands cover
  every part of the piece). The deck has no band, it is bounded by its box; the
  towers have no band either. Towers are two cells on one side per sample, with
  the far flank bounded by its distance, and within 1.5 m of the centre line no
  tower can be nearer than |x| + 10, so `mapTowers` returns that bound outright
  (exact: the towers' inner faces are at |x| >= 13). Evals are unchanged by it,
  since they count calls to `map`; the film is byte-identical.
- Falling panes are a domain repetition clamped to their cell, so a march never
  steps over a neighbour.
- The mushroom cloud is skipped outside its bounding box; the blast costs nothing
  before `T0`.
- **The city is inlined as few times as possible.** A phone compiler pastes
  `map()` in at every call, and the whole city at ten call sites (the view
  march, the see-through march, and four taps for each of two normals) is a
  program an Adreno 722 would not link — the `?diag=1` probes linked only with
  the shading or the map stubbed out. The normal's four taps are a loop (one
  call), and the phone builds (`LITE`) light what is seen through glass as if it
  faced the eye, with no normal at all. The desktop picture is unchanged.
- **The event is built once per pixel.** Phone compilers inline `sky()` into all
  of its call sites, and a sky carrying the full cloud and the pressure wave in
  each of them is a program some phones will not link ("link: no info log").
  `main()` evaluates the full cloud and the wall for the view ray into
  `gViewCloud` / `gViewWall`; every `sky(…, 1.0)` call looks along the view ray
  (flat glass bends nothing) and reuses them, and reflections take
  `mushroomLite`, the same field without the billow lighting. Keep the inlined
  size of `main` at or below what it was when this was written.
- Shadows are closed-form; there is no secondary march for them.
- The cloud sea's march (`cloudSeaView`) is built once, in `main()`, like the
  event's layers; every `sky(…, 1.0)` reuses `gViewSea`, and a reflection's
  `cloudSea` is one evaluation of the field, cheaper than the fbm it replaced.

---

## 8. Files

- `shader.ts` — the two variants; `glsl/foundation.ts` (uniforms, timeline,
  route, path), `glsl/atmosphere.ts` (light per section, sky, cloud sea,
  skyline), `glsl/blast.ts` (the detonation), `glsl/cracks.ts` (spiderweb and
  running cracks), `glsl/structures.ts` (deck, set pieces, towers),
  `glsl/materials.ts` (scene, normals, shading) with `glsl/facades.ts` spliced
  into it (curtain walls: rooms, panes, the canyon's fins and mirror),
  `glsl/frost.ts` spliced into both (the frost gallery: `tubeGlsl` into the
  structures, `frostGlsl` into the materials),
  `glsl/camera.ts` (choreography, main).
- `kinematics.ts` — speed, lap, section names and bands (HUD and the shader both
  read them).
- `journey.ts` — wires the env map.

## The attendant

On the deck behind the runner in every glance back, 9 m off and a metre nearer each glance for six glances (`attendant`, `glsl/camera.ts`). He is never in front. The rules are in `docs/the-attendant.md`.
