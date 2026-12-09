# THE VEILBREAK — Scene Specification

A scaffold from `bun run wjh new`. Replace this with the journey's own
specification: what it shows, its route, and the constants a change must keep.

## Route

| Quantity | Value | Notes |
| --- | --- | --- |
| Speed | 1 m/s | `VEILBREAK_SPEED` in `timeline.ts` |
| Lap | 40 m, two rooms of 20 m | `VEILBREAK_TIMELINE` |
| Ending | the signal goes after two laps | `laps` ending |

## Picture

One fragment shader (`shader.ts`), assembled by `program` from one chunk and
`main`: a raymarched sphere the camera drifts past, lit from one side. The
simulation's uniforms (`uniforms.ts`) carry the position, the progress through
the lap and the section.
