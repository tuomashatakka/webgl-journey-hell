# the stillwater service

A municipal water slide that was built out over a sea with no shore. One
fibreglass flume, running water in it, threads six rooms of a service
building whose pieces stand on piles in open water. Between the rooms the
flume runs outside, on trestles, over a dark grey sea that fades into haze in
every direction: no horizon, no coast, no sky that is not also the sea.
White-tiled walls, pillars and piers stand up out of that sea as if a pool
hall had been built in it and the water let in. You
ride it, seated in the water, three times. Each time round the building is
less sure of its own shape. On the third arrival at the top of the lift the
flume stops, the rooms dissolve, and only the sea is left.

## The common theme

Every act is the same three things in a different proportion: **the flume**
under you, **a room** built for something else, and **the sea** that every
room is open to. Every room has at least one side that gives onto the haze,
and the sea's colour is the fog's colour, so whichever way the rider looks the
world ends the same way: it fades out, evenly, at the same distance. The water
in the flume is the same water as the pool, the flood in the annex, the swell
under the trestles and the sea over the drowned lounge. Nothing in the
journey is dry. And the tile of the pool is the tile of the sea: white
square mosaic in dark grout, wet and slimed where the swell reaches it, the
sea breaking white against it and lacing out round it, mist lying on the
water between.

## Experience contract

The camera rides one continuous closed route: a single spline with no cuts,
no shutters and no fades. A lap is 144 s and the route is the same every lap;
the act boundaries are places on it. The rider sits in the water at the
bottom of the trough (eye 0.78 m above the flume floor), banks up the outer
wall on bends at the angle the speed and curvature give, and looks a little
ahead along the route. Pointer, touch and keyboard look change gaze only.

All times are journey-clock seconds at 1×. Lap 2 starts at 2:24, lap 3 at
4:48; the ride stops at 7:12.

| act | lap time | where the flume runs | what is seen | motion |
| --- | ---: | --- | --- | --- |
| I. the lesson pool | 0–26 s | a raised tiled channel along the deck of a pool hall | a shallow teaching pool with lane ropes and a black lane line, white tile walls, a glazed roof; the east side is an open colonnade and the pool's north end is an infinity edge that spills into the sea | lazy, 1.5 m/s; a right-angle bend out through the colonnade |
| II. the annex | 26–48 s | out over the sea in a steep drop between two rows of tiled pillars, then a channel cut through the floor of a flooded open-plan office | carpet under standing water, cubicle partitions, square columns, a lay-in ceiling with lamp panels, a curtain wall of fogged glass on every side | two tight banked right angles, about 3 m/s |
| III. the spiral | 48–68 s | a helix of two and a quarter turns round a shuttered-concrete core standing in the sea | the core's lit slots, the cantilever brackets, the turns of the flume above and below; the sea opening on every quarter | 5 m/s, banked hard on the outer wall |
| IV. the breakwater | 68–100 s | a steel trestle 3.5 m above the sea beside a ruined concrete breakwater | tetrapods, broken sea, spray; three colossal silhouettes 1.4–3.2 km out (a split fork, a ring on legs, a stepped blade) that the haze never resolves | fast, an S of long bends |
| V. the drowned lounge | 100–120 s | the flume closes into a clear acrylic tube and dives under the sea | a tiled spectators' lounge on the sea bed: benches, stepped bleachers, lane targets, drowned lamps, an open roof light; the underside of the sea, caustics | dive, glide through, climb out of a sump in the next hall's floor |
| VI. lost property | 120–144 s | a lazy channel round a baggage carousel in a white sorting hall at sea level, then a conveyor lift up through the roof | wire cages, numbered shelves, benches, a single wet tile riding the carousel; the open roller door onto the sea; the lift's gallery climbing back to the pool | slow, then the conveyor at about 2.7 m/s |

The lift lands in the lesson pool's south end at the lap seam, so lap 2 and
lap 3 begin without a cut.

## Three iterations

The route never changes; the world around it does. Distortion is a single
journey-time amount `warp` that rises continuously (0 on lap 1, 0.62 from the
middle of lap 2, 1.2 through lap 3, more in the ending, with a slow ±22 %
pulse), so there is no step at a lap seam. It bends everything except the few metres of flume around the rider (it fades
in from 2.5 m to 24 m):

* **twist**: the world rotates about the line of sight, more the further away
  it is, so the route ahead corkscrews; it levels off with range
  (`dist / (1 + dist / 180)`), so the far sea turns as one piece;
* **curl**: distant geometry lifts as the square of its distance, so the sea
  stops being a floor and becomes a bowl, then walls, then a sphere that the
  rider is inside;
* **breathing**: low-frequency waves travel through every wall and column;
* **telescope**: depth along the line of sight stretches and shrinks with a
  slow pulse, and the field of view dolly-zooms against it;
* **image**: chromatic separation, a ghosted second image of the picture and
  barrel distortion in the composite, all scaled by `warp`.

| act | 1 · inspection | 2 · misregistration | 3 · after closing |
| --- | --- | --- | --- |
| lesson pool | still water, all lamps, clean lane line | the pool brims to the deck, one roof bay dark | the pool is over the deck, emergency red, the hall corkscrews ahead |
| annex | dry carpet, lit grid | standing water across the carpet, alternate lamps out | water to the desks, only low red light, the floor curls up into the far windows |
| spiral | grey core, every slot lit | half the slots dark | the turns above and below twist out of register with each other |
| breakwater | moderate swell | heavier swell, spray over the trestle | swells over the trestle deck; the sea curls up on both sides into walls |
| drowned lounge | clear, legible | murkier, the far end lost | almost black but for the roof light and the shafts |
| lost property | lit hall, the tile rides the belt | a bank of lamps dead, wet traces | the hall telescopes; on the last lift the ride slows to a stop at the top |

## The ending

The lap 3 lift decelerates with continuous speed to a stop at the top
(432 s). From 422 s the buildings, the trestles and then the flume itself
dissolve, distance first, until by 444 s only the sea and the haze remain
round the held camera, curled by the warp into every direction at once. The
transport still seeks and replays; the shared signal loss counts from the stop.

## Construction (settled constants)

* **Route**: a turtle path (straights, arcs, a helix) in metres, sampled every
  2 m into a closed Catmull-Rom curve (`𐕣/geometry/curve`). Turns sum to
  three full turns; the two free straights (the dive's level run, the lift) are
  solved so the path closes exactly. Heights are eased per leg with
  smootherstep, so grade is continuous everywhere and zero at every leg end.
  Sea level is y = 0; the pool deck channel at y = 14, the annex at 11, the
  helix from 11 to 3.5, the trestle at 3.5, the dive to -4.6, the sorting hall
  at 0.6.
* **Timing**: leg seconds are authored; s(t) is a monotone cubic (Fritsch–
  Carlson) through the leg ends, periodic across the lap seam, so the rider's
  speed is continuous. On lap 3 the last leg's end speed is zero.
* **Flume**: radius 0.62 m, open 95° each side of the bottom (lip 0.67 m),
  the rider's eye 0.78 m up, sitting up by 0.3 m where the speed is under
  2.6 m/s,
  3 cm shell, a bolted flange every 2.4 m, swept with `𐕣/geometry/sweep`.
  The lounge closes the profile to a full circle (the acrylic tube); the
  pool's is tiled; the lift is a troughed conveyor: a black rubber belt over
  the bottom 0.75 rad either side, with chevron cleats 2.5 cm proud every
  0.55 m (point leading up the lift, marched in relief from the rider's view
  in eight steps and averaged once a pitch is under a few pixels), worn into
  streaks, chalked where it dried, wet behind each cleat, a stapled splice
  every 17 m; a rubber skirt seal to 0.86 rad, then galvanised skirt boards
  (Δ steel, dull at 0.25 metal), bolted along the top with rust run from some
  bolts. The belt carries the rider: on the lift it moves with them, the rest
  of the lap at the lift's mean speed, so it runs the same distance each lap
  and stops with them at the top of the last lift (`beltAt` in `route.ts`). The water ribbon is a
  separate sweep tilted to the rider's bank at that s, 0.55 rad either side
  of it, widening by up to 0.32 rad where the channel slows below 2.6 m/s
  and the water pools. The water is a film: a height field in (across,
  along), combed by the flow, chopped finer over that, and kicked into a V
  standing ripple 0.14 m behind every joint; it reflects through the same
  light as everything else (`lit` on a mirror), lets the gelcoat through
  tinted (16 % taken), and froths in broken lace against the walls and in
  threads drawn out past the joints.
* **Bank**: `-atan(v² κ / g)` with κ signed toward the frame's right,
  windowed over ±3 m, clamped to ±70°.
* **What is built bends with the flume** (`stage.ts`): the warp moves vertices,
  so every box and bar is cut into pieces of about 2 m (at most 14 a side),
  the same cuts on each face, and a room's floor stays under the trough on
  every lap. Small stuff inside a room (the annex's workstations, the sorting
  hall's cages, racks and trolleys) is batched apart (`clutter`) and drawn only
  while the eye is within 50 m and 60 m of the room's middle: 53 % and 30 % of
  a lap.
* **Surfaces**: Δ library materials throughout (subway tile, quarry tile,
  terrazzo, shuttered and spalled concrete, weathered steel,
  weathered planks for the benches and slats, plaster, hazard plate, a pool
  mosaic on the lesson pool's floor under the water, sand on the seabed) under GGX, their roughness raised by how
  fast the normal map turns across the pixel (geometric specular
  anti-aliasing); gelcoat, carpet,
  ceiling tile, glass and the sea's mosaic are procedural. Every box is
  bevelled up to 1.5 cm (never past 30 % of its thinnest side, and not at all under
  1 cm thick, or 5 cm for clutter: `BEVEL_MIN`), its faces'
  normals interpolating across the chamfer so every edge catches the light.
  Standing water (the pool, the flood) is clear: the floor shows through,
  30 % taken and tinted, under the room or sky reflected through `lit`. The mosaic is 0.2 m square
  tiles with 1.5 cm grout fading to its mean with range, wet below 4 m (more
  each lap), slimed green-black at the swell line, streaked with rust. The sky and every reflection are Δ's fog morning
  under the pall. The gelcoat is hand-laid fibreglass, a bleached aqua
  inside and a yellowed white outside: glossy where the water keeps it wet
  (roughness 0.07), 0.2 above the waterline and 0.42 to 0.62 on the
  weathered outside, with a faint orange peel, a chalky tide line where the
  film's edge runs, fine scratches combed along the run, grime gathered at
  the joints, and 1 cm sealant lines at the joints. The acrylic tube's
  joints are thin clear collars.
* **The pall**: every sky sample, reflection and skylight term goes through
  one grade (`pall` in `shaders.ts`): drained to 20 % of its colour, cast
  blue-grey (0.84, 0.95, 1), dimmed to 0.84 and its bright patch pressed
  flat (`/ (1 + 0.5 L)`), so the morning is a dead overcast with no sun
  showing.
* **Light**: outside, the overcast's skylight and a sun that does not get
  through (0.62, 0.66, 0.66: no hard light to speak of, and a dull sheen
  where the sea would glint); inside each room, its own grid of sickly
  green-white fluorescents evaluated as the four nearest point lights, with
  per-lap failures. Fog (0.0047 per metre at sea level) is the horizon colour
  of the sky, so sea and sky are the same colour where they meet, and the
  colossi are ghosts in it. Under it, **sea mist**: an exponential layer
  3.2 m deep, 0.013 per metre at the surface (40 % more a lap), its depth
  along each sight line taken exactly and modulated by drifting banks
  (0.12–2x) sampled at the middle and the end of the line, so banks lie on
  the water and the rider rides in and out of them.
* **Sea**: a 224-cell grid (128 on the low tier) with cubic spacing to 6 km,
  eight Gerstner swells plus fragment ripples and a short chop over them,
  whitecaps on the highest crests, a dark blue body under a dull Fresnel sky
  reflection (0.3 of it); seen from below, a Snell window. Swell grows each
  lap. Foam lace: the edges of two drifting, warped Voronoi layers, in
  patches, thicker where the sea is churned. Wherever it meets tile (`SURF`
  in `tiledSea.ts`: every tiled block that crosses sea level) it breaks white
  for a few metres and laces further out (`seaShaders.ts`).
  The sea never enters the flume: a plan map of the flume's volume (0.25 m
  cells; for each, the lowest flume floor less 8 cm and the highest floor plus
  2.3 m of head room, within 0.77 m of the axis) is baked once, and any sea
  fragment inside it is discarded. Whatever the lap or the wave phase, no swell
  passes through the trough, the tube or the rider's view of them. The sorting
  hall stands at sea level, so its whole plan is in the map too (`dry` in
  `rigs.ts`). Seen from above, a wave trough under y = 0 is not murked: it is
  the surface, not something under it. The sea's varyings are `centroid`: at
  the horizon a cell is thinner than a pixel, and extrapolated off it they ran
  to infinity (black specks and flares along the skyline).
* **Breakwater**: a rubble mound running straight along z from 34 to -40,
  west of the trestle (`BREAKWATER` in `breakwater.ts`), built so it reads over
  the flume's lip: a poured crown wall at x 49.6 in 6 m panels, its top walk
  at 7.4 with a wave-return nose to seaward, a handrail and a lamp post on
  every other panel; a crest berm to x 53.4 at 5; an armour slope falling
  east to a toe at x 62.8, -1.8, at about 1:1.4. The armour is two staggered
  layers of tetrapods at a 2.15 m pitch, each four truncated cones (1.25 m
  legs, 0.5 m at the hub, 0.3 m at the blunt end) under a random rotation,
  over a rock core whose face lies 1.6 m under them. None comes within 3 m
  of the flume in plan. South of z -8 the crest slumps (up to 3.4 m at the
  head, as the square of the distance): the armour loosens and thins, the
  wall's panels go over seaward onto it and then are gone, and the head is a
  scatter of units and broken wall in the sea. The sea foams where it meets
  the armour (x 60.3, thinning seaward), and every 5 m along the toe a spray
  plume (two crossed sheets leaning 0.7 m per metre toward the trestle) is
  thrown up on its own 6.5–10.5 s clock, 4.5–7.5 m high and growing 55 % a
  lap, thin on lap 1 and over the trestle on lap 3.
* **The tiled sea** (`tiledSea.ts`): the pool hall stands on a mosaic
  podium from the sea bed to its deck, so the infinity edge's gutter sits on
  a tiled face that drops straight into the sea. The drop to the annex runs
  between two rows of three tiled pillars (2.2 m square, 15–19 m tall, 3.4 m
  either side of the axis at x 6.8, 12.2, 17.6). Inside the circuit, where
  the pool, the annex run, the lift and the breakwater all look out, a
  2.4 m tiled pier runs at sea level (top 0.9 m) along x 24.2 from z -40 to
  24, broken twice with its slab sunk under the swell, between two rows of
  five 4.4 m pillars (14–30 m, two of them broken off with a block fallen in
  the sea); pool ladders hang off it into the water; and two open tiled
  rooms (three walls, a doorway, one side open to the sea) stand in the
  water either side of it.
* **The annex** (`annex.ts`; its surfaces `office.ts`, its furniture
  `workstation.ts`): 36 x 28 m, the carpet at 10.95, the ceiling at 13.65.
  * **Carpet**: 0.5 m tiles laid quarter-turned, each leaning its pile its own
    way, so neighbours differ by a tone that turns with the view; loops and
    flecks only while a pixel is under 7 mm.
  * **Ceiling**: 0.6 m mineral tiles on white bars, laid out from the lamp grid
    (3 x 3.6 m) so a troffer (1.16 x 0.56) fills two tiles exactly. 1.5 % of the
    tiles are down, 5 % more a lap; roof leaks dry in rings. A troffer is two
    tubes behind a louvre, which cuts them off from low down.
  * **Desks**: clusters of four on a 3.9 m grid round a cross of 1.4 m fabric
    screens, wherever neither the flume (3 m) nor a column is: a pedestal desk,
    a cathode-ray terminal facing its chair, a chair pushed back. About one
    terminal in six is still on, fewer on lap 2, none on lap 3. A column has filing
    cabinets on one side and a water cooler or the copier on the other.
  * **Curtain wall**: 1.5 m bays, a transom at 2.02 over the carpet. Where the
    flume comes in and goes out the mullions stop at the transom; nothing
    built stands in the trough's way (`annex.test.mjs`).
  * **Flood**: 3 cm over the carpet on lap 2 (the trough's floor is at 5, and the
    flood stays under it), 0.61 m on lap 3. It and the film in the trough mirror
    the ceiling (`ceilingMirror`): the reflected ray is taken up to the ceiling
    plane and finds a troffer, alive or dead, a tile, or the glass past the walls.
    Cloth and paint wick it up, with a silt line where it stopped.
  * **Cost**: what is on the desks is batched by 9 m blocks and drawn from
    within 15 m of a block's middle.
* **Lost property** (`sorting.ts`; its surfaces `hall.ts`, what was left in it
  `luggage.ts`): a steel shed 26 x 30 m, 6.65 m to the roof.
  * **Shell**: seven portal frames of I-sections (0.32 m deep, haunched, on
    base plates) at z -63.7, -60, -55, -50.4, -41.6, -38, -34.3, so that none
    stands in the roller door or over the sump; girts at y 1.9, 3.7 and 5.5,
    purlins every 2.6 m. White profiled sheeting (`K_CLADDING`): ribs 35 mm
    proud every 0.25 m, laps every metre, a grey-green dado to y 1.75, fixings
    at the girts with rust weeping from about one in five, damp up from the
    floor and higher each lap. The ribs' slope is the section's own difference
    across the pixel, and what that averages out is given back as roughness, so
    no wall beats against the raster at any range. Every fifth metre of roof is
    a translucent sheet with the overcast behind it.
  * **Carousel** (`CAROUSEL`): a stainless skirt with a rubber bumper, 36
    overlapping crescent plates (`K_PLATES`, radius 2.5 to 3.56, turning at
    0.21 rad/s under the wet tile), an island with a chute behind rubber
    strips, a black board with a 6 on both faces, a yellow line on the floor.
    Nothing rides it but the tile.
  * **What was handed in**: twelve numbered cages of welded mesh (4 mm at 50 mm,
    its coverage filtered) down the west wall and six numbered bays of racking
    (21 to 26) along the south, both with suitcases and cartons placed by hash,
    umbrellas leant in the cages; benches; a nest of four trolleys.
  * **Light**: the rig's lamps are twin battens under white reflectors, power
    15. Under a roof the film in the trough mirrors the lit room.
  * **The sump** is tiled on three sides. From under it, standing water is a
    Snell window with the dark water mirrored round it.
* **Underwater**: there is no global underwater state. Each fragment is murked
  by the part of its sight line that lies below sea level, so crossing the
  surface in the tube is continuous; the exposure opens by up to 1.7x over the
  10 m before the tube and closes over the 10 m after it, by route position.
  Non-finite values are dropped before the bloom.
* **Depth and occlusion** (`depthShaders.ts`, all but the low tier, and only
  where float targets render): before the colour pass, every opaque surface
  (the sea kept out of the flume, the clear tube left out, the ending's
  dissolve applied) writes its view normal and its linear depth, from the
  rasterized and so warped depth, to an RGBA32F target allocated once with the scene target (the frame fills its corner). Ambient
  occlusion is gathered from it at half size, twelve cosine-weighted taps
  within 0.7 m turned per pixel by interleaved gradient noise (no clock),
  blurred 4 x 4 only across similar depths, and multiplied into the
  resolved scene from the nearest half-size texel in depth, squared, never
  below 0.15, faded out between 45 and 90 m where the fog has it.
* **Frame** (`look.ts` and `camera.ts`; the pipeline's, `docs/pipeline.md`): the
  scene is drawn into the pipeline's HDR target, multisampled by tier, with a
  depth texture, and the occlusion above is multiplied into it (every sample of
  it) before it is resolved. A scene effect, the lens, then works on the HDR
  picture. Motion blur over a 1/120 s shutter: the ride is a function of time,
  so the camera a shutter earlier is computed exactly, and each pixel's world
  point (from the scene's own depth, linearized; the sky at 10 km) is put back
  through that view and the picture smeared along the difference in six taps,
  capped at 4 % of the frame; a replay of the same instant is the same
  picture (all but the low tier, as before). The lens bends (barrel 0.03) and
  fringes (0.16 % at the centre, growing to the corners) a little always, the
  warp much more, with its ghost. The film's look follows: bloom (threshold
  1.4, strength 0.42 over the pipeline's chain), the exposure, ACES, the print
  (colour drained 28 % toward a cold blue-grey by saturation 0.72, a gain of
  0.92/0.99/1.0 times 0.94 and a lift of 0.01/0.014/0.016, blacks lifted a
  little), the display encode, and the corners closing in: the film's vignette,
  after the encode and measured in fractions of the frame (inner 0.39, outer
  0.8), with strength 1 - (1 - s)^(1/2.2) for s = 0.36 + 0.25 of the warp, which
  is the old multiplier `1 - smoothstep(0.12, 0.6, r^2) * s` raised to 1/2.2 to
  within half a percent of the light. A display effect, the sensor, adds noise
  in display space, 1.2 % in the highlights to 4.7 % in the shadows,
  with a little colour in it; the shared CRT pass and signal loss follow.
  The bloom replaced a five-level box pyramid with a knee of 1.1 to 2.75; the
  film's is a 13-tap soft-knee pyramid, so its threshold and strength were set
  by the probe's means, not carried over.

## Verification

* `bun run check`, `bun run build`, `node tools/journey.mjs glsl
  stillwater-service --bare`.
* A contact sheet across each lap; `scan` across every act boundary and both
  lap seams at a fine step: no boundary may stand out from the ride's own
  motion, since there are no cuts.
* The route's closure, grade and speed continuity are unit-tested
  (`route.test.mjs`); that the sea keeps out of the flume and the hall, and
  that a long box is cut, in `hall.test.mjs`; that the annex keeps out of the
  flume and its lap 2 flood under it, in `annex.test.mjs`.

## The attendant

THE BREAKWATER, on top of the crown wall, always 27 m ahead of the rider and always at the wall's first height, so he is over the water once it has sunk (`attendant.ts`). The rules are in `docs/the-attendant.md`.
