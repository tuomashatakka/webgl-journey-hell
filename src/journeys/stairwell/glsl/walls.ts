export const wallsGlsl = `// --- the walls between the acts -----------------------------------------------

// A barrier at a seam: two hundred units of wall, fifty high, with a portal
// tunnel carrying the stair through it. Its style follows the act it closes:
// the spillway, the bridge and the cooling field end in a dam, the canyon, the
// quarry and the torn ground in a cliff. Either way the bore is lined in
// concrete and comes out through a headwall, with a flood lamp either side.
//
// Everything is laid out on the wall's own face: x across and y up from the
// rail where the stair goes through its middle, w out from the face. Both faces
// are the same, so the wall is the same wall from either side of a switch.
const float WALL_PROUD = 5.0;  // the furthest anything stands out of a face
const float RIB_PITCH = 12.0;  // the dam's buttresses, the portal between two
const float DECK_Y = 9.0;      // its first gallery over the rail
const float DECK_H = 11.0;     // and the next ones over that

bool wallIsRock (float closing) { return (closing > 1.5 && closing < 3.5) || closing > 4.5; }

// One bed of the cliff at x: blocks between joints, each standing at its own
// depth and turned a little, the joint a scarp as wide as the block is broken.
// The joints lean, and some have not opened. at: the block's hashes.
float cliffBed (float k, vec2 q, out vec2 at) {
  float width = 4.5 + 9.0 * hash11(k * 1.7 + 40.0);
  float lean = (hash11(k * 4.3 + 10.0) - 0.5) * 0.9;
  float u = (q.x + q.y * lean + sin(q.y * 0.9 + k) * 0.35) / width + hash11(k * 2.3 + 60.0) * 7.0;
  float c = floor(u);
  float f = u - c;
  float a = hash12(vec2(c, k) + 80.0);
  float b = hash12(vec2(c + 1.0, k) + 80.0);
  at = vec2(hash11(k * 3.1 + 20.0), a);
  float scarp = 0.05 + 0.4 * hash12(vec2(c, k) + 17.0);
  float turn = (a - 0.5) * (f - 0.5);
  return at.x * 1.2 + mix(a + turn, b - (b - 0.5) * 0.5, smoothstep(1.0 - scarp, 1.0, f));
}

// Which bed a height on the cliff is in, counted up: the bedding dips across the
// wall and is folded a little, and no two beds are as thick.
float cliffBeds (vec2 q) {
  float y = q.y + q.x * 0.07 + sin(q.x * 0.045 + 1.0) * 1.6;
  return y * 0.27 + 0.2 * sin(y * 0.83) + 0.05 * sin(q.x * 0.8 + sin(q.x * 0.37) * 2.0);
}

// How far the cliff stands out of the wall's face, 0 to WALL_PROUD: buttresses
// with gullies between them, a batter toward the foot, and the beds. Cut back
// round the portal (dx: off the stair's own line), where the headwall is let in.
float cliffFace (vec2 q, float dx, out vec2 at) {
  float s = cliffBeds(q);
  float k = floor(s);
  vec2 above;
  float beds = mix(cliffBed(k, q, at), cliffBed(k + 1.0, q, above), smoothstep(0.84, 1.0, s - k));
  float gully = abs(sin(q.x * 0.105 + sin(q.y * 0.07) * 0.5 + 0.9));
  float rough = sin(q.x * 1.3 + q.y * 0.7) * sin(q.y * 1.9 - q.x * 0.5) * 0.1;
  float face = beds + rough + 0.1 + 1.5 * sqrt(gully) + 1.1 * saturate(1.0 - q.y / WALL_TOP);
  return face * mix(0.12, 1.0, smoothstep(7.0, 12.5, max(abs(dx), q.y - 1.0)));
}

// The dam's gallery nearest a height, as the height of its deck.
float deckAt (float y) { return DECK_Y + DECK_H * clamp(floor((y - DECK_Y) / DECK_H + 0.35), 0.0, 3.0); }

// From a point on a wall to the lamp that lights it: a flood either side of
// the portal, and on a dam a bulkhead lamp over each gallery's door. on: some
// of the doors have been dark for years.
vec3 wallLamp (vec3 q, float dx, float closing, out float on) {
  on = 1.0;
  vec3 v = vec3(abs(dx) - 4.5, q.y - 4.6, q.z - 1.5);
  if (!wallIsRock(closing) && q.y > 6.8) {
    float bay = floor(q.x / RIB_PITCH + 0.5);
    float deck = deckAt(q.y);
    on = step(0.35, hash12(vec2(bay + 30.0, deck)));
    v = vec3(q.x - bay * RIB_PITCH, q.y - deck - 2.75, q.z - 0.22);
  }
  return v;
}

// The dam's face: battered buttresses, and across the bays between them the
// inspection galleries on their brackets, each with a handrail and a door.
// Returns (concrete, steel).
vec2 damFace (vec3 q) {
  float rib = abs(mod(q.x, RIB_PITCH) - 0.5 * RIB_PITCH);
  float proud = clamp(3.9 - q.y * 0.055, 1.3, 4.6);
  float buttress = max(max(rib - 0.85, (q.z - proud) * 0.98), q.y - WALL_TOP + 1.5);
  float bay = mod(q.x + 0.5 * RIB_PITCH, RIB_PITCH) - 0.5 * RIB_PITCH;
  float y = q.y - deckAt(q.y);
  float door = sdBox(vec3(bay, y - 1.2, q.z), vec3(0.6, 1.2, 0.5));
  float face = max(q.z, -door);
  float deck = sdBox(vec3(0.0, y + 0.12, q.z - 0.6), vec3(1.0, 0.12, 0.7));
  float bracket = sdBox(vec3(mod(bay + 1.5, 3.0) - 1.5, y + 0.6, q.z - 0.4), vec3(0.14, 0.5, 0.5));
  bracket = max(bracket, (q.z - 1.1 - (y + 0.3) * 0.9) * 0.74);
  float crest = sdBox(vec3(0.0, q.y - WALL_TOP - 0.3, q.z), vec3(1.0, 0.9, 1.7));
  vec2 post = vec2(mod(bay + 0.75, 1.5) - 0.75, q.z - 1.22);
  float rail = min(length(vec2(y - 1.05, q.z - 1.22)), length(vec2(y - 0.55, q.z - 1.22))) - 0.045;
  rail = min(rail, max(length(post) - 0.04, abs(y - 0.5) - 0.55));
  return vec2(min(min(face, buttress), min(min(deck, bracket), crest)), rail);
}

vec2 barrier (vec3 p, float zs, float closing) {
  float zl = abs(p.z - zs) - SEAM;
  float bound = zl - WALL_PROUD;
  if (bound > 1.0) return vec2(bound, M_WALL);
  float dx = p.x - pathXJ(p.z);
  float dy = p.y - railJ(p.z);
  vec3 q = vec3(p.x - pathXJ(zs), p.y - railJ(zs), zl);

  // The bore follows the stair, and widens at each mouth for a reveal.
  float bore = max(abs(dx) - 2.9, abs(dy - 1.5) - 3.0);
  bore = min(bore, max(max(abs(dx) - 3.4, abs(dy - 1.7) - 3.3), -0.6 - zl));

  // Its lining, and the headwall it comes out through: a frame round the mouth
  // with wing walls stepping down either side, under a coping.
  float crown = 6.3 - max(abs(dx) - 4.9, 0.0) * 0.75;
  float lining = max(max(abs(dx) - 7.0, (dy - crown) * 0.8), zl - 1.1);
  lining = min(lining, max(max(abs(dx) - 7.2, abs(dy - crown - 0.15) * 0.8 - 0.2), zl - 1.4));

  float wall;
  vec2 res = vec2(1e4, M_STEEL);
  if (wallIsRock(closing)) {
    vec2 at;
    wall = (zl - cliffFace(q.xy, dx, at)) * 0.55;
  } else {
    vec2 dam = damFace(q);
    wall = dam.x;
    res.x = dam.y;
  }
  wall = max(wall, max(q.y - WALL_TOP - 1.2, abs(q.x) - 160.0));

  float solid = max(min(wall, lining), -bore);
  if (solid < res.x) res = vec2(solid, lining < 0.03 ? M_LINING : M_WALL);

  // Light strips in the tunnel roof, the only light inside, and the lamps.
  float strip = sdBox(vec3(dx, dy - 4.45, mod(p.z - zs + 1.0, 2.0) - 1.0), vec3(0.18, 0.03, 0.6));
  strip = max(strip, zl + 0.5);
  float on;
  strip = min(strip, sdBox(wallLamp(q, dx, closing, on), vec3(0.2, 0.09, 0.12)));
  return strip < res.x ? vec2(strip, M_LAMP) : res;
}

// What the wall's lamps put on it.
vec3 wallLight (Surface s, vec3 V, vec3 p, float zs, float closing, float ao) {
  float on;
  vec3 q = vec3(p.x - pathXJ(zs), p.y - railJ(zs), abs(p.z - zs) - SEAM);
  float dx = p.x - pathXJ(p.z);
  vec3 d = -wallLamp(q, dx, closing, on);
  if (q.y <= 6.8 || wallIsRock(closing)) d.x *= dx < 0.0 ? -1.0 : 1.0;
  d.z += 0.35;
  d.z *= p.z < zs ? -1.0 : 1.0;
  float r2 = dot(d, d);
  return shadeBrdf(s, V, d * inversesqrt(r2)) * vec3(3.4, 2.3, 1.2) * on * ao / (0.25 + r2 * 0.3);
}

`
