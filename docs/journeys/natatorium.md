# the natatorium

## the motive

a municipal pool building carved out of solid rock and left to flood. you walk
its floor along a turning route through tiled halls, service runs, a locker
row, a plant room and a cistern; the route only ever goes downhill, and every
lap the water is higher. the building rots as the laps pile up (tiles let go,
the holes they leave glow red) and the signal fails on lap 5.

the route, the simulation and the section table live in `kinematics.ts` and
`kinematics/route.ts`; the spec for those is the code's own comments and
`docs/routes.md`. this file settles the look.

## the shader

One pass, written as GLSL ES 1.00 and converted to 3.00 by `es300`, built from `glsl/` pieces in this order:
`foundation` (uniforms, SDF helpers, decay, broken tile), `route` (section air,
aisle, joins), `well` (the diving well's tower, boards and lamps; its light is a
second piece, after the water), `fittings` (lane ropes, ladders, planters, columns, the flume,
conduit, lockers, the plant room), `waterSurfaces` (water, caustics, tile,
lamps, motes, fish), `props` (the fittings' materials), `dressing` (everything below), then the camera, march, water
split and the flicker in `shader.ts`. The shader hands the film linear light;
the finishing is `look.ts`.

march budget, unchanged by the detailing: 96 primary steps at 0.95, 20 for
the reflection off the water, 4 AO taps, 4 normal taps. all detail is shading,
evaluated at the hit point only, never in the map.

**the rooms.** three sections are resident and a point is near one of them.
`sectionAir` skips the tile breaks and the grand hall's vault where the point is
more than `ROOM_FAR` (3 m) outside the section's box and hands back the box (and
the doorway, which is kept): the recesses reach 0.3 m behind the face and the
reveals 0.3 m out of it, and the union reads a section's air only where it is
the smallest. The picture does not change (probe, evals and 24 contact tiles
across five laps are byte-identical). Tile-break evaluations per pixel, counted
by moving the evals tick into that branch for one run (t = 0 / 20 / 40 / 60 s):
135 / 121 / 114 / 104 before, 43 / 28 / 30 / 24 after, against 49 / 48 / 43 / 41
scene evaluations: two and a half per evaluation became under one.

**the fittings stand whole.** The resident rooms overlap, and the map is the
union of their air less the union of their fittings (`mapAir`), not each room's
air clipped by its own fittings. Clipped room by room, a neighbour's air erased
whatever of a room stood in it: THE GRAND HALL's columns ended in mid-air at THE
LOCKER ROW's ceiling, the filters and the lockers were cut off where the next
room's air reached. A room's fittings live inside its own box (the box bounds
them, evaluated within `BOUND_SLACK` of it), every resident aisle is bored
through the union, and the join blocks stay a clip of their own room's air (they
are the shell, flush in its walls at rest). Shading asks the runner-up room for
the material when the owner has no fitting at the hit. Scene evaluations per
pixel rose at most 7.5 % (t = 48, mean 44.3 to 47.7): more of the rooms is there.

**`LITE`** (`NATATORIUM_BUILDS[1]`, budgets at the top of `glsl/foundation.ts`),
which a phone or a GPU fit only for tier 0 starts at and anything that will not
link the full build falls to (`?tier=0` asks for it; a frozen `?t=` frame is the
full build): 64 primary steps for 96, three AO taps (0.3 m apart, gain 1.4) for
four, three of the red glow's six taps, a reflection that is the haze lifted as
the ray turns up (no second march, no second `shadeFace`, no second normal), and
the normal's four taps in a loop (one copy of the map for four). The pool reads
flatter at tier 0: the walls and lamps are gone from the water. Scene evaluations
per pixel at tier 0 against tier 2 (t = 0 to 60 step 4): mean 17 to 40 against
20 to 49, p95 at most 65 against 100, max 72 against 129; map call sites 6
against 10.

## the surfaces

every edge below fades to its mean through `lodFade(feature)` (no mip chain,
no derivatives in ES 1.00).

* **tile.** walls 0.22 m, floor and ceiling 0.30 m, on the lattice the broken
  tile geometry uses. each tile is tilted by up to 0.035 off flat
  (`tilt`, 0.07 peak to peak) so tube reflections step from tile to tile.
* **mosaic course** at the water line: quarter-tile mosaic in three blues
  (0.10/0.20/0.42, 0.14/0.32/0.52, 0.22/0.46/0.58), mean 0.16/0.32/0.50.
* **basin floor**: aqua glaze (x 0.78/0.95/0.98) in the tiled halls, grey white
  elsewhere. lane lines in navy (0.05/0.08/0.22) down the middle of each 2.4 m
  lane (the ropes run between them; THE DIVING WELL has neither), 0.10 m half width, a T 1.5 m short of each
  end. sump grates 0.22 m square against both walls every 9 m. silt banked into
  the cove, scaled by grime and decay.
* **walls**: a dark cove course to 0.14 m, a frieze course at
  `min(2.10, H - 0.75)` (teal in tiled halls, blue in gutters and the vault,
  ochre in the rest) with a cream bead over it, three ragged tide lines at
  0.24 / 0.47 / 0.70 m above the present water, rust runs from the soffit
  fading toward the water, shadow under the soffit and into the cove, and
  slatted vent grilles 0.76 x 0.34 m, 0.62 m under the ceiling, one every
  second lamp, in rooms taller than 2.7 m.
* **soffit**: damp blooms with a darker rim, dark enamel housings a hand wider
  than each diffuser, shadow into the ceiling corners. diffusers have ribs,
  two brighter tube bars and dimmer cathode ends.
* **concrete fittings**: a lift joint every 1.2 m, shuttering grain, a dark
  wet foot to 0.9 m.
* **the raw rooms** (THE STAIR DOWN, THE DRAIN, THE CISTERN, THE RISER) are
  below the tile line and untiled: `concreteSurface` in place of
  `tileSurface`. walls and soffit board-formed in 0.15 m boards (each its own
  tone and grain, staggered butts, a leaked fin on every seam), pour lifts every
  1.2 m with bleed under them, form ties on a 0.6 m grid with rust rings and
  white weeps, efflorescence under the lifts above the water, noise cracks that
  glow late like the tile's; the floor a trowelled slab saw-cut every 3 m.
  concrete drinks water (0.78 wet, rough 0.82 dry). no cove, no frieze, no
  proud tiles; only the side walls spall into tileBreak's pockets, and only
  they spill red. THE CISTERN's columns and vault are below.

## the cistern

THE CISTERN (the one RAW section wider than 6 m) is a hall of columns under
groined brick vaults, carried on the board-formed walls.

* **bays**: columns on a 5.2 m grid across (`CIST_PX`; the outermost line
  falls on the side walls at x = ±13 as half columns) and 6 m along
  (`CIST_PZ`; columns at z = 3, 9 .. 27, so both end walls meet the crown of a
  transverse barrel). No column within 1.98 m of the walked line.
* **vault**: per bay, the union of a barrel across (radius `CIST_RX` 2.6) and
  a barrel along, stilted to the same crown (`CIST_RZ` 3.0, scaled along z by
  2.6/3, which only shortens steps); the brick is everything above both.
  springing at H - 2.72 = 4.78, crown 0.12 under the slab. bounded by the
  springing line, so it costs nothing below it.
* **columns**: square plinth (0.62 half, 0.42 tall), a torus at the foot, a
  shaft tapering 0.42 to 0.39, an astragal, a basket capital widening 0.40 to
  0.56 (held by its 1.05 Lipschitz), an impost block 0.64 half; bounded on a
  0.68 square.
* **materials**: `MAT_STONE` limestone, a vein per column, drum joints every
  1.1 m, a calcite crust at the water line, weed below it and a silt-dark foot;
  `MAT_BRICK` 0.25 x 0.075 brick in courses round each barrel (running bond),
  lime mortar, bloom down the groins thickening with decay.
* **floor**: a blanket of silt over the tile, rippled, drifted against the
  plinths, worn through to the tile in patches, thicker every lap.

## the locker row

THE LOCKER ROW (the one `TYPE_LOCKER` room, 4.8 m wide and 3.2 m high) is a
changing room: a bank of two-tier steel lockers down each wall and a slatted
bench in front of each. It stands mostly inside THE GRAND HALL's and THE PLANT
ROOM's air; its banks stand whole in their air, and from the hall the backs
of the banks read as flat panels in a duller coat.

* **banks**: `LOCK_D` 0.50 deep against each side wall, a whole number of
  doors `LOCK_P` 0.40 wide centred on the room, ending 1.8 m short of both end
  walls so the doorways' erode never rounds them off. A kick plinth 0.14 high
  recessed 0.05, the carcass to 1.87 at the face, and a top sloped back to
  2.15 at the wall. Bounded on `LOCK_REACH` 1.20 off the wall.
* **doors**: two tiers split at `LOCK_SPLIT` 1.01. Each door is its own hash
  (`lockerSwing`); `0.06 + 0.40 decay` of them hang open, 0.8 to 1.5 rad,
  hinged on their cell's lower edge, so an open door never leaves its cell
  and the map evaluates only this cell's doors and the nearer neighbour's. An
  open door shows the empty locker behind it, carved out of the bank.
* **benches**: on `LOCK_BENCH` 5 m centres, 2 m long, three slats 0.12 apart
  with the seat at 0.45, on two hollow steel end frames and a stretcher rail.
* **materials**: `MAT_LOCKER` stoved enamel, a column of two doors its own
  colour (grey-green; 12 % repainted blue, 8 % ochre), on every shut door its
  seams, louvres top and bottom, a cream number plate and a lock; rust out of
  the seams and the louvres and up from the foot, scratches to the primer, a
  flood line, and dark unpainted steel inside an open locker. `MAT_WOOD` teak
  slats, greying with the laps and dark where waterlogged.

## the plant room

THE PLANT ROOM (the one `TYPE_PLANT` room, 13 m wide and 5 m high) is the
filter hall under the pools, and the only warm light in the building.

* **bays**: `PLANT_BAY` 8 m along each side wall (centred at z = 4, 12, 20),
  everything on one line `PLANT_OFF` 1.45 out of the wall and nothing further in
  than `PLANT_REACH` 2.45, which is the room's bound on the side-wall distance;
  the filter and the pump each have a box bound of their own inside it.
* **sand filter** 1.9 m before each bay's centre: a vessel of radius 0.9 with
  dished heads, 0.1 to 3.0 above the floor, on a 0.28 pad; a girth flange
  0.55 over its middle, a manway on the crown, and an outlet straight up into
  the header. `MAT_VESSEL`: faded blue-grey steel, each vessel its own repaint,
  a weld seam every 0.75 m, rust weeping from the girth flange, a lime crust at
  the waterline and silt-dark below.
* **pump set** 1.9 m after it: a 0.5 pad, a bedframe, a motor (radius 0.30,
  0.84 long) with its fan cowl, a coupling guard, a volute (radius 0.40), the
  suction in at the eye and down into the sump; the discharge rises from the
  volute past a gate valve at 1.9, its handwheel on a stem facing the aisle.
  The flood is over the sets from the first lap: above it read the filters'
  heads, the risers and the wheels.
* **header**: radius 0.15 along each side 0.5 under the slab, a flange every
  4 m and a hanger rod every 2 m. The three wall pipes are kept behind it all.
* **light**: the strip lights, their panels and their halos are tinted by
  `lampWarm` (1.12, 0.86, 0.58), warm white gone amber; exactly one in every
  other room.

## the diving well

THE DIVING WELL (`isWell`: the one `TYPE_TILE` room over 8 m high, 20 m wide,
the floor falling 2.5 m along its 26) is walked along the bottom, under water.
Everything of its own is in `glsl/well.ts`. No lane ropes, no lanes, no planters.

* **the level frame.** The other rooms' fittings stand in the sheared frame. The
  tower, the boards and the lamps stand in the level one (`qs.y` less the
  floor's fall): a tower does not lean with the floor. Heights below are over the
  floor at the entry; the first lap's water stands at 1.67 there.
* **the tower** astride the walk at z 16 (`WELL_TZ`): two concrete piers at
  ±2.3 (0.48 x 1.4), a tie beam at 1.35 over the walker's head, the high platform
  at 4.75 across both, a low one at 2.90 out to each side, rails on each and a
  ladder up the back of each pier. Lap 3's water is over the low platforms.
* **the springboards**: two, 2.6 apart about x = -5.0, on the side THE STAIR DOWN
  does not come through; a deck on two legs, a roller, a 5.2 m plank
  (`MAT_BOARD`: aluminium under a blue grit coat, worn through) and rails. A
  third plank is on the bottom at (3.9, 8.9).
* **the lamps**: a lens 0.27 in radius in both side walls every 5.2 m at 0.65, a
  metre under the first water, and one on each pier's face. A fifth of the wall's
  are dead on lap 1 and 0.11 more every lap; the piers' never go. They light what
  is under water (`wellLight`, a wide beam square off the wall) and the water
  itself (`wellBeams`, single scattering in closed form, no march). A lens is held
  to 2.0 at whatever range it is seen from (`lensLight`): brighter than the film's
  white and the S turns it pink.
* **the air**: a perforated plate in the floor at (-5.0, 8.4) and (3.7, 11.6) and
  a column of bubbles off each to the surface (`wellBubbles`: three sheets on the
  plane where the ray passes the column's axis).
* **the floor**: a navy border 1.5 m off the walls and the main drain's grating at
  z = 20.5.

## the grand hall

THE GRAND HALL (the one `TYPE_VAULT` room, 32 m wide and 13 m to the crown)
is a municipal bath hall under a tiled barrel vault. All of its shell is in
`vaultShell` (`glsl/route.ts`), applied after the tile breaks and only when
the section's type is the vault, so no other room pays more than a compare.

* **vault**: a segmental barrel across the whole width, springing off the side
  walls `VAULT_RISE` 4.5 under the crown: the outside of one cylinder of
  radius `(W² + rise²) / 2 rise` (30.7 m) centred under the floor, so it is one
  `length()` and exact. Tiled like a soffit.
* **ribs**: a transverse rib `VAULT_RIB` 0.32 deep and 0.6 wide over every
  column pair (`VAULT_BAY` 6 m, z = 3, 9 .. 39), glazed in the vaulted rooms'
  frieze blue with a cream bead down both arrises (`dressSurface`).
* **columns**: 1.7 m off each side wall on the rib lattice; a plinth (0.68
  half, 0.6 tall), a torus at the foot, a 0.48 shaft, a necking and a capital
  whose top is buried in the rib where the rib's soffit crosses the column line.
  Bounded 2.5 off the walls.
* **clerestory**: an arched window in every bay between two ribs on both side
  walls (z = 6 .. 36; none in the bays against the end walls), 2.6 wide, sill
  at 5.0, the half round springing at 6.9; the reveal 0.34 deep.
* **lunettes**: each end wall is the lunette the vault leaves, and holds a
  thermal window: the lunette taken in 1.0 under the vault over a sill 0.45
  above the springing, split in three lights by two mullions at ±0.3 W.
* **galleries**: across both end walls over the doorways, the floor at 4.35,
  2.2 m deep, with a 0.96 m balustrade (balusters every 0.3 m) on its edge.
* **glass** (`vaultGlass`, `glsl/dressing.ts`): frosted panes in iron bars
  (0.87 x 0.48 in the clerestory, 0.8 x 0.6 in the lunettes), lit from light
  wells behind: emission (0.62, 0.74, 0.82) x 3.0, each pane its own tone under
  a grime smudge, the lower ones dirtier, `0.03 + 0.30 decay` of them boarded.
  Reveals are not breaks: no darkening, no red.
* **light**: a cool fill from the windows, `alb * (0.46, 0.56, 0.64)` from
  0.05 at the floor to 0.11 at the crown. The fluorescent row is only the
  middle 0.545 of the width (`lampRun`) and the tube hangs 0.5 under the crown,
  so the whole tube is in the air; panels print only within a metre of the
  crown, never on a gallery's soffit.

## the water

above the surface the water absorbs per channel, Beer-Lambert,
`exp(-(path + 0.18) * (0.62, 0.17, 0.12))` toward (0.020, 0.085, 0.100), so
even ankle deep it reads as water rather than glass. the ripple normal bends
the floor's light (brighter under crests). at the contact line with anything
(one `mapScene` per water pixel) the meniscus catches a thin line of light and
a hand's width of shadow collects. the Schlick reflection and the scum
film are over all of it; under water there are the fog, the shafts, the motes and
the fish.

from below (`surfaceBelow`) the primary ray ends at the surface: `tFar`, the
march's far plane, is where the ray meets it, so no step is spent on a room that
is not straight on. there the ray is refracted by the ripple normal: inside
Snell's window it goes out into the room and shows what is there, outside it the
surface is a mirror and shows the floor and the lamps' beams. one 20-step march
along whichever it was, none past 26 m. it saves more than it costs: THE DIVING
WELL went from 40.6 to 31.3 scene evaluations per pixel at t = 60 with the tower
in it. the light build has the haze in place of that march, as it has above.

the flood is level and the fittings' frame is sheared, so on a ramp the waterline
climbs that frame (`fall` in `sectionProps`, `wp` in `shadeFace`): the ropes, the
weed and the lime crusts follow the water and not the floor.

## the grade

The finishing is the shared film's `look` (`look.ts`): exposure 1.14 into a
Reinhard shoulder (white point 2.7), a soft S (0.38 of a smoothstep),
saturation 1.18, the 0.92 gamma, the grain (0.028), a blurred bloom, and the
vignette (0.45, plus 0.2 while the head is under). The film applies the gamma
after the S and the saturation, where the old shader applied it before them.
The teal lean in the shadows is the display effect `natatoriumTeal`
(0.90/1.02/1.05 at black, neutral by 0.55 luminance), applied to the finished
picture.
probe `blown` must stay at or under the pre-facelift numbers (0.019 peak, in
THE LANE POOL at t=16).

## the preview

`glsl/preview.ts`, exported as `natatoriumPreviewFrag`. one bay of a lane pool
with no march at all: the hall is a box (half width 5.6, ceiling 6.4, pool
1.75 deep) with pilasters every 6 m and beams across the ceiling, solved in
closed form per ray (the two-plane trick in `hallHit`). arched clerestory
windows in every bay, two runs of fluorescent fittings, tiled walls with a
mosaic course, a frieze and tide lines, lane ropes as exact cylinders, lane
lines and grates on the floor, a doorway with an exit sign at the end of the
hall 34 m ahead. the water reflects and refracts one hall solve each, with
Schlick fresnel and per-channel absorption. ACES at the end.

## The attendant

THE DIVING WELL, only in the mirrored underside of the water, standing at (0.7, 12) on a floor with nobody on it (`attendantMirrored`, `shader.ts`). The rules are in `docs/the-attendant.md`.
