# the attendant

One figure is in every journey. A man, or the shape of one: tall, narrow, in a
long coat, his arms straight down and a little too long, standing still and
turned to whoever is looking. Nobody on these routes is anybody, and nothing
in them is the same place twice, so he is the one thing they have in common:
somebody was there before you in each of them, and is still.

He is the motif, not a character. He does nothing, wants nothing that is ever
shown, and is never explained. What he is for is the second look.

## The rules

* **A silhouette.** Black, lit by nothing, no face, no hands. He is only ever
  an outline against something brighter than he is, so every sighting puts a
  light behind him: a lit stair, the place two strips meet, a beam, snow.
* **Still.** Everything else in a journey moves. He does not sway, walk, turn
  or gesture. He is only ever somewhere else, or the wrong size, or not there. He is on a plane that faces the eye, so he is always turned to
  you, and that is all he does.
* **Somewhere the route does not go, or somewhere it has not got to yet.** A
  gallery, a far platform, the other bank, the end of the road, behind you.
* **Not there the second time.** Each sighting has a distance inside which he
  is simply not drawn, so the look that goes back to check finds the place
  empty. Where the picture itself loses him he goes in slices (`tear`).
* **Small, mostly.** A degree or two of the picture for most of a journey: a
  thing a still frame can be searched for. Close only behind you.
* **Never in the sound.** He has no cue. Nothing announces him.
* **The same man.** One outline, `sdAttendant` (`src/packages/glsl/attendant.ts`): a
  signed distance on the plane he stands in, in metres, his feet at the origin
  and the top of his head 1.91 m up. `attendantOn` is that outline on a plane
  through a point, turned to the eye, behind whatever the journey's own
  picture found first. A rasterized journey or a 2D canvas draws the same
  proportions as a path (`drawAttendant`, `src/packages/journey/signalOverlay.ts`).

## Where he is

### In every journey: the lost picture

Every journey ends by losing its signal, and the caption of that
(`src/packages/journey/signalOverlay.ts`) is laid over the picture inside the
tube's pass by its alpha. So he is a hole in the snow: three times as the
signal goes, each time nearer, and never for longer than a quarter of a second
(`attendantAt`, `src/packages/journey/signalLoss.ts`).

| seconds into the loss | for | where | how tall |
| ---: | ---: | --- | ---: |
| 6.5 | 2 ticks (0.17 s) | far right | a fifth of the picture |
| 11.25 | 2 ticks | far left | a third |
| 15 | 3 ticks (0.25 s) | the middle, in front of the caption | two thirds |
| after 20 | 1 tick, about once in 20 s | anywhere | a quarter to two thirds |

Like everything the overlay draws he is a function of the tick, so `?t=` finds
him where he was.

### The veilbreak

In the world, once a lap (`attendant`, `glsl/light.ts` of the journey). The
air is seen only as far as he stands, so a shaft or a strip's haze behind him
is behind him.

| lap | where | until the walk is | what is behind him |
| --- | --- | ---: | --- |
| 1 | on the red stair of the concourse, half way up | 19 m off | the lit steps |
| 2 | in the road, 150 m down the long span | 28 m off | where the two red strips meet |
| 3 | in the road of the brood hall, 10 m ahead, a slip of 0.13 s (`STAND`) | | the clutches' light |

### The other ten

Once a lap at least, from the first lap on, and each time there is something
wrong with it. No two journeys share the trick. The raymarched ones draw him in
the shader (`attendantTorn`); the three rasterized ones stand him up as a quad
against the scene's depth (`src/packages/gl/attendant.ts`), from an `attendant.ts` beside
their scene that says where he is.

| journey | where | what is wrong |
| --- | --- | --- |
| the liminal journey | on the water at the end of the pools | he takes up the same of the picture however near you come, so he is shrinking: knee high at eight metres, then gone |
| the stairwell | THE TURBINE CANYON; THE SHEAR HORIZON | level with the stair, four metres past the rail, on nothing; then in the white mouth of the last tunnel, until he is come up to |
| skybridges | on the deck behind the runner | only in the glances back, and nobody was passed; a metre nearer each glance, six times, then from the start |
| the foundry | past the doorway at the end of the long run, the coolant tier and the gearworks | gone before it is reached, and past the next one |
| the hollow orchard | THE SPORE CATHEDRAL, in the nave | another of him for every five metres walked, up to eight; then none |
| the natatorium | THE DIVING WELL | the underside of the water has his reflection, and there is nobody on the floor |
| the switchback | THE BOARDING PLATFORM, two lamps down | on the other platform with every lamp passed, and still two lamps down |
| the loop line | PLATFORM SIX, behind the columns | a column goes across him and he is not there after it; there is somebody further down |
| the scenic route | the rear-view mirror, on the county road and the coast road | standing on the boot of the moving car; then nobody; then in the back seat |
| the stillwater service | on the breakwater's wall | he stands still and stays 27 m ahead; where the wall has sunk he does not |

Still open, for a later lap each: the bottom of liminal's slide, the last tread
of the stairwell, skybridges as the bridge lets go, the foundry's hoist on the
third drop, the orchard's pods, the seat beside the camera's on the switchback, the
next car of the loop line, the head of the stillwater flume.
