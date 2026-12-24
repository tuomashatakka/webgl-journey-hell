# the liminal journey

## the motive

the first journey and the plainest: a walk down a corridor that keeps being
somewhere else. poolrooms, a glass slide down into the dark, a crystal cave,
iron hydraulics, a labyrinth of stairs after Escher's *Relativity*, a hall back up to the pools; then the
same again, lower in the water and redder, with sector 666 where the hall was.
after the third traversal the fourth does not end: the abyss, and the signal
goes.

the route, the sector table and the sector 666 set pieces live in
`kinematics.ts` and are mirrored literal for literal in `glsl/core.ts`
(`getSegmentData`); the spec for those is the code's own comments. this file
settles the march and the look of the tiled halls.

## the shader

GLSL ES 1.00 converted to 3.00 by `es300`, drawn straight into the pipeline's
scene target (half-float; `shaders.ts` holds the builds). its finish is the
shared pipeline's alone (`look.ts`): the film's long bloom (strength follows the
laps, calmed in the abyss), the vignette (`mix(0.18, 1, ...)` as an ellipse of
the frame) and the rot's drain toward oxblood as the grade's gain
(`1.15/0.72/0.65`, by 0.75 of the decay). it has no passes of its own: no lens,
no scanlines, no chromatic split, no flares and no fades between laps; the CRT
is the app's, as for every journey. the rot is `rotLaps(z)` (`kinematics.ts`,
mirrored by `decayLoop` in `glsl/core.ts`): the lap counter eased over the last
60 units before a seam, so the next lap's state has arrived when the seam is
crossed and nothing steps there; the last lap runs on into the abyss un-eased.
a NaN or Inf from a grazing march is written as black. the
scene is
built from `glsl/` pieces in this order: `core` (uniforms, the segment table,
the camera's path), `palette` (biome colours, the abyss palette, helpers),
`setpieces` (sector 666), `labyrinth` (sector 5: its solid, its lamps
and its shading), `descent` (sector 2: its solid, the flume and the water; its
shading is the same file's second piece, after the halls it borrows from), `cave` (sector 3: its solid, its lamp and its shading),
`hydraulics` (sector 4: its solid, its lamps and its shading), `march` (the map), `halls` (the tiled halls of sectors 1 and
6, and the decals every room takes), `shading` (normals, AO, the camera and
`main`).

two builds: the full one (120 primary steps, 5 AO taps, two 40-step reflection
marches) and `LITE` for phones and wherever the full one will not compile (50
steps, 3 AO taps, no reflection march).

**the checkerboard rung.** liminal opts in (`checkerboard: true` in `journey.ts`): below the resolution floor the governor takes it before `lod`, and a live frame then marches half its pixels and moves the rest from the last (`docs/pipeline.md`). the shader's share is three edits in `shading.ts`: the pixel's coordinate is `WJH_FRAGCOORD`, `WJH_CAMERA(ro, cu, cv, cw, focalLength)` follows the ray's basis (the eye, with its sway, bob, drift and the pointer, is only known to the shader, so the pipeline reads it back from there), and the alpha is `WJH_ALPHA(t, t)`: it always wrote the hit distance, so nothing changes for the build without `WJH_CHECKER` (`probe --check`: identical). measured with `wjh checker liminal --seconds=1.5 --fps=30 --w=320 --h=180` (live frames at 1/30 s, whole against checkerboard, PSNR of the finished picture): sector 1 at 5 s mean 34.4 dB, worst 32.3 (MAE 2.4 of 255, worst 3.1); sector 4 at 30 s mean 36.9, worst 34.7 (MAE 1.35); sector 2 at 100 s mean 42.1, worst 39.5 (MAE 0.34). a still camera is 51 dB. the error is the pool's moving caustics and the lamps' edges; the worst frame of each is saved as whole | checkerboard | difference x8 and shows no ghost or smear, only the faintly dotted edge a half-fresh picture has. the march runs on half the fragments: SwiftShader frames of 1.9, 2.7 and 1.5 s came to 1.1, 1.5 and 0.8 s (about 0.57 of whole; indicative only). the rung is off for a frozen `?t=` frame and in every tool, so the probe and its baselines never see it.

**the march's hit threshold is a cone.** the primary march hits at
`max(SURF_DIST, CONE_EPS * t)`: 0.01 up to 6.7 m, then 0.0015 of the distance,
as the other journeys' cones are (`core.ts`). a fixed 0.01 is more precision
than a pixel has past about 10 m. this changes pixels: the mean scene
evaluations per pixel fall 4 % at 240 s and 8 % at 440 s (grid 0-120 s: 3 to
11 %, the lap-0 halls most); the abyss's look is unchanged in the contact sheets.
a step gain of 1.1 in the first lap (the map's 0.55 is conservative where no
warp is on) was tried and backed out: the labyrinth's field (sector 5, its own
0.8) overshoots and the far rails break into gaps at 64 s, so the step stays
`res.x`. the primary march takes the hit threshold; the map's 0.55 is unchanged.

**the map builds a sector only where it is seen.** sectors 1, 2 and 3 are
rooms that open into one another at an edge (z 66, z 124): a room's field is its
empty space, so the opening is the larger of the two, each built only as far as
it reaches (1 to 72, 2 on 54..136, 3 on 123..220). from there sectors
cross-fade by smoothstep weights on the loop-local z (200..220, 320..340,
390..420), each field evaluated only inside the support of its weight: 4 on
200..340, 5 on 320..420, 6 from 390. so a sample costs one sector, two across a
join.

## the joins

nothing on the route is a cut. sectors 1 to 3 meet at edges that are built (the
pool's lip, the broken wall), and 3 to 6 cross-fade in the map and the shading, as above; what is left is said here, and `wjh scan` across every join
finds nothing over 2.1x the journey's own motion (the worst is the drop down
the labyrinth, which is motion).

* **the rot** steps nowhere: the map, the palette, the tiled halls, the blood
  and cracks, the water's rise and the film's grade read `decayLoop`/`rotLaps`.
* **sector 666** comes on and goes by `abyssEase(loop, descent)`: in over the
  first 0.12 of the sector (17 units), out over the last 0.15 (21 units) on
  every lap but the last, which runs on into the abyss. it scales the fall's
  pitch, the sway, the eye (from and back to 1.8), the shake, the fall's dark
  and glows and the fog's density; the field is the hall the sector opens out
  of and closes into (`hallField`, sector 6's, with the pool's columns over
  the lap's last 50 units) mixed with the set piece by it, with the hall's
  water sunk under the floor as the abyss comes on; the colour is the hall's
  (sector 5's orange at the entry, the pools at the exit, under the rot) mixed
  with the abyss's, and the tiled-hall shading comes on over the last 40..10
  units of every lap but the last (`hallWeight`).
* **the walk's pace** is eased over a few units at every change: into the
  climb (326..334), the drop (380..384), the wade (400..404), out to the hall
  (410..418), into the abyss's pace with `abyssEase` and back to the walk
  before the pools; the abyss after the fourth lap slows from the void's 6.
* **the field of view** follows the lap at one rate (`loop + lz / 550`), so
  it does not step where sector 666 begins.

## the tiled halls

sector 1 (the poolrooms) and sector 6 (the hall back up to them) are one
material. `hallWeight(z)` says how much of it a position has: 1 to the lip at
loop-local z 66, and nothing past it; on the first traversal only, in again over 395..415. every
hit is shaded the old way and the hall's way and mixed by that weight, so
neither join has an edge. all of it is shading at the hit point: the map did
not change.

* **light.** three rows of ceiling panels, at x = 0 and +-8.25 m (scaled by
  the lap's squeeze), one panel a 6 m bay between the columns, 2.4 x 3.6 m.
  each row lights the hall as a line light: `n.l / (0.7 + d)`, gain 3.4, with
  a half-strength term for faces that look along the hall; the soffit gets the
  panels' spill instead (`exp(-1.1 d)` from the panel's edge). ambient is a
  cool bounce, 0.20/0.27/0.29 from below to 0.30/0.31/0.32 from above. the
  lamp is 1.0/0.98/0.93 and reddens with the laps.
* **the panels fail.** a panel is dead when its hash is under `1.25 * decay`
  (`decay` = 0.15 a lap) and stutters at 14 Hz within `0.07 + 0.5 * decay`
  above that: a few stutter on the first lap, most are out by the fourth.
* **tile.** 0.25 m on walls, floor and columns, grout 0.6 of the tile, each
  tile toned by up to 10 % and set up to 0.025 off flat, 7 % of them a shade
  of pool blue. a blue course round the walls at 1.5..1.75 m, damp to 0.35 m
  over the water, a tide mark at 0.42 m, run-off under the soffit. grout,
  tone and tilt fade to their mean with the pixel's footprint. the soffit is
  paint in 1.2 m boards.
* **glaze.** every tiled face mirrors the panels: the reflected ray is solved
  against the ceiling plane and reads the panel mask there, Schlick from 0.04.
* **water.** the pool lies level, so its normal takes no map taps: four trains
  of ripples, analytic, fading with distance. the floor is seen through it:
  the refracted ray meets the floor plane in closed form, the tile there is
  lit like any other, dimmed where a column stands in it, multiplied by the
  caustics and absorbed per channel, `exp(-(path + 0.35) * (0.60, 0.13, 0.09))`.
  Schlick from 0.02 mixes in the reflection: the 40-step march as before, its
  hit lit as hall, and where the march runs out short of a surface (or in
  `LITE`, always) the hall solved in closed form (`hallEnv`: the ceiling plane
  or a side wall).
* **caustics.** two ridged sine webs. on the floor under the water, and thrown
  up the walls and columns for 3.5 m above it, falling off as `exp(-0.8 h)`.
* **decay.** the blood and the glowing cracks the laps bring are laid on the
  tile as on any matte surface (`decayDecals`).

## the descent

sector 2 (loop-local z 60..130, `glsl/descent.ts`) is the glass slide down into
the dark. the pools end at a lip (z 66) and past it is a tiled tank as tall as a
building; the slide goes down through it to where the cave has broken in through
the far wall (z 124). the route, the camera's path and the speeds are as
`kinematics.ts` has them.

* **the eye** sits in the flume. it comes down from the pool's 1.15 m over the
  water to 0.95 m over the slide across z 64..74, with the water
  (`descWaterline`). it used to be held over a waterline that was no longer
  drawn, up to 4 m off the slide, and fell the 3 m left of it in one frame at z 130.
  the camera's carve tightens from 2.0 to 0.7 m over 60..68 (`descTight`) and
  hands over to the cave's (`caveTight`).
* **the hall.** half width 18 m (squeezed with the laps, never under 11), the
  pools' soffit running on level, black water at -31 (1.2 m higher each lap).
  round columns 2.8 m across at x = +-12.5 (never under 8.2, so the flume's
  swing is clear of them) every 14.5 m from z 73, flared into the soffit, a beam
  between each pair 6.4 m over the slide.
* **the flume.** two thirds of a glass pipe, 1.3 m in radius round a line 1 m
  over the slide, 7 cm thick. a rolled steel rim, a flange every 3 m, a whole
  hoop every 6 m that the rider goes through (from z 74: nearer the lip it would
  be at the eye) and a mast under every other one.
* **the glass** (`shadeGlass`): what is behind it is marched for, 40 steps with
  the flume out of the map (`map(p, 3.0)`), greened by the length of glass a ray
  goes through, Schlick from 0.04, beaded with spray, lit along the cut edge.
  `LITE` takes the hall in closed form (`descEnv`) in place of the march.
* **the water** (`shadeFlume`): a film down the glass that leans to the outside
  of each bend (0.09 of the swing), torn into streaks that run at 9 m/s, white
  up the sides and off the lip. it and the tank (`shadeTank`) mirror the hall in
  closed form and march nothing.
* **light** (`descLight`): the pools as a panel of light in the opening over the
  lip; their ceiling panels, given out by z 104 (`descDim`); one bulkhead lamp to
  a column, 2.4 m over the slide, 1.0/0.80/0.52, gain 60, `1 / (d^2 + 5)`, failing
  and reddening with the laps, each with a halo (`descGlow`). the rider's lamp
  comes up over z 96..128, so the cave is dark until it is near.
* **tile** 0.3 m (`glazedTile`, shared with the halls), older the further down:
  damp and lime in runs, tiles gone, slime over the tank, a blue course every 5 m
  that says how far down it is. round the hole in the far wall it is off, tile by
  tile, down to the rock.
* **haze** 0.014, teal looking up, near black looking down. `descAir` brings it on
  over 54..72 and gives it to the cave's over 126..136.
* **the cost.** the hall is flat faces, so its field takes back most of the 0.55
  the map steps by (x 1.5 in the first lap, less as the rot warps it). mean scene
  evaluations a pixel at 8 s: 65.8 before, 40.1 after.

## the crystal cave

sector 3 (loop-local z 130..210, `glsl/cave.ts`) is a limestone cave the
route slides down, 100 m in 80, lit by nothing but the rider's lamp. the
route, the camera and the speeds are as `kinematics.ts` has them.

* **the chamber.** an elliptical bore round the eye's line, 6.2 x 5 m
  half-axes swelling and narrowing by up to a third along the route, its
  centre 1.8 m over the eye and wandering 1.4 m side to side; the walls
  lumped and scalloped on oblique warped axes, so nothing rings the
  descent.
* **the chute.** a water-worn flowstone floor 1 m under the eye (the
  camera's offset), dished as `0.06 x^2` across, filleted into the walls
  (smin 1.2). the camera's carve is 0.7 m already as it comes out of the
  flume (`descTight`, then `caveTight` from 126..134) and opens again over 208..216, so the floor stands under
  the eye instead of being cut into a trench. while it is tightened its
  edge is filleted (a smooth max, k = 0.6 x `caveTight`), so what it
  wears off the floor has no crease, and the occlusion does not see it at all (`map(p, 2.0)`): an AO tap inside the
  carve read its wall as rock and laid a hard-edged dark strip down the
  chute.
* **the quartz.** hexagonal prisms with six-faced pyramid points 1.6 x
  the apothem tall, out of the walls in 3.2 m cells of eight sectors
  (turned per cell): 80 % of the sectors that do not face the floor hold
  a crystal 1.4..5.2 m long, leaning up to 0.35 rad across and 0.1 along,
  twisted about its axis, with a sibling half as long leaning toward the
  sector's middle. no point comes within 2.4 m of the eye's line. the
  field takes the cell a point is in and the nearer neighbour; the
  sector's edge bounds the rest, and the 2.3 m clear round the eye's line
  lets a ray down the middle run.
* **the beams.** in 60 % of 9 m cells a giant prism (apothem 0.35..0.6)
  crosses the chamber 3.3..4.3 m over the eye, yawed up to 0.35 rad,
  never lower than 2.1 m over it, its ends in the walls.
* **light.** the lamp is 0.2 m over the eye: 1.0/0.91/0.78, gain 9,
  `1 / (1 + 0.008 d^2)`, a beam down the view (0.70..0.95 of the cone)
  in a spill of 0.3. ambient 0.05..0.08. no shadow march: a lamp at the
  eye hides its own shadows.
* **rock.** limestone 0.30/0.27/0.24, faint strata, mottled, darkened in
  streaks where water ran; cream flowstone 0.52/0.45/0.36 where it lies
  flat, wet (a sharper glint on the flat). the laps redden it and lay on
  the blood and cracks (`decayDecals`). all of the detail below is
  shading at the hit point, faded to its mean under a pixel's footprint
  (`d / iResolution.y`); the map is as it was.
  * *the noise* is `caveNoise`: value noise hashed per lattice corner.
    `labNoise` wraps the cell before hashing and steps on every plane
    where a coordinate is zero, and x = 0 is the route's centre line,
    so the old floor carried a seam straight down the chute.
  * *the walls* bend their normal by two noises, dissolution scallops of
    0.35 m (0.35) and grit of 0.08 m (0.14); a quarter and a half of
    that on the flowstone.
  * *the flowstone* is the floor's own face (its normal from the
    route's slope, within 1.4 m of the chute's dish). across the flow,
    rimstone dams every 0.7 m along the downhill line, lobed downhill
    and wandering, each its own height (a third barely there): a still
    pool behind, flatter and darker (x 0.8) with a sharp mirror of the
    lamp, a calcite rim lipped up and 15 % paler, a steeper face. growth
    bands every 0.15 m. the water runs down the faces and off the rims
    in sheets that move with time and break the wet glint up; here and
    there a calcite face in a 1.4 cm grid catches the lamp (glitter).
* **quartz.** clear to milky, some smoky, some faintly violet. the laps
  turn it red. it is its own material (`MAT_CRYSTAL`) and marches no
  reflection; a prism stands out of the rock, so it takes only 0.4 of the
  occlusion.
  * the shading finds the crystal a hit belongs to (`caveCrystalFrame`
    makes the field's choice again): its axis, how far along it, how far
    out in apothems (1 on a face, 1.155 on an edge), and the hit's offset
    from the axis (`side`, in apothems).
  * milky where it grew out of the rock, clear from a third of the way to
    the point (the milk 0.85 at most): the milk scatters the lamp just
    under the face (0.45 of it, wrapped round), as bright as the
    flowstone.
  * the clear part is followed inside. the view ray is bent into the body
    (n 1.544) and carried across the hexagon, from where it went in, to
    the face it reaches. more than 40 degrees off that face's normal it
    cannot get out (total internal reflection) and the face is a mirror
    of the lamp-lit rock round about, each pane its own brightness and
    broken along the length where a fracture or a phantom would stop it,
    with a hard flash where it sends the lamp straight back; nearer square
    it lets through the rock behind, dim. a ray that crosses to the face
    opposite always gets out, one that reaches a face at 60 degrees mostly
    cannot, one sent down the length is piped along it: so a clear prism
    is dark glass with bright panes in it that move as the rider does. the
    colour deepens with the path through the body.
  * veils (flaws) in the clear part that catch the lamp as it turns, a
    faint glow in the depth so a far crystal still reads, Schlick from
    0.045 over the dark and the lamp-lit rock, a hard glint of the lamp.
  * growth lines across every prism face, about 3 cm apart, wavering and
    in runs, bent shallowly (0.04) into the normal, gone under a pixel.
  * a thin line of light along each of the six prism edges.
* **the dark.** fog 0.02..0.025 with the lamp scattered down the view,
  density 0.022, its air coming on over 122..136 (`caveAir`). a ray that runs out of steps (a grazing look down the
  chute) is shaded as the rock it is short of. `caveWeight` starts at
  the slide hall's wall (z 124) and goes out over 204..216 into the hydraulics.

## the iron hydraulics

sector 4 (loop-local z 210..330, `glsl/hydraulics.ts`) is a pumping hall
the route crosses on an iron footbridge: the bridge is the route's own arch
(7.5 m up and down again over 120 m: the hall was 70 m and the lap 500
until it grew; the lap is now 550, the abyss at 2200) and its sway, as `kinematics.ts` has
them; past the sector the deck runs on level at -125, into the labyrinth's
first landing.

* **the bridge.** a chequer-plate deck 2.6 m wide on the walked line, an
  edge beam each side and a cross girder every 2.4 m under it; the parapet
  is a Warren truss 1.1 m high (a round top chord, flat diagonals, a post
  every 2.4 m). tie rods 1.5 m out from the line every 4.8 m go up into the
  roof; every 9.6 m a bar between them carries an enamel lamp 3.25 m over
  the deck. two flanged mains run under the deck.
* **the clearance.** the camera's carve tightens from 2.0 to 1.1 m over
  208..214 (`hydTight`) and opens again over 332..338, so the deck stands
  under the eye.
* **the hall.** pit floor at -134, an iron roof at -97 on transverse
  trusses and girders over the columns. cast-iron columns at x = +-9 every
  10 m (fluted, on a plinth, under a capital), each with an arc lamp on a
  bracket facing the bridge. brick walls at x = +-16 (squeezed with the laps,
  never under 11 m) in running bond with a glazed cream band at the bridge's
  height, two flanged pipes along them, and between the columns a blind
  arched window 3.2 m wide, grey light behind iron glazing bars.
* **the machines.** in 20 m bays, mirrored bay to bay: a weighted
  accumulator 6.5 m off the axis (a casing, a steel ram, a red crown of
  ballast riding 3.5 m up and down, a guide frame to -102) and, across the
  bridge, a flywheel engine 7 m off it (a 6.2 m red rim on eight spokes
  turning across the hall's length, tapered pedestals, a crank, a rod and a
  crosshead working a pump on the bridge side). each machine has a bounding
  box, a point takes only its own bay, and nothing comes within 3.8 m of the
  axis, so the deck (3.34 m at most, rods included) is always clear.
* **light.** the lamps over the walk: 1.0/0.74/0.46, gain 10,
  `1 / (d^2 + 1)`, thrown downward by the shade; they fail with the laps as
  the halls' panels do. the arc lamps: gain 90, `1 / (d^2 + 4)`, the nearer
  two each side. ambient 0.035..0.044. no shadow march; the AO darkens what
  is tucked in. both kinds of lamp leave a halo in the haze (`hydGlow`).
* **iron.** deck plate worn bright and glossy down the middle; the bridge
  and columns green paint, rusting; machines black cast iron with an oil
  sheen; rams and rods bright steel that sees the haze; mains, crowns and
  rims red oxide; wet stone flags in the pit. the laps redden it all and the
  lamps, and lay on the blood and cracks (`decayDecals`).
* **haze.** density 0.02, dark and warm, a little brighter looking up.
  `hydWeight` (in over 198..208, out over 334..344) mixes all of it with
  the old shading, so neither join has an edge. the field is marched at 0.9
  of its value (the gears and pneumatics it replaced needed 0.4).

## the stair labyrinth

sector 5 (loop-local z 330..410, `glsl/labyrinth.ts`) is a hall after M. C.
Escher's *Relativity* (1953): one enclosed, daylit space under three
gravities, its stairs, landings, doorways and balustrades each true to their
own up, all of it white plaster and stone drawn as an engraving. the route,
the camera and the speeds are as `kinematics.ts` has them: sixteen storeys
of 3.44 m, each a 1.95 m landing and a 1.3 m rise, climbed at 1.6 m/s, then
the drop to -180 at 18 m/s and the wade into sector 6.

* **the walked stair.** limestone, 5 m wide (scaled by the squeeze), swaying
  with the route. each landing is a 0.35 m slab; each flight twelve risers
  of 0.287 m on 0.118 m treads with a soffit 0.3 m under the inner corners.
  an iron rail 0.95 m over the landings and the pitch line both sides,
  balusters every 0.36 m, a newel with a ball at the head of every landing
  on both sides. the first landing reaches 12 m back into the hydraulics;
  the seventeenth is broken off over the drop.
* **the clearance.** the camera's carve tightens from 2.0 to 1.1 m over
  330..342 (`labTight`) and opens again by 382, so the treads stand under
  the eye.
* **the courtyard.** two plastered walls at x = +-13 m (not squeezed), open
  above and below. the walls are cut into bays 26 m along (centred on
  z5 = 0, 26, 52) by 27.52 m up (eight storeys, centred on y = -122 + 27.52 n),
  so the climb runs corner to corner through the middle of the bays on the
  diagonal. each bay keeps one of five gravities by its hash: up the hall
  (35 %), along it either way (15 % each), upside down (15 %) or out of the
  wall (20 %), and is mirrored along the wall half the time.
* **a bay in the wall's plane.** in its own frame (h along, v up, from the bay
  centre): an arched doorway 2.4 m wide, 2.6 m to the springing, recessed
  0.9 m at h = -5 on v = -6; a balcony 6 x 3 m before it with a balustrade
  on its edge; a flight along the wall from h = -2, fourteen risers of
  0.2 m on 0.28 m treads, 1.6 m wide, to a landing, a balustrade on its
  outer side; an arched window 2 m wide at h = 4 over v = -1, 1.5 m deep,
  onto a garden (a pale sky and the dark of trees, unlit and unshadowed).
* **a bay whose floor is the wall.** a solid flight rising out of the wall,
  thirteen risers of 0.2 m on 0.28 m treads, 2.4 m wide, with a balustrade
  both sides, to a 2.8 m plinth, and an arched portal beyond it: piers to
  3.4 m and a semicircle of 1.45 m. nothing reaches past 5 m from the wall,
  so the climb (within 6 m of the axis) stays clear.
* **the double stairs.** across the courtyard, wall to wall: a flight of 57
  risers of 0.2 m on 0.281 m over 16 m, treads on top and treads on the
  underside 0.7 m below, a balustrade over each, a 5 m landing on each wall,
  2.4 m wide. two below and ahead of the climb (z5 = 8 and 34, 9 m under the
  bay centre), two above and behind it (z5 = 18 and 44, 9 m over it), the
  rise alternating in x. each is at least 11 m from the climb.
* **the cross walls.** at z5 = 13 and 39, a wall 1.4 m thick from wall to
  wall with a round-arched opening 18 m wide, its springing 1 m under the
  climb's line there, so the walked stair passes under the arch.
* **every bay's furniture stays 5 m inside its edges**, so the field takes
  only the bay a point is in; the double stairs and the cross walls take
  only the nearest.
* **light.** daylight from high over the left wall and behind the climb
  (`labSun`, (-0.45, 0.80, -0.40)), so the right wall and the risers ahead
  are in the sun, with a 28-step soft shadow march (not in `LITE`); sky
  0.20..0.42 from below to above, 0.10 thrown back off the sunlit wall onto
  faces that look at it. the laps halve the sun and redden the stone.
* **the engraving.** the colour is taken 60 % to grey, then hatched: lines
  0.15 m apart, horizontal on walls and risers and diagonal on floors and
  treads, as wide as the face is dark (none above 0.6 luminance), fading
  to the face's tone where they would fall under a pixel.
* **stone and plaster.** the walked stair toned per tread and per
  1.25 x 0.975 m landing slab, worn pale down the middle; plaster faintly
  stained; the laps lay the blood and cracks on it (`decayDecals`).
* **haze.** density 0.011, from 0.40 looking down to 0.80 looking up,
  reddened by the laps. `labWeight` (in over 282..292, out over 352..362)
  mixes all of it with the old shading, so neither join has an edge.

## The attendant

SECTOR 1, on the water at z 53 of every lap: he is `off / 26` times life size, so he keeps his share of the picture and shrinks as he is come up to (`attendant`, `glsl/shading.ts`). The rules are in `docs/the-attendant.md`.
