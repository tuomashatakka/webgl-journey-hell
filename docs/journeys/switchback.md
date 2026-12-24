# the switchback

## experience contract

a gravity railway on a six-room lap, ridden four times and then not ridden at
all. the lap does not close in space and does not need to — you cannot see far
enough to tell — but it closes in *grade*, because that is a tangent and a
discontinuous tangent is a derailment. `assertRouteSane` checks that cyclically,
along with the pointwise and windowed curvature bounds the bend fit can carry.

| section | len | contract |
| --- | ---: | --- |
| I · the boarding platform | 72 | fluorescent boarding station, wet tile, the brake and the first chain |
| II · the chalk drift | 78 | hand-cut adit, timber sets, dust, the crest |
| III · the scaffold void | 96 | steel lattice suspended in nothing, the big drop |
| IV · the carpet concourse | 84 | mall interior at sunset, clerestory light: a galleria with a gallery over shopfront arcades down both sides, a glazed band round each haunch of the vault, and the carpet |
| V · the chapel of folds | 72 | folded stone with a nave cut through it, god-rays from lancets in the east wall, the second chain |
| VI · the overlook | 90 | open sky over a cloud sea, drifting ash — and the seam |

everything that gets worse per lap ramps across **the overlook**, which is the
one stretch with no near geometry: lamps going out, ash thickening, the fissures
opening and the railway tipping over all happen against open sky where there is
nothing to pop.

## the pitch-over

the railway does not decay only in its lamps and its paint. every lap it tips
further over, until the last one is barely a railway at all.

- the **first lap is the authored table untouched**. it is the reference the rest
  is heard against, and steepening it would make the ride steep rather than make
  it *get* steep.
- `pitchAt(s)` is `lapF / PITCH_LAPS`, so it arrives as a ramp across the
  overlook rather than a step at the seam.
- `steepen(g, t)` is a **gain and a bias in angle space** — one affine function
  meeting three requirements at once:
  - **continuity**: it cannot jump, anywhere, for any grade;
  - **ordering**: a positive gain cannot reorder two grades, so the beat authored
    as the gentlest descent is still the gentlest on the fourth lap, merely
    gentle at fifty degrees;
  - **tangents**: two sections that agreed on a grade still agree after it, so
    the cyclic continuity `assertRouteSane` checks survives for free.

  slope space is the obvious alternative and it fails the second: `tan()` runs
  away so fast that the shallow beats stay shallow while the steep ones go
  vertical, and the lap stops being the same lap.

  the first version ran descents and climbs through *different* formulas and gave
  every descent a floor of fifty-eight degrees, so a grade crossing zero — which
  the authored table does five times a lap — jumped instantly from level to a
  third of the way past vertical. **over a thousand degrees per metre on the
  second lap.** from inside the cart that is not a steep railway, it is a
  stutter, and it lands on every section boundary in the journey. the fix is the
  affine form above; the guard is the sweep in the verification block below.
- **climbs give up**, but as a consequence rather than as a special case: by the
  last lap the bias has taken the whole profile below level and there is nothing
  left to lift the cart with, which is why the lap stops closing.
- **the speeds follow.** three things held the ride down and all three give up
  together: drag falls off per lap until it stops binding, the chain and the
  brake fins lose their grip so the platform no longer pins the cart back to
  walking pace once a lap, and the `V_MAX` cap lifts out of the way so the
  *height of the drop* is what decides the speed rather than a constant. peak
  per lap: about **78, 124, 177 and 220 km/h**, which is roughly eighty-five per
  cent of what falling the lap's own height would give you. then the fall, which
  has no number.

  the chain was the one that mattered most and the least obvious: no amount of
  tipping the descents over made the ride faster while the brake at the platform
  reset it to walking pace every lap, because then no lap ever had more than one
  section's worth of runway in it.

the pitch-over deliberately exceeds the windowed-turn bound the authored table is
validated against. `fitBend`'s `!got2` path is what carries it: a track that
never reaches 56 metres of depth inside its 88 metres of walk pins the far knot
to wherever the walk actually ended, so the near half of the picture still gets
its curve. this is a documented degradation, not an accident.

## the bank

the cart banks live — the resultant of gravity and the turn is held square to the
floor — which is a small lie that reads as a very good one, but only up to about
the speed the track was designed for. `atan2(v²·curv, G)` saturates, so at four
times that speed the bank sits pinned at its ±0.85 limit through every turn and
then crosses the whole range inside the centimetre where the curvature changes
sign. that is a roll stutter on every beat boundary and it is not the track. the
bank therefore reads `min(speed, V_MAX)`; the *ride* still gets faster, the
picture just stops pretending the banking does.

## the station

the boarding platform was a bore with two decks in it: the vault was struck
from the track, so its haunches came down onto the decks with twenty
centimetres to spare and the platforms ran off under the curve. it is a
station hall now, and the route table keeps its numbers apart from the
ceiling (`ceilH` 4.6 to 5.6).

- **the hall** (`stationVault`): a segmental vault over the whole width, wall
  to wall, `STATION_RISE` 2.4 m under the crown, struck from the table's bore
  and ceiling (radius 8.7 m), so it springs at 3.2 m and both decks have
  2.3 m of straight wall over them. `roomProfile` takes the room's type and
  hands the platform to it, so the collars and the headland's portal follow
  the hall.
- **its far end**: the hall is the bigger room where it meets the drift, so
  its air stops at its own end plane (`roomSlab`) and the drift's air reaching
  back into it is the overlap. that end is a tiled wall with the drift's mouth
  in it, framed by the drift's collar; the drift's own props are cut at its
  front, so its crown lagging no longer hangs in the hall.
- **the tile** (`stationShell`): glazed brick bond, 0.24 by 0.12 m, unrolled
  round the vault's arc so the courses carry on over the springing; a
  bottle-green dado from the deck to shoulder height under a black line, an
  oxblood frieze between cream fillets at the springing, soot toward the
  crown, and seepage running down from the vault in streaks that are darker,
  browner and wet (roughness 0.12).
- **the decks**: small grey tile with water standing in the low spots
  (roughness 0.04, where the battens are seen), a stone coping with the yellow
  line on it, the face down to the well in a dark course.
- **the battens** (`STATION_LAMP_X` 3.4): a line over each deck, a 2.9 m
  fitting a lamp pitch apart on two rods, an opal diffuser under a white
  housing. `lampPos` hands the platform the nearest point on the nearer tube,
  so the light, its specular and its halo are long; the shadow ray stops
  0.2 m short of the fitting it starts in. the diffuser buzzes on the same
  roll the lighting does.
- **the walls** (`STATION_BAY` 8 m): a poster frame every bay with what is
  left of the bill in it (torn back where it is damp), an enamel nameboard
  between two in lettering nobody can read, and a bench under every other
  nameboard.
- **the brake and the chain**: brake shoes either side of the middle along the
  first beat, worn bright on top; a chain in its trough from `STATION_CHAIN`
  48 m to the end of the room and on over the drift's first beat
  (`DRIFT_CHAIN` 26 m), which is where the table's lift runs. its links are
  drawn in the cart's frame, because while it hauls the cart it moves with it.
  added after the clearance, under the cart's floor.
- **what it costs**: about the same as before, around 55 scene evaluations a
  pixel; the walls and the battens are behind bounds, so a ray down the track
  pays for the deck and two compares. the void, the concourse and the chapel
  are byte-identical on the probe.

## the drift

the chalk drift was a smooth bore of the table's 3.4 m half-width with a box
for a leg standing in each wall, a cap 4 m long hung under the arch on
nothing, and a sun that lit the walls through the rock. it is an adit cut by
hand now, timbered, with daylight coming down its raises and nowhere else.

- **the section** (`driftBore`): walls battered in from `DRIFT_HALF` 2.3 m at
  the floor by `DRIFT_BATTER` 0.12 per metre to the springing at
  `DRIFT_SPRING` 1.5 m, and a segmental crown through the springing points
  and the table's ceiling (3.3 m). `roomProfile` hands the drift to it, so
  the collars and the station's end wall frame the new mouth.
- **the hewing** (`driftHewn`): two octaves of relief laid along the profile
  (`y + |x|`, so it runs up the wall and over the crown without a seam), at
  most `DRIFT_HEW` 0.1 m either way, divided by 1.5 for its slope. it comes in
  over the first half metre of wall (the floor is trodden flat) and goes at
  both ends, where the collars are struck from the smooth profile. more than
  0.45 m off the wall the plain profile, moved by the most the relief could,
  is the bound, so a ray down the middle pays nothing for it.
- **the sets** (`DRIFT_SET` 1.6 m, divides the lamp pitch and `PHASE_WRAP`):
  two round posts leaning in with the walls (`DRIFT_LEG_X` 2.02 m at the
  floor, `DRIFT_LEG_B` 0.166 per metre), a squared cap across their heads at
  `DRIFT_CAP_Y` 2.55 m, and boards laid along the drift over the caps. all of
  it is outside the clearance by construction. a set stands under every
  lamp, and the bulb hangs from its cap (`lampY` 2.36) on a holder in a cage
  of three hoops, so its glass clears the cart.
- **the raises** (`driftVent`, `DRIFT_VENT` 32 m, between two sets): a square
  shaft 1.2 m across, 0.5 m off the line, from the crown up `DRIFT_VENT_H`
  6 m to a square of sky, with the boards left open under it.
  `driftVentLight` carries a point up the light (`DRIFT_VENT_L`, a little off
  the plumb) to the raise's foot and its top and tests both squares, softened
  by how far it carried; one field is the pool under the raise
  (`directLight`, no ray marched) and the column of daylight in the dust
  (`shafts`, spread by most of a sample's spacing). the drift's sun no longer
  lights anything else.
- **the chalk** (`driftShell`): bone to warm grey in broad patches, the
  pick's strokes in rows raking down with a lit lip beside each, soft grey
  marl partings, three seams of flint nodules (grey-black with a white
  cortex, half the 0.55 m cells, each its own size), damp coming down from
  the crown, green round every bulb, splash up the foot of the walls, and a
  floor trodden to a paste with water standing in it.
- **the timber** (`driftProp`): one tone per piece, grain along the member and
  round the posts, dark and wet at the foot of the posts, chalk dust on
  everything that faces up.
- the drift's lamp shadow rays leave 4 cm off the face: its hewn walls and
  round posts are grazed by every ray toward a bulb, and a grazing ray
  started on the surface shadowed itself in a speckle.
- every probe frame without the drift in it is byte-identical; the
  platform's and the void's frames that see its mouth change only there.

## the void

the scaffold void was a lattice of square bars on a 6 m cube (which did not
divide `PHASE_WRAP`), lit flat, with the work-lamps' light and halos hanging
from nothing. it is a tube-and-coupler space frame now, hung in the dark with
the trestle running through it (`glsl/void.ts`: `voidFrameGlsl` is the
geometry, `voidGlsl` the shading).

- **the frame** (`voidCell`): standards, ledgers and transoms on one grid of
  nodes, `VOID_X` 6 m across the line (standards at x = ±3), `VOID_Y` 6 m lifts
  (one at 5.6 m over the cart, one at -0.4 under the rails), `VOID_Z` 8 m bays
  along it (divides `PHASE_WRAP` and the lamp pitch; nodes at phase 8k). round
  tube, `VOID_TUBE` 0.075 m plus the grime, and a sleeve 1.6 times the tube on
  each side of every node for the coupler. every member is exact in its bay.
- **the crosses**: a St Andrew's cross (`VOID_BRACE` 0.055 m) in every panel of
  every other plane of standards away from the line (|x| = 9, 21, ...), folded
  twice by `lattAbs`, which is exact because a cross is its own mirror image. a
  plane without one hands back the distance to the next that has one.
- **the work-lamps**: the room's lamps (pitch 16, `lampY` 3.4) are a flood in a
  grey housing on a drop rod off the transom at 5.6 m, its glass on the
  underside. their shadow rays stop 0.2 m short, as the platform's and the
  drift's do, or they would end in the housing.
- **the sodium lamps** (`voidBeacon`): a node in six away from the line
  carries a globe (`VOID_BULB` 0.15 m) on a holder `VOID_DROP` 0.34 m under it.
  one answer is read by the frame, the glass (emission) and the light: each
  lights its own joint and the first metres of the tubes off it, to
  `VOID_REACH` 2.9 m, which is inside its own bay, so no bay asks its
  neighbour and no shadow ray is marched. fewer are alight on every lap
  (`uAtm.y`); the globes stay.
- **the steel** (`scaffoldProp`): galvanised tube gone dull, a tone and a
  roughness to each length, rust at the couplers and weeping down the
  standards under them, more by the lap, darker the further down it hangs;
  the trestle is painted oxide red, flaking.
- **what it costs**: 84 and 72 scene evaluations a pixel at t = 36 and 38
  against 77 and 67 before, inside the evals baseline's 5 %; every probe frame
  without the void in it is byte-identical.

## the chapel

the fold on its own is a solid with no way through it and no order in it. the
room is what is cut into it, and every cut is read by more than one caller, so a
shaft of light cannot fail to have a window at the end of it.

- **the nave** (`naveAir`): walls to a springing line at 4.6 m, then a pointed
  vault struck from two centres, apex 9.7 m, 3.3 m to each side of the track.
  `NAVE_W`, `NAVE_SPRING`, `NAVE_C`.
- **a bay is 8 m** (`NAVE_BAY`, divides `PHASE_WRAP`). a rib stands on each bay
  line, the nave's own profile thickened; a lancet stands in the middle of each
  bay; the fold is mirrored on the same period.
- **the lancets** (`lancet`): windows in the east wall, 2.3 m wide, sill at 3.2 m,
  pointed head at 8.2 m. the function carries a point back along `NAVE_SUN` to
  the wall and tests the window there, so one field is the leaded glass on the
  wall (emission), the embrasure cut through the fold, the pool of light on the
  floor (`directLight`) and the god-ray in the air (`naveShafts`).
- `NAVE_SUN` is a constant in the track's frame, not `uSun`: the windows are
  built into the wall and the wall turns with the track.
- **the god-rays** have their own loop: 26 samples on a step that grows from
  0.9 m, jittered with interleaved gradient noise, edges softened by the step
  length. nothing in it touches the map. it returns before sampling when no
  resident slot is the chapel, so every other room's frame is unchanged.
- **the fronts**: a wall across the whole profile at both ends of the room, with
  the nave's arch for a doorway. the fold stops at them.
- **votive lamps** hang on chains from the crown, at the pitch and height the
  route table already gives the room's lamps.
- deep in the nave's air (`naveAir < -1.1`) the map returns the cut as its bound
  and skips the fold. that is most of every ray that looks down the track, and
  it is why the room costs no more than the bare fold did.

## the concourse

the room the route table carves is a mall's section already: a barrel vault over
the middle (radius 7.875 m sprung from 2.625 m, which is what `roomProfile`
makes of the table's 11 m bore and 10.5 m ceiling; `MALL_R`, `MALL_ARCH_Y`) and
a low aisle down either side. what it lacked was a building, and the building is
authored into that section rather than changing it. as in the chapel, the
glazing is one set of numbers read by everything that needs it.

- **a bay is 5 m** (`MALL_BAY`, divides `PHASE_WRAP`; the mullions stand on a
  quarter of it). a rib crosses the vault on every bay line, 0.30 m deep, with a
  column under it and a shopfront between two of them.
- **the gallery**: a slab off both springing lines, edge 6.3 m off the track
  (`MALL_GAL_X`), floor at 3.375 m (`MALL_GAL_Y`), a 1.08 m glass balustrade on
  the edge with its rail drawn by the shading, columns of 0.25 m radius under
  it. the aisles under it are the arcades.
- **the clerestory**: a band of glazing round each haunch between 24 and 60
  degrees (`MALL_WIN_Y0` 3.203 and `MALL_WIN_Y1` 6.820 above the vault's
  centre), three lights high (transoms at 36 and 48 degrees), a mullion every
  1.25 m. the east panes show the sky the sun is leaving, horizon at the sill and
  zenith at the head; the west panes are the sun in dust, hotter the nearer the
  line of sight runs to it.
- `MALL_SUN` (0.773, 0.503, 0.387) is a constant in the track's frame, not
  `uSun`, for the chapel's reason: ahead, off to the right, thirty degrees up,
  so the light comes down across the hall toward the cart.
- **`mallSun`** carries a point back along `MALL_SUN` to the vault (a circle in
  section, so one square root) and tests the glazing there. one field is the
  pool on the far carpet and up the far arcade (`directLight`, 1.25 x the sun
  term, shadow ray only inside the beam and stopped 2 m short of the glass) and
  the beam in the air. under the far gallery only what clears the slab's edge
  gets in.
- **the beam** is accumulated in `naveShafts`, the chapel's loop: the two rooms
  are neighbours, the chapel is always in the window from the concourse, and a
  loop each paid for every sample's crossing into track space twice. the
  concourse's samples read the band and the ribs' shadows only (its transoms
  and mullions are below a step) and are brightest looking up the light.
- **the arcades**: a shopfront to a bay on the back wall, by a roll per bay: 40 %
  a roller shutter with a notice on it, 28 % dark glass with one taped inside,
  32 % lit (`mallShopLit`: fewer by the lap, one in four of those flickering) in
  tungsten, mint or pink. a sign box on every fascia in lettering nobody can
  read (`mallGlyphs`). lay-in ceiling tiles with a downlight every 2.5 m, 8.7 m
  off the track; terrazzo underfoot with a brass strip where the carpet stops.
- **the upper shops** are drawn on the vault between the gallery and the sill
  of the glazing, under a teal stripe at 5.42 m and a crimson one at 5.60 m.
- **the crown** is plaster panels with the room's lamps let into it as
  luminous panels, at the pitch and height the route table gives.
- **the carpet** (`mallCarpet`): a 1.25 m repeat on a plum ground, a crimson
  lozenge with a teal eye on the even squares, a mustard squiggle on the odd
  ones, a teal pip on every corner; a dark border with a mustard pinstripe
  beside the ballast and along the foot of the columns. the print goes to its
  mean between 12 and 44 m; the borders run with the view and carry on.
- **the hall floor**: 4.2 m off the track on both sides, a palm in a tub on the
  tens (two rings of blades, seven arching and six hanging) and a bench on the
  fives. a pair of stopped escalators every 40 m, 5.7 m off the track at thirty
  degrees, each between two palms, left out where an end of the room would cut
  one in half.
- **the front**: a glazed lunette across the vault at the room's own front,
  standing on the gallery, with a fan of bars every 15 degrees over a transom
  that carries the name of the place. from the void it glows with the hall; the
  way in is everything under it. the far end is the chapel's gable, which stands
  half in this room and is the chapel's stone on both faces.
- **the light**: the sun through the clerestory, the crown lamps, and an
  ambient that is the two clerestories (lilac from the east, the sun's colour
  from the west, by which way a surface faces) over the room's haze, falling by
  80 % under the galleries, where the downlights and the lit shop windows take
  over (each windowed to nothing at the edge of its own cell). the crown lamps
  march no shadow ray: the one thing they are ever behind is a gallery, and that
  shade is closed-form (`mallLampShade`).
- **what it costs**: the props are three groups behind bounds (the walls, the
  hall floor, the escalators), so a ray down the middle of the hall pays for one
  square root; the shading takes one four-octave field and one grain per hit and
  hands them down. counted with a `gEvals += 1.0` in `mapTrack`, a pixel in the
  room takes about 54 scene evaluations against 63 for the bare vault it
  replaced: the march is longer (41 steps against 35) and the two shadow rays it
  no longer marches more than pay for it. every frame with no concourse in it is
  byte-identical. the shader itself is larger, which a GPU that branches does
  not pay for outside the room and a rasteriser that runs both sides of every
  branch pays for everywhere (`gotchas.md`); it has not been timed on a phone.

## the overlook

open sky with nothing near in it, so the sky is the room, and the hill the
line runs into at the end of it is the only solid thing in view.

- **the weather** (`overlookWeather`, read only by rays that end in the
  overlook, so every other room keeps the plain sunset and a doorway sees the
  same cloud sea it always did). directions are measured round the sun's
  azimuth, so the far cloud is fixed in the world while the railway turns, and
  drift with the wind is `uCart.x`, the distance ridden, so it seeks exactly.
  - a **high deck** of altocumulus in rolls on a plane at 1 / h, faded to haze
    under 0.10 of elevation (its cells would be finer than a pixel) and thinned
    toward the zenith. away from the sun a cell takes the light on its
    underside and goes rose; toward it the cell is backlit, dark, with only its
    thin edges letting the sun through.
  - a **cumulus wall** on the horizon all the way round, its tops a fractal of
    the azimuth read off the unit circle (no seam behind the cart), to 0.11 of
    elevation over the sea's horizon at -0.012; backlit toward the sun with a
    hot rim, lit on its face away from it, set back by haze.
  - the **cloud sea** ninety metres down as before, but in relief: the field is
    read a second time a step toward the sun and the difference is which way
    each top faces. the far sea goes to the horizon haze, not to texture finer
    than its pixels.
- **the headland** (`headland`, `HEAD_TOP` 11 m, `HEAD_RISE` 0.45, `HEAD_FALL`
  0.55, `HEAD_WALL` 9 m). a walled room is carved out of an unbounded solid,
  which from the overlook was a tiled half-space filling the sky sixty metres
  off, its courses let through the fog as terraces and rings. while the
  overlook is in the window with a walled room after it, the rock past it is
  cut down to a ridge on the line: a rounded crest 11 m over the portal,
  climbing 0.45 m per metre into the hill and falling 0.55 per metre to both
  sides into the cloud, with three octaves of relief between -3 and +4.9 m. it
  is cut square across the track by an 18 x 9 m headwall of dressed stone
  (0.55 m courses on a broken bond, a coping, rain streaks) round the collar;
  outside that the face leans back. the hill is granite split along its
  bedding with lichen and dry grass on the flats, lit by the overlook's sun
  (with its shadow) and sky, never by the tunnel's lamps (`onHeadland`,
  `headlandAlbedo`, `headlandLight`). it only ever takes solid away, outside the
  bore and the collar, so it cannot reach the cart; every map call before the
  overlook, in front of the headland or deep inside it skips the noise on a
  bound.
- **what it costs**: fewer scene evaluations, not more — about 46 a pixel on
  the first lap's overlook against 58 before, because the march used to crawl
  along false surfaces (below) that are gone. every other room is within a
  couple of evaluations of what it was.
- **a bound under the hit epsilon is a hit.** `roomProps` handed back its
  z-slab, and `portalCollar` its end-plane distance, as a bound until they were
  within 0.05 m; the march's cone epsilon reaches 0.15 m at `T_MAX`, more after
  the bend's Lipschitz divisor, so every far ray stopped on the next room's end
  plane, a wall across the whole sky. a solid half-space sat just behind it and
  hid that until the headland took it away. both early-outs now wait until a
  metre out.
- on the fourth lap the fall follows the overlook and there is no headland:
  the shaft's mouth stands in the weather as the seam, a stone tower lying on
  its side (the fall, below).

## the fissures

`uFall.w` is one number, read twice — once by the surface, where the field's zero
set is a split in the wall, and once by the volumetrics, where it is the beam
coming through the split. sharing the field is not an optimisation: it is the only
way a beam reliably has a crack at the end of it, and two fields tuned to look
alike drift apart the moment either is touched.

- it opens **every lap** (`lapF * 0.24`) and saturates in the shaft.
- the fissures are **emission**, not a dark line in the albedo. a crack you can
  see through is the point; a painted-on one reads as dirt, and this railway has
  dirt already.
- the `patch` term is what keeps it a set of cracks rather than a texture. opened
  too far, the seams reach everywhere at once and the wall stops reading as
  broken and starts reading as red.
- the field is read at (`z * 0.42 + x * 0.31`, `(y - |x|) * 1.15`): up a wall and
  on over the vault with no seam at the crown, and not mirrored about it. it was
  read by side, and the two halves of the station's vault met in a straight line.
- a beam is full against its wall and gone by the middle of the room, which is
  where the wall it is read off changes.
- **a crack needs a wall.** the void and the overlook have none, and beams in
  them hang light in mid-air across an open sky, so both are gated out by bore.
- emission fades with range. a crack network is finer than a pixel by forty
  metres out; left at full strength the far wall stipples, the beams light the
  stipple, and it reads as noise rather than as distance. the fog takes over.

## the fall

four laps in, the rails stop. not at a buffer stop and not at a portal — they are
simply not there, and the sleeper at the mouth is the last sleeper. that
abruptness is the event.

- `FALL_START = LAP_LEN * 4`. everything past it is **outside the lap**:
  `FALL_SECTION` is not in `SECTIONS`, so `assertRouteSane` still validates a
  six-room cyclic railway and the shaft cannot break it.
- the seam is continuous in the tangent by construction — `FALL_ENTRY_GRADE` is
  `steepen(-20°, 1)`, the exact value the fourth lap's last grade tips to — and
  asserted anyway, because two different formulas meeting is a different risk
  from one formula meeting itself.
- **no ceiling on the speed.** no drag term and no clamp: `v += g·sin(-grade)·h`
  and nothing else. it is past 1000 km/h inside a minute and still gaining.
  everything downstream stays a pure function of `s`, so a seek still reproduces
  it exactly.
- `mapTrack` gates the rails and sleepers on `railEndZ()`, read off the resident
  slots (`fallMouth`, the mouth's depth and the bore).
- **the shaft** (`glsl/fall.ts`: `fallFrameGlsl` is the geometry, `fallGlsl` the
  surface and the light) is a round bore, 17 m in radius, lined in cast segments,
  `FALL_SEG` 20 to the turn and `FALL_CAST` 4 m tall, each with a pan 0.2 m deep
  between its flanges. a segment that is gone leaves a hole 1.5 m deep with split
  rock in it: 5 % of them anywhere, up to 45 % beside a split.
- **the two splits** run the whole length of it, `FALL_DEEP` 3.4 m into the rock,
  from a hand's width to nearly 3 m across, wandering on sines that are whole
  turns in `PHASE_WRAP`. they are the room's light: seen in the bottom of the
  split (emission), on every surface (`fallLight`, a line source each, falling
  off as one over the distance, no shadow ray), and in the air (`fallBlades`, a
  blade from each toward the axis). the bearing is measured from the first split,
  so the seam of the angle is where there is no wall to show it.
- **the rings** (`FALL_RING` 16 m) are the steel that held it open, each buckled
  its own way with a length torn out. **the pieces** (`fallPieces`, one to
  `FALL_DROP` 22 m) are segments of the wall falling with the cart: they come off
  it as `uFall.x` rises, then hang alongside and turn while the shaft goes by.
- **the smear** (`fallSmear(pitch)`): what repeats along the fall is taken away
  between 12 and 27 of its pitches a second, before it would stand still or run
  backwards at 60 frames a second. the castings' joints go first (they run
  together into staves), then the holes, then the rings go back into the wall.
  the staves, the splits and the pieces are what is left at any speed.
- **the twist** is the simulation's 0.0055 rad/m for the depth ridden and for the
  depth ahead, and the lateral snake is four times that angle, so the wall stands
  still in the world and the cart goes past it. the snake's slope is under 0.05.
- the palette is **liminal's abyss**: black, with a red core where both splits run
  together, straight ahead on the shaft's axis (`fallAbyss`). it is also the colour
  the fog goes to, so the march limit draws no edge.
- **from outside**: there is no hill for it to be sunk in, so past the overlook it
  is a tower lying in the weather, `FALL_SKIN` 4.4 m of the headland's stone round
  the bore (`fallOutside`, `onHeadland`), and a ray that goes past it sees the
  overlook's sky (`openReach`).
- **what it costs**: 39, 37 and 36 scene evaluations a pixel at t = 146, 162 and
  178, against 37, 36 and 35 for the two flat walls it replaced, and 99 at worst
  against 120.
- the wheels-on-rail bed goes with the track. leaving it running is the audible
  version of drawing sleepers in mid-air, and it is the one thing that would give
  the section away.
- eight seconds in, the signal starts to go and never comes back. shared rather
  than authored here — the shaft reports its seconds as `JourneyMarks.signalAge`
  and `src/packages/journey/signalLoss.ts` does the rest.

## what the march costs, and the light build

**the rooms.** three rooms are resident and a point is in one of them (two in
an overlap), so `roomAir` returns the room's slab as a bound where the point is
more than a metre outside it, as `roomProps` already did, and the profile, the
drift's hewing and the fall's warp are paid for only by the room (or two) the
point is near. the union reads a room's air only where it is the smallest, and
there either another room is, or the point is in solid and has hit; so the
picture does not change (probe, the evals and 24 contact tiles from the
platform to the fall are byte-identical). room profiles per pixel, counted by
moving the evals tick into `roomAir` for one run (mean over a frame, t = 0 /
20 / 40 / 60 s): 165 / 163 / 160 / 165 before, 75 / 54 / 63 / 60 after, against
55 / 54 / 53 / 55 scene evaluations: three profiles per evaluation became one.

**`LITE`** (`SWITCHBACK_BUILDS[1]`, the budgets are at the top of
`glsl/foundation.ts`), which a phone or a GPU fit only for tier 0 starts at and
anything that will not link the full build falls to, as liminal's does (`?tier=0`
asks for it; a frozen `?t=` frame is the full build): 72 march steps for 110,
three occlusion taps (0.2 m apart, gain 2.9) for five, no sun, nave or headland
shadow (the three that `uHeavy` gated, now not compiled), the battens' shadow in
six steps of up to 2.6 m for fourteen, the lamp glow, the vent shafts and the
nave shafts in half the samples at twice the spacing (the same reach), and the
normal's four taps in a loop, which is one copy of the map for four. The
occlusion is taken once for both surfaces in every build (after the albedo,
because its taps rewrite `gMat`). Scene evaluations per pixel at tier 0 against
tier 2 (t = 0 to 60 step 4): mean 44 to 64 against 48 to 77, p95 at most 86
against 77 to 134, max 86 against 134 to 162; map call sites 8 against 11, and
with every loop unrolled about 15 copies against 67. The source is the same
size (the rooms dominate it); the compiler's work is the copies.

## deterministic verification

```bash
bun test src/journeys/switchback/kinematics.test.mjs
bun tools/journey.mjs probe switchback --from=0 --to=280 --step=20
bun tools/journey.mjs scan switchback --from=200 --to=210 --step=0.25
bun tools/journey.mjs hud switchback --from=0 --to=240 --step=60
node tools/journey.mjs contact switchback --bare --at=0,2,5,9,12,15,17 --cols=4         # the station
node tools/journey.mjs contact switchback --bare --at=16,20,23,26,30,33 --cols=3        # the drift
node tools/journey.mjs contact switchback --bare --from=40 --to=49.5 --step=0.5 --cols=5   # the concourse
node tools/journey.mjs contact switchback --bare --at=98,126.4,141.3 --cols=3            # ...on laps 2 to 4
```

acceptance gates:

- `assertRouteSane` is empty, and the first lap's grades are all inside the
  thirty degrees the fit is honest over;
- **the grade is smooth on every lap.** sweep `gradeAt` at 2 cm and take the
  worst `|Δgrade|`: it must stay within an order of magnitude of the first lap's
  own rate — about 1.5 deg/m — on every lap. this is the one number that catches
  the failure above, and no image test does;
- every descent is steeper on each successive lap, and their *ordering* is
  unchanged;
- no discontinuity spike at the seam into the shaft — the tangent is continuous
  and the scan's worst deltas are the cart accelerating, not a pop;
- the speed is strictly increasing in the shaft with no asymptote: the last
  thirty seconds must add as much as the first thirty did;
- no black or blown frames anywhere in the route probe, the fall included.

## Finishing

The shader is GLSL ES 3.00 (`es300` over the assembled source) and ends at linear light: the vignette (0.40 + rush * 0.24 + fall * 0.26, from `uCart` and `uFall`), the bloom, the Reinhard curve (white 2.7), the 0.94 power and the 0.026 grain are the shared film's, set by `switchbackLook` in `look.ts`. The one journey-specific piece, the rooted-and-multiplied lift, is a display effect (`switchbackLift`). The power-cut flicker stays in the shader.

## The attendant

THE BOARDING PLATFORM, 2.7 m off the rails and between 1.6 and 2.6 lamps ahead; he changes platform as each lamp is passed (`attendant`, `glsl/main.ts`). The rules are in `docs/the-attendant.md`.
