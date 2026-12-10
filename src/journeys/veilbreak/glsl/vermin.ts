// What crawls the brood hall: its floor, its walls and its crown.
//
// A stub until the hall is filled: the map asks sdVermin of every sample in
// the hall, after the hall's own clutches and slugs, and shade asks verminSkin
// of whatever it hit that is M_LARVA.

export const verminGlsl = /* glsl */`
  // The hall's vermin, joined to what the hall already holds. p is the world's
  // point, z metres into the hall's band, d the distance so far.
  float sdVermin (vec3 p, float z, float d) {
    return d;
  }

  // The skin of one of them (M_LARVA) at p, seen along rd, facing n; tag is
  // what the map left in gTag. Fills what shade lights: its colour, how wet it
  // is, and what it gives off.
  void verminSkin (vec3 p, vec3 rd, vec3 n, vec2 tag, inout vec3 base, inout float gloss, inout vec3 glow) {
    base  = vec3(0.3, 0.27, 0.24);
    gloss = 0.8;
  }
`

// perf: nothing yet: one call a map sample in the hall, and it returns what it was handed.
