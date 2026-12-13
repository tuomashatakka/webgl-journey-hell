// A twitch: every so often, for a few frames, what stands in the city is not
// where it was. One formula for the scene, which moves things by it, and for
// the glitch pass (glitch.ts), which breaks the picture up on the same frames:
// both are handed the clock and how far the picture has lost its way.
//
// Needs hash11.

export const twitchGlsl = /* glsl */`
  // A number for the twitch that is on, or was last.
  float gTwitch;

  // How hard the picture twitches at clock t, 0 between twitches. A turn every
  // 3.1 s, taken or not; a twitch is 0.07 to 0.24 s of it. 'lost' is how far the
  // picture has lost its way (uLost): no turn is taken at 0, three in four at 1.
  // Rare on purpose: a picture that jumps all the time is a picture that shakes.
  float twitchAt (float t, float lost) {
    float per = 3.1;
    float ev  = floor(t / per);
    float h   = hash11(ev + 91.0);
    float age = t - ev * per - (per - 0.3) * fract(h * 7.7);
    float dur = 0.07 + 0.17 * fract(h * 3.3);
    gTwitch   = h;
    return step(0.0, age) * step(age, dur) * step(fract(h * 13.1), 0.8 * lost - 0.06) * (0.5 + 0.5 * fract(h * 5.9));
  }
`

// perf: one hash and a handful of steps, once a pixel in each program that asks.
