// The black: what everything in the city is turning into. It is not painted
// on. Where it has taken a wall, a floor or a column, that surface swells
// with it (a lumpy coat, up to a third of a metre by the end) and sags in
// runs, and the shade (light.ts) draws it as what it is: a jelly, thin and
// stained at its edge, deep and black where it is thick, wet all over, and
// with no colour of its own.
//
// One field says where, for the map and for the shade alike, so the swell and
// the colour agree. It is sines and no noise: the map asks it at every sample
// near a surface. The coat's slope is bounded (0.05 + 1.1 rot, measured at
// 0.13 to 0.88 over the three laps), so the swollen distance is divided by
// one more than that; and since the coat is nowhere thicker than GOO_MOST, a
// distance less that much is a bound too, and the larger of the two is taken:
// away from a surface the swell costs a subtraction.

export const gooGlsl = /* glsl */`
  // The rot at which the first of it is thick enough to ask after.
  const float GOO_FROM = 0.1;

  // How far the black has got at a place: it has taken it where this is over
  // gooEdge. Two slow waves and the height off the floor (it comes up from the
  // foot of everything), read a little higher up in runs along a wall, so that
  // every patch hangs down in tongues, which work their way lower.
  float gooField (vec3 p) {
    float al  = p.x + p.z;
    float run = 0.5 + 0.5 * sin(al * 2.3 + 1.7 * sin(al * 0.71));
    float y   = p.y + (0.3 + 1.5 * uRot.x) * run * run * (0.8 + 0.2 * sin(gT * 0.21 + al));
    float a   = sin(p.x * 0.47 + 1.3 * sin(p.z * 0.23 + 1.0)) * sin(p.z * 0.41 + 1.1 * sin(y * 0.29));
    float b   = sin(y * 0.36 + 0.8 * sin(p.x * 0.31 + p.z * 0.27) + 2.0);
    return 0.5 + 0.22 * a + 0.16 * b + 0.16 * (1.0 - smoothstep(0.0, 3.0 + 16.0 * uRot.x, y));
  }

  // The edge it is cut at: next to nothing is taken at the start, nearly all of it by the end.
  float gooEdge () { return 0.98 - 0.8 * uRot.x; }

  // The thickest the coat can be, metres.
  float gooMost () { return (0.08 + 0.17 * uRot.x) * 1.48; }

  // How thick the coat is at p, metres, for a field value f: nothing at the
  // patch's edge, most well inside it, in lumps that heave.
  float gooThick (vec3 p, float f) {
    float e  = gooEdge();
    float on = smoothstep(e - 0.02, e + 0.4, f);
    if (on <= 0.0) return 0.0;
    float lump = sin(p.x * 2.6 + 1.4 * sin(p.y * 1.7)) * sin(p.z * 2.4 + 1.2 * sin(p.x * 1.5)) + 0.6 * sin(p.y * 2.2 + 2.0 * sin(p.z * 1.6) - 0.35 * gT);
    return (0.08 + 0.17 * uRot.x) * on * (1.0 + 0.3 * lump);
  }

  // A distance d to what the city is built of, swollen by the coat.
  float gooSwell (vec3 p, float d) {
    float most = gooMost();
    if (d > most + 0.5) return d - most;
    return max(d - most, (d - gooThick(p, gooField(p))) / (1.05 + 1.1 * uRot.x));
  }

  // The coat in the shade, at a hit p seen along rd with normal n, t metres
  // off. Takes what the surface under it is made of (base, gloss, glow) and
  // gives it back coated; returns how much light the jelly passes at its thin
  // edges and where the eye grazes it (0 for none), for the caller to fill
  // with the light the place is in. 'thick' is the coat's own depth there,
  // metres. It is black, and has no colour of its own: no violet in its
  // stain, and it does not answer the lightning. And it is drawn as patches
  // only near to: from 12 m its edge goes soft and by 40 m it is a faint
  // darkening without an edge or a shine, or everything a little way off is
  // blotched with it.
  float gooCoat (vec3 p, vec3 rd, vec3 n, float thick, float t, inout vec3 base, inout float gloss, inout vec3 glow) {
    float near  = 1.0 - smoothstep(12.0, 40.0, t);
    float f     = gooField(p);
    float taken = smoothstep(gooEdge(), gooEdge() + mix(0.5, 0.05, near), f) * mix(0.3, 1.0, near);
    if (taken <= 0.0) return 0.0;
    // Thin, it is a stain on what it covers; a hand deep, it is black.
    float body = sat(thick / 0.1);
    vec3  seen = mix(base * 0.5, vec3(0.012, 0.011, 0.014), body);
    base  = mix(base, seen, taken);
    gloss = mix(gloss, mix(0.5, 0.93, near), taken);
    glow *= 1.0 - taken * body;
    float graze = 1.0 - sat(dot(n, -rd));
    return taken * near * (0.6 * (1.0 - body) + 0.8 * graze * graze);
  }
`

// perf: map-side, but only within half a metre of the thickest coat: eight
// sines for the field and five for the lumps, nothing while the rot is under
// a tenth (dispatch.ts) and nothing on the light build. The swollen distance
// is at worst 0.46 of the true one at the end of the third lap, so a hit there
// takes more steps to close on: `wjh probe veilbreak --evals` has the count.
// The shade asks the field once more per hit.
