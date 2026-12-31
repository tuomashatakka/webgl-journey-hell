# THE LOOP LINE

A driverless people-mover on a closed circuit of nine bays, with no terminus.
It never stops running because the timetable has no last train, and it comes back
round a little more broken every time.

This is the repo's rasterized journey: actual triangles through a WebGL2 context
with a depth buffer (`scene()`, `src/packages/journey/render.ts`; its bloom, exposure, ACES, vignette and grain are the shared film's, its streak a scene effect: `look.ts`), shaded from the Δ library
— photographed CC0 surfaces and skies from ambientCG (`src/packages/delta`, see `docs/asset-library.md`).

## Why a closed loop is allowed to cheat

| journey | approach |
| --- | --- |
| `stairwell` | joins acts in space, each in its own coordinates, through a wall |
| `natatorium` | moves the section table to the CPU and uploads an affine transform per section |
| `switchback` | rectifies: the camera never moves, the world shears around it |

All three exist because their routes are *unbounded*. A closed circuit is not. It
is 2.08 km long and then it is the same 2.08 km again — so this journey builds the
whole thing, once, and lets an ordinary camera move through it. No turn-radius
floor, no coordinate drift, and a track that could cross itself.

## The circuit

| # | bay | the room | the light | how it fails |
| --- | --- | --- | --- | --- |
| 1 | PLATFORM SIX | cream subway tile, a platform with a yellow line, columns, benches, roundels, posters | warm fluorescent strips | the edge crumbles |
| 2 | THE RUNNING TUNNEL | a bored tube, cast-iron rings, cable runs | a bulkhead every 16 m | the rings crack and slip |
| 3 | THE CONCOURSE | a vaulted hall, terrazzo walkways, mezzanine galleries, shuttered shops; **the points** | big pendant globes | the vault comes loose |
| 4 | THE CUT | a ten-metre cutting under the day: battered brick retaining walls with counterforts, a drain and cable troughs along the cess, plate-girder overbridges, fences on the crest | the noon sky (Δ `DAY`) and its sun | the sky comes down |
| 5 | THE ANNEX | a low flooded interchange: a disused platform, tiled columns, a coffered ceiling, a set left standing in the water | flickering green tubes | the water rises a step per lap |
| 6 | THE VIADUCT | a brick viaduct on arches over a city at dusk: shopfronts, storeys, roof plant and water tanks | sodium lamps on the parapets, a thousand windows | the city goes dark |
| 7 | THE STACKS | a machine hall through a corrugated building, rows of 45 U cabinets under cable trays and roof beams | cold battens on drop rods, server LEDs, a beacon on every cabinet | the racks advance, and go dark |
| 8 | THE DEPOT | a night yard: sidings, parked sets with lit windows, a shed | floodlight masts (Δ `NIGHT`) | the yard empties |
| 9 | THE TURNBACK | a plate-girder trestle over nothing, ending in a cliff | red signal lamps, a deep-field sky and its cold moon | the structure leaves one member at a time |

Every open bay is fenced off from every other open bay by an enclosed one —
noon, dusk and night do not agree, and the only way a sky can change without
anyone seeing it change is while nobody can see the sky. DEPOT and TURNBACK are
the one adjacent pair; they share a night and crossfade across sixty metres.

The plan is a polar radius table, elevation keyed by loop fraction (two passes
— flat to learn each control point's arc fraction, then real), and the whole
design curve is resampled every 9 m. Both circuits are splines through that one
dense resampling.

## The chord

`ALT` leaves `MAIN` inside THE CONCOURSE, is pulled toward the straight line to
the rejoin and bowed further inward, sags into a shallow dip, and merges inside
THE ANNEX: THE CHORD, an unlined brick bore with no light of its own. It skips
THE CUT — the only daylight on the circuit. On lap one you ride past the point
machine and see the chord's mouth in the concourse end wall beside the daylight
portal; on lap three (`SWITCH_LAP = 2`, zero-based) it throws.

Because both splines run through the same points outside the detour, and
Catmull-Rom is local, they are the *same segments* there:

```
before the points    altS = mainS
after the rejoin     altS = altLength - (mainLength - mainS)
```

The handover therefore needs no rebase at all — the points sit at the same arc
length on both circuits — and every alt bay boundary is carried across exactly,
without a nearest-point search that could snap a boundary onto the wrong branch.
The chord's own span runs between the two portal planes it crosses (found by
bisection), so the HUD says CONCOURSE until you are actually in the bore.

`bun tools/verify-geometry.ts` checks the identity (50 µm before the points,
1e-12 m after the rejoin), that the chord clears the daylight portal in both
walls (13.8 m and 10.2 m), and that no grade exceeds 10% or radius falls below
50 m.

## Seamless rooms

The old renderer gave each draw its own bay's fog and cleared to the camera's,
so a doorway showed a hard line where one fog met the other and crossing a
boundary changed the colour of everything at once. Now:

* **The medium is a function of arc length.** Every vertex computes fog colour,
  density, ambient and openness from its own `s`, blended across ±15 m of every
  boundary from uniforms for its bay and both neighbours; the camera's medium
  comes from the CPU by the same function. Fog is integrated as two
  half-segments — the camera's air near, the surface's far — which is
  continuous everywhere and right at both ends.
* **Portals are cut per pixel.** Where a bay ends against a smaller mouth, a
  facade, a single quad carries the wall and the fragment shader cuts
  the opening(s) from a polygon distance field, antialiased through
  alpha-to-coverage. The concourse end wall has two: daylight, and the chord's
  skewed mouth, projected onto the wall along the chord's own direction.
* **The sky changes only where it cannot be seen**: an enclosed bay shows the
  sky of the next open bay ahead, except for its first 25 m.
* **Exposure is authored per bay** and blended across ±25 m — not metered,
  because `?t=` must reproduce.

`node tools/journey.mjs scan loop-line --bare` across every boundary measures
the worst frame-to-frame change at 2.6–3.2× the baseline, exactly where the
camera passes through a mouth and the walls sweep past — motion, not a pop.

## Materials and light

* Shells are profiles swept along the curve, one draw per surface. Texture `u`
  runs along the track in metres, `v` up a wall and across a floor (so courses
  stay horizontal on both walls), round a vault by perimeter.
* **Ambient occlusion is baked into the sections**: concave corners are found
  from the turn direction, extra points carry the gradient out into the face,
  and the value rides in the *length* of the vertex normal. A crack in a wall
  shows the **rock layer** — the main section pushed outward and left whole —
  not the sky map behind everything.
* Every Δ map is used: colour, normal (with a derivative-built tangent frame),
  roughness (GGX), displacement (parallax occlusion close up; tier 0 draws it
  flat: `QualityHints.parallax`, `CONFIG.quality.tiers`, the only tier-0 change
  to the picture, mean 0.2 to 0.3 of 255 on the sampled frames), AO (on indirect
  light only), metalness.
* Weather on the steel left outside: the running tunnel's cast-iron rings are
  riveted plate, the cut's overbridge girders, the depot shed's frames, the annex's fire main and the
  turnback's plate deck are rusted plate, the city's roof tanks weathered planks.
* 24 lamps per draw — the bay's nearest to the camera, lamps ahead counted
  nearer than lamps behind — then, for prop families, only those that can reach
  one of the family's instances (`reachMask`: the unit's radius, the rupture's
  slack and the lamp's range; a lamp out of range everywhere adds exactly zero,
  so it is not uploaded). Shells, headwalls, the flood and the cab keep the full
  set; the flood's mirror term has no range test. About 3 % fewer uploads over
  the circuit (13.7 to 13.3 per prop draw). Plus the headlight, plus sky irradiance from the
  map's mip chain and the map's own sun where the bay is open.
* The eight lamps nearest the camera scatter into the air with Miles Macklin's
  closed form (atan difference over closest approach), capped per lamp so a
  floodlight does not turn the yard to soup.
* Procedural surfaces where a photograph cannot do it: lit and dark windows by
  instance seed (fading to their mean with distance), server LEDs blinking on
  their own clocks, carriage window bands, posters and shop signs, a polished
  running surface on the rails.
* **A cabinet is one box and a face drawn in the shader** (`MODE_RACK`): a door
  frame, a plinth, a header and 45 U of equipment in 4 U blocks — blanking
  plate, four servers, two drive shelves or a switch, by instance seed — with
  bezel seams and 4 mm lamps. A lamp smaller than a pixel is drawn at the
  pixel's size and proportionally dimmer, and past a 4 cm footprint the block
  shows its mean, so the rows do not shimmer. Cabinets stand 5.3 m off the
  centre line in runs of eleven. A cabinet's seed is its failure roll, the
  same as a lamp's: past `lightFail` it goes dark and its blue beacon turns
  red.
* **Only the cabinets advance.** `ADVANCE` moves an instance by its tint, and
  only racks are tinted; before that the rails, the strips and everything else
  in the bay walked sideways with them. The walk is capped at 3 m, which
  leaves a face 1.75 m off the centre line.
* **THE CONCOURSE is a tiled hall** (`HALL` in `geometry/profiles.ts`). An
  elliptical vault in glazed cream tile, 36 m across and springing at 8.6 m
  (crown 16 m), with a brick rib every 7.5 m carried down the wall on a
  pilaster to the gallery deck; a cast-iron column under each gallery front on
  the rib's line, the pendant globes on every other rib. The track runs in a
  ballasted well 3.8 m wide between two terrazzo concourse floors at
  platform height (1 m), balustraded along the well. The right floor is its
  own section (`Profile.until`) and stops `JUNCTION_LEAD + 6` m before the
  hall's end, short of the points, with a balustrade across its end: from there
  the well opens out to the right wall, ballasted, for the chord to swing
  across to its mouth. A headwall at the hall's start closes the floors'
  section where it shows past the tube's mouth. Shuttered shops line both
  walls under the galleries, a lit fascia over each shutter; the walls and the
  end wall are the same tile. The hall's ambient is the tile's bounce,
  0.085. The other bays are pixel-identical on the probe.
* **THE CUT is a railway cutting** (`CUT` and `cutFace` in `geometry/profiles.ts`).
  Walked across: a coping that overhangs the face, engineering brick battered
  back one in four from 5.45 m off the centre line at the plinth to 7.7 m under
  the coping (10.08 m up), a 1 m concrete plinth, a drain at its foot, the
  cess at -0.3 with concrete cable troughing 4.25 m out, a ballast shoulder,
  and the bed filled to the top of the sleepers (-0.12). Counterforts stand
  0.35 m proud of the face every 6.5 m of arc length under a sloped stone cap;
  a weep pipe 2.2 m up sits halfway between each pair. An overbridge replaces
  the counterfort on every thirteenth place: two plate girders 7.8 m apart
  (web, flanges, a stiffener every 1.2 m) on bed stones in the face, cross
  girders under a deck slab, a railing on top. The end wall is the same brick,
  the annex mouth framed by stone jambs and a lintel, its parapet coped.
* **The brick carries its weather in the shader** (mode `STAINED`, surface
  `brickCut`): streaks of run-off down from the coping, of a length per metre
  of wall; a green-black fan under every weep hole, on the same 6.5 m grid as
  the dressing; pale lime patches; a damp green foot. Past a few centimetres a
  pixel the streaks show their mean. The other bays are pixel-identical on the
  probe.
* **THE ANNEX is a drowned interchange** (`ANNEX` in `geometry/profiles.ts`,
  `dressAnnex` in `dressing.ts`). A platform 0.92 m up runs along the left wall
  (r -7.2), its edge 1.95 m off the centre line, from a ramp 9 m inside each
  mouth; the chord comes in from the right, so nothing there is above the slab.
  Everything keeps to one 7.5 m grid: a cross beam (soffit 4.2) on a girder
  over each of three column rows (r -3.5, 5.6, 15.2; those in the chord's way
  are left out), the tubes halfway between in troughs on rods, one over the
  platform in every bay of the grid and one over the track and over the far road
  in turn, 56 lamps as before. Columns are tiled shafts with cut corners under
  flared concrete heads. The platform has what a station has, out of use:
  posters, roundels, benches, shuttered ways out, hanging signs (mode `WAY`).
  On the far road (r 10.4), past the rejoin, stand four of the depot's cars, the
  third still lit. The air is 0.013 per metre, where 0.02 hid the hall.
  `annex.test.mjs` holds all of it clear of a car on either circuit.
* **The flood marks what it stands against** (`shader/tide.ts`, mode `TIDE`).
  Paint keeps to the floor and stains to the water: `uFlood` is the flood's
  world height, so the marks are level while the bay dips. Tiled faces are green
  to 2 m, a black course, cream above, with tiles gone in patches on the
  photograph's own 0.25 by 1/6 m grid; over the water a slimed wet band, a brown
  silt, and a line for each of three earlier heights. The concrete overhead has
  damp round its leaks and lime where they dried.
* **What the reflection leaves out**: a unit marked `fine` (straps, sign frames,
  the third rail, fence posts) is not drawn in the flood's mirror pass.
* **THE DEPOT's parked sets are cars** (`carriage`, `carriageFrame`, `bogie`
  in `geometry/units.ts`, the body in `geometry/rolling.ts`, the face in
  `shader/carriage.ts`). A body 17.2 m long with tumblehome sides and a curved
  roof (crown 3.68 m, widest 1.43 m off the centre line at 1.5 m), swept in
  metre-long rings so it shatters into panels; consecutive cars stand 18.4 m
  apart so their gangway bellows meet. Under it, solebars, equipment cases
  and a coupler at each end; two bogies 6.1 m off the middle, each with side
  frames, spring nests over the axleboxes and four wheels on the rail head.
  The shader draws a double door 1.36 m wide at 4.6 m either side of the
  middle (red, with a window in each leaf), six rounded panes between the
  doors and two in each end bay, a black window surround, a red stripe, grime
  from the bogies up and a ribbed grey roof. A lit car shows its saloon,
  interior-mapped from the camera's position in the car's own frame (`vCamL`):
  the far wall and its dark windows, the ceiling with two light lines, the
  floor, and a seat back across the car every 1.8 m either side of the aisle,
  none in the vestibules, so the inside slides against the glass as you pass.
  A pane under a few centimetres a pixel shows its mean. Each siding stands on
  its own ballast bed (`sidingBed`, 6 m lengths every 5.6 m).
* **The shed is a running shed** (`shed*`): 20.4 m bays of corrugated wall
  26 m deep on a sooty brick plinth, a gabled roof whose ridge runs with the
  track (eaves 9.45 m, ridge 13.6 m), a stanchion at every bay line, an eaves
  gutter and a downpipe, and three lengths of works glazing per bay on the
  yard side (mode `SHED_GLASS`: 0.52 by 0.4 m panes in steel bars, each lit a
  little differently, a few dark). A bay's glazing shares the lamps' failure
  roll and goes out with them. The other bays are pixel-identical on the probe.
* **THE VIADUCT's parapets are dressed** (`VIADUCT` in `geometry/profiles.ts`):
  brick 0.6 m thick, 3.5 to 4.1 m off the centre line, under a stone coping
  at 1.22 m that overhangs both faces by 9 cm with a drip under it; a stone
  string course 0.32 m deep stands 14 cm proud of the outside at deck level;
  a concrete cess at -0.3 runs along each parapet's foot either side of a
  ballast bed 4 m wide. The lamp posts stand on the coping; the lamps
  themselves have not moved.
* **The city's blocks are buildings** (`shader/facade.ts`, mode `WINDOWS`).
  Each block is still one scaled box, but the box's size reaches the shader
  (`vSize`), so a wall is laid out in metres: a pier at each corner and the
  window grid centred between them, never cut by the edge; a ground floor
  4.4 m tall (on blocks over 9 m) of shopfronts two bays wide, glazed over a
  stall riser under a fascia, open and lit or shuttered by seed, closing with
  the windows as the city goes dark; storeys above it; a darker parapet under
  a coping. Brick blocks (tint 1) have punched windows with a stone sill and
  lintel; panel blocks wide windows between pale slab edges. A lit room is
  brighter under its ceiling, some have a blind drawn, dimmer and warmer, and
  windows carry a mullion and a transom while they resolve. Roofs are dark
  felt inside a coping, and on them stand plant rooms and lift overruns
  (`roofPlant`) and timber water tanks on legs on some brick blocks
  (`waterTank`), last in the unit table so no other prop's fracture seed
  moves. Past about a pixel a cell, a facade shows its mean.
* **THE STACKS' gable is clad** (surface `cladding`, mode `CLAD`): the
  headwall THE VIADUCT runs into is profiled sheet over a concrete plinth at
  street level, darker below 3.9 m, with a joint and flashing every 3.1 m, a
  louvre band from 7.2 to 9.6 m with run-off streaked under it, flashings at
  the corners and the eaves, and a red obstruction lamp blinking at each top
  corner until the lamps die. Every probe frame that does not see the city
  (through the annex's far mouth, or over the cut's coping) is
  byte-identical.
* **THE TURNBACK ends in rock** (`geometry/cliff.ts`, `shader/cliff.ts`, mode
  `CLIFF`). It was one flat quad in air half the station's, which was a blank
  grey sheet with a ruled edge. The face is a mesh in the frame of the plane
  where the bay ends: an annulus of 112 by 48 cells whose inside edge is the
  mouth's own outline, so the hole is the topology and nothing is discarded, a
  hand to a cell at the mouth and a few metres at the brow, 150 m to either
  side. `cliffRelief` is how far the rock stands out toward the train:
  buttresses up to 15 m with chimneys between them, beds 6.5 m thick dipping
  0.16 across the face, joints that cut them into blocks, and a lean out at the
  foot and back at the brow; it fades to nothing over the 9 m round the mouth,
  and `cliff.test.mjs` holds it clear of the train. The shader adds what the
  rock layer has none of: stone that differs by bed, run-off, scars. A vertex's
  `uv.x` is the arc length its air is taken from, so the mouth stands in the
  station's light and the rest in the bay's own dark. A concrete lining stands
  0.7 m out of the rock round the mouth under two bulkheads; two columns of red
  obstruction lamps climb either side on 3.2 m arms (`CLIFF_LAMPS`), and die by
  lap with the others. The moon (`MOON`, `scene.ts`) uses the sun's slot: it
  comes up with the deep sky across the crossfade, rakes the face from the
  left, and dims with the rot. The mesh is that coarse because its vertices
  were what it cost on software GL: 256 by 96 cells looked the same and ran slower.
* **What a bay can see** (`scene/visible.ts`). Reach alone drew every bay within
  420 m, most of them behind rock. A bay is now drawn only if it can be seen
  from the eye's: along the line either way, on through the open air and
  through one enclosed bay, stopping inside the next; the chord goes with the
  two bays it joins. 26 % fewer triangles in THE CUT, 13 % in THE DEPOT, and the
  turnback, cliff and all, draws 31 % fewer than it did.
* Depth: `scene()` with its default depth buffer, and it is used: the bays' depth
  test, the sky's far-plane test and the cab's clear all need it. The resolved
  depth texture is not read by this journey's effects; dropping that is a
  pipeline change (`depth` split into a buffer and a texture), not made here.
* Draw order: the flood's reflection pass while THE ANNEX is in reach (above); then the bays in reach nearest first (opaque, so the depth test decides; the order changes cost, not pixels), the headwalls, then the sky as one quad at the
  far plane (`z = 1`, `depth LEQUAL`, no depth write), so it fills only what no
  opaque geometry covered; then the flood (blended), then the cab. The sky used
  to be drawn first with the depth test off; the frame is byte-identical, and the
  depth test can now reject the sky's covered fragments early. Back-face culling
  is on for the bays (re-enable it after any pass that turned it off).
* The frame allocates no arrays or Sets in the draw path: the look, the sun, the
  head, the cab's pose and the frame object are written in place (`scene.ts`,
  `scene/uniforms.ts` hoists the per-bay media array, `scene/lighting.ts` the
  scatter scratch). The remaining per-frame allocation is `sunDirection`'s
  one small array on a sunny sky, and `skyCrossfade`'s result object.
* The flood is a level plane, not a track-following one: the annex is the bottom
  of a dip, so the water lies only where the floor is below it.
* **The flood reflects the room.** While THE ANNEX is in reach (and the camera
  is above the water), a reflection pass draws first: the annex and the two
  bays seen through its mouths (THE CUT behind, THE VIADUCT ahead), their
  headwalls and the sky, from the camera mirrored through the water
  (`aimMirrorCamera` in `𐕣/math/camera`, whose near plane is the water itself,
  so nothing under it is drawn), into a target of half the picture's size
  (`REFL_SCALE`, 0.5) with parallax off. The lamps, media and headlight are the
  real ones and only the eye moves, so the reflected air is the reflected ray's
  whole length and that part of the water is not fogged again. The water looks
  the reflection up by projecting its own fragment with the mirror camera,
  displaced by the ripples (`REFL_RIPPLE`, falling off with distance) and
  dimmed to 0.86 by the silt; Fresnel against the murk as before. The columns
  stand on their own reflections, the tubes are strips in the water and the
  viaduct's mouth is a pale patch in it. This replaced a mirror made of the fog
  colour and two Phong lobes per lamp, which read as a pale sheet with white
  blots. From under the water (late laps, the camera below the level) the old
  lamp-lobe mirror is kept. The other bays are byte-identical on the probe.
* A slim cab — a dashboard band and two pillars at the frame's edges — rides
  with the car, lit by whatever it is passing.
* HDR (`RGBA16F`, 4× MSAA) where `EXT_color_buffer_float` exists, Reinhard-
  encoded RGBA8 otherwise; a five-level bloom (13-tap down, tent up), a radial
  speed smear at the frame's edges, ACES. All through `src/packages/gl`'s post chain, so
  the sample count and the bloom depth follow the device's quality tier (no MSAA
  and three bloom levels on a phone).

## One scalar

Everything that goes wrong is a function of `lapF` — the lap count plus a
fractional part ramped across THE TURNBACK (`decayOf` in `kinematics.ts` (per journey)). Shard
displacement, dead lamps (a fitting and its light share one roll, so they die
together, flickering for a while first), rot, chatter, speed, the flood, the
city's windows, whether the points have thrown.

Meshes are pre-fractured at build time and displaced per shard in the vertex
shader from that one number, so the last lap renders at the price of the first
and `?t=320` reproduces it exactly. The spin is small on purpose: a slab that has
turned five degrees reads as a wall that is failing; one that has turned thirty
reads as confetti, and there is nowhere left for the next lap to go.

## Things that cost a debugging session

* **A draw's arc length must come from its vertices, not its instance.** The
  flood was fogged by `s = 0` — THE CUT's daylight air — and rendered as a
  white sheet.
* **A fixed canvas at z-index 0 paints over in-flow text.** (The asset page.)
* **`centroid`, `patch`, `active` and `sample` are reserved in GLSL ES 3.00.**
* **Implicit derivatives inside a branch on a varying are undefined** — the sky
  reflection is sampled by LOD for that reason.
* **A prop basis built on the curve's `right` is a reflection.** Props use
  left = up × forward.
* **A backtick in a GLSL comment ends the template literal.**

## Files

```
stations.ts    the plan, the profile, the nine bays, both circuits, the chord
kinematics.ts  JourneySimulation: integrates the train, owns lapF, packs uniforms
geometry/     surfaces, the cross-sections, the sweep, baked AO, rock layers, unit props, rolling stock, the cliff
dressing.ts    where every prop, lamp, building and headwall goes
scene.ts       the renderer: build once, then medium, sky, lamps, draws, post
shader/       GLSL ES 3.00 (geometry, the parked cars, the cabinets, the cliff's rock, the cut's weather, the annex's tide marks, sky, bloom, composite) + the ES 1.00 preview
audio.ts       traction motor, rail joints, room tones, degrading announcements
```

The audio engine's rooms are *sounds*, not bays: `Bay.sound` maps nine bays onto
its seven room tones (the tube sounds like the chord, the viaduct like the cut),
and `uLoop[3]` carries the sound.

## The attendant

PLATFORM SIX, 6.4 m off the rails and 3 m past the 6th, 10th, 14th and 18th columns; he goes at the instant the column is square across the sight line, and the next is then the one to see (`attendant.ts`, and its test). The rules are in `docs/the-attendant.md`.
