# THE SCENIC ROUTE

Seven miles of the prettiest road in the county, driven from behind the wheel.
It goes off the cliff at the end, something down there has its mouth open, and
the road comes out the other side of it. Three laps, and then the picture goes.

This is the second rasterized journey in the repo (after `loop-line`), built on
`scene()` (`src/packages/journey/render.ts`): a WebGL2 context with a depth buffer, real
triangles, GLSL ES 3.00, MSAA + a post chain. It is **not** three.js — the repo
has zero 3D dependencies and `src/packages/geometry/curve.ts`, `src/packages/geometry/meshBuilder.ts` and `src/packages/gl/mesh.ts`, `src/packages/math/mat4.ts`, `src/packages/gl`
already cover everything a swept-road, instanced-city, lathe-monster scene needs.
The `threejs-scenes` skill's patterns (on-rails path camera, path tubes, triplanar
materials, instancing, bloom → grade → tonemap post chain, per-quality-tier
gating) are applied on raw WebGL2 without the library.

## Experience contract

A closed 3.1 km circuit, one Catmull-Rom spline (`src/packages/geometry/curve.ts`, `createClosedCurve`)
through seven sections. The lap closes in space, in tangent (spline), in bank
(authored C¹ table) and in every material and lighting parameter (all blended
along arc length). The car is bolted to the spline like a coaster car to its
rail; the *world* is what makes it read as a road, a city, a sea and a stomach.

| # | section | len | y (start→end) | contract |
| --- | --- | ---: | --- | --- |
| I | THE COUNTY ROAD | 505 | −55 → −55 | valley floor at golden hour: fields, hedgerows, fence posts, telegraph poles, wind turbines on the ridge, a barn. Rolling crests with airtime. The tunnel portal behind you. |
| II | THE INCLINE | 480 | −55 → +120 | the lift hill. A steady 26° climb (r 230 arc) through a rock cutting, then retaining walls, then the first facades. Engine labouring, gearbox hunting, the city rising over the crest. |
| III | DOWNTOWN | 545 | +120 → +80 | the drop. A spiral ramp (r = 45 m, 1.25 turns) descending between towers whose upper floors **bend and twist along the progression** — leaning into the turn, corkscrewing with height. Lap 1 the helix banks 40°; by lap 3 the road rolls the full 360°. |
| IV | THE COAST ROAD | 370 | +80 → +100 | out of the city onto the cliff-top. Guardrail, sea below, sun on the water, speed building. The guardrail is already bent open at the end. |
| V | THE FALL | 145 | +100 → +25 | the asphalt ends in a broken edge. Ballistic arc off the lip at 30 m/s, 3.9 s of free fall, nose pitching down to 45°, the sea rushing up, and **the maw**: a breaching fish the size of a ferry, jaw open toward you. The camera goes straight down its throat. |
| VI | THE GULLET | 285 | +25 → −40 | ribbed flesh, peristalsis moving *toward* you, wet specular, red subsurface, headlights the only light. A pull-out from the dive, then a 180° turn back under the headland. Flesh turns to rock along the way — in patches, never a line. |
| VII | THE UNDERTOW | 775 | −40 → −55 | a rock cave with a river in it, opening into a glow-worm cathedral and pouring through a waterfall. The car floats: heave, roll, a slow yaw drift on the eddies, stalactites, bioluminescent algae at the water line, a waterfall. Daylight ahead; the passage becomes a concrete culvert; the wheels touch; you roll out onto the county road. |

Lengths are what the built spline reports (`course.ts`), lap 3 103 m; the
first lap takes about 215 s.

The only climb on the lap is the lift hill. Water flows downhill everywhere it is
seen, which is why the valley floor sits below the cave and the cave sits below
the sea: the elevation table is a coaster's, not a map's.

### Three laps, then the signal

Everything that gets worse is a function of one scalar, `lapF` — the lap count
plus a smooth ramp across **THE UNDERTOW**, the section with no sky and the least
on screen to slide (loop-line's rule, same reasoning). Per lap:

| what | lap 1 | lap 2 | lap 3 | rule |
| --- | --- | --- | --- | --- |
| sun elevation | 12° golden hour | 3° sunset | −6° civil dusk, city lights | monotonic in lapF, slid inside the cave |
| building bend gain | 1.0 | 1.8 | 2.6 | affine in lapF |
| helix roll amplitude | 40° | 180° | 360° | `bank(s) · (1 + lapF · k)` — gain only, so continuity and ordering survive |
| the maw's jaw | 70 m wide | 85 m | 100 m | jaw angle affine in lapF; the throat radius follows |
| undertow water level | axle | sill | window line | `+0.45 m / lap` |
| road surface | clean | cracked | potholed, missing guardrail panels | fragment-level from `lapF`; guardrail cull by `hash(seed) < lapF · k` |
| speeds | authored | +8 % | +16 % | target speeds ·(1 + 0.08 lapF), drag ·(1 − 0.2 lapF) |
| dashboard | — | CHECK ENGINE | + OIL, TEMP in the red | warning lamps, pure function of lapF |
| radio | a station | static creeping in | mostly static | audio only |
| season | summer | autumn: straw fields, rust and gold woods | dead: ash, scorched black, charred bare trees, embers | `autumnAt` / `deadAt` in the lighting chunk, ramped in the cave |
| weather | clear | rain: streaks, drops on the glass, thicker grey air | storm: grey flat light and lightning | `rainAt`, `uRain`, `uStorm` |
| the cave | rock | the fish's flesh creeps back over it in patches | most of it is flesh | `creep` in `tubeFrag` |

`CONFIG.signal.lossLaps.scenicRoute = 3`: once the lap counter reaches three, `signalAge` accrues
inside `step()` and `src/packages/journey/signalLoss.ts` does the rest — the fourth lap starts on the
county road at night and the picture fails there, eight seconds in. The
simulation reports it through `JourneyMarks.signalAge`, never through a clock in
the shell, because `?t=` replays from zero (see `src/packages/journey/signalLoss.ts`'s header).

## The road, the ride

### One spline, seven spans

`course.ts` authors absolute 3D control points grouped by section. As in
`loop-line/stations.ts`, the spline is built once to *learn* each section
boundary's arc-length fraction and once for real, so `SPANS[i] = { s0, s1 }` is
exact. The lap length is whatever the spline says (~3100 m), never a constant.

### Bank

Parallel transport gives a twist-free frame; a road also has camber and a coaster
has bank, so `bankAt(s, lapF)` is authored as a table of `(s, angle)` knots
interpolated with a C¹ Catmull-Rom over arc length, applied as a roll about the
tangent to the frame *and* to the swept road profile. The camera and the asphalt
therefore agree by construction.

The per-lap amplification is `bank · (1 + min(lapF, 2.25) · BANK_GAIN)`: gain and
no bias. This is the switchback lesson — an affine map in angle space cannot jump,
cannot reorder two authored bank values, and keeps two sections that agreed on a
bank agreeing. **Piecewise-by-sign is the smell**; there is none of it here. The
cap keeps the worst bank rate inside one order of magnitude of the authored lap
(the gate below) once the picture is already going.

Knots marked `auto` take their sign from the built curve's curvature, averaged
over ±12 m. Turn direction is a property of the geometry; typing it by hand is a
class of error the table does not need to have.

The whole table is one `Float32Array` at 0.5 m, read by the camera on the CPU
and by every vertex shader through an R32F texture with a manual `mix` between
`texelFetch`es — so the asphalt and the eye roll by the same number to the bit,
and the corkscrew deepens per lap for the price of one uniform.

### Speed

The car is an integrator, which is why `?t=` has to seek it. Per section, six
parameters, every one of them blended across a 30 m window at each boundary so
they are continuous functions of `s`:

```
a = throttle · (vTarget − v) / tau      the driver
  − gW · g · sin(grade)                 gravity along the tangent, weight 0..1
  − cD · v²                             air / slime / water
v = clamp(v, vMin, vMax)
```

| section | vTarget | tau | throttle | gW | cD | note |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| I county road | 22 | 2.5 | 1 | 0.15 | 0.0020 | 80 km/h, the crests give it airtime |
| II incline | 15 | 3.0 | 1 | 0.20 | 0.0020 | gravity and throttle meet at ~12.4 m/s — labouring in second |
| III downtown | 32 | 3.0 | 0.3 | 1.00 | 0.0012 | gravity owns the drop; ~115 km/h |
| IV coast road | 28 | 2.5 | 1 | 0.30 | 0.0016 | 100 km/h, building to the edge |
| V the fall | 28 | — | 0 | 1.00 | 0.0004 | free fall; ~50 m/s at the mouth. vTarget equals the coast's so the blend cannot brake at the lip |
| VI gullet | 14 | 1.2 | 1 | 0.30 | 0.0090 | the throat takes the speed off |
| VII undertow | 17 | 3.0 | 1 | 0.00 | 0.0060 | the current, with a ±20 % surge on top |

The fall is the honest part: no throttle, no cap, gravity and thin air. The mouth
is placed where a ballistic arc from the cliff lip at 30 m/s lands — 115 m out,
75 m down — and the throat axis continues the arc's tangent, so entering it is
not an event in the integrator at all. The deceleration is the gullet's `cD`.

The equilibrium speeds matter more than the targets. On the incline the throttle
term `(15 − v) / 3` meets gravity's `0.2 · g · sin 26°` at about 12.4 m/s; the
first version had the target at 12 with a heavier gravity weight and crawled up
the hill at 6, which added forty seconds to the lap without anyone authoring
them.

### Pose

From the frame: `pos + up · CAM_H + right · sway`, with

* **head roll** = `HEAD_ROLL · bank` eased at 0.28 s — a rider's head does not
  follow the car exactly, and a shot in which it does looks like a flight sim;
* **sway** — a damped spring driven by the lateral acceleration the bank is not
  cancelling (`v²κ − g sin bank`), loop-line's understeer you feel not see;
* **heave** — a spring driven by vertical acceleration: airtime lifts the head
  off the seat and the dashboard drops a few centimetres in frame;
* **suspension** — hashed on distance travelled (fixed bumps in fixed places),
  amplitude by surface and by `lapF`;
* **float** (VII only) — heave from the water strip's wave function at the car's
  `s`, roll from its slope, and a yaw drift `±25°` on a slow seeded eddy, so the
  camera looks along the cave rather than always down it. Blended in over the
  last 20 m of VI and out over the culvert.

The cockpit is drawn in the *car's* frame, not the camera's: head roll, sway and
heave move the view against the dashboard. That relative motion is most of what
makes a dash-mounted POV read as a person driving.

### Gearbox

Six ratios, shift up at 6200 rpm, down at 2300, a 180 ms clutch dip. RPM is the
tachometer needle and the engine pitch. In the fall the wheels spin free and the
needle pins; in the water the engine stalls; it restarts on the culvert ramp.
All pure functions of `v` and `s`, so a seek reproduces the needle.

## The world

### Materials and light — what "hyper realistic" costs here

Realism in this repo's terms is *consistency*, not texture resolution: the fog
is the sky, the reflection is the sky, every surface is lit by the same sun with
the same BRDF, and the shadows are real. Concretely:

* **BRDF** — Cook-Torrance with GGX distribution, Smith-Schlick geometry and
  Schlick Fresnel, per learnopengl's [theory](https://learnopengl.com/PBR/Theory)
  and [lighting](https://learnopengl.com/PBR/Lighting) chapters. Metallic /
  roughness are procedural per material. Ambient is the sky function sampled at
  the normal, not a constant.
* **Sky and aerial perspective** — single-scattering Rayleigh + Mie, the
  Nishita model as in [GPU Gems 2 ch. 16](https://developer.nvidia.com/gpugems/gpugems2/part-ii-shading-lighting-and-shadows/chapter-16-accurate-atmospheric-scattering),
  Alan Zucconi's [series](https://www.alanzucconi.com/2017/10/10/atmospheric-scattering-7/)
  and [gboisse/glsl-atmosphere](https://github.com/gboisse/glsl-atmosphere) as
  compact references. One GLSL chunk `atmosphere(ro, rd, sun)` is used three
  ways: the sky dome, the in-scatter term of every surface (fog *is* sky), and the
  reflected direction on water and glass. `heavy = 0` drops to 4 view samples ×
  2 light samples. Clouds are a 2D fbm layer at 1800 m lit by the sun's phase.
* **Sun shadow** — one depth texture, its edge the frame's tier's `shadowMap` (`CONFIG.quality.tiers`, checked: 2048² desktop, 1024² mid, 512² a phone), an
  orthographic frustum fitted to ~220 m ahead of the camera, hardware compare
  through `sampler2DShadow` with a 3×3 PCF, per learnopengl's
  [shadow mapping](https://learnopengl.com/Advanced-Lighting/Shadows/Shadow-Mapping)
  and the [CSM guest article](https://learnopengl.com/Guest-Articles/2021/CSM)
  (one cascade is enough at these view distances; MJP's
  [survey](https://therealmjp.github.io/posts/shadow-maps/) for the biases). The
  shadow pass is skipped entirely while the camera's section has `sky = 0`.
* **Surfaces** — procedural, triplanar where there is no natural UV (iq's
  [box mapping](https://www.shadertoy.com/view/MtsGWH)), fbm and domain warping
  per iq's [fbm](https://iquilezles.org/articles/fbm/) and
  [warp](https://iquilezles.org/articles/warp/) articles. Asphalt: aggregate
  speckle, tyre-polished lanes, wet patches, lane paint from arc-length UV.
  Grass / soil / rock by slope and height. Concrete with formwork stripes.
  Facades: window grid with per-cell lit state from a hash, curtain-wall glass
  reflecting the sky. Flesh: warped fbm veins, wrap-lit red subsurface. Fish
  skin: cellular scales, high specular, wet. Detail fades to its *mean* with
  distance, never to zero (natatorium's moiré lesson).
* **Sea** — a radial grid centred on the fall point, six Gerstner waves in the
  vertex shader after Finch's
  [GPU Gems ch. 1](https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-1-effective-water-simulation-physical-models),
  analytic normals, fbm ripple detail in the fragment, Schlick Fresnel against the
  sky function, sun glitter, depth-tinted body, foam on crests and in a ring
  around the maw.
* **Headlights** — two spot lights in the car frame with a procedural cookie.
  Irrelevant in daylight, the whole picture in VI–VII. With `heavy = 1` the
  gullet and cave add an 8-step in-scatter along the view ray inside the tube.
* **Post** — the pipeline's (`docs/pipeline.md`), steered by `look.ts`. The
  renderer draws the world and then the cockpit into the pipeline's 8-bit msaa
  scene target (this road is graded for an LDR image: `hdr: false`) and knows
  nothing after it. A scene effect (`scenicLens`) does the road's own work on
  that picture: drops on the windscreen, the speed-driven radial blur that only
  bites in the fall (a small chromatic fringe otherwise), sun shafts, ghosts and
  the halo, the red shafts, rain streaks and the storm. The film then does the
  bloom (strength 0.55), the authored per-section exposure (blended along `s`;
  the gullet is +1.3 EV over daylight), the ACES fit after
  [Narkowicz](https://knarkowicz.wordpress.com/2016/01/06/aces-filmic-tone-mapping-curve/),
  the grade, a vignette and the grain. The cockpit is drawn over a fresh depth
  buffer, so the scene's depth is short of the far plane exactly where there is
  dashboard: the lens leaves those pixels alone, and a display effect
  (`scenicDashboard`) takes the gamma encode off them, as the dashboard was
  always shown (tone mapped, never encoded). The shared
  `src/packages/gl/outputPass.ts` then adds curvature, aberration and the signal
  loss on top.

The sun is drawn as a small emissive disc *in the geometry pass*, depth-tested,
and bloom does the flare — which is how a flare gets occluded by a tower for free.

### The surface owns its `s`

loop-line's most repeated bug is shading a surface with the camera's section
parameters. Here every vertex knows its own arc length: the swept meshes carry
`s` in `uv.y`, and every instance carries the `s` of its anchor. The fragment
shader indexes a 7-entry `uSec[]` table by `s` and blends across the boundary
windows, so a facade seen from the incline is lit as downtown and a rock face
seen from the gullet is fogged as cave. The camera's `s` is consulted for exactly
two things: the clear colour, and which draws to issue.

### Downtown bends

Each tower is one instance of one of eight unit meshes. The instance carries its
anchor `s`, the road frame's `right`/`up` there, the curvature `κ(s)` and a seed.
In the vertex shader, for a vertex `h` metres up:

```
lean  = κ · h² · K_LEAN · gain                      into the turn
twist = rotateY(h · K_TWIST · gain · sin(s · ω + seed))  about its own axis
shear = right · bank(s) · h · K_FOLLOW · gain         the tops follow the camber
gain  = 1 + lapF · BEND_LAP
```

Nothing is re-uploaded; the city bends for the price of a uniform, the same
argument loop-line makes for its rupture. Windows stay on the facade because the
same transform is applied to the normal.

### The maw

A lathe body (revolution profile, 140 m long, mostly underwater) with two jaw
half-shells hinged at the corner of the mouth, teeth as ~90 instanced cones on
each lip, two emissive eyes, gill slits as dark recesses. Jaw angle is
`JAW_0 + lapF · JAW_LAP` plus a slow breathing term on `time`. The body breaches
at 50° so the open mouth faces the falling car; the throat interior is the first
30 m of the gullet tube, open to the sky behind you as you enter, so the sky
recedes rather than cuts — no event, just a tube closing.

### The gullet and the cave

One swept tube, inward-facing, radius `r(s)` from 14 m at the lips to 6 m in the
throat to a 25 m cavern, built once. The vertex shader adds ribs (`sin` along `s`),
peristalsis (a travelling wave toward the camera on `time`), and fbm lumps, all
scaled by a flesh weight `w(s)` that goes 1 → 0 through VI with a noisy threshold
(`smoothstep(t − 0.25, t + 0.25, fbm(p) )`) so rock arrives as islands in flesh
and then flesh becomes islands in rock. The same `w` selects material, the wet
specular level, and the emissive mucus / algae.

The river is a second swept strip below the tube axis with a Gerstner-lite
surface, flow lines advected along `s`, and its own reflection of the headlights.
Stalactites, boulders and the waterfall are instanced props placed by the seeded
rng in the cave's own `s` range.

### The terrain

Two heightfield rings around the whole circuit (4 m cells to 120 m, 16 m cells
to 900 m), built once from fbm, with the road corridor pulled to the road: a
build-time spatial hash of curve samples at 2 m gives nearest-`s` in O(1), and
`h = mix(fbm, roadY(s*) − shoulder, smoothstep(24, 6, d))`. The cutting through
THE INCLINE and the tunnel portal at the seam are the same rule with the sign
flipped (terrain forced *above* the tube). Fields, hedgerows, fence posts,
telegraph poles, hay bales, a barn, wind turbines (rotating in the VS), and
trees grown by space colonisation and hung with leaf sprays (Revision 10).

### The cockpit

Drawn last in the car frame with its own near/far (0.05–6 m) and a cleared depth
buffer: dashboard, binnacle, steering wheel (turns with yaw rate), A-pillars,
roof line, rear-view mirror (the sky function in the backward direction — cheap
and convincing), the bonnet (Fresnel reflection of the sky, the single strongest
"this is a real car" cue), wipers at rest. Dial faces are one Canvas2D texture
drawn at boot; needles are geometry rotated by uniform; warning lamps are
emissive quads gated by `lapF`. No hands: a POV with hands that are not quite
right reads worse than a dashcam, and there is no budget for right.

## What a frame costs

Built once at construction: the road, the terrain rings, the tube, the sea grid,
eight tower units, ~14 prop units, the maw, the cockpit. A frame is then:

* shadow pass over the resident sections (skipped in VI–VII);
* sky (one fullscreen triangle at far depth);
* per resident section (at most three, sphere-culled): road strip, terrain
  chunks in range, one instanced draw per prop family present;
* sea, maw, tube segments in range;
* cockpit;
* the pipeline's resolve, lens, film and display effect.

Around 70–110 draw calls, nothing uploaded per frame but uniforms and the list
of trees in sight (Revision 10; the trees are up to about 60 more, small, draws). Target: 60 fps
at 1400×860 on the dev machine with `heavy = 1`; `heavy = 0` halves the shadow
map, drops the atmosphere samples and the in-scatter, and skips the cloud layer.

## Determinism

Every placement goes through `𐕣/math/rng`'s `mulberry32` with a section-salted seed.
Nothing reads a clock or `Math.random`. Every animated quantity is a function of
`s`, `lapF`, or the journey `time` the shell hands over. Two shots of the same
`?t=` are byte-identical, dial needles and eddies included.

## Files

```
course.ts            sections, control points, bank knots, speed table, exposure/palette per section; buildRoute(), spanAt()
kinematics.ts        JourneySimulation — integrator, lapF, gearbox, pose, float; uniforms(), label(), marks(); lossLaps.scenicRoute
geometry.ts          terrain, spine index, sea (the road sweep is in src/packages/geometry/sweep.ts); props.ts + props/ the instanced props; maw.ts, cockpit.ts, city.ts, cutting.ts, rail.ts, viaduct.ts
scene.ts             JourneyRenderer — programs, targets (sky LUT, shadow), the frame order above; `scene/camera.ts` the rider's view; `look.ts` the lens, the film's look and the dashboard
shader/              GLSL ES 3.00, one module per pass group: chunks (noise, brdf, atmosphere, shadow, lighting), sky, world, maw, cockpit
audio.ts             engine, tyres, wind, radio, the fall, the gullet, the cave — driven by the frame's uniforms
kinematics.test.mjs  the derivative sweeps and invariants below
```

Generalised from loop-line into `src/packages/geometry/sweep.ts` rather than
copied (`sweepProfile` with a per-`s` profile function, `s` written to `uv.y`);
the depth target and fitted ortho for the sun's shadow live in `scene.ts`. loop-line keeps
importing its own copy; it is not touched, and the probe-diff on it stays
byte-identical.

## Implementation plan

Each phase ends with `bunx tsc --noEmit`, `bun run lint`, and a `probe`. Commit at
the end of every phase — an external sync process mutates this tree.

0. **Skeleton** — folder, `SPEC.md`, registry entry + hover preview, `page.tsx`,
   `.scenic-route-sector-title`, route + kinematics stubs on a flat spline. The
   route renders a sky and a grey ribbon.
1. **The ride** — `course.ts` table, `kinematics.ts` (per journey), `kinematics.test.mjs`. Tune
   the motion against a wireframe road with `?debug=1` before any world exists.
2. **Ground and air** — road sweep + materials, terrain rings + props, atmosphere,
   sun shadow, post chain. Sections I, II, IV look like a place.
3. **Downtown** — tower units, bending VS, facades, the helix, lap gain.
4. **The sea and the maw** — sea grid, the fish, the broken edge, the fall's
   radial blur, the entry.
5. **Inside** — tube + flesh→rock, river strip, headlights + in-scatter, float
   dynamics, the culvert and the seam.
6. **Cockpit** — meshes, dials, gearbox, warning lamps.
7. **Hell** — every `lapF` rule in the table, `lossLaps.scenicRoute`, audio.
8. **Ship** — verification suite below, poster (`bun run wjh posters`),
   README + catalog docs.

## Deterministic verification

```bash
bun test src/journeys/scenic-route/kinematics.test.mjs
bun tools/verify-geometry.ts                      # extended for geometry/sweep
bun tools/journey.mjs probe scenic-route --from=0 --to=620 --step=10
bun tools/journey.mjs scan  scenic-route --from=118 --to=132 --step=0.25   # the fall
bun tools/journey.mjs shot  scenic-route --t=12 --w=1400 --h=860 --out=/tmp/county.png
bun tools/journey.mjs fps   scenic-route --at=12,70,125,170 --w=1200 --h=760
bun tools/journey.mjs hud   scenic-route --from=0 --to=400 --step=40
```

Acceptance gates — the ones an image cannot check come first, because those are
the ones this repo has been bitten by:

* **the spline passes through its control points** (max error < 1e-6 m) and
  dense step lengths have no outlier (`verify-geometry`'s two checks);
* **bank is smooth on every lap.** Sweep `bankAt(s, lapF)` at 2 cm for
  `lapF ∈ {0, 1, 2, 3}`; the worst `|Δbank|/Δs` stays within an order of
  magnitude of lap 0's own rate. Same sweep for the six speed parameters and the
  exposure table as functions of `s`: no jump anywhere, boundaries included;
* **grade is continuous** — `|Δgrade|/Δs` from the curve tangent at 2 cm has no
  outlier, and the fall's entry tangent matches the throat axis to within 2°;
* **the fall lands in the mouth**: the spline point at the end of V lies inside
  the jaw aperture at lap 0 and lap 3 both;
* **lateral load** `v²κ` at the target speeds is ≤ 2.2 g everywhere but the
  helix, and ≤ 3.5 g there;
* **speed is strictly increasing through the fall** with no asymptote, and
  converges to within 5 % of the current in the undertow before the culvert;
* **lap 0 takes 160–230 s**; every lap after is shorter;
* **determinism**: two simulations fed the same fixed `dt` agree on every uniform
  at `t = 400` to the bit; `signalAge` is 0 until the lap counter reads 3 and
  increases every step after;
* **per-lap monotonicity**: bend gain, bank gain, jaw angle, water level and speed
  scale strictly increase with `lapF`; sun elevation strictly decreases;
* **no black or blown frames** in the probe, the gullet included — its exposure
  is authored so the headlit tube keeps a mean luminance above 12;
* **scan spikes only at authored events** — the impact at the mouth and the
  culvert's daylight — and never at a section boundary;
* **loop-line's probe is byte-identical** before and after the shared-package additions.

## As shipped

What the implementation settled on where it differs from, or fills in, the
plan above. The plan is kept as written; this is the record.

### Files

| file | holds |
| --- | --- |
| `course.ts` | sections, the closed curve, spans, bank LUT and gain, section weights, speed and look params, the sun |
| `kinematics.ts` (per journey) | `ScenicRide`: the speed model, gearbox, pose, float dynamics, uniforms, `uSignal` |
| `geometry.ts` | height field, coastline, spine index with per-section lift, corridor pull, near/far terrain with a per-vertex carve value for the tube, sea quad and fine sea patch |
| `props.ts` | instanced units and world-space strips: fence rails post to post, telegraph poles and wires, hay bales, the house on its plinth, turbines with rotors about the hub, piers, stalactites |
| `trees/` | what grows: `species.ts` the four unit trees, `leafAtlas.ts` the sprays' texture and its mips, `detail.ts` how much of a tree is drawn and which trees; drawn by `scene/trees.ts` with `shader/trees.ts`, planted by `props.ts` |
| `viaduct.ts` | downtown's viaduct: girder, parapets, rail, lamps; where the road is on it (`deckSpan`) |
| `city.ts` | downtown: unit-box towers with bend parameters per instance, `bendGainAt` |
| `cutting.ts` | the incline's rock cutting and retaining walls: the face height table, the cross-section, `cutAt` for the land and the poles, `buildCutting` |
| `rail.ts` | the coast road's guardrail: the W-beam swept on the sea side, posts and blockouts, the buried start, the wrap round the road's end torn open across it, `buildRail` |
| `fields.ts` | the valley's field layout and farmland mask, once for the CPU (hedgerow borders) and once as GLSL (`fieldsChunk`) from the same constants |
| `maw.ts` | the head (closed-profile sweep along the gullet), hinged jaws with baked teeth, the tube (throat into cave) and its water strip |
| `cockpit.ts` | the cabin in the car's frame: moulded dash, binnacle, centre stack, door cards, wheel with spokes; dial faces on a Canvas2D, needle meshes |
| `audio.ts` | synthesised engine, tyres, wind, radio, gullet, cave; follows the uniform map |
| `shader/*.ts` | every GLSL program: sky LUT and dome, sweep/mesh/prop/tower/jaw/cockpit vertex shaders, all materials |
| `scene.ts` | the renderer: sky LUT → shadow map → rear world pass into the mirror → world → dome → cockpit, into the pipeline's scene target (`look.ts` finishes it) |
| `kinematics.test.mjs` | seventeen tests: derivative sweeps of bank, curvature, speed; lap timing; lap-seam continuity of the float; signal loss |
| `trees/trees.test.mjs` | the picking, the ranks against the index order, the mips' coverage |
| `src/packages/geometry/branching.ts` | branches by space colonisation, thickness by the pipe model, tested on its own |
| `src/packages/geometry/sweep.ts`, `src/packages/gl/mesh.ts` | the level-frame profile sweep and the custom-layout mesh path; invariants in `tools/verify-geometry.ts` |

### Constants that moved

* **Bank.** `BANK_GAIN` stays 4 (×5 at lap 1, ×10 from lap 2.25) so the helix
  reaches a full roll by lap 3 as planned, but the ground sections' knots were
  cut to 2–3° (county), 5–6° (incline), 3–6° (coast) so a lap-3 straight is
  still a road and not a barrel roll.
* **Fog and exposure.** County fog density 0.0008; gullet exposure 0.8 EV at
  density 0.011; undertow 1.3 EV at 0.008. The plan's red gullet at 2.2 EV was
  a saturated wash: with no sky the walls are lit only by the fog floor and the
  headlamps, and exposure cannot invent detail.
* **Mie.** `K_M` 21e-6 → 12.6e-6 and `I_SUN` 22 → 20. The full Nishita Mie peak
  at 12° elevation paints the sun's whole quarter of the horizon white; fog
  in-scatter is additionally capped at three times the zenith luminance.
* **Specular.** GGX specular fades with roughness (`mix(1, 0.08, smoothstep(0.55, 0.95, rough))`).
  Grass is not a microfacet surface at this scale; without the fade every field
  toward the low sun went white.
* **Corridor.** The terrain pull widened from 8–26 m to 10–60 m so the incline
  stands on an embankment, gated to zero past the cliff line so it never lays
  a shelf over the sea, and lifted 16 m over the cave with a fall to zero over
  the last 50 m before the seam: the tube comes out of a hillside portal.
* **Headlamps.** Two lamps, 1600 in sun-radiance units with a +30 m² soft near
  term, a cone from 0.6 to 0.86 in the cosine, and a luminance knee at
  0.2·2^−EV so a wall three metres off caps at the same film value as the
  road. 420 was invisible in a 20 m tube; 6500 blew the near walls out; a knee
  at 0.55 read as a cream wash, because the ACES fit puts 0.5 at 0.8 sRGB.
* **Jaw.** 0.42 rad at lap 0, +0.13 per lap, the lower jaw taking the whole
  angle and the upper 35% of it the other way.
* **Downtown bend.** `bendGainAt(lapF) = 1 + 0.8·lapF` — 1, 1.8, 2.6 at the lap
  boundaries, per the decay table. Lean is capped at 36% of a tower's height.

### Things learned the hard way

* The sweep's front face is the profile's *left* normal. A ring walked
  clockwise in (r, u) therefore faces inward — right for the tube, and for the
  head it means the front is the mouth and the back is the skin. Materials by
  `gl_FrontFacing` are written that way round.
* The sea plane cut through the mouth and the throat. A funnel dropped into the
  sea comes back up through the tube wherever the ceiling goes under, so the
  hole is a fragment discard along the mouth's straight segment, sized to where
  the plane actually cuts the throat (28–110 m) and kept inside the head's skin.
* A height field cannot tunnel. Terrain inside the tube is discarded per
  fragment from a signed carve value carried in the otherwise unused shard
  attribute; a trench pulled into the seabed fought the cliff gate.
* A camera banked toward the sea sees the road's own gravel verge nearly
  edge-on, apex at the vanishing point, glare-washed. It looked like a missing
  sea for a long time. Painting the terrain magenta and the sea green settled it.
* Both eyes landed on one side of the head: `abs(ang) − 0.35` is symmetric
  about the wrong axis. Eyes are at profile angles 0.35 and π − 0.35.
* `uSun.w` is the sun's elevation in radians; the tower lights read it as
  degrees and came on at noon. The scene now derives degrees from the vector.

### Known gaps

The five gaps listed at the first ship (peristalsis, rail loss and potholes by
lap, a mirror that shows the road, stalactites, a wider Gerstner patch) closed
in Revision 2. Left open: the sea hole follows a straight segment from the
mouth, which holds because the throat is straight for its first 130 m; the
mirror is a second world pass at 320×96 and costs about one frame in a hundred
and twenty. On tier 0 a live frame redraws it every third frame and keeps the
last picture between (`CONFIG.quality.tiers[0].mirrorEvery`, `scene/shared`
`mirrorDue`); a pinned frame (`?t=`, the harness, every tool) always draws it in
full, so the sheets and probes on tier 0 are the same frames as on the others.

## Revision 2 — the punch list

Review after the first ship (2026-09-17). Each item names the cause found and
the fix taken; the order is the order of the commits.

| # | Complaint | Cause | Fix |
|---|-----------|-------|-----|
| 1 | Section title re-animates whenever the speed changes | `label()` carried the km/h; the shell re-keys the title on any label change | Shell gains `detail?()`, shown only in the transport bar; the title is `LAP n · NAME` |
| 2 | Horizontal pan the wrong way round here and in some other journeys | The shared control mirrored x by default and half the journeys build `right = cross(fwd, Y)` (screen right is −x facing +z), the other half `cross(Y, fwd)` — so one half looked toward the pointer and the other away | `invertX` defaults to false (x positive on the right, look toward the pointer); the yaw sign is flipped in hollow-orchard, natatorium, liminal and loop-line. Gyro pitch follows the window model: top tilted away looks up |
| 3 | Lap seam not smooth | Float heave, roll and yaw phases ran on `s`, which wraps at the seam while the float weight is still ½: the yaw snapped by 0.3 rad | Phases run on `travelled` |
| 4 | Route passes below the sea bed | Seaward of the cliff the corridor pull is gated off, so the −28 m seabed slices the throat and the undertow where they dive below it; the sea plane cut the throat too | A height field cannot tunnel: terrain inside the tube is discarded per fragment from a carve value stored per vertex; the sea hole is a discard sized to where the plane cuts the throat |
| 5 | Road through posts and buildings | Piers under the helix land on the loop below; towers lean toward the road with the lap gain and their tops reach the deck; tower clearance only looked at section II | Piers skip any lower deck; tower clearance against sections I–III, lean capped so the top stays off the deck; every prop is filtered against the whole route in 3D |
| 6 | Trees are two crossed planes | Canopy was two quads | Canopy is three noise-displaced ellipsoid lobes with the leaf mask, plus a tapered trunk and branches |
| 7 | Barn floats on one side, buried on the other; no detail | One terrain sample at the centre | Four-corner sampling, a plinth down to the lowest corner, doors, windows, trim, ridge, overhang |
| 8 | Fence rails do not meet | Panels were instanced per 2.5 m with their own height and yaw | The fence is one strip mesh: posts on the ground, rails joining post to post; telegraph wires the same way |
| 9 | Turbine rotors spin about a blade tip | Blades were boxes centred at y 15 rotated about their own centre | Blades radiate from the hub and are rotated about the origin |
| 10 | Fish entry too obvious, not frightening | The head sat on the surface, jaws open from the start | Head submerged until the car is over the lip, rising with proximity; jaws shut then opening through the fall; darker wet skin; surface bulge and foam ring; eyes lit |
| 11 | Fall not immersive enough | Camera only followed the tangent | Shake and roll flutter growing with the fall, lens punch, look-down blend, wheel jitter, wind already in the mix |
| 12 | Cockpit blocky | Boxes only | Bevelled dash profile, hooded binnacle, vents, stalks, door cards, seats, rounded wheel rim with hub and horn pad |
| 13 | Spec's open items | — | Peristalsis on the flesh, potholes and rail loss by lap, stalactites, a rear world pass into the mirror, a 1570 × 1600 m Gerstner patch |
| 14 | Gullet walls a cream wash | The headlamp knee capped luminance at 0.55 before the exposure: 0.32 in the gullet, which the ACES fit puts at 0.8 sRGB, flat across the whole near wall | Knee at 0.2·2^−EV; lamps 1600 so the road keeps its light |
| 15 | White plane at the end of the throat | The sea's 90 m funnel came back up through the tube where the ceiling goes under; every displaced surface must | The pit is a fragment discard, no displaced surface |

## Revision 3 — Δ scans, and the red under the road

- **Materials.** The near field is Δ's scans (`delta/`, the loop line's
  library), sampled triplanar in the fragment shaders (`deltaChunk`): rock on
  the faces and spoil on the worn ground (fading back to the procedural colour
  past ~200 m, where a scan would only tile), worn asphalt under the
  binder and ballast on the shoulders, the grass scan in the heath and the
  cliff-top turf inside ~160 m (its blades over the field's own hue), the sand
  scan on the beach, shuttered concrete, spalled
  concrete or brick on the towers, timber, sheet, steel, concrete and rock on
  the props. The material arrays sit on texture units 5–7 for every lit
  program (`bindLit`); the renderer is not ready until they are.
- **The red.** From the second lap the road's cracks open wider every lap and
  the cracks and potholes glow red — bright enough in red alone to clear the
  bloom threshold — and the composite drags that glow up the frame as shafts
  (`uRedRays`: nothing on the first lap, 1 by the middle of the second, up to
  3 by the fourth).

## Revision 4 — the landscape facelift

The outdoor sections read as smooth lime slopes with a few trees, the horizon
was the hills' own edge, and the coast road never showed the sea. What changed:

- **The fields** (`fields.ts`). The valley is a patchwork on a rotated grid:
  columns 88 m wide (`FIELD_W`) cut into rows of 55–130 m, every border wobbled
  (6 m on the columns, 9 m on the rows) so it reads as a hedge that grew. Each
  field is one crop by hash: pasture, mown hay in 2.6 m stripes, wheat with
  tramlines every 18 m and the wind going over it in waves, ploughed furrows,
  drilled rows, and the odd rapeseed field. A grass margin runs inside every
  border. Farmland is `farmWeight`: gentle ground (n.y 0.9–0.965) below
  `FARM_TOP` (62) and west of `FARM_EAST` (320). The layout and the mask are
  written once in TypeScript and emitted as GLSL from the same constants, and
  the hash is the same arithmetic in both on small integers, so the painted
  borders and the hedge geometry agree.
- **Stripes fade by `fwidth`**, not only by distance: furrows a metre apart
  aliased into corduroy on a slope long before the distance fade reached them.
- **The hedgerows** are one world-space strip mesh along every field border in
  the near field (`hedgeStrip` in `props.ts`, about 33k vertices): a rounded
  1.9 m bank whose height and girth wander, tapered into the ground at its
  ends, broken by roads (`spineHits`) and by a gate in roughly one stretch in
  sixteen, with a tree grown out of it about every thirty metres. Prop material
  13 (`HEDGE`) is a solid leaf bank with a clump-scale normal and the canopy's
  wrapped sun term. One draw call; instancing bushes would have been a million
  triangles.
- **Above the farms**, heath (olive grass and heather in patches) from 25 m up;
  coastal turf on the cliff-top; woods as dark crown clumps on the far slopes,
  only past 220–420 m, where painted crowns read as forest.
- **The range** (`mountains` in `geometry.ts`): west, north and south of the
  near field, ridged and up to about 600 m, kept at least 150 m inland of the
  coast wherever it runs. The near field is untouched. Rock from 200–340 m up,
  snow from 400–470 m where the ground is flat enough to hold it, and, because
  the far mesh's 60 m cells cannot carry relief, gullies down the fall line and
  strata across it in the terrain shader past 400 m.
- **The coast** (`COAST` knots). The coastline came in from forty metres off the
  coast road to about twenty between z 280 and 470 (the knots from the lip south
  and from downtown north are unchanged, so the fall and the plaza are not
  touched), and the cliff-top falls away over its last 45 m to a brow 30 m
  down. The corridor pull eases off over the brow (`0.8 · smoothstep(cx − 24,
  cx − 4, x)`), or it holds the brow up level with the road. Before, the level
  shelf stood a metre or two above the road, walled the sea off up to the
  horizon, and the sea was only ever 90° to the side, behind the door. The
  coast's two tree clusters moved inland.
- **The key light is unchanged**; nothing in the lighting, sky, sea, city,
  gullet or cave moved, and nothing in the route.

## Revision 5 — the cinematic pass

The ride had the shape of a film and the look of a test scene. What changed,
section by section; nothing in the route, the speeds, the bank or the lap
rules moved.

- **The maw** (`maw.ts`, `shader/maw.ts`). Three rows of fangs per jaw (13, 22
  and 32, from 9–17 m down to 2.5–4.5 m), each a curved cone bending back down
  the throat, a tenth missing and a tenth snapped short, on lips lumped and
  ridged instead of turned. Three rings of teeth down the throat at 12, 27 and
  44 m past the mouth, pointing in and down, kept short over the floor so they
  clear the car's line, grinding round in alternate directions. An anglerfish
  lure: a knuckled stalk from the crown arched out over the mouth, off the
  fall's line, with a bulb of living light that pulses and sways on the stalk.
  Sixteen strands of slime strung between the inner lips (`strandVert`), each
  anchor carried by its own jaw so the strands stretch and thin as the mouth
  gapes. The hide is plated, scarred and crusted, near black and wet, with
  photophores pulsing in a wave toward the mouth, and seven eyes a side, three
  of them on the crown where the falling car looks, burning, slit-pupilled,
  twitching and blinking out of step. Flesh is veined and breathes.
- **It moves.** Once risen it snaps at the air while it waits (a sixth power of
  a sine at 2.6 rad/s, 0.32 rad, only while the jaw is shut); the jaw always
  trembles; in the last of the fall it lunges 0.16 rad wider; and through the
  fall the head heaves up out of the sea to meet the car, `9 · sin(π·open) ·
  (1 − open)` metres, which is zero at both ends of the fall, so the throat is
  where the arc lands when the car reaches it. Lips quiver in the vertex shader.
- **The water lies level.** The river strip used to start sixty metres past the
  mouth, where the throat is still diving, and was a ramp of water down the
  gullet. It now starts where the spine's grade has fallen under 0.05.
- **Inside.** The headlamps' knee is 0.09·2^−EV (was 0.2) and is a knee, not a
  ceiling: past it the light climbs on a log, so a near wall stands about 3×
  over one twenty metres down the tunnel and the tunnel has depth; as a ceiling
  it lit the whole cave to one level. The fog-coloured ambient floor is 0.12
  (was 0.35). The cave is wet basalt (albedo about 0.045 — the 1.3 EV exposure
  turned mid-grey stone cream) with seams and runs; algae glow along the
  waterline and in colonies up the vault; the lamps throw caustics up the
  lowest 3.5 m of wall off the river, in the cave only. The gullet's ribs are
  ridges in the normal, its veins pulse red toward the gut. The river is black
  water: Fresnel on the dark of the cave, sharp lamp glints on the ripples, foam
  where the current folds; reflecting the algae glow at low angles painted the
  whole river teal, since nearly every ray off it is low.
- **The lens** (`look.ts`; it was `shader/post.ts`). Sun shafts dragged out of the
  bright parts of the picture toward the sun's place on screen (so anything in front of the sky cuts them), flare
  ghosts and a halo gated by how much sun the glow shows at the sun itself, a
  chromatic fringe toward the corners, a grade with teal
  in the shadows and warmth in the highlights and a soft S, a deeper vignette,
  and grain. (The anamorphic streak through every bright thing never fired: it
  keyed on a bloom that the 0.82 bright pass kept under 0.2, and the streak needed
  0.25. It went with the port.) Lap 1's sun at 12° sits just above the windscreen, so the shafts
  belong to lap 2's sunset.
  The streak (shafts, flare and halo, 24 glow samples of four taps each) runs only while the sun is
  on the picture or less than `SUN_FADE` (0.35 of a frame) past its edge, the shader's own fade:
  past that the sun is handed to the shader as no sun (`lensUniforms`), and its branch on `uSun.z`
  skips the streak. Shader text unchanged (`shader-digest` identical). Pixel-identical: the probe's
  16 rows, and film frames 4–484 step 40 at 320×200 against origin/main, decode to the same RGBA.
  Over the walk (1041 half-second samples, 0–520 s) the gate was open in 290 before and is open
  in 211 now; the 79 skipped only now are 35.5–48, 74–74.5, 78–79, 211.5–222, 246–247, 250–250.5,
  373.5–382.5, 406.5 and 410.5 s. Film frame 44 is one of them, and is still identical.
- **Downtown.** The speckle on every tower was the instance seed, interpolated
  across the face: perspective interpolation of a constant is not exact, and
  every hash of it (glass or masonry, cell size, lights) flickered per pixel.
  It is `flat` now. The window grid is filtered by its own footprint
  (`fwidth`) to the facade's average; curtain-wall panes are each bowed their
  own way; masonry has spandrels and ledges; blinds, until the panes are too
  small to carry them; lit shopfronts at street level (metres from
  `vFacade.y` — `vH` is a fraction of the tower); window lights only from dusk
  (the old 15 % floor lit windows at noon). The Δ scan on the masonry gives way
  between 10 and 35 m, where it would alias.
- **The car has a floor**: carpet and a toe board under the dash. Looking down
  in the fall showed the sea through the footwell.

## Revision 6 — the undertow, and laps that are not the same lap

- **The undertow is shorter and has places in it.** The current runs at 17 m/s
  (was 13) with a ±20 % surge (was ±12 %): lap 1 is about 185 s, thirteen
  seconds off, all of them in the cave. Halfway along, the tunnel opens into
  the **glow-worm cathedral** (`CHAMBER` in `maw.ts`: centred 470 m past the
  mouth, 75 m each side, the ring 3.25× as wide and 1.3× as tall at its
  middle), its vault a starfield of glow-worms over the black river. Wide, not
  tall, because the cave is only a few metres under the seabed. `tubeWidth`
  replaces the fixed 1.15 everywhere the ring's width is used: the sweep, the
  water strip, the terrain carve and the stalactites. At 800 m the car goes
  through a **waterfall** (`buildFalls`, `fallsFrag`): a curtain across the
  tunnel poured in strands at their own speeds, white water churned on the
  river under it, and the windscreen soaked with drops for the forty metres
  either side.
- **Every lap is its own place.** The seasons turn: summer, then autumn, then
  the land is dead, ash and scorched black with embers breathing in it, the
  hedges and woods burnt and the trees stripped to charred trunks (the shadow
  pass strips them too). The weather turns: rain from the second lap (streaks
  in the air, drops sliding down the glass and bending the view, the air
  thicker and greyer), a storm on the third (flat grey light, lightning
  whiting the frame out in a double flicker). And the fish digests its cave:
  from the second lap its flesh grows back over the rock in patches, and by
  the third most of the tunnel is meat. All of it is a function of `lapF` and
  ramps across the undertow, where none of the outdoor change is on screen;
  the lap seam scans clean (the worst step is the culvert's daylight, 2.4×).
- The tower shaders moved to `shader/towers.ts`; `world.ts` was over the line limit.

## Revision 7 — downtown is massed

The towers were unit boxes: a flat lid, the window grid up to the edge, the
same silhouette two hundred times, and masonry that read as whitewash.

- **One massing mesh** (`towerMesh` in `city.ts`). Its vertices are not
  positions: each names a level (ground, podium top, setback, roof, parapet
  top, plant top, mast top) and an inset (none, podium, crown, parapet, plant,
  mast), and `towerVert` resolves both in metres from the instance, so a
  1.1 m parapet is 1.1 m on a 14 m block and on the 128 m core. Instances are
  16 floats: the fourth vec4 (`iMass`, location 7) is podium height, setback
  height, crown inset, and mast + plant / 10. A part a tower does not have
  collapses to zero height or width, or sinks under the roof.
- **The massing** (`massFor`): a podium of 4.5–7.5 m on 55 % of towers over
  25 m, the shaft inset up to 1.6 m above it; a setback at 60–85 % of the
  height on 65 % of towers over 34 m, the crown inset up to 22 % of the
  narrow side; a parapet with a coping on every roof; a plant room of
  2.6–3.8 m on every roof; a steel mast of 6–20 m on 40 % of towers over
  60 m, with a red obstruction lamp that blinks from dusk. Insets only, never
  outsets, so every clearance against the road is unchanged. A tower held
  down under an overhead road keeps a bare roof.
- **The facades.** Street level is the podium where there is one (shopfronts
  the podium's height). No windows above the roof line; half the towers have
  a louvred plant floor in their top four metres. Masonry is limestone,
  brick, grey concrete or granite by seed, with rain streaks under the sills
  and a damp foot, instead of one cream-to-grey range. Blinds are darker
  (0.12, was 0.2: they read as white tiles), and each lit window at dusk has
  its own brightness and is lit brighter at the ceiling than at the sill.
- The bend, the lean caps, placement and every other section are unchanged:
  the probe moves only on frames with towers in them.

## Revision 8 — the incline is cut

The lift hill climbed a smooth grass embankment the corridor pull laid under
it, with a white verge and nothing else from the valley to the city: no rock
cutting and no retaining walls, which the contract names. What changed
(`cutting.ts`, `shader/cutting.ts`); nothing in the route, the speeds, the
bank or the lap rules moved.

- **One cross-section, swept** along the road on both sides (the left the
  mirror of the right, walked the other way so both faces look at the road):
  from under the verge, down a ditch 0.72 m deep, up the face, a lip over its
  top and a 7 m tail lying on the land behind it. Sixteen points, rings every
  metre, about 13.5k vertices, one draw and one shadow draw.
- **The face height** is a table of knots in metres past the incline's start,
  eased knot to knot: nothing before 10 m, 11 m by 48, 13.5 at 105, 10 at 165,
  6.5 at 196, then 5.8, 4.6 and 3.2 down the walls to nothing at 432 m, where
  the road comes out above the plaza on its piers. Where the height is zero the
  lip and tail sink under the land, so the sweep's ends leave no sheet.
- **Rock to 188 m, walls after.** The rock is battered back 1 in 4.5 and, where
  it stands over 7–9.5 m, benched 1.8 m wide at 55 % of its height. The vertex
  shader pushes the rock face in and out in blocks (two octaves of value noise,
  about ±0.8 m, zero at the foot and the top edge) and the fragment shader
  shades it per facet, as blasted rock breaks. Δ's stratified rock, beds
  dipping along the road, presplit drill traces every 0.9 m surviving in runs,
  seeps and iron stain, scree in the ditch, turf on the bench and the top, and
  paler than the weathered hillside rock because it is fresh. The walls are
  shuttered concrete, 1 in 25, in 7.5 m bays with joints, board marks, a row of
  weep holes at 0.75 m with what they bleed, grime from the coping down, a damp
  foot and a coping. The red under the road shows in the rock's joints and
  between the wall's bays from the second lap; turf turns with the season.
- **The bank rolls the foot only.** The cross-section is in the road's level
  frame like the road; the vertex shader rolls each point by the bank weighted
  `1 − smoothstep(0, 5, u)`, so the ditch follows the road's edge and the face
  from five metres up stays where the land is. On the third lap's 57° the face
  bends; it does not tip out of the ground.
- **The land** (`terrainHeight`, through `SpineIndex.cut`): beside a face it
  stands at the face's top, and the embankment's fall to the natural ground
  starts 4.5 m past the top edge instead of 10 m from the spine (the early
  return moved from 60 to 70 m). Between the faces it sinks 4 m under the road
  and the ditch: by the second lap the bank tips the road's low edge more than
  a metre under the level, and land held at the level came up through the lane.
  It rises only from 0.5 m past the top edge, under the lip, because the 4 m
  cells interpolate between their corners: a rise that began at the foot of a
  vertical wall stood up in front of it as a grass ramp.
- **The poles** stand on the land above the faces, 4 m past the top edge, where
  the old offset put them inside the rock.
- The probe moves only on frames that see the incline: the county road looking
  up at it from 8 s, and the climb. Every frame from the crest on is
  byte-identical. A 0.1 s scan over the crest into downtown, where the walls
  end, peaks at 2.0× its own baseline: motion, not a pop.

## Revision 9 — the coast road's guardrail

The guardrail the contract names was a three-point galvanised band 0.36 m
tall on the *inland* side of the coast road, against the hill, polished to a
mirror (metallic 0.9, roughness 0.38) so it read as a glowing ribbon of sky;
the sea side had nothing between the asphalt and the drop, and nothing was
bent open at the end. What changed (`rail.ts`, `railFrag` in `shader/maw.ts`);
nothing in the route, the speeds, the bank or the lap rules moved.

- **A W-beam on the sea side.** Nine points: flanges, two ridges 85 mm proud
  and a valley, 0.31 m tall with its top 0.73 m over the road, its back plane
  0.95 m past the road edge. Swept at 0.5 m like the road, so the bank LUT
  rolls it with the surface it guards. 3.81 m panels counted from s = 0.
- **Posts.** A steel post every half panel (1.905 m), 1.1 m of it in the
  ground, standing off the beam behind a blockout. Boxes written in the sweep
  layout (rolled by the same LUT); a sweep's normal cannot point along the
  road, so the edge parameter marks them (2 a post, 3 a blockout) and
  `railFrag` shades them from their facets (`dFdx`/`dFdy`).
- **A buried end** at the start: over its first 12 m the beam flares 1.1 m off
  the road and sinks 0.8 m into the ground.
- **Bent open at the end.** Three metres short of the lip the beam turns round
  the end of the road on a 4.2 m radius, runs across it 4.2 m ahead of the
  rail's end and back up the inland side for 9 m to a buried end of its own.
  Across the road a 5.4 m hole is torn through it where the car goes: over 5 m
  either side of the hole the beam is pushed out over the edge by up to
  2.4 m, laid over 0.95 rad about the post foot and dropped, the posts dragged
  with it. The wrap is written in the frame at the rail's end, its arc lengths
  counted *back* up the road from there, so the bank it rolls by is the road
  end's (counting forward would read the fall's table, which grows to 70° on
  the third lap). Its beam is flat shaded (edge parameter 4 plus the distance
  along the W).
- **The material.** Weathered hot-dip zinc, dull grey (albedo about 0.37,
  metallic 0.5, roughness 0.5–0.85): a spangle of crystals, patina and white
  rust, a splice at every other post (the lap, its edge, eight bolts), a bolt
  through the valley at every post, road grime low on the face and the posts,
  rain streaks from the top edge. Rust from the second lap at the bolts, the
  splices and the post feet, across the face by the third. Panels still go
  missing by lap (`hash(panel) < (lapF − 0.7) · 0.22`); the posts stay.
- About 6.5k swept beam vertices and 4k for the wrap and the boxes, one draw and one shadow draw,
  as before. Frames that do not see the coast road are unchanged.

## Revision 10 — the trees are trees

A tree was four smooth ellipsoids on a post, the first thing on screen and the
same balloon 295 times, all of them drawn whole in every pass of every frame,
the cave's included. What changed (`trees/`, `shader/trees.ts`,
`scene/trees.ts`); nothing in the route, the speeds, the bank, the lap rules or
where a tree stands moved, except that the wider crowns drop a few more that
would reach over a road.

- **Four kinds.** An oak (9.4 m, broad, its crown 7.4 m across), an ash (11.4 m,
  upright), a hawthorn (5.3 m) and the leaves of a hedge. Hedgerows and stands
  mix oak and ash by seed; the coast's are hawthorns bent inland by the sea wind
  (`lean`, 0.7 to 1.3, as the square of the height).
- **The wood is grown.** A crown is 8 to 13 lobes set round it by the golden
  angle; 170 points strewn in them pull the branches out of a clear trunk by
  space colonisation (`𐕣/geometry/branching`), 0.42 m a step, thickness by the
  pipe model from 17 mm twigs to a 0.36 m foot with a flare. Bark is plates
  between fissures, with moss low on one side.
- **The leaves are sprays**: quads 0.95 to 1.15 m on trees and 0.62 m on hedges,
  420 to 940 a tree, cut from an atlas of four rasterised once on the CPU
  (512², tone, normal and coverage; the colour is the shader's). Its mips are
  made there too, each level's alpha scaled so as much of it passes the cut as at
  the top, or a crown goes bald with distance. They are lit on the crown's
  roundness and their own relief, darker deep in, and through from behind. On a
  multisampled target the cut edge is alpha to coverage.
- **A hedge is its old bank drawn 14 % smaller**, the dark inside, with a leaf
  bush standing on it every 2 m, out to 150 m.
- **One mesh, no levels that pop.** Limbs are in order of thickness and sprays
  shuffled lobe by lobe; each vertex carries its part's rank and the point it
  shrinks to. A tree at `d` metres draws the share `48 / d` of its parts (at
  least 0.09), the last fifth of them shrinking away, what is left up to 2.4×
  larger so the crown stays full. `treeShare` is one constant set in TypeScript
  and GLSL. A 0.4 s scan of the county road peaks at 1.2× its own baseline, as before.
- **Only what is seen.** Each frame picks the trees for its three passes (the
  picture, the sun's box, the mirror's cone) into one small instance buffer and
  draws ranges of it (`drawInstanceRange`). The sun's pass draws 0.6 of the
  leaves and the mirror 0.35. `CONFIG.quality.tiers[].foliage` (0.45, 0.75, 1)
  is the device's share.
- **Cost**, tree and hedge-leaf triangles over the three passes, counted along
  lap 1: 717k in every frame before; 450k to 540k on the county road now, 170k
  half way up the incline, 50k downtown (tier 2), and 245k at most at tier 0. The leaf
  shader has no noise and no scans in it, where the old crown paid for both.
- **By lap** as before, on the same uniforms: a quarter of the sprays fall in
  autumn and the rest turn at their own pace; the third lap keeps about one in
  twelve, scorched, on charred limbs.

## Revision 11 — downtown stands up

The ramp was the road's ribbon and nothing else, forty metres up with a gravel
verge, no thickness and no parapet; the head of every pier stood up through its
asphalt; and for sixty metres of its last turn (76 to 78 s of lap 1) the car
drove through the end of the incline's embankment, which stood up to 25 m over
it as a paved cliff. The towers' windows were paint on flat sheets, cut off
wherever a corner fell. What changed (`viaduct.ts`, `shader/viaduct.ts`,
`shader/facade.ts`, `shader/towers.ts`, `city.ts`); nothing in the route, the
speeds, the bank or the lap rules moved.

- **The embankment ends where the walls do.** `buildSpineIndex` takes the
  viaduct's span as a `bridge` and leaves the road on it out of the index, so no
  land is pulled up to it. The land runs on 9 m under the girder (`ABUTMENT`) and
  sinks 2.2 m over them: the road goes down from its crest there, and land held at the
  last sample's height stood in the lane. The slope is not paved. Towers on that
  side stand on the plaza now. `viaduct.test.mjs` holds the land under the road
  for the length of the ramp.
- **A viaduct** from 428 m up the incline to 20 m short of downtown's end: a box
  girder 2 m deep with its deck cantilevered to a concrete parapet 0.93 m tall on
  either side, one open cross-section swept every 1.5 m; a steel rail on posts
  every 2.5 m; a street lamp 8 m tall every 28 m on the outside of the turn. The
  parapets rise out of the deck over 9 m at each end. On it the road has no
  gravel, only a gutter of grit, and an expansion joint every 42 m. The piers end
  1.65 m under the road, inside the girder at the first lap's bank.
- **Its concrete** is stained from the top edge and at the joints, spattered and
  scuffed by the traffic on the inside, with reflectors every 8 m; it splits and
  glows from the second lap like the road. The lamps come on with the windows
  (`duskAt`), and light the road and the parapets in pools (`streetLight`).
- **The walls bend.** They are cut into bands (8 below the setback, 4 above): a
  level in `towerVert` may be a fraction. One quad a storey-stack could only lean.
- **The facades have depth.** Whole bays are fitted to each face between solid
  corners, and whole storeys between the street and the roof. An opening is a box
  0.2 to 0.6 m deep: the view ray is carried on to its glass or its side, the sun
  is carried back out for the shadow the wall throws into it. Four kinds: punched
  windows (24 %), masonry piers with recessed spandrels (21 %), ribbon windows
  (17 %) and a curtain wall between fins (38 %), over shopfronts. Behind the
  glass is a room as wide as its bay, 3 to 7 m deep, lit by the window or, from
  dusk, by its ceiling. The glass reflects a skyline as well as the sky.
- All of it fades to the opening's average where a bay is under ten pixels, as
  the window grid did. Four-octave 3D noise went from the tower shader to pay
  for it: the frame costs what it did on software GL (12, 64 and 74 s).

## The attendant

Only in the rear-view mirror, on the county road and the coast road: on the car's boot in the first quarter of the section, in the back seat in the third, nobody in the others (`attendant.ts`). The rules are in `docs/the-attendant.md`.
