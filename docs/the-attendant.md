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
  or gesture. He is on a plane that faces the eye, so he is always turned to
  you, and that is all he does.
* **Somewhere the route does not go, or somewhere it has not got to yet.** A
  gallery, a far platform, the other bank, the end of the road. Never beside
  the way.
* **Not there the second time.** Each sighting has a distance inside which he
  is simply not drawn, so the look that goes back to check finds the place
  empty. A lap later he is somewhere else, and nearer.
* **Small, then once close.** A degree or two of the picture for most of a
  journey: a thing a still frame can be searched for. Once, late, he is close,
  for a handful of frames.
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

### The other ten: where he will stand

Not built yet. Each of these journeys has its own renderer and its own
baselines, so each sighting is its own change: the outline is shared, the
place is the journey's. The first sighting is a lap in, small; the close one
is on the last lap.

| journey | far | close |
| --- | --- | --- |
| the liminal journey | across the pool hall, on the far side of the water, under the one lit doorway | at the bottom of the glass slide, on the second traversal, where the dark starts |
| the stairwell | on a landing two flights down, at the balustrade, on the second descent | on the last tread before the fall, his back to the drop |
| skybridges | behind the glass of a tower's lobby level, one lit floor among dark ones | on the far end of the bridge as it lets go, and he does not fall |
| the foundry | on the gantry over the furnace floor, against the melt | in the hoist car's doorway on the third drop, as it passes a landing |
| the scenic route | at a lay-by, beside a parked car that is the same as yours | in the rear-view mirror, in the back seat, for the frame the road leaves the cliff |
| the hollow orchard | between two trunks, where no lantern is, darker than the dark | among the pods on cords, hanging the right way up |
| the natatorium | on the diving platform, over the deep end, at the edge | under the water, standing on the pool floor, looking up as the walk wades over |
| the switchback | on the boarding platform as the cart leaves it, and again when it comes back round | in the seat beside the camera's, for one bend |
| the loop line | on the platform of the station the train does not stop at | in the next car, through the gangway door's window |
| the stillwater service | on a pier out in the sea, too far to have got there | at the head of the flume, where the ride was got on to |
