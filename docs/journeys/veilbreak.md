# the veilbreak

The last level. A city under a storm that is not weather: the cloud over it is
a skin, the veil, and it has been cut. Pale light comes down through the cuts
in shafts, and so does everything else. You walk the ring that is left of the
city three times. The first time it is a city: columns, cables, mooring
posts, grave markers, towers, a pipe round the ring road. Each time round
there is less of it (the towers lean, sink and are bitten through, the red
strips go out run by run, every floor stands deeper in seepage, a black tide
comes up from under all of it, and what the black takes swells and runs) and
more of what stands in it turns out not to be what it was taken for. A column
has bowed. A cable has let go of the deck. A marker is not where it was. By the
third lap they are what they were all along. Something walks in the city
too, and is never seen: its footfalls shake the ground and nothing else of it
does. And the picture loses its way: the horizon tilts, the lens will not
hold its length, the view turns over for a moment and a place is lit in another
place's colours. At the end of the third lap the walk stops where it began and
the picture comes apart. Static comes up out of the tide over everything and
goes white, and out of the white a scan resolves a clean white city of needles:
the walk is on the top terrace of one of them. A few seconds of that, and the
sky over it tears, black and violet; what was behind the veil the whole way
comes through the tears, and the picture is moshed to pieces.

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
| hold | 27 s of ending before the signal's clock starts | `VEILBREAK_HOLD` (`FINALE_HOLD`, `finale.ts`) |
| eye | 1.72 m, swaying up to 1.35 m across the route | `EYE`, `uEye` |
| gate | the heading changes 26 m before a chapter's band | `GATE`, both sides |
| march | 150 m; past it the air has closed over everything | `T_MAX` |
| veil | 110 m up | `VEIL_Y` |
| light | from (-0.3522, 0.7547, 0.5535): above, ahead, a little left | `SUN` |

The heading counts hours and no laps (`numbering: 'HOUR'`): the first chapter
is VI, each one after it the next hour round a clock's face (`hourOf`,
`timeline.ts`), so the eighteen chapters and the stop run VI to XII, I to XII,
and the walk stops on the second XII. The hour is the pre-title, drawn above
the name ("at VIth hour": `pretitleText`, `label.ts`, where the "th" is literal
for every number), and the numeral is no part of the name. Each hour has its
own name (`VEILBREAK_HOURS`): the same place is called something worse every
time round. The numeral in the table is the hour; the lower-case names are
what the code and this page call the places.

| place | first time | second | third |
| --- | --- | --- | --- |
| the red concourse | VI · A RED ROOM HOLDING ITS BREATH | XII · THE PILLARS LEARN TO BREATHE | VI · WE WERE WALKING INSIDE ITS RIBS |
| the ring road | VII · THE GROUND FORGETS ITS WEIGHT | I · A SKY HUNG HEAVY WITH HOUSES | VII · THE SLEEPER ON THE ROOFS WAKES |
| blackwater quay | VIII · A TIDE WITH NO MOON TO ANSWER | II · WHAT IS MOORED BELOW IS DREAMING | VIII · A HARBOUR OF MOUTHS, SINGING |
| the brood hall | IX · A LULLABY FOR THE UNBORN | III · SHELLS AS THIN AS EYELIDS | IX · DOWN THE THROAT OF THE HOUR |
| the long span | X · THE LONG WAY OVER NOTHING | IV · THE CABLES UNCLASP THEIR HANDS | X · ALL THAT HANGS REACHES FOR YOU |
| the mourning | XI · A GARDEN OF PATIENT STONES | V · THE STONES HAVE TURNED TO LISTEN | XI · THE MOURNERS WERE NEVER STONE |
| the stop | | | XII · NO HOUR ANSWERS TO ITS NAME |

A chapter's speed is its own, eased (`approach`, 0.9 s), breathing by a few
percent, a fifth slower once the tide is over the floor, and 0.42 of itself
while the shelf is coming down (below); in the last metres the walk creeps to
its mark. So the position is an integral, and the times below are what the
simulation gives at 1x: the instant each heading changes.

| chapter | length | speed | lap 1 | lap 2 | lap 3 | what stands there | what it turns out to be |
| --- | ---: | ---: | ---: | ---: | ---: | --- | --- |
| the red concourse | 168 m | 6.4 | 0:00 | 2:35 | 5:12 | a hall 50 m wide under a roof with a barred skylight to a cell, a colonnade of round columns with capitals under an arcade, galleries, a red stair | a third of the columns, which bow between the floor and the roof; stalks through the skylights; from the second lap a watcher by a column and one at the head of the stair |
| the ring road | 192 m | 7.6 | 0:27 | 3:01 | 5:38 | a deck between towers, red strips on its parapets; on the left of its first four cells a wall of the ground on edge with a shelf of it out over the road, the pieces that have come off it adrift, and a tower let down out of the veil over the first cell | the pipe round the road, which is a coil and is going somewhere; the dark length along three roofs, which wakes and raises two eyes on stalks that look out over the city to the horizon, away from the road and slowly along it and back (`colossusGaze`), and never at whoever is on it; what is let down from the veil over the road, lower every lap; in lap 2 the shelf lets go (3:04), takes the left of the road, and five arms come up through the gap, which stay |
| blackwater quay | 168 m | 7.0 | 0:53 | 3:30 | 6:04 | the quay's lip, bollards, sheds, gantries on round legs; the sea to the left; its end heaped up against the brood hall's berm, with a hole at the top | the mooring posts, a line of them in the sea, which are stalks as tall as the sheds; the hoist cable under every gantry; the arch over the way; loops rolling far out, from the second lap |
| the brood hall | 144 m | 5.6 | 1:16 | 3:54 | 6:28 | a bore of 7 m radius, ribbed, torn through at the crown; the way in is down a chute from the hole at the top of the quay's heap; a toothed bulkhead at the far end | a clutch in every bay it has taken; from the second lap, slugs coming the other way; and over the walls, the crown and the floor either side of the walk everything that crawls (knots of maggots, leggy roaches, leeches, centipedes, ticks), more and bigger every lap |
| the long span | 192 m | 8.0 | 1:44 | 4:21 | 6:56 | the deck again, over nothing, between two pylons of octagonal shafts with pointed arches | the hangers, a cable a side to a cell from the deck's edge into the veil, which let go of the deck and hang; stalks up both sides from the second lap; a coil climbing each pylon |
| the mourning | 168 m | 6.2 | 2:08 | 4:45 | 7:22 | a plaza, an avenue of stelae on two steps, with shouldered tops and a lancet sunk in each broad face, a pale spire ringed twice, and between them four files a side of carved grave markers a head shorter than the walk, each on its plinth; its air is the darkest of the open chapters | four stelae in ten, which sway; the markers, which are the congregation: people under a wet black shroud, too tall, with heads, shoulders and arms to the knee, who breathe, sway, turn head and body apart and bend to the walk as it passes; they have no faces, no masks and no eyes, and are black, without shine: silhouettes; and one to every 11.2 m does not keep to its file (the wanderers, below) |

The walk stops at 7:56 (476 s), and the heading then reads XII · NO HOUR ANSWERS
TO ITS NAME. The static comes up at 8:04, the white city is there at 8:09 and
its sky tears at 8:13 (the ending, below). The signal's clock starts 27 s after
the stop (`VEILBREAK_HOLD`), at 8:23; the picture begins to go
`CONFIG.signal.graceSeconds` (8 s) after that, at 8:31, and has gone
`rampSeconds` (15 s) later, by 8:46.

Eleven glances turn the head as things come up (`GLANCES`, `kinematics.ts`): each
is a Gaussian in distance, so the look goes out to a thing and comes back as it
passes, and one near the seam closes across it. The footfalls of what is never
seen shake the camera: its pitch by up to 0.011 rad, its roll by 0.009 and its
height by 3 cm, scaled by `0.3 + 0.7 rot` and gone within 5 s of the stop.
The shelf's fall and a broken floor turn the head as well (below).

## The three laps

Everything below is a function of laps walked (`u` = laps / 3), in
`timeline.ts`, evaluated by the simulation and uploaded. The shader mirrors
none of it.

| what | curve | lap 1 starts | lap 2 starts | lap 3 starts | the stop |
| --- | --- | ---: | ---: | ---: | ---: |
| rot (`uRot.x`) | `u` | 0 | 0.33 | 0.67 | 1 |
| the tide (`uRot.y`), m against the floor | `-14 (1 - u)^2.2 + 0.4 u^8`, and `smoothstep(1, 9.5, ended)^1.5` more in the ending, to the chest | -14.0 | -5.7 | -1.2 | +0.4 |
| seepage (`uRot.z`) | `1 - exp(-1.2 laps)` | 0 | 0.70 | 0.91 | 0.97 |
| collapse (`uRot.w`) | `u^2` | 0 | 0.11 | 0.44 | 1 |
| how far the picture has lost its way (`uLost`) | `0.72 smoothstep(0.08, 1, u)^1.6`, and 0.28 more over the first 22 s of the ending; none of it while the finale's picture is still (`stillAt`) | 0 | 0.05 | 0.41 | 0.72 |
| the footfalls of what is never seen | every 11 s, to every 6.2 s | | | | still |
| lightning | 0.06 strikes a second, to 0.3; seven in ten strike again 0.13 s after, and four in ten of those a third time at 0.31 s | | | | |

What the rot does: the veil fractures (three of its cells in ten have an open
tear at the start and eight in ten by the end, longer and wider, and every one
of them rips on as the walk goes: below); the black takes the city (below); strip runs die
(`stripOn`: a run about to go stutters first, and the ring road's left strip is
gone where the road is; the mourning's go out all together the second time the
walk comes to the stones, and flicker from then on: `mournOn`, below); windows go out; the air takes on violet and thickens
by 45 %; the light through the tears goes from cold white to a sick
magenta-white (`SUN_CLEAN`, `SUN_ROT`); the film hardens, drains and closes its
corners (`look.ts`). Drips: the concourse's arcade drips from its soffit and
the quay's gantries from their beams, in threads with a drop on the end of each
(`sdDrips`, `glsl/threads.ts`: a slot every 1.1 or 1.3 m, more of them filled and longer every
lap, to 4.5 and 7 m), and every tentacle that hangs drips from its tip (below).

The black is a coat, not paint (`glsl/goo.ts`). From `rot` 0.1 (`GOO_FROM`)
`gooField` says where it has taken what the city is built of, stone and
facades: two slow waves and the height off the floor, read a little higher in
runs along a wall, so that it comes up from the foot of everything and hangs
down in tongues that work lower. It has taken a place where the field is over
`gooEdge`, `0.98 - 0.8 rot`: next to nothing at the start, nearly all by the
end. There it is a coat of `0.08 + 0.17 rot` metres, in lumps that heave by 30 %
(`gooThick`: to a third of a metre by the end). The map swells by it
(`gooSwell`), so a wall bulges and sags and the march meets the coat and not
the stone; the shade draws what it is, a jelly (`gooCoat`): thin, a stain of the surface under it, half as bright;
from 0.1 m deep, black and wet (gloss 0.93); and at its thin edges and where
the eye grazes it, it lets a little light through. It has no colour of its
own: no violet in its stain or in what it passes, and it does not answer the
lightning; nor does anything wet give back the veil's veins (`veilAt`), so no
wall is waved with violet. And it is drawn as patches only near to: from 12 m
its edge goes soft, and by 40 m it is a faint darkening with no edge and no
shine, or everything a little way off is blotched with it. The coat is a
field the map and the shade both ask, so the swell and the colour agree.

The tide crosses the floor late in the brood hall of the third lap. From there
the walk wades.

### What wakes

Nothing that has come through is to be seen as what it is on the first lap. It
stands in the city as a part of it, and each such thing wakes on its own eased
threshold, never suddenly: posture first, flesh second.

| what | value | where |
| --- | --- | --- |
| how far a thing has woken (`live`) | `smoothstep(0.3 + 0.3 h, 0.66 + 0.3 h, rot)`, `h` its own number in 0..1: the first stir as the first lap ends, the last are awake at the stop | `wakeOf`, `glsl/foundation.ts` |
| posture | `smoothstep(0, 0.6, live)`: it leans, bows, wanders, sways | `sdLimb`, `addStanding`, `sdColumn` |
| flesh | `smoothstep(0.45, 1, live)`: it tapers, ribs, rounds, grows, and its steel or stone turns to skin from patches | `fleshOf`; `shade` |
| shyness (`gShy`) | `1 - smoothstep(0.62, 0.84, rot)`: all of the second lap, gone a third into the third | `shader.ts` |
| what is looked at | a woken thing's motion is scaled by `1 - gShy smoothstep(0.8, 0.94, c)`, `c` the cosine between the gaze and the way to it; a stalk or a limb keeps half of its sway and wave (`0.5 + 0.5 unseen`) whatever it is looked at: while they hide, things move most at the edge of the picture and are slower in the middle of it | `unseen`, `sdLimb` |

So the second lap is posture (a column that was straight, a cable slack where
it was taut, a marker leaning) with flesh on the earliest few by its end, and
the third is flesh. A woken stalk or limb is an octopus's arm (`sdLimb`,
`tentacleAt`, `glsl/creature.ts`): it tapers smoothly to a thin tip; it sways on a
slow clock and a smaller wave runs down it to the tip (in the last 18 m of it,
0.4 m at most); and it has started to follow. It leans toward the route (to
`near` metres of its line, three tenths of its length at most) and along it
toward the walk (all of it from 6.7 m off, 3 m and a quarter of its length at
most), so its tip swings round after the walk as it passes. Beyond 70 m of the
walk a clock of its own says how far, so some lean in and some do not; from
30 m in, every one leans all the way. From 14 m to 8 m off, nothing is let
stay within 3.8 m of the route's line below 2.5 m up (less the higher, and
nothing from 7.5 m up); and on a twitch (`gJump`) it is taken up to 0.6 m
aside. The bound is 0.47 (slope 1.84); every chapter's arms keep within 9.9 m
of their cell's middle along the route, so the ring road's stand at most 1 m,
the quay's 1.5 m and the span's 2 m off it. Its skin is one dark wet colour,
paler on the side that faces the route, and on that side two rows of round
suckers run down it, smaller toward the tip and seen from 12 to 34 m. A hanging
one has a drop at its tip (`sdDrip`): a thread swells a drop, which lets go,
falls and is gone, on a clock of 3.4 to 6 s of its own; the concourse's
skylight stalks, the ring road's let-down stalks, the quay's hoists and the
span's hangers all carry one.

From the second lap they have spun, and what they spun has been taken as a
fungus takes (`sdWeb`, `sdOoze`, `glsl/threads.ts`): growths, here and there.
A growth is a fan of cords in a plane, lumpy along their length and thickest
where they are made fast (17 cm, to 5 at the free end); between them a lace, a
thin flesh in rows 0.44 to 0.46 m deep of two cells to a sector, each cell with
one hole in it, the hole's rim rolled thick (1.4 cm of flesh, 4.4 at a rim), no
two holes a size, and the cells looked up 11 cm out of true so that the holes
do not stand in ranks; where a cell is torn (its number says) its hole is
nearly all of it, and what is left between such holes is a net of strands, as
a stinkhorn's veil is; the flesh ruffles 7 cm off its plane; along the free
edge a cord hangs slack from spoke to spoke, bowing in toward the hub by a
quarter of its half-length; and on four in ten of the places along a cord
something has fruited, a cap of 6 to 15 cm and a smaller one beside it. The
plane is bent (`webBend`: 0.14 to 0.16 m either way, a turn in 4.5 m, and the
hall's hangs 0.35 m lower at its free edge), and as the walk comes a growth
fills toward it like a sail (0.6 m at most). It drips: from the free edge,
slime, a slot every half metre along it with a thread or with none (more of
them with the rot), each a thread of its own length that thins to its end and
swells a bead there, which lets go, falls and is gone, on a clock of 2.6 to
5.6 s. Nothing of it is finer than a pixel where it is. The cords are the
colour of old rope, fibred; the lace paler, spotted where it rots, and lit
through at its rims; a cap ochre on top and pale under; the slime brown and
clear; and all of it has a cold green light of its own, as rotten wood has,
breathing, most under the caps (`M_BONE`, tag `y` 2 to 5: a cord, a cap, the
lace, the slime).

| where | what | how many |
| --- | --- | --- |
| the quay's gantries | one in each top corner: hub in the corner, made fast down the leg and along the haunch, five to seven sectors, 5.4 to 6 m out, its free edge 6.6 m up at the lowest and torn most there; its slime hangs under that edge, 1.2 m of thread at the most and a drop that falls 2 m | `rot` past `0.36 + 0.45 h`: two or so of seven in the second lap, nearly all in the third |
| the brood hall | across the crown midway between two ribs, made fast to the shell, its hub on the walk and torn out of it (3.9 to 4.4 m of it gone, and three cells in four torn along that inner edge), seven to nine sectors over the upper 140 degrees, 2.4 m up at the lowest; its slime hangs from the inner edge over the middle of the bore, 0.9 m of thread and a metre's fall, none of it under 2.6 m over the walk | every other bay from 18 to 126 m, `rot` past `0.4 + 0.75 h`: one or two in the second lap, five or so in the third |

What is not architecture comes late or small: no watcher, no slug, no loop in the sea, no eye on the roofs and nothing standing between
the far towers in the first lap; the coil is arches over the road, built,
until `rot` 0.3 to 0.6 (a rib of dressed stone, square in section, 0.84 of
its thickness each way with its arrises rounded, every other voussoir a
twentieth proud of the next, no two a tone and the joints dark: `sdCoil`'s
`stone`, and the quay's arch over the way the same), and then it rounds,
goes dark and wet from patches, and screws round the road at 0.035 rad/s
(`CRAWL`, integrated by the simulation as `uCrawl`).

The thing on the roofs does not look at the walk. Its two stalks rise from its
head (0.6 and 0.42 of its half length) and lean the way it looks, out over the
city to the horizon and slowly along the road and back (`colossusGaze`: about
60 degrees off the road's line to 85, on 57 and 22 s), and the slit of each
eye is where that is and not on the lens.

The standing have no faces. Once one is flesh it is a silhouette: black (0.08
of the light it stands in comes back from it), without shine, and with no mask
and no eyes (`M_GOO`, tag `y` 4). And one to every 11.2 m of the avenue does
not keep to its file (the wanderers, `broodMourning`):

| what | value |
| --- | --- |
| its clock | 8 to 14 s, its own; in its place for the first 0.42 of it, away until 0.94, and back |
| where it goes | between the files: half stand 0.3 to 1.8 m off the middle of the way, half walk across it, 2.7 m one side to 2.7 m the other, in 4.2 to 7.3 s |
| how it goes and comes back | in no time: for about a tenth of a second it is in both places by turns, 24 times a second |
| how far off | only between 24 to 27 m and 130 m ahead of the walk: one that is in the way as the walk comes that near is back at the edge, by the same glitch |
| which | of the two middle rows of its block, the file second or third from the way, on one side; none before 11.2 m in, and only one that is flesh by more than 0.3 |

The mourning's lights are on the first time round. The second time the walk
comes to the stones they go out, all at once, 6 m in, and stay out for 22 m of
walking; from then on, and all of the third time, they flicker: out for spells
of a second or so (four tenths of the time), and in between on and off seven
times a second (`mournOn`, `glsl/light.ts`: the strips, what they light and
their haze).

### The slips

Nine times the picture is wrong for a few frames and then is as it was
(`SLIPS`, `kinematics.ts`). Each begins when the walk passes a mark, so a seek
lands on it; where it is, is fixed when it begins (`uGlitch`: which, how much
of it is on, its number, its age; `uSpot`: where). Each sets `uJolt` to 1, which
the glitch pass answers (below).

| at | chapter | what | for |
| ---: | --- | --- | ---: |
| 1:08 | the quay, lap 1 | a teal eye opens in a shed's wall, 30 m ahead, 4 m across | 0.13 s |
| 2:26 | the mourning, lap 1 | one marker stands 1.5 m nearer the way | 0.1 s |
| 2:51 | the concourse, lap 2 | one column stands 1.1 m nearer the way | 0.1 s |
| 4:11 | the brood hall, lap 2 | an eye in the bore's wall, 13 m ahead at head height | 0.13 s |
| 5:06 | the mourning, lap 2 | a marker 1.7 m nearer, twice | 0.26 s |
| 5:32 | the concourse, lap 3 | an eye in the wall over the gallery | 0.16 s |
| 5:58 | the ring road, lap 3 | an eye 8 m across on a tower's face | 0.16 s |
| 6:44 | the brood hall, lap 3 | the attendant, in the road, 10 m ahead | 0.13 s |
| 7:48 | the mourning, lap 3 | every one of the standing is turned to the lens | 0.2 s |

The attendant (`docs/the-attendant.md`) is in this journey once a lap: on the
red stair until the walk is 19 m off, far down the long span until it is 28 m
off, and then as a slip (`STAND`): in the road of the brood hall, 10 m ahead,
for 0.13 s at 6:44 on the third lap.

An eye is drawn in the wall's own plane by `shade` (`wallEye`: lids, a fibred
teal iris, a slit, its gaze on the camera) on whatever upright face of stone
or facade is within 7 m of the spot along its normal, and lights the wall
round it. A jump moves one column (`sdColumn`) or one marker, asked alone
through a ball (`broodMourning`). Two more come with a slip's jolt: a roach
on the glass (below).

### What walks on the glass

Twelve times something is on the lens itself (`VISITS`, `insects.ts`): a
housefly, seven millimetres on a laptop's screen (`LENGTH`, a 0.032 of the
picture's height), or a roach of eleven (0.05). Each comes when the walk
passes its mark and is then a pure function of its age, walked out from its
number every frame, so a seek lands on it. None comes in the concourse.

| at | chapter | what | for |
| ---: | --- | --- | ---: |
| 0:36 | the ring road, lap 1 | a fly | 7.5 s |
| 1:32 | the brood hall, lap 1 | a roach | 5.5 s |
| 2:20 | the mourning, lap 1 | a fly | 8.5 s |
| 3:12 | the ring road, lap 2 | a roach | 5 s |
| 3:43 | the quay, lap 2 | a fly | 7 s |
| 4:32 | the long span, lap 2 | a roach, with a jolt, gone in a frame | 2.3 s |
| 5:08 | the mourning, lap 2 | a fly | 8 s |
| 5:48 | the ring road, lap 3 | a fly | 6.5 s |
| 6:08 | the quay, lap 3 | a roach | 5 s |
| 6:49 | the brood hall, lap 3 | a fly | 7 s |
| 7:13 | the long span, lap 3 | a roach, with a jolt, gone in a frame | 1.9 s |
| 7:42 | the mourning, lap 3 | a fly | 6 s |

A fly lands out of the air in front of the glass along the way it faces
(0.45 s), sits while its wings settle, then turns on the spot, darts (0.07 to
0.16 of the picture a second), stops, and again; a stop of more than 0.7 s is
often spent cleaning, its front feet up at its head, rubbing. 0.6 s before its
time it takes off toward whoever is looking and is gone past them, bigger and
out of focus as it comes off the glass, and the soundtrack hears it only then.
A roach runs in over the top or the bottom edge, faster (0.3 to 0.55 of the
picture a second) and with its feelers held out ahead, wanders, sweeps them
while it stands, and runs out over the nearer edge. Where they turn is kept
0.55 of the picture's height from the middle across and 0.4 up and down.

The simulation hands over a pose (`uBug`: where, the way it faces, the strides
walked; `uBugPose`: its kind, its pace, its cleaning, its lift), and the lens
pass (`lens.ts`, below) walks its legs out of it: a tripod gait, the front and
hind legs of one side stepping with the middle leg of the other, half a
stride apart, a foot on the glass staying where it is while the body goes
over it, then swinging forward; the tarsus lies along the glass and the knee
is found from the thigh and the shin, bent out to the side.

## The ground that lets go

The left of the ring road's first four cells is a drop sixty metres wide and,
across it, a wall of the ground on edge (`sdCliff`, `glsl/cliff.ts`), asked
whole while a sample is in those cells; everything of it stands `CLIFF_OFF`
(60 m) further out than it would at the road's edge, so what it does is seen
across the drop, toward the horizon, with the city beyond it. It stands 50 to
68 m (`cliffTop`: three triangle waves, `tri`), its face 70 to 79 m left of
the road's middle and leaning over 0.08 a metre, and is at full height from
10 m in to 10 m from its end (94 m into the band). On it is a shelf
(`sdShelf`): a slab with a flat top at 62 m (`SHELF_TOP`) and a sole at 42 to
45 m (`SHELF_SOLE`), from inside the wall out over the drop to a ragged lip
63 to 66.5 m left of the middle, from 27 to 86 m into the band, asked through
a box. Under it hang spikes, one to a cell of 4.2 by 4.4 m, none within
68.4 m of the middle, four to 14 m long. It stands between the drop and the
tears (`shelfLight`): until it falls its shadow lies across what is under it. Everything cut to
a triangle wave is a distance divided by the bound of its slopes (1.42, 2.55,
8.06 at the wall's ends; 1.52, 1.29, 1.24 on the shelf). Rock is `M_STONE` with
a 1 in its tag: bedded, cracked through (`crackle`, the gap between the two
nearest of a field of scattered points) and lit violet in runs of its cracks and
under whatever of it is adrift; the spikes are paler the further down they go.
Five pieces to a cell, 1 to 5 m across, hang across the drop between the
wall and what hangs over the road, turning, each asked through a ball,
further along every lap (`sdChunks`). Over the first cell a tower is let down out of the veil from `rot`
0.24 to 0.5, to 28 to 38 m over the road and 9 m lower by the end (`hungAt`,
`sdHung`: a box with two setbacks and an eleven-metre spire as the lowest of it,
leaning, most of its rooms lit). Over the other three cells the shelf is in the
way, and they are let down only once it has gone.

The shelf lets go as the walk passes a mark: 206 m into lap 2, 12 m into the
ring road's band (`VEILBREAK_FALL`: 3:07, 186.6 s at 1x). `uFall` is the seconds
since, and the shader reads every part of the fall from it. Nothing of it goes
at once: the shelf comes down in five blocks, the road after it in plates.

| `uFall` s | at 1x | what |
| ---: | --- | --- |
| 0 | 3:07 | the count starts and the soundtrack cracks; the walk slows to 0.42 of its speed until 5 s (`FALL_SLOW`), and the eyes go out across the drop and up to it: 0.5 rad to the left on top of the cliff's glance, nearly a radian in all, where the shelf's middle is |
| 0 to 0.8 | | it cracks (`FALL_CRACK`): a shudder of 5 cm, a violet line along the wall where its sole joins it, and the four faces it is about to break across (`blockCut`, 11.8 m apart, `BLOCK`, each ragged by 1.4 m) lit from inside |
| 0.15 on | | rubble (`sdRubble`): two pieces to every 5.9 m of the shelf, 0.6 to 1.4 m across, loose in its lip until 0.6 s before to 0.8 s after their block lets go, then thrown out from the wall at 2 to 6 m/s (14 m at most) and down, tumbling |
| 0.8, 1.6, 1.8, 2.4, 2.6 | | the blocks let go (`blockGo`): the middle one, then the near and the far one beside it, then the two ends, each `FALL_STEP` (0.8 s) behind the last and the far ones 0.2 s behind the near. A block falls by 3.62 s^2 metres, s the seconds since it let go (`FALL_G`), turning about the line it hung by (0.08 to 0.22 rad at most) and drifting out from the wall (5 m at most), each by its own number, as a rigid motion of the sample point in the plane across the road (`shelfRest`), so the distance stays exact; the eyes follow the first of them down into the drop |
| 0.8 on | | dust (`dustOver`) stands where each block tore off the wall, 6 m through and spreading at 2 m/s, sinking, gone in some twenty seconds |
| 3.6 | 3:10 | the middle block's longest spikes are at the road's level (`FALL_LANDS`), and the ground the road stood on begins to go after it; `uJolt` is 1 and the soundtrack lands it |
| 3.6 to 5.2 | | the road's left, from 30 to 84 m into the band, goes in a wave out both ways from its middle at 17 m/s (`roadGo`): it is in twelve slices across (`roadCut`, about 4.5 m, no two a width), each an outer plate that carries the parapet and an inner one (`sdPlates`), and a plate lets go 0.08 to 0.58 s after the wave reaches it (the inner 0.25 s behind the outer), tips about its own middle, its outer edge down, and drops at 9.8 m/s2, gone 3.6 s later. What is left is the ragged edge 1.2 to 3.5 m left of the middle (`sdGap`, taken out of the ring road and not out of `sdDeck`, which the long span shares). The left strip goes out stretch by stretch as the wave passes, the coil's two ends draw back out of the gap over 2.2 s, and dust comes up out of the gap behind the wave |
| 4.4, 5.2 | | the stretches further out go: a jolt of 0.55 and then of 0.4, and a crack for each |
| 2.8 on | | between lap metres 214 and 296 the walk moves 2.4 m to the right (`GAP_SHIFT`, eased in over 14 m and out over 16) and its sway is halved, in every lap after as well; from 4.2 s the eyes go to what comes up where the shelf went, and are back on the road by 12 s |
| 4.3 to 12.4 | 3:11 to 3:19 | five arms come up through the gap, one after another, each in 2.5 s, none before the road over it has gone |
| 5 to 25 | | the towers over the other three cells are let down, to 72 to 78 m |
| 9 | | the shelf is not asked again (`FALL_GONE`); the count stops at 120 s |

The five arms (`sdArms`) stand one to every eleven metres of the gap, 9.5 m
left of the road's middle: 2.6 to 3 m through at the root, 80 to 100 m long and
as tall as the towers at the end of their rise (35 to 55 m), tapering to a
point, each with its own sway and the suckers of any other arm (counted along
it in the width it has, seen from four times as far). Each leans out over the
road by its height over it (nothing under 5 m, eleven at 55), so at the height
of the walk it keeps to the gap, and each is asked through a bound of its own
eleven metres. They stay for the third lap. The arcs (below) come off the
shelf's spikes until it falls, and off the spires of the towers let down in its
place after, across the drop to the wall's face or to a parapet of the road.

## The floor a bolt breaks

Now and then a strike comes down on the floor ahead and a piece of it goes
(`uBreak`: where across the route, where along it, seconds since, a count;
`glsl/breach.ts`, `BREAK_ZONES` in `kinematics.ts`). A strike breaks the floor
with a chance of 0.35 at the start and 0.7 by the end (`BREAK_FEW`,
`BREAK_MANY`), when the floor 11 to 19 m ahead of the walk is open to the sky
(the ring road past the cliff, the quay short of its heap, the long span, lap
metres 312 to 376, 396 to 506 and 708 to 880), the last piece is 3 m behind and
more than 60 m of the walk is left. It is on either side, 5 to 5.6 m from the
middle. There are twelve of them over the walk at 1x (1:52, 2:01, 3:42, 3:48,
4:30, 4:35, 6:13, 6:17, 6:20, 7:02, 7:09, 7:13). The fifth arc is the bolt: out of the
veil and down to the place for 0.3 s, and for 3 s after what is left of it up
out of the hole. The hole (`breakHole`) has five sides, each its own way off
the middle, 1.5 to 2.1 m, none past 3.2 m, and goes through the ring road and
the span and five metres down in the quay. It does not open at once: the bolt
punches out its middle, 0.38 of it, and each side then breaks back to its own
line in its turn, 0.15 s apart and each in a seventh of a second, the last
0.82 s after the strike. Its edge and the cracks round it blaze violet and
fade over a few seconds (`breakNear`, the rim in `shade`). Three pieces go
down (`sdBreakPiece`): slabs 1.3 to 2.2 m across, rock adrift, the middle one
with the bolt and the others 0.25 and 0.5 s after it from a metre off the
middle, each falling and turning for some two seconds; and the hole smokes for
seven (`dustOver`). The break gives the picture a jolt of
0.4 and the head turns 0.3 rad toward it and 0.16 down for 3 s. Only the last
is carried by the uniform, so a hole closes as the next opens.

## The way down

The brood hall is not walked into: it is fallen into (`chute.ts`, `glsl/chute.ts`).
The quay's last 48 m are heaped up against the hall's berm. From 120 m into
the quay's band the ground rises to a terrace 9 m up by 150 m (`MOUND_FROM`,
`MOUND_TO`, `MOUND`; a smoothstep, 24 degrees at its steepest), the quay's own
width, sinking by 2.5 m over the forty metres off the route toward the sheds;
from 155 m (`BERM_FACE`) the berm stands over the terrace to 14 m, its face
leaning back 0.35 and bulging, and as wide as the hall's, out into the sea. In
the terrace, under the face, is a hole, and the hole is a chute: a tube 2.2 m
round (`CHUTE_R`) whose floor lies level 8.6 m up under the terrace from 150 m
and falls from 151.5 to 160 m (`CHUTE_AT`, `CHUTE_TO`) on a cubic that leaves
the lip at 30 degrees, is 53 at its steepest and 10 at its foot, then runs at
the hall's floor through the bulkhead (the gate, k = 3, is the berm with only
the chute's foot through it) into the bore. Its lip is rounded, and under the
berm it has ribs about 1.3 m apart, no two alike. Over its top end, to 152.8 m
(`LIP`), lies the crust: while it holds the terrace is whole there, and the
hole is the 2.6 m between it and the face. The heap, the berm and the chute
are rock; what is slid on is black and wet, with green runs going down it. No
strip reaches into the chute, no shaft comes down it and nothing in it shows
the sky: the hall's light comes up it from its foot, and its throat has a
green light of its own, which the air takes up (`clutchHaze`). That light
comes up out of the hole too, from a metre under the terrace between the crust
and the face: it is on the face over the hole and on the lip, it breathes, and
it stands over the hole in the air until the walk goes in; and what runs down
the chute has come up over its lip, runs of it glowing as the hall does,
creeping out over the terrace round the hole and up the face. So the hole is
a mouth that glows at the top of the heap from down the quay. The crust is cracked, the
cracks thickest at the lip and lit violet in runs. Bolts break the quay only
short of the heap.

The walk climbs the heap and keeps to the middle from 132 m (its sway comes back
4 to 14 m into the hall). From 136 m it slows (`HESITATE`), to 0.8 m/s by the
lip (`EDGING`); its eyes go down into the hole (0.3 rad, about 146.5 m) and
then away from it, 0.75 rad to the left (about 151.2 m), as if there were
another way. It is on the crust when it gives: `uPlunge` is the seconds since,
1:20, 3:57 and 6:31 at 1x.

| `uPlunge` s | what |
| ---: | --- |
| 0 | the walk is 151.5 m into the band; the crust shudders 5 cm and its cracks blaze, the soundtrack cracks, the picture jolts by half, and the eyes come back from where they had gone |
| 0.35 | the crust is gone (`CRACK`), and the walk drops a notch, a little over a metre, onto the chute's floor in 0.3 s (`DROP`), the head jerking down |
| 0.65 | it lands (a jolt of 1; the soundtrack thuds and the slide begins) and the chute takes it at 7 m/s along the route (`SLIDE`), the eye 1.05 m over the floor (`SEAT`) and looking down the chute as it falls, rocking a little |
| about 3.3 | it is put out into the hall at 7 m/s, which eases to the hall's walk; it has stood up 9 m in (`STOOD`) |
| | 30 m into the hall the count goes back to zero (`PASSED`), and the next lap finds the crust whole |

## The picture loses its way

`uLost` (above) is how far. Everything here is the simulation's or a function
of the clock and `uLost`, so `?t=` lands on it. `lost` below is `uLost^2`, in
the shader and in `kinematics.ts` alike.

| what | size | where |
| --- | --- | --- |
| the horizon will not stay level | roll `lost (0.12 sin(0.13 t + 0.4) + 0.05 sin(0.31 t + 2))` rad: 0.09 at the end of lap 3, 0.17 at the most | `kinematics.ts` |
| the look wanders off the road | yaw `lost (0.11 sin(0.17 t + 1) + 0.05 sin(0.43 t))` rad, pitch 0.06 `lost` | `kinematics.ts` |
| the picture swims | in spells (`spell`, a slow swell that is on about a third of the time), the view is shifted by two slow sines in each axis, the larger of them `0.012 lost` of the picture's height, and `0.11 uEnd.x^2` more at the end: a picture that wavers all the time shakes | `main()`, `shader.ts` |
| the lens will not hold its length | the focal length drifts by `lost (0.07 sin(0.19 t) + 0.03 sin(0.53 t + 1))`, to a tenth | `main()` |
| a twitch | every 3.1 s there is a turn to twitch, taken with a chance of `0.8 uLost - 0.06`; it lasts 0.07 to 0.24 s and has a strength of 0.5 to 1 (`gJump`, `twitchAt`, `glsl/twitch.ts`) | the scene, and the glitch pass |
| on a twitch: the view is mirrored | across, with a chance of `0.55 uLost - 0.08` | `main()` |
| on a twitch: the view is upside down | from `uLost` 0.49, with a chance of `0.45 uLost - 0.22` | `main()` |
| on a twitch: the strips are lit in another place's colours | the strips' hue is read two chapters on (`gSwap`, `stripHue`), with a chance of `0.2 + 0.5 uLost` | `main()` |
| on a twitch: everything that moves jumps | an arm 0.6 m, one of the standing 0.3 m, each by the strength and a hash of the twitch (`tentacleAt`, `addStanding`) | `glsl/creature.ts` |
| whales | tracks 1 and 2 have a chance of a whale of at least `0.9 uLost` in every slot | `glsl/whale.ts` |

The digital damage (`glitch.ts`) is a display pass over the finished picture,
on the film's 8-bit result, where a bit is a bit. Its energy is the strongest
of `uJolt` (a slip beginning, a floor broken, each stretch of the road going after the shelf), the twitch
(the same `twitchAt`, on the scene's clock) and, once the walk has stopped, a
floor that rises with the unravelling to 0.32 and flickers by 40 %, so the
ending decays without a seam. At zero energy it returns its input. Otherwise,
in a tick of 1/24 s: the colour channels are offset by slice (5 rows), rows of
macroblocks are slid sideways, blocks drop to two to seven bits, to coarse blocks of colour, to a mosaic of
blocks four times the size or to a stale copy of the picture from somewhere
else, a channel is stuck on for a block (the red or blue part way on, the
green off), a line tears, and the picture rolls as a vertical hold slips. A
block is a 38th of the picture's height, 6 pixels at least. In the finale the
floor lifts while the picture is still (`stillAt`, which comes over it from 9.5
s after the stop to 12.4 and goes from 22 s to 25), so the white city is clean but for the jolt
each tear in its sky gives; and from 23 s the mosh (`uFinale.w`, 0 to 1 over 7
s) takes blocks of twice the size, a share of them `0.8 uFinale.w`, and moves
what they hold by vectors of their own (two slow sines in each axis of the
block's place and the clock), further every frame of a run of 1.4 s, then a new
run; in some of them (`0.55 uFinale.w`) the colours are smeared out of the edge
the block moves away from, and the energy is at least `0.55 uFinale.w`. The
pass is not run while `uJolt`, `uLost`, `uEnd.x` and the mosh are all quiet.

### The ending

`ended` is the seconds since the walk stopped; all of this is the simulation's
(`kinematics.ts`, `finale.ts`) and the shader's, so `?t=` lands on it exactly.

| seconds | at 1x | what |
| ---: | --- | --- |
| 0 | 7:56 | the walk is at its mark, the lap's start (3096 m); the heading reads XII · NO HOUR ANSWERS TO ITS NAME; the footfalls stop over 5 s |
| 0 to 22 | | `uLost` takes the last 0.28 of its way, to 1 (but see the stillness, below) |
| 1 to 9 | | the heart comes up (0.85 beats a second, rising to 1.7 over 30 s), and the vignette closes on each beat |
| 1 to 9.5 | | the tide comes up a metre, to 1.4 m: to the chest |
| 2 to 11 | 7:58 to 8:07 | the unravelling (`uEnd.x`, `unravel`): the swim gains up to 0.11 of the picture's height, the focal length is squeezed by up to 30 %, and the picture is cut across into bands, 5 rows at first and 14 at the end (`band`), each of which looks its own way, yaw by up to 0.45 rad and pitch by 0.13, chosen anew every 1.25 s (`askew`); the glitch pass's floor rises to 0.32 |
| 3 to 9 | | every eye in the city burns up to three times as bright (`uEnd.y`, `eyes`) |
| 7.5 to 12 | 8:04 to 8:08 | the static comes up out of the tide over everything (`uFinale.x`) |
| 9.5 to 12.4 | | it is calm (`calmAt`): the heart stops, the dark goes out of the mix, the film softens; and the picture is still (`stillAt`): no twitch, no damage |
| 10.6 to 12.4 | 8:07 to 8:09 | the static goes white (`uFinale.y`); the grubs on the lens let go, and no more come |
| 12.4 | 8:09 | the white city, on the top terrace of a needle (`uFinale.z` past `UTOPIA_AT`): the white goes from the eye in 0.7 s, and the first scan goes out from the terrace, resolving the city out of the white as it goes |
| 12.4 on | | a scan every 2.2 s, and a note for each |
| 17 | 8:13 | the sky tears (`RIP_AT`): a hairline ahead and high that runs out both ways and opens; the picture jolts, the soundtrack rips, the eyes go up to it; the calm goes over 9 s, and the white city's chord is pulled flat |
| 18.7, 20.1 | 8:15, 8:16 | a tear high on the left, and one low on the right, each with its jolt |
| 19 | 8:15 | what was behind the veil comes through the first tear (`REACH_AT`): eight arms, each over 4 s, the last of them 2 s after the first |
| 22 to 25 | | the picture stirs: the twitches and the glitch pass's floor come back |
| 23 to 30 | 8:19 to 8:26 | the mosh (`uFinale.w`), and the soundtrack chirps |
| 27 | 8:23 | the hold ends (`VEILBREAK_HOLD`): the signal's clock starts |
| 35 | 8:31 | the picture begins to go (`graceSeconds`) |
| 50 | 8:46 | the picture has gone (`rampSeconds`) |

Grubs climb the lens from the second lap (the lens pass, below), and from the
first moment of the ending nearly every slot has one, until the white.

### The finale

`finale.ts` has its clock and its numbers; the shader draws it in two parts,
`glsl/utopia.ts` (the static, and the white city) and `glsl/rip.ts` (the white
city's sky, its tearing, and what comes through). `uFinale` is (the static's
front 0..1, the white 0..1, seconds since the stop, the mosh 0..1).

* **The static** (`snowOver`, over everything `main()` has drawn): its front is
  a height, from 0.6 m under the tide up to 360 m (`uFinale.x^2.2`),
  and a pixel is under it where what it sees, or the sky 400 m out, is lower;
  the front climbs in fingers that crawl, with a seam of brighter grain along
  it. Under it is the snow of a dead channel, a grain to the pixel and the
  frame in rows that flicker, with what it has taken still faintly in it; it
  brightens as it climbs, and the white (`uFinale.y`) takes all of it to 3.4,
  past anything the film shows.
* **The white city** has its own frame and its own march (`cityU`, up to
  `U_STEPS` 110, 72 on the light build): its ground is y = 0, and the walk
  stands 2.6 m in from the edge of a terrace of 7 m radius (`TERRACE_R`, `BACK`) on
  the top of a needle 342 m high (`TERRACE`), behind a rail of a handrail, a
  knee rail and 46 posts, looking along +z. The city is plots of 120 m in rows
  turned 0.42 rad from the way the walk looks, each holding a needle (four in
  ten: 170 to 450 m and a needle of 20 to 60 m on that, a shaft of 10 to 16 m
  radius at the ground and 3.2 to 5.4 m under its needle, a disc round it and a
  ring standing free over the disc), a white block (24 to 48 m a side, 24 to 92
  m high, rounded, some domed), or nothing; the plots straight ahead hold no
  needle. It is in a
  clear day's light (the sun low on the left, `SUN_U`), with long soft shadows
  (`U_SHADOW` 18 steps; none on the light build), glass in a ribbon round every
  floor of 4.2 m that has the sky in it, paving in squares of 12 m, and a haze
  that is thick on the ground and thin at the terrace, so the city goes white
  as it goes away; the march goes 3.4 km.
* **The scans** go out from the terrace every 2.2 s at 900 m/s (`PULSE`,
  `SCAN`), the first faster and faster (`900 s (1 + 0.6 s)` metres, s
  seconds in), resolving the city as it passes; each is a shell, a cyan band
  where it passes through anything (2 m and 0.8 % of its radius wide), leaving
  the grid it reads, 6 m, cyan on what it has passed for 140 m behind it, and
  what is further off than it has gone is a little in its light.
* **The sky's cloud** (`cloudsOver`): a thin deck of cirrus, the only thing in
  the white city's sky, on a plane so it crowds toward the horizon: patches
  (`fbm2`) of wisps drawn out along the wind, at most 0.42 over the sky, none
  under 0.12 of elevation, where a wisp would be finer than a pixel.
* **The tearing** (from `RIP_AT`, 4.6 s into the white city): three tears in
  the sky's own angles (azimuth and elevation), each a jagged line that runs
  out both ways from where it starts at 0.75 rad a second, up to 1.35 rad each
  way, and opens, up to 0.07 rad either side of its line, less low in the sky
  (half as much at the horizon: the sky is a roof over the city, and what is
  low in it is further off). The three are one wound (`wound`): each bruises
  the sky round it and runs down it, but where any is open the sky is gone,
  and the edge drawn is the nearest of their edges, so two that cross are one
  hole. The sky there is a skin: round the wound it is stretched, streaked
  across the lip and veined; at the lip it turns in, a thin pale edge of its
  underside (`TISSUE`) where it faces the sun and a shadow where it turns
  away; and inside the lip it is cut through, a band of its flesh (`FLESH`;
  up to 0.26 of the opening, three times as much inside the far lip as the
  near one) fibrous along the cut, with a seam of violet (`TORN`) in runs
  where the flesh meets the black. Inside, black, the sky's light spilt a
  little way into it, something slow and violet moving in it, and eyes that
  open and shut; where a tear is still narrow, strands of the skin across it
  that are gone as it opens. From the lower lip the black runs down, in thin
  drips of their own lengths with a drop at the foot, glossy, the white sky
  along their sides (a few of them lit violet), and in smoke that sinks, lit
  from over it; and pieces of the skin break off along each tear and fall,
  turning, the sky's side and the flesh's by turns (`flakesOver`, seven a
  tear). The cloud draws back from the wound and is lit violet at the edge of
  the clearing, and all of it is behind the haze: half gone into it at the
  horizon. The day goes with it: the sun loses 45 %, and the sky, the haze and
  the shadows go violet.
* **What comes through** (from `REACH_AT`, 6.6 s in): eight arms out of the
  first tear, tubes in the sky's angles 4 to 8 degrees across that come down
  0.35 to 0.75 rad over 4 s and writhe as they come; black and wet, the white sky in
  them at their rims and in one stripe down the side the sun is on, violet at
  their edges near the tear, suckers down the side toward the city, a sheen
  running down them. The last two are thin and long (0.85 rad) and end in an
  eye, lit, with a slit, that looks about. They come out of the black (the
  inside of the wound is drawn over them) and down in front of the cloud and
  most of the haze (a fifth of it).
* **The camera** is the terrace's from 0.5 s before the white city to 0.6 s
  into it, eased (`uEye`, `uLook`): out over the city and down 0.16 rad,
  taking it in side to side, and from 0.3 s after the tearing begins up to 0.3
  rad over 2.3 s, where it stays.

## How it is built

One fragment shader on the engine's quad (`shader.ts`, written as ES 1.00 and
converted by `es300`), driven by nineteen uniforms (`uniforms.ts`, 55 floats).
The shader owns geometry and light; the simulation owns pacing, the escalation,
the air's colour, the camera, and the clocks of the shelf, the broken floor, the
chute and the jolt. The source is cut by what each part owns (the header of `shader.ts`
lists them): the frame and its noise (`foundation`, `twitch`, `eye`); the black
(`goo`); the ground that lets go (`cliff`, `breach`); the way down into the
brood hall (`chute`); the six chapters (`city`), what crawls the brood hall (`vermin`), what has come through
(`brood`) and the map that asks them (`dispatch`); the air and the light
(`sky`, `air`, `surface`, `light`, `storm`); what is on the tide and in the sky
(`grubs`, `far`, `whale`); the finale (`rip`, `utopia`); and `main()`, which
draws the white city in place of all the rest once it is there. What still
water gives back of the city is a pass of its own (`wet.ts`, below), and so is
what is on the glass (`lens.ts`).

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
  all its eyes can reach, a watcher through a 1.7 m ball, the shelf through a
  box, a piece adrift or broken out of the floor through a ball.
* **One thing displaces the map, and by a bound.** The city is exact boxes,
  lathes (`colShaft`) and arches (`archRing`), and the cliff and the shelf are
  cut to triangle waves, each a distance divided by the bound of its slopes. A
  stalk, a coil and a slug return their distance scaled by the bound of what
  bends them (0.5, 0.8, 0.85). What wakes is the same exact shape at `live` 0
  (a straight post, a box) and the bent one after, so the bound is the bent
  one's throughout (`sdLimb`; a column 0.9, a stele 0.8, one of the standing
  0.85). The shelf's fall is a rigid motion of the sample point. The black's
  coat (`gooSwell`, `glsl/goo.ts`) swells the distance to what the city is
  built of by up to a third of a metre, so it is divided by `1.05 + 1.1 rot`
  (the slope of the coat is under 0.05 + 1.1 `rot`), and, since the coat is
  nowhere thicker than `gooMost`, a distance more than that is a bound too and
  the larger of the two is taken: away from a surface it costs a subtraction.
  The light build has none of it. Other noise is for shading only. So the march
  can step 0.92 of the distance, and 96 steps reach 150 m.
* **The ground that lets go** (`glsl/cliff.ts`, called from `sdRingRoad`; the
  section above): the wall, the shelf and its fall in blocks, its rubble, the
  gap and the plates the road goes in, the arms, and the dust (a closed form
  over the picture: ten Gaussians along the ray, no map). The
  broken floor is `glsl/breach.ts`, called from the ring road, the quay and the
  long span.
* **The arcs** (`arcsNow`, `arcs`, `arcLight`, `glsl/storm.ts`): what is high
  and pointed has a charge on it, and it goes to ground. Five sources, the
  bolt and the strike: a spike under the shelf while it hangs and, once it has
  gone, the spire of a tower let down over the ring road in its place (two
  arcs, across the drop to the cliff's wall or to a parapet), a pylon of the long span (a rung of
  light between its legs that climbs from 24 to 58 m in a second or two, or
  off its top to the deck), a ring of the mourning's spire (to the other ring,
  to a stele, across the way), one of the quay's three gantries (a rung that
  climbs between its legs from 1.5 to 13.5 m, or off the end of its beam over
  the water down to the tide, or off a leg to a bollard), the fifth, which is
  the bolt that breaks the floor (above), and the seventh, which is every
  strike seen: while its light is over 0.25 (`uPulse.y`) a bolt three times as
  thick comes out of the veil 90 to 260 m ahead and up to 60 m to one side,
  down to the road or onto a roof beside it, at a place hashed from the
  strike's number (`uPulse.w`), so its second and third strokes come down the
  same way, kinked anew. Each of the five has its own period (1.7 s, and
  0.31 s longer for each after) and takes nearly one turn in two at the start,
  nearly all by the end (`0.45 + 0.5 rot`), for 0.16 to 0.5 s; all of them
  strike with the storm (`uPulse.y` over 0.35). An arc is a line kinked at
  three sizes (`arcAt`, 7.5 % of its length, none at its ends) and re-kinked
  twenty times a second, with a fork off its middle; a ray takes it in closed
  form, the nearest of the straight line and then of the line through where
  the arc is there, behind whatever the march found, so a roof hides the
  strike. Each is a violet light at its own middle on every surface
  (`26 / (26 + d^2)`). The shader's own, a function of the clock and the
  strike's number: it makes no sound but the storm's.
* **The tide is a plane**, not in the map: a ray that reaches `y = uRot.y`
  stops there and mirrors the veil, or the city where the wet pass may find it
  (below).
* **What still water gives back** (`wet.ts`, a scene pass over the HDR picture
  before the film). The scene cannot march a second ray for every pool, so it
  leaves the reflection of what stands in the city to this pass and says where,
  in the picture's alpha: how much still water gives back, halved, and a half
  more for the tide (less than nought for a pool under the concourse's roof,
  where it lies calmer), and everywhere else one more than how far off what is
  seen is. Still water is a pool on the floor (y = 0) as smooth as gloss 0.8 to
  0.95 (all of it from 0.95: `mirror`), or the tide; how much it gives back is
  the lobe's Fresnel and occlusion (`envBrdf`, `specOcc`) or the tide's Schlick,
  through the air it is seen across and behind the far city. The pass finds
  the point from the ray through its pixel (the lens is `glsl/eye.ts`'s
  `lensFocal`, the scene's own formula), tilts the mirror by the same swell at
  the same place in the world (`tideNormal`, `glsl/sky.ts`'s `tideGlsl`: a
  pool's at 0.9 of its scale and calmed as the scene calms it, the tide's as
  it is), and walks the reflected ray out through the picture, 24 steps each a
  quarter longer than the last (`WET_STEPS`, from 0.2 m and a hundredth of the
  pool's distance), until it passes behind what the picture shows there by
  less than `0.6 + 0.04 d` and the step; four halvings (`WET_HALVE`) close on
  it, and it fades out over the picture's last 8 %. A ray that leaves the
  picture or runs out of steps shows what the picture has where its direction
  leaves it, past everything (three taps): the veil, mostly, the roof under a
  roof, the air where that is water itself. So the stalks, the columns, the
  mourners, the arcs and the lit windows stand in the pools and in the black
  tide, rippled as the water is. It is the scene's to allow (`gSsr`): with heavy
  effects, a float picture, no twitch and nothing unravelling; otherwise the
  scene's water mirrors the surround as it did (`envAt`, `veilAt`), and the pass,
  which is skipped without heavy effects and once the picture comes apart,
  returns a pixel without water untouched. A strip's own glint in a pool stays
  the scene's closed form, so a lit tube is in the water twice over, as bright
  as it is.
* **What is on the tide at the end** (`seaAt`, `maggots`, `snow`,
  `glsl/grubs.ts`): from `rot` 0.905, within 96 to 130 m of the middle of the
  mourning, the tide is covered in grubs, in patches at first (`matOf`) and
  all of it by `rot` 0.985. They are heaped (`grubLayer`, twice): one to an
  11 cm cell and scattered off it, each a maggot 8 to 11 cm long and 3.5 to
  4.7 cm through, blunt behind and tapering to the point of its head, that
  turns and bends in its own time, the highest of the nine nearest on top;
  in the gaps between those, a second layer of the same at 0.58 of their
  light, and under that the dark of the heap. Near (a pixel under a
  twelfth of a cell) each has its twelve rolls and the creases between
  them, the dark of its gut and the black in its point. Pale and wet, lit by
  the air, the tears, the strips and the arcs. Past where a pixel is a
  seventh of a cell they go to their mean,
  which heaves in slow swells over the tide (two value noises in metres,
  never a noise of the pixel's own, which made the whole floor boil). And every 4.3 s, for 0.1 to 0.32 s
  (and one time in three again 0.12 s after), there are no grubs: the tide
  they were on is the picture's own snow, in screen space, a pixel of a 540
  line picture high and two wide, new every thirtieth of a second. Their
  cells are numbered by `hashAt` (two rounds of `hash11`): `hash21` comes
  round every fifty whole numbers one way and twenty the other, which a field
  this fine shows as rows.
* **The far field is closed form** (`glsl/far.ts`): two skylines on planes 150
  and 260 m either side (a tower every 43 m, twenty-four to the lap, a block
  with a side turned to the walk that shows wider the more obliquely it is seen,
  stepped, carrying masts and tanks, leaning and sinking with the collapse; four
  in ten of them wake, sway, taper and keep only their top windows lit; what
  stands between them comes up from the second lap, and what hangs from the veil
  over them is let down, thick at its root and thin at its tip, curling, with
  goo running off it, and a tower is let down roof first in one place in
  eight at the start and most by the end), and the sea's loops on a plane
  95 m off the quay. Each is a silhouette with an eased edge seen over the fog
  (`farVis`), and each reports how far off it stands (`gFar`), so the air is
  lit only as far as the nearest thing seen. What reaches the veil goes into it:
  over its last thirty metres a far figure is torn about by noise, in a dark
  swelling of the skin (`veilMelt`, `veilBoss`), and what the march finds above
  80 m is mixed into the veil by the same function in `main()`, so no marched
  stalk, hanger or tower ends in a line.
* **What walks is never drawn.** The simulation counts its footfalls (every
  11 s, to every 6.2 s) and the camera and the soundtrack take them; no shader
  reads them. The index's preview hangs two dark tendrils from the veil.
* **The light is the tears.** The veil is 129 m cells, eight to the lap
  (`TEAR`, `TEAR_N`), at most one open slash to a cell and kept inside it
  (`tearOf`: up to 80 m long and 8.8 m across, its middle within 12.9 m of its
  cell's), so no neighbour is asked for its light. A cell is past its
  threshold by `h - 0.7 + 0.5 rot` (`h` its own number) and is open by six
  times that; but it does not open smoothly, it rips: that number is taken in
  steps of 0.03 (`RIP`), each torn in about a second and then held, so a
  fracture tears on once in every half minute of walking (28.6 s at 1x), and
  for a moment more comes through it (its light is up to 1.6 times itself,
  gone in two seconds). `leak` is what a surface gets: the tear its own light comes through,
  and under a roof only what the roof has had cut or torn in it (the
  concourse's skylights, barred by joists 2.74 m apart; the brood hall's
  rips) and the far mouth. One short shadow march toward the light, where the
  build has one. What comes through is hard: 1.9 times the tears' light on
  what it lands on (`LEAK_LIT`) and 2.6 in the air it comes down through
  (`LEAK`), scattered most toward the eye that looks into it (`0.34 + 2.4
  g^3`, g the cosine to the light), and a tear seen in the veil burns at 3.6
  times its light.
* **The fractures** (`crack`, `veilSeen`, `glsl/sky.ts`) are what is seen of
  the tears in the veil: no ray but the eye's own draws them (something wet
  gives the veil back through `veilAt`, which takes a tear as its light). A
  fracture is longer than its opening. It runs along a line kinked at three
  sizes (`crackLine`: 2.4 m in 23, 0.9 in 7.3, 0.3 in 2.6); the opening is
  widest at its middle and pointed at its ends, each lip ragged in its own
  way; and a hairline runs on from both ends of it, up to 85 m from the
  middle (170 m from tip to tip), with three forks of 8 to 30 m that leave it
  once its tip has passed them. The hairline is there before the veil opens
  along it: it starts 0.12 before the cell's threshold, about two minutes of
  walking, and has run its length 0.22 past it. All of it keeps within 92 m
  of the tear's middle along either axis, so the four cells about a place
  are all that are asked. Round an opening the skin is pulled toward it,
  streaked across the lip and bruised, and lit through; the lip that faces
  the light shows the pale underside of the skin and the other is in its own
  shadow, the swollen edge dark behind both; fibres are frayed off the lips
  into the opening; and through it is the light, dimmed in slow patches by
  what moves behind. A hairline is a crease with the veil's violet leaking
  along it, white only within some ten metres of an opening, at least a
  pixel wide where it is seen; and the tip of a fracture that is tearing on
  flares, white and violet.
* **The shafts are closed form** (`shafts`, `glsl/air.ts`): no march and no
  grain. A tear's shaft is a compact bump about its line in the light's own
  sheared frame, `(1.64 - r^2)^4` and nothing past `r^2 = 1.64` (`SHAFT_R2`),
  so a ray takes the bump's integral along its chord in closed form (`chord`),
  one veil cell at a time (a 2D walk of `SHAFT_CELLS` cells out to
  `SHAFT_REACH`), cut out where the ray is under a roof. The bump ends inside
  its own veil cell, so the walk misses nothing: a Gaussian's tail did, and
  showed the cell's edge in the veil. A roof's openings are
  sheared boxes with the joists as a mean of a cosine (`roofShafts`). The
  strips' haze is the integral of an inverse square along the ray (`lineHaze`).
* **The strips** are at most two lines of light along the route to a chapter,
  each alone or mirrored across it (`stripsOf`): red, but the quay's are
  harbour green and the mourning's pale;
  the brood hall has none and is lit by its clutches. A line light and its
  glint in something wet are both closed forms. The concourse is kept quiet,
  since everything else in it is going on at once: its strips are at 0.8 and
  0.4, its stripe down the floor at 0.5 and the lines under the stair at 1,
  its floor pools only to 0.62 of the seepage the open floors do (`lip`) and
  its ripples are a third as steep, its pools give the strips back at 0.75 of
  another floor's, its skylights' shafts are at 0.6 and a tenth more of its
  ash is gone.
* **The clutches** are three eggs webbed together (`smin`, 0.18 of the
  clutch's size) and are the hall's only light: each lights a surface in its
  own bay and the bays either side with a falloff of `1 / (1 + 0.11 d^2)`, so
  the far wall of the bore and its ribs are read by them. An egg lets most
  light through where the ray crosses most of it and least at its grazed edge;
  what is in it is a dark mass a way under the skin along the ray, so it
  slides against the skin as the walk passes, and the skin is veined.
* **What crawls the brood hall** (`glsl/vermin.ts`): maggots, roaches,
  leeches, centipedes and ticks over the bore's walls and crown (four lanes of
  the bore's own angle) and a lane of floor either side of the walk. One
  creature to a cell of 7 m of a lane, keeping inside it by 0.5 m, so the
  cell's edge stands in for its neighbours; a lane slides along the hall at its
  own pace (0.03 to 0.2 m a second), and takes its cells with it, so the walls
  are never still. A cell has one when its number is under the density,
  `0.15 + 0.8 rot`, and they thicken and lengthen with it; each stands on the
  coat of the black where the black has swollen what it stands on
  (`verminLift`), not in it. They are built as the animals are. The maggots are
  knots of three, 0.6 to 2.4 m: twelve rolls each, a roll a disc with a rounded
  rim (0.7 of its length), so the body is creased where two meet; blunt behind,
  fattest a third of the way up and a point before, flattened where it lies,
  with a wave of squeezing running down it and its fore end lifting and casting
  about. A roach (0.6 to 1.7 m, the floor's the smaller) carries itself low and
  wide: the wing-cases over its back, narrowing to the rear, the shield over
  the front of them a step higher where it ends, a small head turned down under
  that, two cerci; six legs on a tripod gait, each a stout thigh to a knee no
  higher than its back, a shin and a foot along the surface; and two feelers as
  long as it is, swept out and back. It stands, feelers going, then darts,
  stops, turns on the spot and darts back. A leech is flat and taper-ended,
  inching, held to the surface by the broad sucker of its tail, its fore third
  up and casting about. A centipede is eighteen flat plates lapped like tiles,
  a pair of legs to each, a beat behind the pair before, a broad head with
  fangs under it and two jointed feelers, and its last pair trailing, thick. A
  tick is gorged: a sac the shape of a bean (1.2 by 0.92 by 0.6 of its
  half-width, 0.4 to 0.6 m), with the small hard shield it had before it fed at
  the front, its mouthparts out ahead, and eight legs crowded under its front
  third. They are `M_LARVA` (`verminSkin`), and the tag says where on a body a
  point lies, along it and across it, so each is marked as the animal is: the
  maggots cream and seen into, the fat in pale lobes along their flanks, the
  gut a dark line down the back, two silver windpipes from the brown plates on
  the blunt end, black hooks in the point; the roaches mahogany and lacquered,
  the wing-cases veined in a fan and clear amber at their edges with the seam
  where one lies on the other, the shield pale with a dark mask of two lobes,
  the head black, the legs redder; the leeches olive black and finely ringed,
  two rust-red stripes a side broken at every segment and a yellow edge; the
  centipedes' plates bottle green, paler along the hind edge and the sides,
  with two fine furrows down them, a rusty head and tail and legs the yellow
  of old bone; the ticks putty grey and tight, finely wrinkled, a groove round
  them a little in from the edge and the hind edge cut into festoons, the
  shield and legs a dark red-brown. What the clutches' light gets into them
  comes back as their own colour more than the clutches', and the hall's own
  air lights them from the middle of the bore, low down, so the side turned to
  the walk is the lit one and what is wet has a glint of it.
* **What swims over the city** (`glsl/whale.ts`): whales 30 to 48 m long (24
  to 36 the ones that come), dark against the dusk. The shader is stateless, so a whale is a function of the
  clock: three tracks cut it into slots of 30, 36 and 45 s, and a hash of a
  slot says whether a whale is in it, when, and where it hangs. The first track
  has one nearly every slot; the second joins as `rot` goes from 0.3 to 0.65,
  the third from 0.5 to 0.9, and `uLost` lifts the chance of both to
  `0.9 uLost`. It is not in the map: a short trace of its own (40 steps)
  against its own small field inside a bounding sphere of 20.5 of its units,
  laid over what the march and the far field found where it is nearer, and
  nothing under a roof. It arrives and leaves by a glitch of half a second
  (slices slid sideways, blocks gone, cyan and magenta copies beside it,
  colour crushed, on and off at 24 Hz), never a fade.

  It is not a whale. Six eyes, three a side in a row over its mouth's line,
  balls set in the hide and lidded by it, each a lit ring round a hot middle,
  violet and the middle one of each three cyan, and each with a hot core and
  a wide halo traced along the ray, so they are seen from a long way off
  (all of it from 70 m; within 20 m a third of the core and a sixth of the
  halo, so that near to an eye is an eye and not a lamp; brighter with the
  rot, and brightest on one that comes). Its maw opens on a
  hinge under the eyes: in front of it, what is under the mouth's line is the
  lower jaw, turned down about the hinge (0.62 rad at most), the faces of the
  cut dark and ridged and lit crimson from down the throat; twelve fangs a side
  on each jaw stand a fifth of the way in from the jaw's own rim (2.35 across
  at the hinge, closing to the snout's point 8.1 along). Five arms hang from
  three places down its belly, 3 of its units long in the first lap to 11 in
  the third, and stream back under it as a line towed through the air does
  (0.8 of their length back and half of it down), a wave running down each to
  its point, with a violet in their tips. No two fangs are the same length.

  It is built as a whale is, a humpback with a rorqual's length, thirty of
  its units from the notch of its flukes to the point of its snout
  (`whaleGirth`, `whaleHull`): its section is two half ellipses on its own
  lines, 6 across and 5.8 deep at the girth, a third of the way back from the
  snout; behind that the stock narrows to a blade deeper than it is wide (0.4
  by 0.7 where the flukes begin); the head flattens to a broad rostrum over a
  deep bowed jaw and a throat that hangs, and the rostrum is set 12 % inside
  the jaw along the line of the mouth, so the lip is a ledge. The flukes
  (`whaleFlukes`) are 11.2 from point to point with a notch between them, the
  leading edge swept back in a curve and the trailing edge swelling behind
  each lobe, 2.9 through the chord at the root; the flippers
  (`whaleFlipper`) are 9.6 long, as a humpback's are, wings with an elliptical
  section, broadest a third of the way out, knobbed along the leading edge,
  held out, down (0.42 rad) and swept back (0.5); a small hooked fin leans
  back on a hump two thirds of the way down the back, and there are knuckles
  down the stock behind it and a guard before the blowholes. It swims
  (`whaleWave`): a wave runs back down it, a stroke in five seconds, next to
  nothing in the head and 2.2 units in the stock, and the flukes pitch by the
  wave's slope, 0.8 as much again about where the stock ends.

  Its hide is a whale's: near black on the back and pale under the throat and
  belly, the line between them ragged, blotched where old skin has come away,
  wrinkled, raked with old scars and ringed with healed bites, grooved in
  broad pleats round the throat from the chin to the navel, knobbed in rows
  over the rostrum with two slits behind them, and crusted with barnacles on
  the head, the chin, the leading edges of the flippers and the points of the
  flukes. A flipper is white under, and each fluke has its own white, in from
  a black edge; over, they are the back's dark, and nicked along the trailing
  edge. It is lit as the city is (`surface.ts`): the air, more from above
  (`0.75 + 1.15 up`); a tear's light only where one comes down on it
  (`leak`); from below the route's strips, as near as it is to them, and what
  the tears land on gives back up (`0.011 uSun` on what faces down, half of
  it at the start and all of it by the end); the veil in its sheen through
  the same lobe, and a broad glint of where the light comes from; what is
  thin red when a tear is behind it; and it is seen through the air as the
  march's own hits are, at 0.6 of their thickness.

  | kind | share | swim | where | maw |
  | --- | --- | --- | --- | --- |
  | drifts | the rest | 6 to 12 s | 42 to 95 m ahead and 24 to 66 m up, across the route or along beside it | opens now and then, `0.12 + 0.4 rot` |
  | comes head on | half of `mix(0.12, 0.5, rot)` | 4.5 to 6.5 s | from 105 to 120 m ahead and 30 to 38 m up to 26 m ahead and 7.5 m up, aimed at the walk | opens from a quarter to three quarters of the way |
  | sweeps across | the other half | 4.5 to 6.5 s | from 55 m to one side, 60 to 72 m ahead and 20 to 28 m up, to 14 m to the other, 32 m ahead and 8 to 11 m up, turning to the walk | as above |

  One that comes gathers speed (`u (0.6 + 0.4 u)` of the way at `u` of its
  swim) and is gone by its glitch a breath before it is there.
* **What is on the glass** (`lens.ts`, `glsl/glass.ts`, `glsl/glassInsects.ts`): a glass pass, run
  after the output straight onto the canvas at the canvas's own size
  (`docs/pipeline.md`), so it is as sharp as the screen however small the
  governor has made the picture, and nothing done to the picture (the film,
  the damage, the twitch, the tilt) is done to it. The screen is behind it,
  so it is backlit and all but black: the room, as bright as the picture is
  (nine places on it, averaged), gives it 0.14 (`FRONT`) of what a lit thing
  would take, from the upper left and in front, and the lamp's glint on what
  is polished, enough to find its form by; the
  picture's own light comes through where a body is thin (a wing, a shell's
  rim, a leg, a grub's skin); and each thing casts a shadow down and to the
  right as far as it stands off the glass, so a foot meets its shadow and a
  fly in the air has left its own. An insect's body is a height off the glass
  (`flyHeight`, `roachHeight`: domes joined where the animal is joined), so
  its normal is the height's own slope and one light falls across the whole of
  it, into the creases between its parts. The fly from above: two dark red
  eyes bulging from the head, faceted, each with the dark spot a compound eye
  has, a silver brow with its dark stripe and three simple eyes, short
  antennae with their bristle; a humped thorax dusted grey, four dark stripes
  down it broken at the suture, bristles in rows raked back, the scutellum
  behind; an abdomen of four lapped tergites, buff at the sides, a dark line
  down the middle, grey dust in a checker that shifts with the light; legs
  that are round, a stout thigh, a bristled shin and a foot of five joints
  with pale pads; clear smoky wings folded in a V with a housefly's venation
  (the costa, the subcosta into it, two radials to the tip, the media with its
  sharp bend up, the cubitus, the two cross-veins), a pale calypter over each
  root, a sheen that breaks into colour, beating to a flickering blur in the
  air. The roach: flat, lacquered, red-brown; the shield over its head pale
  with a dark mask of two lobes, a rim the picture shows through, and a step
  where it ends over the wing-cases, which are leathery, veined in a fan from
  the shoulders, the left over the right along a seam, clear amber at their
  margins; amber legs with a row of thorns down each side of the shin, jointed
  cerci, and two ringed feelers longer than it is. And the grubs: fourteen
  slots of 9 to 17 s, worked out on
  the CPU each frame from the clock and the rot (the pass is told where each
  one is and never searches), each of which rolls in every cycle whether it
  has a grub, where it comes in along the bottom and how big it is, against
  the density the cycle began under, which is the chance a slot has a grub
  (0.03 from `rot` 0.4, 0.3 from 0.905, 0.95 from the stop). A grub is a
  maggot 0.042 to 0.064 of the picture long: cream, wet and half clear,
  twelve segments that are rolls, creased where they meet, the fat in pale
  lobes under the skin, the dark of its crop and gut wandering down its
  middle, two silver windpipes from the breathing plates on its blunt tail,
  and in the point of its head the black hooks; the glass is wet round it.
  It crawls up out of the bottom edge by peristalsis, 1.3 to 1.9 pulses a
  second and 0.3 to 0.42 of its length a pulse: the tail is pulled up and a
  wave runs forward, bunching the segments and fattening the body where it
  passes, then the head reaches; the head swings as it goes, and a wet line
  is left on the glass behind it. Three seconds before its cycle ends it lets
  go: most drop away fast, turning and writhing, the rest slide down the glass,
  and the line dries in 2.5 s.
* **Nothing finer than a pixel.** `main()` sets `gPx`, how wide a pixel is a
  metre off (from the lens and the picture's own height, so the governor's
  smaller picture counts). What is finer than that where it is seen goes to its
  mean before it can crawl as the walk moves: the surfaces' fine grain
  (`fine`, gone between 0.02 and 0.06 m a pixel), the wet floor's ripples (the
  tide's normal at 0.9 of its scale, a fifth as steep, 0.07 under the
  concourse's roof, and flat by 0.12 m a pixel), the grubs on the tide. A strip about to die stutters five times a
  second and a window four: faster reads as a shimmer, not a flicker.
* **What is built over the way is laid stone** (`ashlar`, `glsl/stone.ts`;
  tag `x` is `MASON`, 0.3): the two portals (the gates into the quay and the
  mourning), the concourse's two mouths and its arcade, and the long span's
  pylons. In the ring of an arch the joints are the voussoirs', toward the
  ring's own centre (nine a side in a portal's pointed arch and in a
  pylon's, 0.7 to 0.8 m of intrados each in the segmental ones); everywhere
  else it is coursed, 0.62 m to a course and 1.24 m to a block, the joints
  of one course broken over the next. No two blocks are a tone, a joint is
  dark and at least a pixel wide, the arris beside it worn a little pale,
  and all of it is gone to its mean by 90 m. A portal has an impost course
  0.2 m proud of each pier under the springing, and a keystone a metre wide
  a quarter metre proud of its crown (`sdGate`). The black's coat lies over
  laid stone as over any other.
* **The garden's stones are carved** (`glsl/graves.ts`). A marker (`sdMarker`)
  is, by its seed, a tablet with a round head (30 in a hundred), a pointed one
  (25) or a round one between square shoulders (23), a ringed cross (12) or an
  obelisk (10); 0.58 to 0.72 m wide, 1.2 to 1.75 m high and 0.15 to 0.22 m
  thick, leaning by up to 5 degrees, and one in eight is broken across. It is set in a plinth, and nearly half have a
  ledger over the grave (`sdPlot`): those stay when what stood in them has
  woken and gone. A stele (`sdStele`) has a lancet sunk 0.09 m in each
  broad face and a string course at the shoulder, both gone before a quarter of
  its flesh is there, and stands on two steps (`sdSteps`), which stay. The map
  publishes where on its face a sample is (`gCut`), so what `carved` cuts there
  (a line inside the outline, rows of letters nobody reads) follows the outline
  and moves with the stone; letters go to their row's mean before they are a
  pixel wide, and are not in the light build. Limestone or slate, lichen, moss
  at the foot. A face square to the route has half of a strip in front of it,
  and in the mourning is lit by half (`lineLight`'s `ends`): the stones all face
  the walk, and were black without it, as was the concourse's front behind them,
  which is the first thing the journey shows. It costs about 1 % more scene evaluations.
* **Nine materials** (`M_STONE` to `M_LARVA`): wet concrete, the black, slug,
  bone, a clutch lit from inside, a facade with windows, a coil, stalk or limb
  (a coil is ribbed and plated where it is old; an arm is one dark wet skin
  with suckers), an eye, which is a wet black ball with its iris on the camera
  and a slit for a pupil wherever the camera is, and what crawls the hall. The
  map hands `shade` how far the thing hit has woken (`gLive`): a coil that has
  not is a rib of laid stone (a post or a cable painted steel), a marker or a stele carved stone, a slug dull, and the skin comes
  through in patches as it wakes. The black's coat is drawn over stone, facades
  and the spire's bone.
* **How a surface gives light back** (`glsl/surface.ts`, for `shade`): every
  material is a dielectric (F0 0.04) with one microfacet lobe, so it is lit as
  a photograph would have it. The roughness is the gloss turned round
  (`0.03 + 0.85 (1 - gloss)`, perceptual; the lobe's own is its square): a
  pool is a mirror, dry concrete matte. The tear's light comes back through
  GGX with Smith's visibility (Hammon's fit) and Schlick's Fresnel (`ggx`), no
  sharper than 0.06, which is about how wide a tear is seen from the street;
  the clutches' and the chute's lamps the same, widened by 0.35 over their
  distance. The surround (the veil, the roof, the air: `envAt`) is read along
  the lobe's own axis, which leans to the normal as the surface roughens, is
  blurred toward the air's mean from a roughness of 0.35 to 0.85, and is
  weighed by the split sum's second factor in Karis's analytic fit (`envBrdf`)
  and by the occlusion taken as a cone (`specOcc`, Lagarde), so a rough wall
  has a sheen where it is grazed and a crevice holds no reflection. The
  diffuse is what Fresnel leaves; still water leaves the surround to the wet
  pass (below). A strip in something wet is the line seen
  through a lobe twice the roughness wide (and 0.1 more on a skin's folds),
  with a lobe's long tail and not a Gaussian's, no brighter than the line
  where the lobe is wider than the line is seen, and through the air along the
  reflected ray. What is built has relief (`reliefOf`): lumps 0.53 m across
  (0.045 m) and pitting 0.14 m across (0.016 m), as the slope they give the
  normal, each gone to its mean before a pixel is a fifth of it; rock has 1.8
  times as much, and none under the black's coat or on glass. Round every
  pool the concrete is damp for 0.16 of the relief's range: 35 % darker, and
  gloss 0.74. A facade (`facade`) is streaked with the dirt run down from its
  sills and weathered in patches; a lit window has a room behind it
  (`roomBehind`: the window's cell, 3.4 m deep, its walls, floor and ceiling
  found along the ray in closed form, a lamp under the ceiling, something
  dark against the back wall), or a blind part way down that the lamp shows
  through; its lamp is a tube's cold white, the city's teal or a bulb's amber
  (45, 30 and 25 in a hundred), and red one time in seventy. A strip's tube is
  brighter than the film holds: its glow is 3.4, a fifth of the way to white,
  so its core goes over and its colour is in its light.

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
| the black's coat in the map (`gooSwell`) | yes | none: it is drawn as a stain without depth |

### The cost

Counted by `wjh probe veilbreak --evals` over the whole walk and its ending (0
to 528 s every 16 s): over the walk, 21 to 51 map evaluations a pixel in the
mean (21 in the chute, 30 in the ending's static, 51 while the shelf is coming
down with the eyes on it; 41 over all of it), 26 to 95
at the 95th percentile, 115 at most (96 + 4 + 3 + 12); in the white city (496
to 528 s), which is its own march, 51 to 52 in the mean, 110 at the 95th
percentile (a ray far out over the city runs its steps out in the haze), and
135 at most (110 + 4 + 3 + 18). The light build: 17 to 42 (35 over all of it),
22 to 72 at the 95th percentile, 70 at most over the walk and 78 in the white
city (72 + 4 + 2). The same instants run at the same frame rate in the white
city as on the walk (`wjh fps`, 1080p). The other
raymarched journeys stand at 36 (foundry), 39 (natatorium), 55 (the hollow
orchard) and 56 (the switchback) over their own probes. The size of the
program and the call sites of the map are in `perf/shader-stats.json`
(`wjh stats`). The wet pass asks no map: a pixel of still water pays at most 31
fetches of the picture (24 steps, 4 halvings, 3 taps past everything) and one
swell, any other pixel one fetch.

What is asleep is asked as what it stands as: a limb asleep is a capsule
(`sdLimb`), a marker one carved stone (`sdMarker`, by `addStanding`), the span's two cables one shape
until the first of them stirs, an arc that is not struck is not worked out (`arcsNow`), the
shelf a box test until a sample is within 3 m of it (a block's while it is
coming down, and the block beside it only within 4 m of the cut between them
and 3 m of that block's own box, wherever it has got to) and nothing once it has
fallen, its rubble and the road's plates nothing but for the ten seconds of
the fall, the arms nothing until the road has begun to go, and the black's coat nothing
beyond half a metre of its thickest. The coat is the dear one: its swollen
distance is at worst 0.46 of the true one at the end of the third lap, so a hit
there takes more steps to close on; and the shade asks its field once more per
hit.

### Continuity

The continuity gate (`src/journeys/continuity.test.mjs`) holds every channel to
C1 but sixteen, declared in `journey.ts` with their reasons: `uTrack` (it wraps
at the seam and at each chapter), `uPulse` and `uEnd` (impulses, and zero until
the stop), `uGlitch` and `uSpot` (a slip is there and gone), `uCrawl` (an
angle, it wraps), `uBreak` (set when a bolt strikes), `uJolt` (there at
once, gone in a third of a second), `uPlunge` (a count from the crust giving,
back to zero well into the hall), `uFinale` (zero until the stop, then eased
and counted), `uBug` and `uBugPose` (what is on the
glass comes and goes between frames, and walks in darts) are `step`; `uAir` (eased 12 m either side
of each gate), `uEye` (the walk moves over where the shelf took the road, and
drops a notch as the crust gives and down the chute, and is the terrace's in
the finale, eased), `uLook` (the eyes go to the shelf) and `uFall` (zero, then
a count) are `C0`.

## The film

`look.ts`, a function of the rot, the heart and the finale's calm, and
photographic: ACES at exposure 1.25, contrast 0.2 to 0.34 (the shadows are not
crushed), saturation 0.96 to 0.84, a gain that lets a little of the green go,
bloom over 0.6 at 0.3 and a radius of 1.6 (the glare of a lens, wide and
low), a vignette of 0.36 to 0.5 that closes a further 0.22 on each heartbeat,
grain 0.028 to 0.05. While the
finale is calm the contrast loses up to 45 %, the vignette and the grain up to
70 %, and the rot's cast and drain go; the bloom is a quarter of itself from
the white city on (a white world blooms into one haze). The shader hands the
film linear light and does none of this itself; the wet pass (`wet.ts`, above)
puts the city into the water before the film. The digital damage
(`glitch.ts`, above) is a display pass after the film.

## The sound

`audio.ts`, on the shared bus, fed the simulation's view of each frame, so what
lands, lands with the picture. A voice at the start (below). A sub drone (36.7 and 37.4 Hz) that sinks and
opens with the rot; the air over the city, nearly gone under a roof; the tide;
the strips' mains hum, which the brood hall does not have; a wet chitter in the
hall; a choir of four voices that never agree, quiet until the mourning and
full as the picture comes apart; and a fly in the air in front of the glass,
landing and taking off (a sawtooth at 170 to 240 Hz through a band at 1.1 kHz,
its pitch and loudness wavering, silent while it walks). Six blows: the footfall of what is never seen
(the one that shakes the camera, heard 240 ms after it is counted), thunder
0.3 to 1.2 s after each strike, a crack (noise at 2.6 kHz and 760 Hz, 0.16 s,
dry and close) when the shelf lets go, as each of the two further stretches of
the road goes after the first, at each floor a bolt breaks and as the
crust over the chute gives, the drop onto the chute's floor and the slide down
it (a sine at 62 Hz falling to 34 in half a second, and noise at 420 Hz and
1.3 kHz that swells for 0.35 s and is gone by 2.4 s), the shelf's landing, and
the heart at the end, two thumps a beat on the crests of
the same envelope the vignette closes on. The landing is the heaviest thing in
the mix: a sine at 46 Hz falling to 19, 2.6 s long, and noise at 58, 190 and
620 Hz for 3.4 s, heard once, as the count crosses 3.6 s.

It opens on a voice (`voice.ts`, `voice.mp3`: ten seconds, one voice, heard
from 1.5 s of journey time at 1.7 of its recorded level, 0.22 of that in the
long room). It is a recording, the one thing in the mix that is fetched and
not synthesised, and it is held to the journey's clock (`PinnedSample`,
`𐕣/audio/pinned`): a soundtrack unmuted four seconds late comes in four
seconds into it, one unmuted after it is over does not hear it, and a seek
re-pins it (more than 0.3 s off the clock starts it again where the clock is).
The file is clean; what breaks it up is a treatment of its samples once they
are decoded (`breakUp`), the same every time:

| what | value |
| --- | --- |
| where it starts to go | 2.5 s before the last word ends (`GOING`; the end is the last sample over 0.04 of the peak) |
| the faults | clean speech for 0.34 s between two of them at the start and 0.05 s at the end (each 0.5 to 1.5 times that); a fault is the slice before it (0.09 s at the start, 0.024 s at the end, 0.7 to 1.3 times that) said two to seven times, more as it goes; 22 in a hundred are a gap of one or two slices instead |
| the crush | sampled and held, from every sample to 5.2 kHz by the end (as the square of how far it has gone) |
| the clip | driven up to nine times (the square again) into a ceiling that comes down from the recording's peak to 0.36 of it: square by the end, and about 10 dB louder than the speech |
| after the last word | the last 0.075 s of its last vowel, over and over, each saying 0.88 of the one before, until that is 3 ms: 0.6 s, and it stops dead |

The finale has its own. The static hisses (white noise through a band at 5.2
kHz) as its front climbs, and the white cuts it off; while it is calm the drone,
the air, the tide, the choir and the chitter are gone. The white city has a
chord of sines, A, C sharp, E, B and E (220 to 659 Hz), in the long room, and a
note at 1568 Hz for every scan; as the sky tears the chord's voices are pulled
flat by 40 to 120 cents each, and the notes by up to 30 %. Each tear is a rip
(noise at 2.6 kHz, 900 and 220 Hz, 3 s, over a sine falling from 64 Hz to 24),
the later two softer; what comes through is something huge and wet moving (noise
at 140 and 420 Hz that swells over 0.9 s and lasts 5) and a groan under it (a
sawtooth from 46 Hz to 31); and the mosh chirps, square blips of 240 Hz to 3.8
kHz, a chance of `0.3 uFinale.w` a frame, as the dark comes back into the mix.

## The index, the poster, the night

* The channel on the index is `preview.ts`: an ES 1.00 picture of 11 KB that
  fakes the walk flat (the veil as a ceiling in perspective, two dark tendrils
  hung from it, the arms over the roofs, five rows of towers, five shafts) and
  reads only `iTime`, `iResolution` and `uPointer`. It does not run this
  shader.
* The poster (`assets/posters/veilbreak.jpg`) is the long span on the second
  lap, t = 272 (`CONFIG.tools.posters`): a bolt, the floor it broke, an arm.
* The late broadcast ends on it (`CONFIG.broadcast.programmes`): tuned in at
  the start of the second lap, offered when the signal goes, and its seam is
  `water`.
