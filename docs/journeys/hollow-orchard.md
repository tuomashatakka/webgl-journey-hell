# the hollow orchard

## the motive

an orchard grown in the dark under the ground, tended by nobody, lit by its own
fungi. you are not walking through it, you are being grown by it.

the lanterns are the lure. every stage plants a trail of bioluminescent bodies
beside the walked line (caps on the floor, pods on cords, nodules on the flesh,
wisps over the sludge) and the trail is the only thing in the dark that seems to
lead anywhere, so you follow it. it leads down: through the nursery where the
orchard starts its saplings, past the bone trunks and through the roots, into
its fruiting body, and over the edge. the six setpieces of the abyss are the
orchard's harvest, and you are what is being harvested: taken into the bloom,
grown into the wall of the host, hung in the harvest, carried down the
mycelium, stored in the seed vault, and finally composted. the compost hands you
back to the nursery as a seedling. that is the loop.

the orchard is not the bottom. something under it is what it feeds, and every
time you are composted you are put back into the ground a little closer to it.
from the second loop it starts coming up through the orchard: the ground cracks,
red light rises out of the cracks, the world writhes, and the lanterns turn the
same red. on the fourth loop the compost stops handing you back. you have been
planted.

## the loop

one 660-unit lap, `ORCHARD_LOOP_Z`, ridden four times. six scapes you walk, then
six setpieces you fall through, each slot a sixth of `ABYSS_LEN` (130). walk
speed is per stage and integrated, so z is a distance and not `time * SPEED`.

| stage | len | eye | speed | contract | lanterns |
| --- | ---: | ---: | ---: | --- | --- |
| 1 · the nursery | 90 | 1.7 | 7.5 | rows of pale saplings under a low sagging ceiling, open caps on a third of them, the rest still buttons or bowed pins | cap clusters on the floor, foxfire green |
| 2 · spore cathedral | 100 | 1.8 | 5.5 | stems as columns, caps as vaulting, the spores thickest | pods on long cords, green-gold |
| 3 · marrow grove | 90 | 1.65 | 7 | knuckled bone-white trunks on dark loam, fallen bones: long bones stood on end, some snapped and showing marrow, rib cages in the loam | cap clusters, cold cyan |
| 4 · the root labyrinth | 100 | 1.15 | 4 | a low passage dug on the walked line, braided shut: braids along the shoulders and crown, roots down the walls from the vault and over the floor, rootlets from the ceiling, seepage standing in the trodden line; lit by what you carry | pods hung from the arch, green |
| 5 · fruiting body | 90 | 1.4 | 3.2 | a breathing tube of wet muscle, sphincter rings, polyps | nodules on the wall, pale cyan |
| 6 · transition | 60 | 1.6 | 6 | the nursery dying, its saplings shrivelled, the floor opening into the shaft | cap clusters, guttering |
| the bloom | 21.7 | 1.2 | 5 | one enormous cap overhead, falling into its gilled funnel and throat | pods under the cap, amber |
| host | 21.7 | 1.75 | 4 | bodies grown flat into the wall of a shaft of flesh, face to the lumen, legs going under | nodules on the wall, green |
| the harvest | 21.7 | 1.6 | 4.5 | fruiting bodies hung on cords in a torn shaft | pods, yellow-green |
| mycelial fall | 21.7 | 0.9 | 12 | no floor and no walls: three lattices of filament, bent, fused where they meet, carrying light down themselves | wisps, blue |
| seed vault | 21.7 | 1.5 | 5 | chambered pods, each with something curled inside | pods, violet |
| compost | 21.7 | 1.3 | 2.5 | everything softened back into sludge; stalls on the fourth loop | will-o'-the-wisps, wavering |

scape to scape crossfades over the last `SCAPE_W` (12) units of a band; setpieces
over the last `PIECE_W` (0.3) of a slot. a crossfade is a morph of the two SDFs
under a surge of spores, never a cut.

## the progression

three ramps carry the arc, all continuous in distance walked, none table-driven.

- **rot** (`min(1, loop * 0.33 + descent * 0.22)`): decay. fbm displacement,
  wetness, a palette sliding toward bruised violet, a wider lens, slower walking.
- **descent** (0..1 through the abyss): the fall within a loop. the glow rises with it.
- **breach** (0..1): the red under the orchard. it is the escalation between
  loops, so the first loop never sees it:

  | | |
  | --- | --- |
  | `BREACH_FROM` | 0.9 laps: the first crack opens in the last stretch of the first compost |
  | `BREACH_LAPS` | 3 laps from there to a full breach |
  | ramp | eased out, `1 - (1 - x)^2`: about 0.07 entering loop 2, 0.6 entering loop 3, 0.9 entering loop 4 |
  | `BREACH_WARP` | 0.75 world units of domain warp at a full breach (amplitude `breach^1.4`) |
  | `BEAT_HZ` | 0.62 Hz heartbeat, a double thump, quickening by 70 % at a full breach |
  | `BREACH_RED` | the lanterns end 80 % of the way to it |

  what it does, in the order it arrives:
  - **loop 2**: the first fissures, thin and few, glowing on whatever surface
    crosses them; the lanterns begin to redden; the fog warms.
  - **loop 3**: the fissures spread across every surface with scorched lips and
    hairline cracks branching off them; red shafts stand in the air between
    them; the world starts to writhe; the camera rolls.
  - **loop 4**: the fissures are open seams, the shafts flood the air on the
    heartbeat, the lens bends hard, the lanterns are the same red as what is
    under them, and the compost stalls.

## how it is built

- the shader owns geometry and light; the simulation owns pacing, palette and
  camera and uploads them (`kinematics.ts` `uniforms()`). no table is mirrored in GLSL.
- the shader hands the shared film linear light (ES 3.00 by `es300`). the finishing
  is `look.ts`: the vignette tightens with the rot (`uWalk.w`), the gamma is 0.90,
  the sickness grade (1.08 / 0.90 / 1.06 at full rot) and the breathing
  (0.94 to 1.00 on `uPulse.x`) are folded into the film's gain and exposure, and
  the grain is 0.035. the bloom is the film's blurred one (threshold 1.0, 0.15),
  where the old shader lifted its highlights in place.
- **one program per pair of stages.** the march inlines the map at every site, and
  the twelve stages behind two ids were most of what that was. the shader is
  built with `STAGE_A` and `STAGE_B` (the stage under the eye and the one it
  crossfades into; undefined they are 1 and 2), the stage functions of the other
  ten are `#if`ed out, and `stageWithLanternsA/B` call the chosen two through
  `STAGE_SD_A/B`. `hollowOrchardVariants` (`shader.ts`) picks the program from
  `uStage` and hands the driver the next pair's while this one plays, and a
  pinned frame links its own (`docs/pipeline.md`). a stage is paired with the
  next, the last with itself, so there are twelve programs (`1.2` to `12.12`),
  at most four of them alive. the lanterns still read the stage's id as the
  uniform: as a constant the compiler folded the cell arithmetic differently and
  a few pixels moved by one level. the frames are byte-identical to the one
  program's, and so are the probe's rows.
- **the march** is 92 steps at 0.48 of the distance estimate (fbm breaks the
  Lipschitz bound, the route's shear inflates it by up to 1.58, the breach's
  warp by `1 + 0.9 uRift.y`), except where a step's whole ball lies past the
  displaced shell: the stages fade their fbm out between 16 and `SHELL_FAR`
  (30) from the eye, `WARP_SLACK` (1) more for the breach's warp. There only the
  shear is left, and the step is its reciprocal, `farGain` (0.64 at the route's
  steepest, from `uPath`), so far rays spend fewer steps. it moves a few percent
  of the pixels of an open stage, in the far field, and the probe's mean
  luminance by at most 0.2 of 255. evals per pixel fall by 0 to 2 %, because
  the rays that are expensive are capped inside the shell.
- **the light build** (`HOLLOW_ORCHARD_BUILDS`, `shader.ts`; a phone or a tier 0
  GPU starts at it, `?tier=0` asks for it): 64 steps for 92, the normal in a loop
  (`normalLoop`, one inlined map for four), two occlusion taps for four, no
  subsurface and no filament tracery (`LITE` compiles them out), two octaves of
  noise, five spore layers for twelve and eight samples of the breach's shafts.
  it composes with the stage pairs: each pair's program is of the light build
  too. evals per pixel at most 70 (it was 101), mean 31 to 53 against 35 to 64.
  the stages live in `glsl/stages.ts` (1 to 5) and `glsl/stagesDeep.ts` (6 to 12),
  the saplings two of them share in `glsl/saplings.ts`, the root labyrinth in
  `glsl/roots.ts`.
- the route bends by warping the domain (`pathX`), and an **aisle** (a capsule
  swept along the walked line) is carved out of everything, so the camera can
  never be inside geometry. the breach's warp is applied after the bend and
  never to the aisle, which is what keeps the way open while the world writhes.
- **the lanterns** (`glsl/lanterns.ts`): one per cell along z, per stage spacing,
  hashed side and jitter, placed clear of the aisle. their bodies are added to
  their stage's SDF and emit (`gGlow` above 1); their light on a surface is the
  three nearest, windowed to zero by 1.2 cells so no cell edge shows; their halo
  is the closed-form line integral of `r^2 / (r^2 + d^2)` for seven lanterns
  along the view ray, so it costs no march steps.
- **the breach** (`glsl/rift.ts`): one fissure pattern, a 2D Voronoi border
  network on the plane across `RIFT_DIR`, extruded along it. on a surface it is
  the cracks; in the air it is the shafts. because it is constant along the
  light's direction, every shaft comes out of a crack and goes into another one
  without tracing anything. shafts are 8 jittered samples (16 with heavy
  effects) and saturate rather than clip. at breach 0 none of it is evaluated.
- **the root labyrinth** (`glsl/roots.ts`, compiled only where a pair has stage
  4: `ROOTS`) is a round-shouldered arch (`rootArch`: half-width about 1.75,
  height about 2.55, corner 1.25) on the walked line, and what has grown through
  it. a root is authored on the surface it creeps over (metres along the wall's
  section or across the floor, height off it, z), so it follows the wall half in
  the earth, forks, and goes under the floor. `rootsAcross` is one root to a cell
  of z, thick where it comes in, forking toward its other end: 1.9 apart and
  0.115 in gauge down the walls, 1.7 and 0.075 over the floor. `rootsAlong` is
  four that run with the passage; `rootBraid` is three strands that touch (axis
  1.12 of a strand's radius out), along both shoulders and the crown. they are
  grafted by a smin of 0.06. rootlets hang on a 0.34 by 0.38 lattice, a metre at
  most, and draw back into the vault between 7 and 15 units. stones, split on two
  faces, sit in walls and floor (not in the light build). the floor is trodden
  hollow, 0.08 under the line and 0.18 over it at the walls, and seepage stands
  level at `ROOT_WATER` (-0.075) in what dips below that.
  **the aisle** is narrower here (0.6 of its radius) and stops 0.45 off the
  floor (`aisleSD`): whole, it cut the vault's roots into stubs and dug a
  smooth trench 0.6 deep down the passage, which was all the floor there was.
  shading: beds of humus, loam and clay with grit and pale threads, soaked round
  the water; bark furrowed down each root in its own frame (`gBark`: along,
  round); crumbs as a tilt of the normal (`rootGrain`) inside 9 units. the
  lamp is held 0.55 to the side and 0.45 below the eye, so what stands off a
  wall is modelled. wet earth takes the pods as glints, and the water mirrors
  them by their halo's closed form down the reflected ray, no march. a ray out
  of steps gathers haze only as far as it got, not to the far plane (that was
  a teal hole at the vanishing point), and the air is 0.030 thicker. pods hang
  0.78 in from the wall, inside the braid. the earth is displaced only within a
  metre of it and the roots are measured only within 0.85 of the wall, so the
  step is 0.62 of the field where it was 0.48: scene evaluations per pixel fell
  from 45 to 39.
- **the fruiting body** is a gut, authored in the tube's own coordinates
  (angle, depth under the wall, z) round an axis on the walked line, so the
  aisle never bores a second pipe through its wall. `GUT_R` 3.1 relaxed;
  a sphincter every `GUT_RING` (9) units, a gaussian 0.9 wide that closes the
  lumen by 0.4 to 0.8 as a wave of clenching runs down the tube; nine rugae
  (`abs(sin(4.5 a))`, so the atan seam is invisible) 0.22 deep, 0.34 in a ring;
  fibre noise only within 1 unit of the wall, the bound elsewhere. polyps are
  one per (sector, z) cell of 6 by 3 units, on 58 % of cells and never the
  sector underfoot: a stalk, a bulb and a puckered mouth, kept inside the cell.
  shading while the stage is on screen (`stageOn(5.)`): veins under the flesh,
  the key at 55 %, the lanterns' specular on the wet wall (`lanternGloss`),
  0.018 more fog so the bore closes into the dark where the march gives out.
- **the nursery's saplings** (`glsl/saplings.ts`, compiled only where a pair has
  stage 1 or 6: `SAPLINGS`) are one model and one planting for the nursery and
  the transition. rows `SAP_ROW` (3) apart run either side of the walked line
  and follow it, the first cell `SAP_LANE` (0.45) off it and every other row
  staggered, so the route goes down a lane between two rows (on the axis, the
  aisle bored every trunk into a stub hanging in the air). a third have opened:
  2.7 to 4.3 tall, a skirt of a ring at 0.76 of the way up, a cap 0.36 to 0.56
  in radius with 30 gills as plates in the SDF, which shrink away between 14
  and 22 units out. a third are buttons, 1.7 to 3 tall, the cap an egg shut on
  its stem. the rest are pins, 1.1 to 2.3, the tip arced over and the head hung
  beside it. every stem grows on a curve (0.15 to 0.5 at the tip, never into the
  lane from the first row), is stouter at the foot and stands in the torn cup
  it came up through; between them this year's come up in patches a hand high,
  inside 15 units. they are planted on beds: a ridge 0.1 high under each row, a
  furrow between. a neighbour's bound is the cell edge plus `SAP_NEAR` (0.55),
  across the lane from the row opposite, opened by 0.7 past 24 units. shading
  (`stageOn(1.)` and `stageOn(6.)`): stems fibrous and soil-stained at the foot,
  caps scaled with veil and dark between the gills, the shared threads running
  white through the loam and thickest in the roof; no tracery on the caps. the
  floor's and the roof's fbm are read only within reach of them, and the roof is
  divided by its own slope, so the stage steps at 0.9 of `farGain` inside the
  shell where the others step at 0.48 (`stepShare`): scene evaluations per pixel
  fell from 64 to 62 at t = 0 and 63 to 60 at t = 8, for all of the above. a ray
  out of steps within 0.25 of a surface is a hit, and the air is 0.016 thicker,
  so the rows go into the dark before the march gives out.
- **the transition** plants the same saplings dead (`sdSaplings`' `dead`): a
  quarter shorter, thinner, the caps shut to bells without gills. they go back
  into the ground as the floor opens, and one the hole reaches goes down with
  its ground; over the hole nothing is evaluated for them. the torn roots grow
  out of the hole's rim, one to each of 36 sectors, 0.8 to 3.6 long. evaluations
  per pixel over t = 92 to 104 went from 42 to 44.
- **the spore cathedral** is a nave: one stem per `NAVE_BAY` (11) unit bay, in
  two rows half a bay either side of the walked line (on the axis, the aisle
  bored every stem into a waisted stump), jittered 0.3 across and 0.8 along
  and wandering 0.15 as it climbs. a stem is 0.42 to 0.58 in radius, thicker
  at the foot, with a bulb where it leaves the ground (0.45, e-folding 0.6),
  eight flutes 0.035 deep and a flare into the cap over its last 2.5 units;
  three in four carry a ragged skirt, the ring, 0.48 to 0.66 of the way up.
  the cap is a funnel, turned up into a vase: its underside climbs from the
  stem top (6.5 to 8.5 up) by 2.6 to 3.4 to a margin that turns down 0.45,
  radius 4.6 to 5.2 and kept inside its bay, so the rims of the two rows
  nearly meet over the nave. its gills are plates in the SDF (`gillFamily`,
  shared with the bloom), `NAVE_GILLS` (40) long ones from the stem and as
  many short ones from 0.45 of the radius out, 0.6 deep at most, hung from
  the underside: every bay is a fan vault. they shrink away between 30 and
  50 units out instead of shimmering into a moire. shading while the stage
  is on screen (`stageOn(2.)`): the bloom's gill flesh (`gMat` 0 in the
  trough, 0.2 on the stems and the cap's top, 0.4 at a gill's edge), and
  neither the world-centred gill stripes nor the filament tracery. a ray
  that runs out of steps within 0.25 of a surface is a hit there, so a ray
  grazing the floor past a stem's foot no longer leaves a black notch.
- **the marrow grove** is a stack of bones per 4.5 unit cell. a bone is 2.3 to
  3.3 long; the shaft (radius 0.17 to 0.24) swells by 0.09 into a pair of
  condyles at each joint, with the joint line cut 0.035 deep between them. a
  trunk is jittered off the grid (0.8 across, 1.3 along), leans its own way and
  is moved to at least 1.75 from the walked line, so the aisle never carves one
  into a stump hanging in the air. one in five is snapped off between 1.1 and
  3.2 up, on a slant, and its end is marrow (`gMat` 1.3). the litter is a long
  bone with two heads on 68 % of cells, turned whichever way it fell, and a
  cage of five ribs on a spine on the rest. shading while the stage is on
  screen (`stageOn(3.)`): grain with the shaft, pores, cracks, the loam's stain
  up the first 1.6 of every trunk, bone meal in the loam.
- **the mycelial fall** is three families of hyphae (`sdHypha`) on the lattices
  it always had (2.6 square down z, 3.1 square down y turned 0.7, 2.2 by 4.4
  down x turned -0.5). each lattice is bent before it is repeated (0.42 units
  on a slow wave, 0.10 on a fast one), 30 % of it never grew, a strand's gauge
  is 0.45 to 1.3 of its family's and 14 % are cords at 2.4, and the families
  fuse (smin 0.12) where they meet. a packet of light runs down every strand,
  one per 14.3 units at 3.5 to 8 units a second, swelling it by half; it is
  `gGlow`, and shading emits it in the lanterns' colour. beads of exudate hang
  on 45 % of a 2.6 by 2.2 by 4.4 lattice. a cell with no strand returns the
  bound to its neighbours', so the march neither oversteps nor crawls. while
  the stage is on screen (`stageOn(10.)`) the key is halved, the air is 0.034
  thicker so the web thins into the dark, and a ray that hits nothing shows a
  faint ridge-noise web beyond it. scene evaluations per pixel are what they
  were (74 in the web, 57 in the grove against 61).
- **the host** is a shaft of flesh (`HOST_R` 5.5, breathing) with people grown
  flat into its wall, authored in the wall's own frame (arc, height off the
  wall, z) as the gut is. one body per cell of 8 sectors (edges on the atan
  seam) by `HOST_CELL` (4.6) units, staggered 1.7 a sector, on 72 % of cells:
  a body on its back at `HOST_BODY` (1.15) times life size, head, neck, chest,
  pelvis, legs and two arms each in its own pose (at the side, out, reaching
  past the head), turned round the shaft either way with up to 0.5 rad down
  it, kept 0.15 inside its cell. it stands 0.03 to 0.15 off the wall's own
  swellings with the legs sinking 0.16 back in, and is taken into the wall by
  a smin of 0.12. a neighbour's bound is the cell edge plus 0.12 or the height
  less 0.45, whichever is larger. shading while the stage is on screen
  (`stageOn(8.)`): waxy grey skin, bruised in patches, the wall's flesh grown
  back over it where it meets the wall (`gMat` 1 to 1.2), the gut's veins in
  the wall, and 0.034 more fog so the bore closes into the dark.
- **the bloom** is a cap overhead and a gilled funnel under it, authored in
  polar coordinates round one throat every `BLOOM_CELL` (46) units, so the
  gills radiate from the throat and run down into it. the funnel's rim lies
  `BLOOM_RIM` (2.3) under the floor line, below the aisle, so the carve never
  cuts a trench in it (the old floor sat 0.6 under the eye and was a groove
  down a blown orange sheet); it falls `BLOOM_DROP` (8.5) on an e-folding
  radius of `BLOOM_FALL` (5.5), then over the lip of a gullet `BLOOM_GUL` (5)
  deep over `BLOOM_GULW` (1.4) into the throat (`open * 0.55`), its distance
  divided by its own slope. the gills are plates in the SDF: a family is the
  arc distance to the nearest of n planes through the axis (n whole, so it
  meets itself across the atan seam), which is a true distance across the
  plate. 48 long ones from the throat, 48 between them from 6 out and 96 more
  from 11, each rising out of the surface over 2 units; 0.10 tall at the
  throat to 0.55 by 14 out, short ones 0.8 and 0.6 of that, 0.03 + 0.004 r
  thick at the foot tapering to a third at the free edge, wandering 0.012 rad
  as they run. the cap is a dome 26 wide and 7.5 tall over the whole fall,
  hollowed, holed at the throat, with 96 gills 0.9 deep hung in its underside
  and a torn margin. anything that depends on the angle dies out over the
  last 3.5 units of the cell, where the next throat's frame takes over and
  the gills used to meet in a ruled seam. no fbm in it at all. shading while
  the stage is on screen (`stageOn(7.)`): pale ochre gill flesh streaked down
  the plate, shadowed in the trough, spore-dark at the free edge (`gMat` 0 in
  the trough to 0.4 at the edge), darkening down the funnel; the filament
  tracery and the shading-only gill stripes are off.
- **the harvest** is a shaft (`HARV_R` 7, centred 2 up, displaced) with fruit
  hung from its roof. the fruit is one per cell of `HARV_CX` (2.4) across by
  `HARV_CZ` (3.2) down, on 70 % of cells, the cell's hash on the same grid as
  its repetition (they were half a cell apart, and every body was sliced flat
  where the hash changed). a cord is rooted a metre into the roof over its
  cell; a body over the walked line (centre within 2.3 of it, more by the
  breach's warp) hangs with its foot above 2.7, so the aisle never bites one,
  and to the side it hangs down to the knees. a body is a pear 0.8 by 1.12 by
  0.8 (times 0.75 to 1.3), fuller at the foot, tapering into the neck the cord
  grew from, with six lobes down it; 45 % are ripe: the peridium is a rind
  0.07 thick, torn below the waist into five lobes along tears that widen to
  the foot, the foot gone, and the gleba (`gMat` 3.3), a dark spore mass,
  inside. a third carry a bud higher on the cord, and the unripe drip a short
  tapering thread of exudate. the walls are torn: on 55 % of the cells of 7
  sectors by `HARV_TEAR` (9) a lens-shaped gash, up to 0.8 wide, slanted and
  wandering and ragged at the lips, is cut `HARV_GASH` (0.7) back into the
  wall, with a few fibres strung across it (cut 2.4 back, a gash seen from
  inside was a flat plate). the neighbour bound is the cell's edge plus 0.2
  across and 0.3 along, the height under 0.2 down, and down the corridor
  2.6 up or 1.4 off the walked line, whichever is nearer. shading while the
  stage is on screen (`stageOn(9.)`): an ochre peridium going to bruise,
  warted; the gleba olive-black and speckled; the cords dun and stringy; the
  shaft torn earth with its grain down the shaft. scene evaluations per pixel
  rose from 44 to 51 (p95 79 to 92) for more and truer silhouettes; still
  below the open scapes.
- **the seed vault** is a shaft (`VAULT_R` 4.6, centred 1.6 up, breathing)
  whose wall is a honeycomb of locules, authored in the wall's own frame as the
  host is. one cell per `VAULT_SECT` (10) sectors (edges on the atan seam) by
  `VAULT_CELL` (3.4) units, staggered 1.3 a sector; septa stand 0.3 out of the
  wall over the last 0.4 of every cell, and 88 % of cells hold a seed case. a
  case is an ovoid 0.92 by 0.72 by 1.28 (times 0.82 to 1.0), fuller at one
  end, sitting 0.12 proud with a third of it sunk in the wall, a shell 0.1
  thick with six sutures raised 0.045 along it. 70 % have split along the
  suture facing the lumen, a lens gaping 0.28 to 0.52 at the middle, and the
  wall is hollowed under them; inside lies what it was growing, curled in the
  plane of the wall (`sdCurled`: an arc of body 0.36 round, tail 0.06 to neck
  0.2, a head 0.28 wide at the thick end), turned its own way. a neighbour's
  case is no nearer than the cell edge plus 0.25, and a point more than 1.4
  into the lumen sees only the wall. shading while the stage is on screen
  (`stageOn(11.)`): a leathery coat, brown going to violet, fibrous down the
  case and dark in the sutures (`gMat` 1 to 1.3), the gut's veins in the
  wall, and the curled thing pale and waxy with the blood showing through.
  scene evaluations per pixel fell from 53 to 42 against the lattice of
  spheres it replaces.
- the key light is dimmed (`0.08 + 0.55 * ndl`) to leave the lanterns room to be
  what lights a stage. the root labyrinth adds a falloff light from the hand.

## verifying

- `node tools/journey.mjs contact hollow-orchard --bare --from=4 --to=136 --step=6 --cols=5`: one loop.
- `--from=150 --to=600 --step=30`: loops 2 to 4; the breach should be faint at
  150, plain by 300 and flooding by 480.
- a change to one stage leaves the others alone: probe frames outside that
  stage and its crossfades are byte-identical.
- the first loop must be untouched by the breach: probe `--from=0 --to=120` is
  byte-identical with the breach code removed.

## The attendant

THE SPORE CATHEDRAL, from z 146 of the lap: one of him at 50 m and one more every 5 m walked, eight at most; they tear from 14 m and are gone at 10 (`attendant`, `shader.ts`). The rules are in `docs/the-attendant.md`.
