# the veilbreak

The last level. A city under a storm that is not weather: the cloud over it is
a skin, the veil, and it has been cut. Pale light comes down through the cuts
in shafts, and so does everything else. You walk the ring that is left of the
city three times. Each time round there is less of it: the towers lean, sink
and are bitten through, the red strips go out run by run, every floor stands
deeper in seepage, and a black tide comes up from under all of it. What has
come through grows in the same place every lap: stalks through the skylights,
a coil round the ring road, something the length of a street along three
roofs, loops in the sea, a hall full of clutches, a congregation in masks. At
the end of the road, ahead of the walk and nearer every lap, something stands
on six legs with a crescent of bone for a head. At the end of the third lap
the walk stops in front of it, it stoops, its nine eyes open, and the tide
comes over the lens.

## Experience contract

First person, on foot, a glide: no cuts and no fades. The route is the +z axis
with its floor at y = 0, and the world is periodic in the lap, so a lap seam
shows nothing. Only the escalation tells one lap from the next, and every part
of it is a rising function of the distance walked. Pointer, touch and keyboard
look change the gaze only.

| quantity | value | where |
| --- | --- | --- |
| lap | 1032 m, 43 cells of 24 m (`CELL`) | `VEILBREAK_LAP`, `timeline.ts` |
| laps | 3, then the walk stops | `VEILBREAK_LAPS`, a `laps` ending with `stops: true` |
| hold | 12 s of ending before the signal's clock starts | `VEILBREAK_HOLD` |
| eye | 1.72 m, swaying up to 1.35 m across the route | `EYE`, `uEye` |
| gate | the heading changes 26 m before a chapter's band | `GATE`, both sides |
| march | 150 m; past it the air has closed over everything | `T_MAX` |
| veil | 110 m up | `VEIL_Y` |
| light | from (-0.3522, 0.7547, 0.5535): above, ahead, a little left | `SUN` |

A chapter's speed is its own, eased (`approach`, 0.9 s), breathing by a few
percent, and a fifth slower once the tide is over the floor; in the last metres
the walk creeps to its mark. So the position is an integral, and the times
below are what the simulation gives at 1x.

| chapter | length | speed | lap 1 | lap 2 | lap 3 | what stands there | what has come through |
| --- | ---: | ---: | ---: | ---: | ---: | --- | --- |
| I · the red concourse | 168 m | 6.4 | 0:00 | 2:33 | 5:05 | a hall 50 m wide under a roof with a barred skylight to a cell, galleries, a red stair | stalks hanging through the skylights, a watcher by a column, one at the head of the stair |
| II · the ring road | 192 m | 7.6 | 0:27 | 2:59 | 5:32 | a deck between towers, red strips on its parapets | the coil round the road; the thing along three roofs, with an eye on a stalk that comes down to whoever is on the road |
| III · blackwater quay | 168 m | 7.0 | 0:53 | 3:25 | 5:57 | the quay's lip, bollards, sheds, gantries; the sea to the left | stalks out of the sea, an arch of it over the way, loops rolling far out |
| IV · the brood hall | 144 m | 5.6 | 1:16 | 3:49 | 6:21 | a bore of 7 m radius, ribbed, torn through at the crown; toothed bulkheads at both ends | a clutch in every bay it has taken, slugs coming the other way |
| V · the long span | 192 m | 8.0 | 1:42 | 4:14 | 6:46 | the deck again, over nothing, between two pylons | stalks up both sides, a coil on each pylon |
| VI · the mourning | 168 m | 6.2 | 2:06 | 4:38 | 7:12 | a plaza, an avenue of stelae, a pale spire ringed twice | the congregation: four files a side, all facing what stands over the city until the walk comes by |

The walk stops at 7:47 (467 s). The signal's clock starts at 7:59, the picture
begins to go at 8:07 and has gone by 8:22 (`CONFIG.signal.graceSeconds`,
`rampSeconds`); the tide is over the lens at about 8:16.

Ten glances turn the head as things come up (`GLANCES`, `kinematics.ts`): each
is a Gaussian in distance, so the look goes out to a thing and comes back as it
passes, and one near the seam closes across it. The mourner's footfalls shake
the camera, and at the end the eyes go up to the head and come down with it.

## The three laps

Everything below is a function of laps walked (`u` = laps / 3), in
`timeline.ts`, evaluated by the simulation and uploaded. The shader mirrors
none of it.

| what | curve | lap 1 starts | lap 2 starts | lap 3 starts | the stop |
| --- | --- | ---: | ---: | ---: | ---: |
| rot (`uRot.x`) | `u` | 0 | 0.33 | 0.67 | 1 |
| the tide (`uRot.y`), m against the floor | `-14 (1 - u)^2.2 + 0.4 u^8` | -14.0 | -5.7 | -1.2 | +0.4 |
| seepage (`uRot.z`) | `1 - exp(-1.2 laps)` | 0 | 0.70 | 0.91 | 0.97 |
| collapse (`uRot.w`) | `u^2` | 0 | 0.11 | 0.44 | 1 |
| the mourner's lead (`uBeast`), m | `420 - 330 u^2 (3 - 2u)` | 420 | 334 | 176 | 90 |
| its footfalls | every 11 s, to every 6.2 s | | | | still |
| lightning | 0.034 strikes a second, to 0.17 | | | | |

What the rot does: tears open (one veil cell in five at the start, more than
half by the end, and wider); everything through the veil grows from nothing
where it stands, each on an eased threshold, never suddenly there; black comes
up the foot of every wall in patches with a lit violet edge; strip runs die
(`stripOn`: a run about to go stutters first); windows go out; the air takes
on violet and thickens by 45 %; the light through the tears goes from cold
white to a sick magenta-white (`SUN_CLEAN`, `SUN_ROT`); the film hardens,
drains and closes its corners (`look.ts`).

The tide crosses the floor late in the brood hall of the third lap. From there
the walk wades.

### The ending

`ended` is the seconds since the walk stopped; all of this is the simulation's
(`kinematics.ts`), so `?t=` lands on it exactly.

| seconds | what |
| ---: | --- |
| 0 | the walk is at its mark, 90 m short of where the legs stand; the heading reads THE MOURNER STOOPS; the footfalls stop over 5 s |
| 1 to 10 | the eyes go up to it (pitch +0.3); the heart starts, 0.85 beats a second, rising to 1.7 over 30 s |
| 2 to 17 | the stoop (`uEnd.x`): the head comes forward first, over the gate while it is still high, then down in front of it, from 80 m up to half a metre, 15 m ahead |
| 5 to 36 | the tide rises 1.75 m more |
| 9 to 21 | the nine eyes open (`uEnd.y`), every one on the lens |
| 12 | the hold ends: the signal's clock starts |
| about 28 | the tide reaches the lens: a wet lit line up the picture, black under it, and only the eyes come through |

## How it is built

One fragment shader on the engine's quad (`shader.ts`, written as ES 1.00 and
converted by `es300`), driven by nine uniforms (`uniforms.ts`). The shader
owns geometry and light; the simulation owns pacing, the escalation, the air's
colour and the camera.

* **One chapter per sample.** The chapters are bands of z past the first gate
  (`lapZ`; they end at 168, 360, 528, 672, 864 and 1032 m). A chapter's own
  geometry keeps `EDGE` (1 m) inside its band, and what stands on a boundary is
  a gate, asked from both sides. So the map (`glsl/dispatch.ts`) asks one
  chapter and one gate, and hands back the distance to the band's end for the
  other five.
* **One cell per sample.** What repeats, repeats in cells of 24 m and keeps
  clear of its cell's ends; the distance to the end plus that clearance stands
  in for the neighbours. A thing that is one of a kind is asked through a
  bound: the thing on the roofs through a box round its body and a ball round
  all its eyes can reach, a watcher through a 1.7 m ball.
* **Nothing in the map is displaced.** The city is exact boxes; a stalk, a coil
  and a slug return their distance scaled by the bound of what bends them
  (0.62, 0.8, 0.85). Noise is for shading only. So the march can step 0.92 of
  the distance, and 96 steps reach 150 m.
* **The tide is a plane**, not in the map: a ray that reaches `y = uRot.y`
  stops there and mirrors the veil.
* **The far field is closed form** (`glsl/far.ts`): two skylines on planes 150
  and 260 m either side (a tower every 43 m, twenty-four to the lap, leaning
  and sinking with the collapse, what has come up standing between them), the
  sea's loops on a plane 95 m off the quay, and the mourner on planes across
  the route. Each is a silhouette with an eased edge seen over the fog
  (`farVis`), and each reports how far off it stands (`gFar`), so the air is
  lit only as far as the nearest thing seen.
* **The mourner** is `uBeast` metres ahead: three legs a side down out of the
  veil, and six metres nearer a crescent of bone 26 m across (two circles, 13
  and 12.4 m, the second 4.5 m lower) with nine eyes along it, the middle one
  the largest, seven cords hanging from it and black running off its lip.
* **The light is the tears.** The veil is 86 m cells, twelve to the lap, at
  most one slash to a cell and kept inside it (`tearOf`), so no neighbour is
  asked. `leak` is what a surface gets: the tear its own light comes through,
  and under a roof only what the roof has had cut or torn in it (the
  concourse's skylights, barred by joists 2.74 m apart; the brood hall's
  rips) and the far mouth. One short shadow march toward the light, where the
  build has one.
* **The shafts are closed form** (`shafts`, `glsl/light.ts`): no march and no
  grain. A tear's shaft is a Gaussian bell about its line in the light's own
  sheared frame, so a ray takes the bell of its miss times an erf of its run,
  one veil cell at a time (a 2D walk of `SHAFT_CELLS` cells out to
  `SHAFT_REACH`), cut out where the ray is under a roof. A roof's openings are
  sheared boxes with the joists as a mean of a cosine (`roofShafts`). The
  strips' haze is the integral of an inverse square along the ray (`lineHaze`).
* **The strips** are at most two lines of light along the route to a chapter,
  each alone or mirrored across it (`stripsOf`): red, but the quay's are
  harbour green and the mourning's pale;
  the brood hall has none and is lit by its clutches. A line light and its
  glint in something wet are both closed forms.
* **The clutches** are three eggs webbed together (`smin`, 0.18 of the
  clutch's size) and are the hall's only light: each lights a surface in its
  own bay and the bays either side with a falloff of `1 / (1 + 0.11 d^2)`, so
  the far wall of the bore and its ribs are read by them. An egg lets most
  light through where the ray crosses most of it and least at its grazed edge;
  what is in it is a dark mass a way under the skin along the ray, so it
  slides against the skin as the walk passes, and the skin is veined.
* **Eight materials** (`M_STONE` to `M_EYE`): wet concrete, the black, slug,
  bone, a clutch lit from inside, a facade with windows, a ribbed coil that is
  plated where it is old, and an eye, which is a wet black ball with its iris
  on the camera and a slit for a pupil wherever the camera is.

### The builds

`VEILBREAK_BUILDS` (`shader.ts`): the full build and a light one that a phone
or a tier 0 GPU starts at (`?tier=0`, the tools' `--build=1`).

| | full | light |
| --- | ---: | ---: |
| march steps (`RM_STEPS`, cut further by `uLod`) | 96 | 64 |
| normal | four taps, the map inlined four times | four taps in a loop, the map inlined once |
| occlusion taps (`AO_TAPS`) | 3 | 2 |
| shadow toward the tears (`SHADOW_STEPS`, heavy effects only) | 12 | none |
| noise octaves (`FBM_OCTAVES`) | 3 | 2 |
| veil cells a shaft is walked through (`SHAFT_CELLS`) | 9 | 6 |
| how far the shafts reach (`SHAFT_REACH`) | 420 m | 260 m |
| ash layers (`ASH_LAYERS`) | 6 | 3 |
| dust in the shafts | under heavy effects | none |

### The cost

Counted by `wjh probe veilbreak --evals` over the whole walk (0 to 496 s every
16 s): 28 to 42 map evaluations a pixel in the mean (34 over all of it), 49 to
85 at the 95th percentile, 115 at most (96 + 4 + 3 + 12). The light build: 27
to 40, 70 at most. The other raymarched journeys stand at 36 (foundry), 39
(natatorium), 55 (the hollow orchard) and 56 (the switchback) over their own
probes. The program is 81 KB with eight call sites of the map (`wjh stats`).
On the software rasteriser the tools run on, at 640 x 360, it draws 5.7 to 7.0
frames a second where the hollow orchard draws 1.8, the switchback 2.7 and the
foundry 1.2. That is a ratio and not a frame rate: no GPU was measured.

### Continuity

The continuity gate (`src/journeys/continuity.test.mjs`) holds every channel to
C1 but four, declared in `journey.ts` with their reasons: `uTrack` (it wraps at
the seam and at each chapter), `uPulse` and `uEnd` (impulses, and zero until
the stop) are `step`; `uAir` is `C0`, eased 12 m either side of each gate.

## The film

`look.ts`, a function of the rot and the heart: ACES at exposure 1.1, contrast
0.38 to 0.52, saturation 1.08 to 0.94, a gain that lets a little of the green
go, bloom over 0.95 at 0.32, a vignette of 0.5 to 0.64 that closes a further
0.22 on each heartbeat, grain 0.028 to 0.05. The shader hands the film linear
light and does none of this itself. The tide at the lens is the shader's, since
it is part of the scene.

## The sound

`audio.ts`, on the shared bus, fed the simulation's view of each frame, so what
lands, lands with the picture. A sub drone (36.7 and 37.4 Hz) that sinks and
opens with the rot; the air over the city, nearly gone under a roof; the tide;
the strips' mains hum, which the brood hall does not have; a wet chitter in the
hall; a choir of four voices that never agree, quiet until the mourning and
full at the stoop. Three blows: the mourner's footfall (the one that shakes
the camera, heard 240 ms after it is counted), thunder 0.3 to 1.2 s after each
strike, and the heart at the end, two thumps a beat on the crests of the same
envelope the vignette closes on. The whole mix goes through one lowpass that
closes from 18 kHz to about 200 Hz as the tide comes over the lens.

## The index, the poster, the night

* The channel on the index is `preview.ts`: an ES 1.00 picture of 12 KB that
  fakes the walk flat (the veil as a ceiling in perspective, the mourner, the
  arms over the roofs, five rows of towers, five shafts) and reads only
  `iTime`, `iResolution` and `uPointer`. It does not run this shader.
* The poster (`assets/posters/veilbreak.jpg`) is the long span on the second
  lap, t = 262 (`CONFIG.tools.posters`).
* The late broadcast ends on it (`CONFIG.broadcast.programmes`): tuned in at
  the start of the second lap, offered when the signal goes, and its seam is
  `water`.
