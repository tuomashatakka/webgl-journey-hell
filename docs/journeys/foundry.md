# the foundry

## experience contract

seven machine halls on a ring, walked between drops down a hoist shaft whose
cable has already parted. the ring is walked four times. the fourth drop does
not stop.

the physics is real (`physics.ts`): the lift is semi-implicit euler under
gravity, quadratic drag, coulomb brake friction with wedge seating and a
stribeck speed curve, a governed lowering servo and a nonlinear hydraulic
buffer. six free rigid bodies ride loose in the cage. the walk is an
inverted-pendulum gait whose camera pose is the *output* of the gait, never a
sine. nothing here is authored as an easing curve. the integrator steps at
1/120 s, up to 31 steps a frame, which covers the 250 ms the clock is allowed:
a frame below 20 fps is integrated in full, and the time the cap holds back is
carried to the next frame, never dropped.

## the drop, run by run

`liftTopFor` × `brakeYFor`. two knobs, because one cannot do it: lowering the
trip point alone buys free-fall metres and gives them straight back as braking
seconds, so the drop comes out flat. the shaft has to get taller as well, which
is why the shaft head is a uniform (`uFall.z`) and not a constant.

| run | top | shoes bite | free fall |
| ---: | ---: | ---: | ---: |
| 1 | 120 m | 44 m | 76 m |
| 2 | 146 m | 39 m | 107 m |
| 3 | 172 m | 34 m | 138 m |
| 4 | 198 m | 44 m | 154 m, then nothing |

run 3 arrives with barely the stopping distance it needs and touches the
buffers. the tests assert the free fall is strictly increasing.

## the last run

`OBLIVION_LOOP = 3`, labelled `LOOP 4`. the trip gear still fires where it
always did — it is not the trip that fails, it is the shoes. three arrivals have
polished the rails flat, so the wedges cannot seat: they jam, weld, tear free,
and bite again with less behind them each time (`OBLIVION_BITE` × a stick-slip
`grab` × a decaying `grip`). for about two seconds it very nearly holds, which
is the point. then it does not, and the pit it was meant to stop short of has no
floor in it.

`MODE_OBLIVION` is terminal. it is also the journey's `signalAge` source — the
foundry used to borrow the lap-count stand-in every looping journey uses, and no
longer needs to, because it has a real ending now.

**the fall is periodic.** `y` wraps inside `OBLIVION_PERIOD = 64 m` and the
shader's machine repeats on the same period; `fallen` keeps the real number. an
unbounded `y` is a float that runs out of mantissa in about four minutes, and it
would do it while the camera is the only thing in shot. the debris are carried
in world height, so they are lifted by the same amount on every wrap or the
contents of the cage are left behind in a place that no longer exists.

drag is higher down there (`OBLIVION_DRAG`) — the cage is tumbling broadside
through a machine rather than dropping down a clean hoistway. terminal velocity
lands at ~46 m/s, which is also the fastest the gear rims can pass and still
read as gear rims.

## the stepping stones

the furnace floor is cut away over the melt. the crossing is **one plate**, not
a line of them: tile *i* is tile *i−1* rotated a half turn about the edge the
two share, so the thing tumbles end over end and the tile under your boots is
the hinge for the next one. that is why every step is exactly one tile and the
route lives on a grid — edge-adjacency is what makes the flip possible, and a
flip about a *side* edge instead of the leading one is how the path turns.

16 tiles, 2.4 m each: forward twice, hard left out to the wall, forward twice,
four tiles straight across the hall, five more up the far side. 36 m of walking
for 21.6 m of ground. it starts on the centreline and finishes against the
opposite wall.

one `sdBox` per tile instead of a six-panel unfolding cube, so sixteen of them
cost less than the eight they replace.

### the route

a uniform cubic B-spline through the tile centres, with the control sequence
extended straight at both ends so it joins the hall centreline with matching
value *and* tangent.

three properties earn it:

- **it rounds the corners.** a polyline puts a step change in lateral velocity
  at every turn and the camera snaps sideways. C² spline ⇒ C¹ heading ⇒ nothing
  to jitter. the derivative sweep in `physics.test.mjs` fails against a polyline
  and passes against this, which is the only evidence worth having — a
  discontinuity in an authored derivative is invisible to every screenshot.
- **the corner it cuts is one sixth of a step**, 0.4 m, against a 1.2 m tile
  half-width. the rounding stays on the plate.
- **z cannot go backwards.** the derivative is a quadratic B-spline over the
  forward differences, every `iz` difference is 0 or +TILE, and the basis is
  non-negative. structural, not tuned.

speed along the route dips to ~0.71 through a corner, so you slow to turn. that
is a consequence, not a decision.

### off the far end

the last tile leaves you 4.8 m off the centreline, and the hall funnels from
7.8 m to the loading bay's 2.6 over its last nine metres. the route eases back
over `RETURN_RUN` = 15 m (smootherstep), which keeps a metre between the eye and
the wall all the way to the doorway, on the worst lap. it was 22 m, and the
walker went into the brick and through the tap channel at the end of every lap:
half a second of flat orange at 113 s. a test walks it against the funnel.

### two clocks

a lap is `LAP_ARC` (266.4 m) of *walking* but `CYCLE_LEN` (252 m) of *ground*.
everything that measures distance walked uses the first; everything that
measures where you are uses the second. conflating them walks the route off the
tiles, and wrapping the distance to find the boarding point starts every lap
`SPAN_EXTRA` further down the loading bay than the last — which it did, once.

the route's lateral offset travels in `uGait.y` alongside the sway, because the
shader's only consumer of that slot is the eye's x.

### it has to fit

`SPAN_HALF_W < FURNACE_HALF_W × (1 − maxDecay × MAX_SQUEEZE)`. the walls come
*in* as the world decays and the tiles do not, so the clearance is asserted by a
test rather than eyeballed. the furnace hall is 7.8 m to the wall for this
reason.

## the decay

the lap used to come apart by bending — a low-frequency sin/cos through the
sample point. it read as wind. nothing that only leans ever reads as damage.

it now uses the liminal journey's vocabulary instead: `crackField` splits the
plate along a vein field whose zero set is the crack, `fieldBoil` corrupts the
distance function itself, and the split is shaded by `mix` toward a furnace core
— never `+=`, which is the term that blows the whole frame out once the decay
saturates.

**the crack term adds to a positive-inside field**, i.e. it over-estimates the
distance to the wall, and a sphere trace cannot survive an over-estimate: it
steps through the plate and the corridor fills with holes. the march step comes
down with the decay to absorb it, and that is what it costs.

## the decay you can see

`decay()` is the geometry's: the corridor squeezes by it, and that squeeze has
to agree with the walker's (the physics tests hold the span inside the
tightest hall). `decayVis()` is what the eye gets — the cracks, the dead lamps,
the lens, the grade — and it does not wait for the slow geometric curve: from
the second lap the walls are visibly splitting (≈0.3), by the third they are
coming apart (≈0.6).

from the second lap the cracks also **leak red into the air**: the march gathers
`leakAt` on its way through the hall — sheets of light off the splits in the
walls, falling off with distance from the wall, and columns up out of the
floor — and it lands as red in-scatter, stronger every lap (`leakI`).

## materials and light

every surface is a Δ scan (`delta/`), sampled triplanar in loop-local space so
the textures repeat with the ring: brick in the loading bay and the furnace
floor, shuttered concrete in the piston gallery, spalled concrete in the long
run, subway tile in the coolant tier, corrugated sheet in the gearworks,
riveted plate in the brake run; quarry tile underfoot in the loading bay and
the coolant tier, a concrete slab in the long run and slotted walkway grating over the
machines everywhere else, concrete overhead; hazard
paint on frames and power packs, timber crates, painted drums and pipes (the
paint chipped back to the scan wherever its own AO says it gets knocked),
rubber hoses. rust comes out of the wear field and the decay on top.

lit the way the loop line lights its bays: the three nearest lamps through a
GGX BRDF, the hall's bounce as the ambient, and every nearby lamp's glow in the
air in closed form (Macklin's single scattering) — this hall's five and the
next hall's, so the halos never pop at a bulkhead. linear light throughout;
the film's tone curve is the last thing before the picture (see the finish).

the hoist shaft is not brick any more: its walls sample the steel scan and are
dressed as riveted plate (below), and its lamps hang either side of the guide
rail (`shaftLampAt`) instead of behind it, so the fitting itself can be seen.
the coolant tier's lamps are dialled down to 2.3 — white tile in a tight hall
was the one place the frame washed out (mean luminance ~97 against ~40 for its
neighbours; ~55 now).

## the detailing

everything here is in the shading. no new geometry, no extra march steps: the
patterns are analytic, filtered by the hit's own footprint (`lineCov`) and
faded to their average before they can alias.

- **the shaft**: 1.2 × 1.5 m riveted sheets — dark seams, domed rivet heads in
  a row either side of every seam (bent into the normal), a tint per sheet,
  rust run down from the seam above, soot; the 2.4 m ring ribs as angle iron
  with a lit top edge; oil weeping down the plate under the rail brackets; each
  lamp a wire-guarded bulb in a housing on the plate.
- **the halls** (`dressHall`): a painted dado to 1.25 m in the piston gallery,
  the long run and the gearworks, peeling in flakes; a hazard kick band at the
  wall foot in the loading bay, the brake run and the furnace floor; grime
  splashed up the foot, soot down from the ceiling, rain runs; the coolant
  tier's tile sweating tea-coloured runs and black mould at the foot, with
  standing water on its floor; a polished walking line and oil stains on the
  floors (not the furnace floor), worn yellow walkway lines in the bay, the
  piston gallery and the gearworks; the ribs as riveted I-sections in oxide.
- **the cage**: the floor bars, roof and side grating are bare steel (the posts
  stay in hazard paint) — the drop used to be watched through a yellow grid.
- **the melt**: in the tap channels, a dark slag crust that splits into plates
  along bright seams, hottest at deep orange rather than white, read up the
  channel's face. the tap channels warm the brick around them. the pool under
  the span is its own thing (the casting pit, below).
- **occlusion**: two taps of the field along the normal after the hit
  (`occ`, floor 0.4), scaled back up by the decay's step factor so the lap does
  not darken with it. it darkens the ambient and, as contact shadow, the lamps'
  direct light down to 0.55. two `mapScene` calls per pixel.
- **the normal**: four taps on a tetrahedron (`normalTetra`, `glsl/oblivion.ts`,
  `eps` 0.0009 so the taps sit 0.0016 from the hit, where the axis taps of the
  six-tap central difference sat 0.0015), not six. a hit costs 4 + 2 `mapScene`
  calls, so the most a pixel evaluates is 102 (it was 104). it moves a few
  percent of the pixels by an edge's worth (the cage's shutter bars most) and
  the probe's mean luminance by at most 0.4 of 255.

## the light build

`FOUNDRY_BUILDS` (`shader.ts`, `𐕣/glsl/program` `builds`) is the full build and a
light one (`LITE`), which a phone or a tier 0 GPU starts at (`scene(..., { builds,
mobileFrom: 1 })`; `?tier=0` asks for it, and `firstThatLinks` falls to it where
the full build will not link). it marches 72 steps for 96, gathers no steam,
leaks or fume (the march's `advance` loses them; the air is the lamps' glow
alone), takes the normal in a loop (`normalLoop`: one inlined map where four
would be) and one tap of occlusion for two, samples the Δ material from the one
projection the normal faces (`sampleSurface`: three fetches for nine), draws five
spark layers with heavy effects (fourteen) and two without (five), and three octaves
of noise for four. a frozen `?t=` frame is the full build.


## the casting pit

the cut in the furnace floor used to drop 30 m to a melt you never saw: the
crossing was a plate over a dark brick well, and the only fire in the hall was
the tap channels in the walls. the bath is now **`MELT_Y` = −2.6 m**, a man's
height and a half under the plates, and it is the hall's light.

- **the bath** (`shadeMelt`): the metal wells up along the middle of the pit and
  rolls out to the walls (the pattern advects outward in |x|, offset per side),
  so there is a bright split down the centre where the skin keeps tearing open,
  rafts of dark slag (an fbm mask) drifting outward, broken into plates of every
  size along the joints of a warped jittered grid (`plateEdge`, F2 − F1) with the
  metal glowing in the joints and the broken edges glowing dull red, thin crust
  glowing through itself, and a skull of frozen slag banked against the lining
  where nothing moves — in the SDF as well, a rim up to 0.38 m standing out of
  a bath that swells by ±8 cm. the open metal carries a skin streaked along the
  flow. the hottest metal is (3.2, 0.92, 0.10), deep orange, and the joints fade
  to their average once the footprint passes them.
- **the lining** (`pitLining`): the hall's brick carried down to the bath,
  incandescent where the metal licks it, a black tide of slag caked on 0.12 to
  ~0.8 m above, and lit by the bath for the first few metres up (`exp(−h·0.35)`)
  far more than anything up in the hall.
- **the bath's light** (`furnaceLight`): falls off over 12 m above the bath
  instead of 34, and by facing — strongest on what faces down at it (the plates'
  undersides), weakest on what faces up.
- **the fume**: gathered by the march like the steam (`fumeAt`): dense on the
  metal, thinning out over a few metres (`exp(−h·1.1)`), rising in slow columns,
  orange from underneath, never more than a 0.45 mix.
- a ray that skims the bath can spend every step creeping along it; one that
  runs out over the pit is put on the bath plane, so the far side of the pool is
  never a hole.

every other hall is byte-identical on the probe; only the frames that see the
furnace floor change (mean luminance at the start of the crossing 25 → 46).

## the index channel

`foundryPreviewFrag`, GLSL ES 1.00, self-driving from `iTime`: standing at the
cage gate looking out and down the hoistway. nothing is marched — four walls,
two guide rails, two counterweight ropes and the cage's own faces are all
intersected in closed form, and the only loop is 20 sparks (only while the
shoes bite). the drop runs a 10 s cycle: a cubic free-fall run-up to ~24 m/s,
a quadratic brake matched to it in speed, a shudder at a landing, rest. one
cycle travels exactly 72 m and everything in the shaft (plates 1.5, beams 3,
lamps 6, landings 24) repeats on 72 m, so the clock wraps with no seam and no
height ever grows. riveted plate with I-beam rings, X bracing on the side
walls, landings with hazard sills and a red landing lamp, caged lamps that
streak with the speed, a barred gate with hazard corner posts and a grating
floor with a striped sill, brake sparks raining down the gap at g plus the
deceleration, and the melt glowing at the bottom of the shaft and up through
the floor.

## the clutter

crates, drums (one always on its side) and hydraulic power packs — tank, motor,
accumulator, hoses climbing to the service pipes — stand along the walls on a
per-hall lattice that falls *between* the machine stations, so nothing stands
where a ram drives out or a gear rises; never against a bulkhead, never in the
brake run (too narrow) or on the furnace floor (a hole). two flanged service
pipes run under the ceiling on brackets, and about a third of the flanges leak:
a jet of steam that slows, spreads and rises, gathered by the march like the
leaks and lit by the hall. each wall answers for its own half of the hall, so a
jet fades out before the middle; it used to be cut off there, a straight edge
in the air down the centre of the doorway.

## the piston gallery

the rams used to be a black cylinder, a rod and a disc out of each wall, with
a torus beside them standing for a flywheel that drove nothing: the gallery
read as a row of dumbbells. now each 6 m station has a **crank press** out of
each wall (`mapPistons`, both walls folded into one evaluation):

- **the frame**, cast and painted (material 11): a pedestal bearing on a sole
  plate, a web from it to a bed that runs out under the guides on a leg, guide
  posts, and a cheek plate on the far side of the crosshead.
- **the flywheel**: a heavy rim (radius 0.38) on six tapered spokes and a hub,
  outboard of the bearing, on the same shaft as a **crank disc** inboard of it.
- **the linkage**: a crank pin at radius `CR` = 0.26 on the disc, a
  **connecting rod** `CL` = 0.80 from it to a **crosshead** running between two
  guide bars, and the ram out of the crosshead with a **platen** in hazard
  paint on its end. the crosshead stands at `CR cos θ + sqrt(CL² − CR² sin² θ)`
  from the shaft — `pistonExtension` at this press's own radius and rod — so
  the pin, the rod and the crosshead stay joined at every angle. θ is the
  flywheel's integrated crank angle, 1.7 rad later at every station, so the
  gallery pulses as a wave.
- the platen's face stands 1.40–1.92 m out of the wall, so the walkway keeps
  over a metre either side. the props lattice sits half a station off, and the
  press stays inside |z| < 0.7 of its station, so nothing stands in its way.
- the whole press drives 2 m out of the wall as the station deploys; one box
  answers for it until a ray is within 0.3 m of it.

every other hall is byte-identical on the probe; only the frames that see into
the gallery change.

## the long run

nearly empty and far too big: a crane hall with nothing left to lift
(`mapLongRun`). it used to be a cold blue box lit by two wall lamps 10 m up,
with hazard poles standing in the floor under the hoist beams; it read as a
void, not as a building.

- **the steelwork**: a stanchion stands proud of each wall at every 9 m station
  (an I-section with its flanges along the wall, on a base plate), carrying a
  plate girder runway (centre line `H − 1.66`) with the crane rail on top, its
  head at `H − 1.10`. both walls are folded into one evaluation, and everything
  lies within 0.79 m of the plate, so further out one bound answers for it. it
  stands on the first three stations only and ends on a stanchion: the fourth
  is in the funnel to the coolant tier, where the walls lean in and a stanchion
  leans with them. green paint chipped back to the steel (material 11), the
  rail bare.
- **the cranes**: at each station an overhead crane lowers out of the roof
  onto the rails (3.2 m of travel, on the station's deployment): a box girder
  with a bottom flange between two end carriages, each on two wheels whose
  tread lands on the rail's head (`H − 1.10`), and a hoist hung under the
  girder (trolley, drum, motor) at `side × 0.45 W`, its chain swinging off the
  drum (`uMech.w`) to a hook block in hazard paint with the hook under it,
  both hung square to the chain. Crane yellow (material 11.3, `paintFor`)
  chipped back to the steel, wheels, chain and hook bare. It replaced a flat
  hazard-painted beam across the whole width, whose chain and high-bay moved
  the wrong way as it deployed: they hung 3.2 m lower while it was stowed
  and floated in the air under an empty roof.
- **the roof trusses**: a Pratt truss across the hall halfway between the
  stations, at 9, 18 and 27 m in (`roofTruss`): chords under the slab and
  `LR_TRUSS_D` = 0.88 m below it, a post every 1.5 m, a diagonal in each panel
  falling toward the middle, in the steelwork's green; below its bottom chord
  only a bound is answered. The roof used to be a bare slab; now there is
  something up there for the high-bays' spill to find. Scene evaluations per
  pixel did not grow (t = 32: mean 42.7 to 42.4); the probe moved by under 1
  of 255 in the long run only.
- **the high-bays**: the hall's lamps hang one under each crane
  (`secLampSpacing` 9, `lampAt`, the lens at `H − 2.03`), on the side away
  from its hoist, the drop rod up to the girder's flange, so they come down
  out of the roof with the crane and strike as it lands. a spun reflector
  open underneath with its gear box and drop rod; only the lens is lit. the
  reflector throws the light down (`lampLight` scales it by 0.30 sideways up to
  1 straight down), so the floor gets pools and the walls a scallop under each
  lamp. the long run's mean luminance on the probe went from 25–34 to 42–53,
  level with its neighbours; every other hall is byte-identical.
- **the beams**: each high-bay is a downlight (`highBayBeam`, `glsl/decay.ts`):
  full inside `HB_COS1` = 0.94 of straight down, gone outside `HB_COS0` = 0.74,
  the reflector's spill (`HB_SPILL` = 0.34) beyond, so the floor gets a pool
  under each lamp at up to 1.6 against the walls' scallops. the same profile
  stands in the haze (`coneOf`, `glsl/camera.ts`): the ray's stretch through
  the cylinder of radius `HB_R` = 7 m under the lens, below it and short of the
  hit, integrated at eight midpoints over the inverse square, at `HB_HAZE` =
  0.3 of the lamp's glow (0.7 until the windows; it filled the hall with an even
  blue and there was no dark left for a shaft to stand against). the hall used to read as a dark tank with a white
  dot in its roof; now each lamp stands on a cone of cold light, and the air
  says how far up the roof is. the light build has it too (it is in the glow,
  not the march). the long run's frames on the probe rose by 1 to 15 of 255
  (49 → 54 at 40 s); every other hall is byte-identical.

- **the windows** (`glsl/bays.ts`): the hall was still thirteen seconds of blank
  wall in blue haze. each of its first three bays (centres 9, 18 and 27 m in)
  now has a steel sash window high in both walls, between the stanchions: two
  lights 2.8 m wide either side of a pier, from 7.5 to 2.5 m under the ceiling,
  in a reveal 0.30 m deep cut in the field (`bayWall`). they give onto the bays
  next door. the one on the right has its floodlights on and nobody in it; the
  one on the left is dark, and its black glass carries the lit windows'
  reflection. the sash is drawn at the hit (`baySash`): 0.70 by 0.625 m panes,
  a transom, dirt, a pane out here and there, and the floodlights sliding
  behind the bars with the view.
- **the shafts**: the floodlights' light is parallel, falling `BAY_FALL` = 1.06
  and coming back toward the walker `BAY_SLANT` = 0.34 for each metre out of
  the wall. so a shaft is a sheared box, and a ray's length in one is a closed
  form: six clips a pixel, no march (`bayShafts`). the pools on the floor ask
  the same opening (`bayLight`, `bayMask`), so each lies at the foot of its
  shaft. at that fall the walk down the middle stays just out of the shafts
  and sees them from the dark side; at 0.80 the eye was in them and the hall
  washed out. they strike bay by bay, 14 m before the hall's own lamps would,
  so the first is lit through the doorway from the piston gallery.
- **the slab** (`baySlab`): a concrete floor in 4.5 by 3.75 m pours with sawn
  joints, and a pair of bogie rails let into it down the left. it was grating.
- **what it costs**: the reveals are a compare for a sample more than 0.6 m
  from a wall; scene evaluations per pixel stay within the 5% gate, and the
  light build has all of it.

## the shutters

the leaf of each bulkhead's roller shutter was the frame's hazard scan, stretched
over the whole door: a wall of yellow blotches at the end of every hall. it is
its own material now (6.4, its height up the leaf in `gWear`): galvanised slats
0.18 m deep, dark in the laps, dirty, with the hazard paint on the bottom bar
only.

## the gearworks

the gear pairs that gave the hall its name used to sit 0.32 m deep in the wall
plate with 0.12 m standing proud, flush and the same grey as the sheeting:
nothing in the hall read as a gear. it was an empty corrugated corridor.

now each 12 m station has a **gear train** out of each wall
(`mapGearworks`, both walls folded into one evaluation, mirrored along the hall
every other station):

- **two 18-tooth wheels** side by side (pitch radius 1.62, module 0.18, so their
  centres stand 3.24 apart at 2.3 m up) and a **10-tooth pinion** on the first,
  60 degrees above the line, turning 1.8 times as fast. they really mesh: the
  second wheel is half a tooth behind the first and the pinion a sixth of a
  tooth on, and that holds at every angle because the phases at each contact
  sum to a constant (`spurGear`, a tapered tooth in a folded sector).
- the wheels are **spoked**: a painted ring, six arms tapering out from a hub,
  bare machined teeth on the rim; the pinion has a plain web. each turns on a
  shaft with an end cap out of a pillow block, on a **cast iron bedplate**, a 0.06 m plate
  with a 0.12 m border, on the wall behind the train.
- the plane of the train is 0.4–0.7 m out of the wall. it drives out 1.3 m as
  the station deploys and spins up with it, as before.
- a **guard rail** stands 1.95 m out from each wall — top and mid rails on
  posts every 2.45 m in hazard paint — from 1.5 m inside the bulkhead to 26 m,
  where the funnel to the brake run starts closing the walls in.
- everything but the rail lies within 0.9 m of the wall, so further out the
  rail alone is evaluated, and each wheel answers only its tip cylinder until a
  ray is within 0.25 m of it.

every other hall is byte-identical on the probe; only frames that see into the
gearworks change.

## the drop, looking out

the simulation braces the head down while the cage rides (about −0.2, and
−0.42 more at speed); the shader brings it back up past that — 0.22, 0.12 ×
weightlessness, 0.38 with speed — so the fall is watched level, out through
the gate's bars at the riveted hoistway, its rings and lamps streaming past,
the way the index preview frames it. in oblivion it does not come up: the head
goes down another 0.35, into the red.

## the hoistway

the drops are the preview's scape, built into the map and gated so the halls
pay nothing for it:

- **the frame** (`mapHoistFrame`), one `SHAFT_BAY` = 3.2 m bay repeated:
  I-beam rings standing 0.24 m off the plate (both flanges full depth, the web
  set back to 0.07), X bracing in angle iron corner to corner across every bay
  of the two rail walls, and four counterweight ropes in the gap in front of and
  behind the cage (|dz| = 2.35). 3.2 divides `OB_PERIOD`, so the 64 m oblivion
  wrap lands on the same frame it left. one box answers for the whole middle of
  the shaft (everything lives within 0.7 m of the plate), and the frame is
  clipped to `FRAME_Y0` = 6.25 m and only evaluated above it: below that the
  shaft keeps its old 2.4 m ribs, because that is the stretch the loading bay
  can see into.
- **the rails** are polished on the running face the shoes ride, black with
  grease elsewhere (above the bay ceiling only).
- **landings** have their sill in hazard paint and a red lamp over the frame;
  the **shaft lamps** streak along the fall with the cage's speed and glow in
  the air (closed form, the five nearest, only once the eye is up the shaft).
- **the cage**: the gate is flat bars on 0.17 m centres over a 0.24 m kick
  plate with a mid rail; a solid hazard-painted sill plate runs across each open
  face of the mesh floor; the posts stay in hazard paint.
- **oblivion** keeps its machine and its rule of no plate, no landings and no
  lamps, but the hoistway's bare frame runs on past the pit — rings, bracing,
  and the rails the shoes cannot hold (brackets every 1.6 m) — with the cage's
  hazard paint. the frame keeps the machine's bare steel there (only the rails
  are dressed), and everything far off fades into the red the pit gives off
  rather than into black, or the rings close the fall in like a tunnel and shut
  the glow out. every pattern dressed onto it is local to its bay or walks a
  circle in y, so nothing pops when y wraps; that includes the rust and the
  flicker of the red from below, which were plain functions of y before.
- there is no melt under the shaft on runs 1 to 3 (the pit has a floor); the
  red from below is oblivion's. the casting pit under the span is a different
  pit.

## the finish and the heavy build

the shader hands the film linear light (`look.ts`): the film does the tone
curve on 0.9 of the picture (ACES), the decay and oblivion grades (as gains on
the toned picture: the red rotting up and the green and blue down, and the pit's
red in a fall), the gamma, the vignette and the grain. the vignette is the one
the old shader drew, after the encode, so the film's `vignetteAfterEncode` is
set; the grain's amplitude and the vignette's strength follow the lap's decay,
the cage's acceleration and the depth of the fall. what stays in the shader is
linear: the free-fall desaturation and cooling, and the spark light.

two things the film cannot express are display effects on the finished picture.
the lens split of the decay (the red lifted at the frame's edges) needs the
lens-warped coordinate the scene was drawn at, so it repeats the barrel and the
torn scanlines. the scanlines are a fixed sine of the pixel row, heavier the
further round the lap.

`uHeavy` gates the air. with heavy effects off the march does not gather steam,
leaks or fume, and the sparks are five layers instead of fourteen. the lamps'
glow stays in both. the probe runs with heavy effects on, so the air is as it was: the probe rows
moved by a mean of +0.4 of 255 at the port, from the finish (the film's 16-bit
scene, and the vignette darkening after the encode, as the old shader drew it).

## gates

```bash
bun test src/journeys/foundry/physics.test.mjs
bun tools/journey.mjs probe foundry --from=0 --to=440 --step=8
bun tools/journey.mjs scan  foundry --from=94 --to=114 --step=0.25   # the crossing
bun tools/journey.mjs fps   foundry --at=20,100,390
node tools/journey.mjs glsl foundry --bare
```

## The attendant

2.5 m past the doorway out of the long run, the coolant tier and the gearworks, against the next hall's light; he tears from 9.5 m and is gone at 6.5 (`attendant`, `glsl/camera.ts`). The rules are in `docs/the-attendant.md`.
