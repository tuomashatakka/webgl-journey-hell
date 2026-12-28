# the stairwell

## experience contract

the stairwell is a 500-unit anthology repeated four times, and then it stops
repeating. every act keeps a walkable descending stair in view — a real flight
now, stepped treads with nosings, a soffit, steel stringers and a balustrade —
but the landscape, machinery, light, sky and sound language must be recognisably
different. the fourth shear horizon is a terminal authored fall, and past 2000
units the route enters purgatory and never leaves it.

| distance | act | sky (Δ) | visual contract |
| ---: | --- | --- | --- |
| 0–70 | spillway threshold | `DAWN` | mass-concrete flood control: a buttressed dam face, a baffled ogee chute dropping into a stilling basin, sluice bays with lift gates over stepped pools |
| 70–155 | protean weather bridge | `OVERCAST` | nothing but structure and weather — portal pylons, suspension catenary and hangers, an open grating deck on a truss, low wind fencing, a cloud deck and a cloud sea below |
| 155–235 | turbine canyon | `DAY` | a stratified canyon wide enough for its machines: three-blade rotors on towers on pedestals, penstocks, a crane gantry |
| 235–325 | conveyor escarpment | `EVENING` | warm quarry benches, a roofed conveyor gallery on trestles, bucket wheel, transfer tower |
| 325–410 | cooling field | `HAZE` | hyperboloid towers on raked column rings, pipe racks, banded chimneys, cooling ponds |
| 410–500 | shear horizon | `AURORA` | torn strata, suspended stair fragments, rings, the rift (a gorge under the stair, lit from below) |
| 2000+ | **purgatory** | `OVERCAST`, drained | the six acts recurring as monochrome ghosts, endlessly |

## seams, not crossfades

the first version handed one act to the next by mixing their distance fields over
the closing 48% of each act and hiding the morph behind a veil of fog. a mixed
distance field is a blob that is neither place, and half of every act was soup.

now every act ends in a **wall** — two hundred-odd units across and fifty high, a
dam with buttress ribs and a parapet where the act is built of concrete, a
stratified cliff where it is built of rock — with the stair running through a
strip-lit portal tunnel 18 units long. the next act is *there*, beyond the wall,
in its own coordinates shifted to meet the stair, and you see it framed in the
far mouth long before you reach it.

everything that differs between two acts is decided by which side of the wall a
ray ends on:

- a ray that hits geometry past the seam is shaded with the next act's sun, sky
  light and air; one that hits before it, with this act's; one that carries on
  through the next act's far bore, with the act beyond that;
- a ray that escapes takes the sky beyond a wall only if it crossed that seam's
  plane *below the top of the wall* — through the portal — so the sky above a
  wall is never split;
- the air is integrated in pieces, each act's over its own stretch of the ray.

**the stair is continuous across the seam.** rise and run differ per act, so the
slope is blended through the tunnel by smoothstep and the rail height is its
integral in closed form — a smoothstep integrates to u³ − u⁴/2 — which gives an
exact landing at any z and a camera height that is C¹ across the switch of
coordinate systems. the x wiggle is blended the same way.

**the act changes at the wall's midline**, where the old act's coordinates and the
new one's describe the same point. so what is in view must not depend on which
act the camera is in — only on where things are:

- **three acts are always built**: this one, the next, and the next one's far
  wall, with the act after that framed in its bore; the joined path runs through
  both seams ahead. the first build stopped at the next act, so its far wall —
  fifty units high, straight down the line of the stair — came out of the haze
  on exactly the switch frame;
- the scene is cut into **stretches** at the walls' midlines, and one environment
  call draws whichever stretch a point is in, in that act's own coordinates;
- everything sampled by position is sampled in its stretch's frame: textures,
  rupture noise, water ripples, the tread grid, the balustrade posts. a wall is
  drawn in the coordinates of the act beyond it (which become the current ones
  as the camera passes through, so a tunnel does not change pattern under it)
  and in the material of the act it closes. debris and the residue's ghost cycle
  hash on distance along the whole route (`gZ0`); act II's cloud deck lies in act
  II's own coordinates wherever act II is in view;
- the walking pace leaves each tunnel at the speed it went in and settles to the
  new act's over its first stretch, so pace and its rate of change are
  continuous too.

`journey.mjs scan` at a 10 ms step found each of these as a spike on exactly the
switch frame — 3.2× the motion baseline for the wall alone. every switch now
measures inside the motion itself.

scenery stops at the walls' faces: inside a seam there is only the wall and its
bore. (a quarry stockpile once sat on the path at act IV's origin and
filled the tunnel until it did.)

the route table in `kinematics.ts` (per journey) is the single source for act lengths and the
seam half-length (`SEAM_HALF`): the shader generates `actLen` from it and the
renderer imports it, so the shader, the simulation and the exposure blend agree
about where every seam is. the simulation also names each act's neighbours
(`uPrevSection`, `uNextSection`, `uFarSection`), because the fourth shear
horizon's far wall opens on the residue, not on the spillway.

## the walls (`glsl/walls.ts`)

a wall fills most of every forward view, so it is built like the rest of the act.
it had been a slab with a sine wave through it for rock and a bare sheet for
concrete. everything is laid out on the wall's own face (x across and y up from
the rail at its midline, out from the face), and both faces are the same, so it is
the same wall on either side of a switch. nothing stands more than `WALL_PROUD`
(5) out of a face: past that the bound is the distance.

- **the portal** (every wall): the bore is lined in concrete (`M_LINING`) and
  comes out through a headwall 7 either side of the stair, 6.3 over the rail with
  shoulders sloping at 0.75, under a coping, with a flood lamp 4.5 either side.
- **a dam** (closing acts I, II and V, `damFace`): battered buttresses every 12
  units, the portal midway between two; inspection galleries at 9, 20, 31 and 42
  over the rail (`DECK_Y`, `DECK_H`), a slab on brackets with a handrail, a door
  in every bay and a bulkhead lamp over it, about a third of them dead; a crest
  beam at the top.
- **a cliff** (closing acts III, IV, VI and the residue, `cliffFace`): beds of
  uneven thickness, dipping and folded (`cliffBeds`), each cut by leaning joints
  into blocks standing at their own depth and turned a little (`cliffBed`), on
  buttresses with gullies between them and a batter toward the foot. it is cut
  back round the portal, from 12.5 off the stair's line to 7. `cliffDetail`
  colours the same beds and blocks the field stands proud. it is a height off the
  face, stepped at 0.55 of its distance.
- **the lamps** (`wallLamp`, `M_LAMP`): one function places them, for the field
  that draws them and the light they cast (`wallLight`).
- **what it costs**: inside a wall the act's scenery is not evaluated, only the
  distance back out to it; and a face turned from the sun, or in an act with
  none, marches no shadow. mean evaluations over the probe's instants go from
  54.9 to 52.0; act VI falls by about a third. the canyon is dearer (52 to
  71 at 40 s), because it now has a sun its shadow rays can reach.

## light and material

- each act stands under a photographed sky from Δ, and its sun comes from where
  that photograph puts it, turned by a per-act yaw so the light rakes across the
  stair — never from lower than 18°, because a true dawn sun at 4° lights only
  faces square to it and every tread goes flat.
- sun: GGX against the act's sun with iq's soft shadow along the light. sky:
  irradiance from the map's mip chain (about a fifth of the sun on a clear act —
  what makes the overcast act soft is its small sun, not a large sky). bounce
  from the sunlit ground. a reflection from the map at a roughness-scaled LOD.
- the haze is the sky's own horizon colour in that direction, with a sun glow,
  denser low than high.
- surfaces sample every Δ map triplanar with explicit gradients (the hit/miss
  test is a branch, and implicit derivatives inside it are undefined at exactly
  the silhouettes). the displacement map does two jobs: crevices hold dirt and
  shadow, and on rock it decides where the second material shows through.
- the weather bridge's treads are open walkway grating, the shear horizon's
  steel plate; the machines are teal paint early on, primer and a dusty
  yellow on the escarpment, and rusted plate past it.
- water (the spillway basin, the cooling ponds) is a dark rippled mirror of its
  own sky: two octaves of ripple and a wind-gust pattern that roughens and
  lightens it in patches, the fine octaves faded by the pixel's footprint so
  the far basin is a calm mirror.

### surface detail (`glsl/detail.ts`)

the field and its march are untouched by detail: everything below is analytic,
evaluated once per pixel at the hit, in the stretch's own coordinates (so it
does not slide at a switch), and every pattern finer than a few pixels fades to
its own average by the pixel's world footprint.

- **concrete** (dams, piers, the cooling shells, the concrete walls): board-formed
  lifts — 1.5 units, 1.0 on the cooling shells — with staggered panel joints at
  2.4 and tie holes at 0.6, the boards printed faintly in each lift, run-off
  streaks, efflorescence bleeding out under each lift line, dust and dark
  puddle stains on tops; in the spillway basin and the cooling ponds, damp and
  algae below a tide line. the cooling field's concrete is slip-formed: plain
  `MAT_CONCRETE`, no joints, ties or efflorescence, the boards barely there,
  and long rain stains down the whole height of a face.
- **steel**: plate seams, bolt rows either side of each seam with domed heads,
  rust run from every joint and patches where the coat has gone. the weather
  bridge's members carry a dark grey coat; the conveyor's steel rusts least.
- **the flight**: a signal-yellow anti-slip nosing stripe on every tread, worn
  back to grey where feet land, a bright arris, grime against the riser behind,
  a polished worn path down the middle and dirty margins; bar grating on the
  steel flights (acts II and VI). the tread grid is recomputed exactly as
  `stair()` lays it. the balustrade gained a knee rail and a toe board; its
  top rail is worn signal yellow, its stringers dark oxide with bolts, its
  posts galvanised.
- **rock**: strata in the colour as well as the shape, desert varnish down the
  faces, thin dark bedding partings every 2.3 units, open only a stretch at a time; in the shear horizon,
  sparse lit faults running with the bedding, brighter with `uRupture` and
  `uFinale`, and an up-light from the rift on every underside.
- **machines**: the conveyor's and the turbines' plant takes the steel
  treatment; the cooling field's pipes are clad in aluminium lagging with a
  lap and a strap every 1.2 units, each section its own tone, dulled and
  grimed on the underside.
- **cooling plumes**: each tower breathes a vapour column from its lip, a
  Gaussian density integrated across the ray in closed form at its closest
  approach, radius 8.6 widening by 0.3 a unit as it climbs and leaning
  downwind — two evaluations, no march — in act V's own coordinates wherever
  act V is in view, starting and stopping with the act's scenery like the
  cloud deck.

## act I, the spillway threshold

the flight goes down a spine of mass concrete between two bodies of water
(`spillway`, `spillFoam`, `spillWet` in `glsl/acts.ts`). all of it is placed
against the act's own rail, so it pitches over with the stair.

- **the chute** (to the right, -x): twelve wide between training walls, the
  near one's top 1.1 under the treads so the water is in view over it. its
  floor (`spillFloor`) leaves the wall at an ogee crest a unit high, runs at
  the stair's pitch 1.7 under it, then drops a further 6 between 26 and 44
  (`spillDrop`) into a stilling basin whose floor lies level 10.5 under the
  rail at 44. the water is a sheet 0.3 over the floor until it meets the
  basin's still level (7 under the rail at 44), which is where the jump is;
  the stair stays above that water to the end of the act. staggered rows of
  baffle blocks every 3.6 stand out of the sheet from 12 to 37.
- **the far side**: a training wall 0.6 over the rail, then a battered
  concrete bank climbing away at 1.2 in 1.
- **the dam** (to the left, +x): a face at 12.5 off the line standing level,
  13 over the rail at the wall, so it towers higher as the stair goes down
  it, with a parapet. buttresses every 9 units, 1.2 thick, their feet 7.5 off
  the line battered back to the face. in every bay a bottom outlet with a
  lift gate raised in its guides, its stem and hoist on the face, and a
  tongue of water from under the leaf into the bay's pool (`spillPool`,
  level under the bay's middle, 2 under the rail there), so the pools step
  down bay by bay behind a curb, a low wall between each and the next.
- **the water's colour**: the act's water is the shared rippled mirror, made
  white by `spillFoam` — all of the sheet, the jump fading over the basin,
  the tongues and the churn under each outlet — streaked along the flow
  (down the chute, out from the gates) and banded at every baffle row. the
  concrete's tide line follows the water beside it (`spillWet`).

## act II, the weather bridge

act II is the index preview's scape built for real: an open suspension deck seen
down its own flight.

- **structure**: portal pylons every 22 units — legs from the pier cap to 12.6
  over the line, a portal beam at the top and a strut under the cables, a red
  beacon on each leg — on piers that go down into the cloud. main cables hang
  between the saddles as a parabola from 12.3 at a pylon to 5.2 at mid-span,
  with a hanger every 2.75 down to the deck edge (4.6 off the line). either
  side of the flight a bar-grating deck on a warren truss and floor beams;
  wind fencing is three slats, knee high, at the deck edge, so nothing closes
  the view. the members carry a dark coat so they stand against the weather.
  the whole act lies within 5.4 of the line and under 13.3 over it, and past
  that the act returns the bound itself, so rays out over the cloud cost one
  evaluation.
- **the cloud sea** (`seaHit`, `seaColor`): the marched cloud deck carried out
  to the walls as a surface — a plane `SEA_DEPTH` (7) under the flight that
  descends with it, intersected in closed form in act II's own coordinates
  wherever act II is in view, and like the scenery it stops at the walls'
  faces. billows on two scales, keyed to the sky's own horizon colour, lit
  warm toward the sun. a ray that meets it takes act II's air over its length.
- **the light**: act II's haze is 0.009 (was 0.011), and its air is lit warm
  in a broad forward scatter toward the sun and a little cold away from it.
  the photograph's sun sits low and almost dead ahead, so from anywhere in the
  act it is behind the far wall (whose top is never under 26 degrees from the
  eye); the sky still carries a veiled disc and its glow where the light comes
  from, for a view that clears the wall.
- **the rupture** (`bridgeRupture`, `saturate(uDecay * 0.45)`, nothing on the
  first traversal, gone in the residue): faults split across the deck and the
  flight every 13 units — a dark gap, a lit core, a halo, cold at first and
  hot as the decay climbs — and two faults torn through the air in direction
  space, over whatever lies more than about 18 units off, with a dark lip, a
  white core and a cold halo. they are drawn over the air rather than only in
  the sky because from inside the act the far wall fills the view.
- the preview's cooling towers on the horizon are not brought over: the walls
  hide the horizon over the whole forward view.

## act III, the turbine canyon

the wind runs down the canyon, so its machines face up it, toward the stair
(`turbineCanyon`, `turbineBlade` in `glsl/acts.ts`). they were drums: a
cylinder seven across turned to face the stair, three slabs through it and a
lit ring round its hub, on a box.

- **the canyon**: walls 19.5 off the line (were 12.5), stratified, topped
  about 26 over the rail; talus banked against their feet from 16 out at 0.6
  in 1, a rough floor 3.6 under the rail.
- **the turbines**: one each side every 28 units (`TURB_X` 10.5 off the line).
  a three-blade rotor, hub `TURB_Y` 7.6 over the rail, tips at `TURB_R` 6.2,
  in a plane `TURB_W` 1.6 ahead of the tower, so the nearest tip passes 4.3
  off the line and 1.4 over the rail. one blade is evaluated, folded into its
  120 degree sector: an elliptical section a fifth as thick as its chord,
  round at the root, 0.62 at its widest and 0.13 at the tip, twisted from 0.5
  rad at the root to 0.08 at the tip. an ogive spinner, a rounded nacelle
  behind it, a tower tapering from 0.66 to 0.4 to the yaw bearing, a concrete
  pedestal at its foot, and a red obstruction light blinking on the nacelle's
  roof. every rotor turns the same way seen from the stair, at 0.9 rad/s from
  a phase hashed per turbine.
- **the penstocks**: a pipe 1.4 in radius along the foot of each wall, 15.5
  off the line, flanged every 7 units, on a concrete anchor block every 14.
- **the gantry**: a vierendeel crane girder wall to wall 12.5 over the rail,
  halfway between two pairs of turbines every 56 units, with a hoist trolley,
  its rope and a hook block.
- **the paint** (`machineDetail`): the turbines an even off-white gelcoat,
  glossier on the rotor, with panel seams and grime only on the nacelle and
  the tower; the penstocks dark green, the gantry signal yellow, both on
  `steelDetail`'s chipped and rusting steel.
- **what it costs**: the turbines sit behind one box bound, so a ray down
  the canyon pays a compare for them; the blade is one section where three
  boxes were. every frame that does not see the canyon is byte-identical on
  the probe.

- **the light**: act III's yaw is 0.18 (was -0.38, which put the sun behind the
  far wall with everything the stair faces in shade). the sun stands 31 degrees
  up, behind and 25 degrees to the left, so it comes down the canyon over the
  back wall: the far cliff is sunlit from just over the portal up, the rotors
  that stand clear of the back wall's shadow are lit, and the near floor is not.

## act IV, the conveyor escarpment

the flight goes down a working bench between the two halves of an open quarry
(`conveyorEscarpment` in `glsl/quarry.ts`, ahead of `glsl/acts.ts` in the
concatenation). it had been a floor ten under the rail, stockpile cones that
stood only at the seams, a box gallery on trestles that stopped in mid-air, a
pole for a boom and a torus with box buckets for a wheel, all lit by sky
alone: the photograph's sun sat behind the far wall.

- **the light**: act IV's yaw is -0.13 (was -0.36). the evening sun stands
  25 degrees up, from the left and a little behind, so it clears both walls
  and rakes the benches; on the first traversal the back wall's shadow
  covers about twenty units past the tunnel, more as the stair pitches over.
- **the escarpment** (right, `escarpment`): the working bench `QB_BASE` (3.2)
  under the rail, then `QB_N` (5) benches `QB_H` (6) high, toe to toe `QB_W`
  (7) from `QB_TOE` (11) off the line, each face battered back 0.3 in 1 and
  wandering along the act (`benchWander`, up to 1.5), a wedge of talus at its
  toe. a sample builds the working bench and the nearest two blocks.
- **the pit** (left, `quarryPit`): the working bench out to a crest at
  `QP_EDGE` (5) off the line, one bench down, a floor at `QP_FLOOR` (17.2)
  under the rail, and the far wall: the escarpment's own benches, its first
  toe 57 off the line. stockpile cones at their angle of repose, 7 high, on
  the floor 40 off the line every 50 units.
- **the gallery** (`gallery`, `trestle`): `QG_X` (7) right of the line, its
  floor `QG_Y` (4) over the rail, along the flight as far as the transfer
  tower. a box 3.8 wide clad in corrugated sheet (the escarpment's
  `MAT_CORRUGATED`) with a strip of openings every 3 units, a pitched roof,
  posts, bottom chords and floor beams, the belt inside. a trestle bent every
  12: two splayed legs into the ground, a cross-head, a strut and an X of
  bracing, on concrete pads.
- **the transfer tower**: at `QT_Z` (58), four columns from the working bench,
  perimeter beams at two levels and an X in every face, a clad head house from
  3.7 to 9.5 over the rail with a roof, both galleries' ends inside it. from
  it a second gallery climbs away to the right, out across the line at 37
  degrees and up 0.42 a unit, over the benches on bents every 14 whose legs
  run down into the rock.
- **the bucket-wheel excavator**: on the pit floor at `QE_Z` (40), cutting the
  lower face. the wheel, centre `QE_X` (17) off the line and `QE_R` (4.6) to
  the bucket lips, is a rim, eight spokes, a hub on a shaft and ten buckets
  with teeth, turning at 0.35 rad/s; it hangs off the head of a lattice boom
  (four chords and their bracing) up to the turntable. a counterweight boom
  and block behind, a leaning mast and stays to both booms' ends, the house,
  the cab, the turntable and two crawlers.
- **the paint** (`machineDetail`): the excavator a dusty yellow with few
  seams, the frames, trestles and tower a dark grey-green primer.
- **the lamps** (`quarryLamps`): a work lamp on each front corner of the
  tower, a flood under the boom's head and one on the cab, burning sodium; the
  shading asks the same function, so a machine face the decay has lit still
  burns the rift's blue.
- **what it costs**: the gallery, the tower, the second gallery, the
  excavator and inside it its wheel and boom each sit behind a bound. the
  geometry alone costs about 7% over the old act (52.6 mean evaluations per
  pixel at 56 s, from 49.1); the sun it now has costs the rest, since a
  shadow ray that used to stop on the far wall now runs out its steps (69.6
  at 56 s; `baselines/evals`).

## act V, the cooling field

the plant stands on level ground and the stair goes down through it
(`coolingField` in `glsl/cooling.ts`, ahead of `glsl/acts.ts` in the
concatenation). it had been one 42-unit cell repeated:
towers eighteen high and sheared along the stair's slope, a single mirror
of water under everything, and pipes stacked like logs.

- **the terraces**: level ground `COOL_TERR` (14) long, 3.6 under the stair at
  each terrace's middle, stepping down with the stair behind retaining walls
  (the higher terrace's block stands as the wall at each step).
- **the towers**: one pair, at `COOL_TZ` (42) along the act and `COOL_TX` (31)
  off the line, level on that station whatever the stair does. a hyperboloid
  shell 0.56 thick, open at the top, `COOL_TH` (46) high over the basin's
  level, its throat (radius `COOL_RT` 8.5) at `COOL_TT` 34, radius 14 at the
  foot (`COOL_K` 0.327), with a ring beam at its foot and a cornice at its
  lip. it is carried `COOL_LEG` (4.5) clear of the ground on forty pairs of
  raked columns leaning either way, which meet their neighbours' at the foot
  and under the beam in a zig-zag. under it a cold-water basin: a kerb at
  `COOL_BASIN` (16), the water 0.4 over the station's ground; the uphill
  terraces stop at the kerb, so the basin is sunk on that side and stands
  proud on the other.
- **the pipe racks**: either side, portal frames every 6 units, posts 4.6 and
  7.0 off the line, beams at 0.54 under and 1.2 over the rail and a tie low
  down; on the lower beam three lagged pipes (radius 0.22, 0.30, 0.42), on
  the upper three more (0.16, 0.20, 0.34), all following the flight.
- **the spray ponds**: on each terrace clear of the towers (more than 20 from
  their station), a pond 10.5 to 23.5 off the line and 11.2 long, sunk 1.6
  in a kerb 0.36 wide standing 0.3 proud, the water 0.35 under the terrace,
  a riser every 2.4 units. each riser churns a ring of the water grey.
- **the chimneys**: one in every 42 units on alternate sides (z 21 on the
  right, 63 on the left), `CHIM_X` 26 off the line, `CHIM_H` (64) high,
  tapering 2.1 to 1.25 on a plinth, with galleries at 42 and 58. bare
  concrete to 30, red and white bands of 2.75 above that, sooted at the lip.
- **what it costs**: the towers, the racks and the chimneys each sit behind a
  bound of their own, so a ray down the flight pays a few compares for them.

## act VI, the shear horizon

the ground has torn open along the line of the stair, and the act is lit by
the tear. (the aurora is there, but the far wall covers it from anywhere in
the act, and its sun is 0: the rift is the key light.)

- **torn strata**: either side, a cliff of level beds broken into fault
  blocks 11 units long (`faultBlock`). each block is thrown up or down on its
  own (its top from 5.4 under the stair to 8.6 over it, the range wider with `uRupture`), tipped along the
  line and dipped away from it; its face stands 9.5 to 12 off the line and
  each 2.3-unit bed stands at its own depth, counted from the block's throw,
  so the bedding steps at every fault and every join is a scarp. a sample
  builds its own block and the nearer neighbour; no block stands nearer than
  9.5 or higher than 20 over the stair, so rays away from the cliffs are not
  held to half a block a step.
- **the rift**: the gorge floor lies `RIFT_DEPTH` (30) under the stair,
  rising toward the cliffs, split along a meander (`riftX`) by a slit 2 wide
  whose light is white at the core and cold at the lips. it is a line light:
  every surface in the act takes `RIFT_LIGHT` toward the nearest point of the
  slit, falling off as 1/(d + 2), so the cliffs glow at their feet and
  darken toward their tops; the air below the horizon takes its glow; a
  faint cold underside fill remains. `riftPower()` is 1 on the first
  traversal, up with `uRupture`, blazing through the finale, gone in the
  residue.
- **suspended fragments**: slabs of strata thrown up out of the gorge (every
  26 units, 7 to 16 over the stair and 7 to 14 off the line, bedding in their
  sides and a ragged underside), and short flights torn out of a stair like
  this one (every 14 units: steel treads at 0.2 rise and 0.32 going on a
  pair of stringers, a rail and posts on one side), drifting slowly and
  tipping further with `uFinale`.
- **rings**: a broken hoop of steel round the line every 45 units, radius
  11.5 about a point 3 over the stair, tipped and turning slowly in its own
  plane, two gaps cut in it, and a light along its inner face.
- act VI's exposure is 2.8.
- a ray that runs out of march steps less than a unit from a surface ends on
  it (all acts): skimming the cliff tops edge on, such rays had been taken for
  escapes and drew a seam of sky along every crest.

## traversal rupture

`uRupture` is 0, 1/3, 2/3 and 1 on the four traversals and remains the headline
number the audio graph reads. underneath it, `uDecay` is the continuous eased
traversal counter, 0..4 — `loop + smoothstep` over the closing fifth of the loop.

the rupture language is ported from liminal's decay:

- **cracks in the field** (`crackField`, liminal's `getFloorCrack`) — thinner than
  before, because under real light a vein network covering every surface reads as
  a pink grid laid over the picture;
- **field corruption**, bounded well under the step factor and enveloped by
  surface proximity;
- **material replacement** above a decay-scaled hash threshold;
- **crack emission** from cold rift blue to liminal's furnace core, mixed not
  added;
- **two-tier post interference** — band displacement and, independently, a red
  flash.

the stair also **pitches over** each traversal: the first walks a ~13° flight,
the fourth falls down something near 48°, from one `treadOf` pair.

`uFinale` is non-zero only during the fourth shear horizon and drives the broken
path, camera pitch and the terminal signal. it releases across the first units of
purgatory.

## purgatory

`uPurgatory` is one number doing two jobs: **the bleed** (`clamp01(decay / 4) *
0.73` across the four traversals — desaturation and a bounded contrast crush) and
**the terminal act** (from 2000 units it ramps to 1 over 60 units and stays).
purgatory's geometry is the six acts recurring as ghosts on an 88-unit cycle, one
material, still — `animTime()` stops the scenery clock — and quiet: the post
interference is calmed rather than raised. a residue wall stands every 260 units
like any other seam. eight seconds in, the signal starts to go (`src/packages/journey/signalLoss.ts`).

## rendering and audio

WebGL2. the scene is raymarched into the pipeline's half-float scene target
(encoded 8-bit where float targets are unavailable) and `look.ts` finishes it: a
scene effect for the lens, the chromatic fringe and the interference (the fine
tear and the red flash are `𐕣/glsl/interference`, shared with the liminal), then
the shared film for bloom (threshold 1.0, in place of the old mip bloom), the
authored exposure (blended across each seam by camera position, half-and-half at
the midline from either side), ACES, the print curve, the corners, gamma and
grain; the purgatory's drained colour and the finale's dimming are in the grade.
the shared CRT pass goes over the top.

two builds (`STAIRWELL_BUILDS` in `shaders.ts`, one source with its numbers as
defines). the full one is the journey's own: 120 march steps, a 40-step soft
shadow, four AO taps, 56 cloud samples. the light one, which phones and
`?tier=0` start at (`mobileFrom` 1, as liminal's do), is 80 march steps, a
16-step shadow, two AO taps and 24 cloud samples; nothing else in it differs.
the look is the same, bloom included (its cost is the film's, by the quality
tier's bloom levels). `wjh glsl stairwell --tier=0` compiles it; evals at tier 0
go from 63 to 52 mean scene evaluations per pixel at 14 s (max 168 to 102). the
evals count map evaluations only, so the cloud cut is not in those numbers.

the weather bridge's cloud volume is technically inspired by nimitz's
[protean clouds](https://www.shadertoy.com/view/3l23Rh) (cc by-nc-sa 3.0); the
implementation does not copy its constants, field equation, camera or palette.
retain this attribution when redistributing the journey.

the web-audio graph shares the simulation uniforms. inside a seam's tunnel
(`uSeam`) the weather drops away and the machines are muffled — the tunnel is the
one quiet place on the route, and it is where the soundscape changes over.

## index preview

`stairwellPreviewFrag` (in `preview.ts`, imported by `meta.ts`) is act II
seen down its own flight: nosed treads with a worn path and a balustrade of
posts, knee rail and signal-yellow top rail, descending onto the weather
bridge — pylons with beacons and catenary with hangers over a cloud sea —
under a cold zenith and a low warm sun, with cooling towers breathing on the
far haze. the rupture is two broken polyline faults with spurs, white at the
core: a cold one through the sky and a hot one across the flight. GLSL ES
1.00, from `iTime` alone, everything in closed form per pixel (a six-pylon and
a three-tower loop and a few octaves of value noise) for the shared index
context.

## deterministic verification

```bash
bun test src/journeys/stairwell/kinematics.test.mjs
node tools/journey.mjs glsl stairwell --bare
node tools/journey.mjs contact stairwell --bare --at=5,20,40,56,75,95 --cols=3
node tools/journey.mjs scan stairwell --bare --from=11.50 --to=11.60 --step=0.01
node tools/journey.mjs scan stairwell --bare --from=31.98 --to=32.08 --step=0.01
```

acceptance gates:

- both programs compile; the static export builds;
- no spike at an act switch beyond the motion through the tunnel itself, at a
  10 ms step;
- the simulation passes 2000 units and keeps walking, indefinitely.

## The attendant

THE TURBINE CANYON, 5.5 m off the stair's line at 0.55 of the act, past the rail and level with the treads, until 9 m; THE SHEAR HORIZON, 4 m past the last seam, against its white, until 15 m (`attendant`, `glsl/skyAndMaterials.ts`). The rules are in `docs/the-attendant.md`.
