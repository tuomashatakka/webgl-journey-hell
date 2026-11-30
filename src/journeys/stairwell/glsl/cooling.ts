export const coolingGlsl = `// V · THE COOLING FIELD — pale, chemical, every silhouette a curve.
// The plant stands on level terraces COOL_TERR long that step down with the
// stair behind retaining walls. One pair of natural-draught towers stands at
// the act's middle, COOL_TX off the line either side: a thin hyperboloid shell
// open at the top, its throat at three quarters of its height, carried on a
// ring of raked columns over its own cold-water basin. Either side of the
// flight a pipe rack follows it, portal frames every 6 units carrying two
// tiers of lagged pipe; beyond the racks, on the terraces clear of the
// towers, a spray pond in a concrete kerb; and on alternate sides between
// them a banded chimney.
const float COOL_TERR = 14.0;  // terrace length
const float COOL_TZ = 42.0;    // the towers' station along the act
const float COOL_TX = 31.0;    // tower axis off the line
const float COOL_TH = 46.0;    // shell top over the basin's level
const float COOL_TT = 34.0;    // throat height
const float COOL_RT = 8.5;     // throat radius
const float COOL_K = 0.327;    // the hyperbola's slope: radius 14 at the base
const float COOL_LEG = 4.5;    // the column ring's height, under the shell
const float COOL_BASIN = 16.0; // basin kerb radius
const float CHIM_X = 26.0;     // chimneys off the line
const float CHIM_H = 64.0;     // chimney height

// The terrace a station stands on: level at the stair's height at the
// terrace's middle, 3.6 under it.
float coolCell (float z) { return floor(z / COOL_TERR + 0.5) * COOL_TERR; }
float coolGround (float zc) { return pathY(4.0, zc) - 3.6; }
float coolRadius (float h) { return sqrt(COOL_RT * COOL_RT + COOL_K * COOL_K * (h - COOL_TT) * (h - COOL_TT)); }
// A terrace with a spray pond: those clear of the towers' basins.
bool coolPondCell (float zc) { return abs(zc - COOL_TZ) > 20.0; }
// The pond's plan, signed: x 10.5 to 23.5 off the line, 5.6 either side of
// the terrace's middle along it.
float coolPond (vec3 p, float zc) {
  vec2 d = abs(vec2(abs(p.x - pathX(4.0, zc)) - 17.0, p.z - zc)) - vec2(6.5, 5.6);
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}
// Water levels, for the damp on the concrete beside them.
float coolWaterAt (vec3 p) {
  float zc = coolCell(p.z);
  float gt = coolGround(COOL_TZ);
  float rr = length(vec2(abs(p.x - pathX(4.0, COOL_TZ)) - COOL_TX, p.z - COOL_TZ));
  if (rr < COOL_BASIN + 1.0) return gt + 0.4;
  if (coolPondCell(zc) && coolPond(p, zc) < 0.6) return coolGround(zc) - 0.35;
  return -1e4;
}

vec2 coolingField (vec3 p) {
  float px = pathX(4.0, p.z);
  float py = pathY(4.0, p.z);
  float dx = p.x - px;
  float adx = abs(dx);
  float hy = p.y - py;

  // The terraces: this one's top, and the higher one behind it standing as
  // a retaining wall at the step.
  float zc = coolCell(p.z);
  float g = coolGround(zc);
  float terrace = min(p.y - g, max(p.y - coolGround(zc - COOL_TERR), p.z - (zc - COOL_TERR * 0.5)));

  // The towers, level on their station whatever the stair does.
  float gt = coolGround(COOL_TZ);
  vec3 tq = vec3(abs(p.x - pathX(4.0, COOL_TZ)) - COOL_TX, p.y - gt, p.z - COOL_TZ);
  float rr = length(tq.xz);
  float h = tq.y;
  float tower = max(rr - COOL_BASIN - 0.6, h - COOL_TH - 0.5);
  float water = 1e4;
  if (tower < 1.0 && h < COOL_TH + 1.0) {
    float rs = coolRadius(h);
    float shell = (abs(rr - rs) - 0.28) * 0.78;
    shell = max(shell, max(COOL_LEG - h, h - COOL_TH));
    // A ring beam at the shell's foot and a cornice at its lip.
    float lintel = max(abs(rr - coolRadius(COOL_LEG + 0.4)) - 0.45, abs(h - COOL_LEG - 0.4) - 0.4);
    float cornice = max(abs(rr - coolRadius(COOL_TH - 0.4) - 0.1) - 0.38, abs(h - COOL_TH + 0.4) - 0.4);
    // Raked columns: forty pairs leaning either way round the ring, meeting
    // their neighbours' at the foot and under the beam, a zig-zag of legs.
    float sector = 6.2832 / 40.0;
    float ang = atan(tq.z, tq.x);
    float t = rr * (mod(ang + sector * 0.5, sector) - sector * 0.5);
    float hc = clamp(h, 0.0, COOL_LEG);
    float u = rr - mix(coolRadius(0.0) - 0.4, coolRadius(COOL_LEG), hc / COOL_LEG);
    float lean = rr * sector * 0.5 / (COOL_LEG * 0.5);
    float legs = length(vec2(u, (abs(t) - abs(h - COOL_LEG * 0.5) * lean) / sqrt(1.0 + lean * lean))) - 0.3;
    legs = max(legs, abs(h - COOL_LEG * 0.5) - COOL_LEG * 0.5);
    // The basin: a kerb round it, its floor, and its water.
    float kerb = max(abs(rr - COOL_BASIN - 0.3) - 0.3, h - 1.0);
    float basin = max(h + 1.5, rr - COOL_BASIN);
    terrace = max(terrace, COOL_BASIN - rr);
    tower = min(min(shell, legs), min(min(lintel, cornice), min(kerb, basin)));
    water = max(h - 0.4, rr - COOL_BASIN);
  }

  // The spray ponds, sunk into the terraces clear of the towers, each in a
  // kerb, with a riser every 2.4 units for the sprays.
  if (coolPondCell(zc)) {
    float pond = coolPond(p, zc);
    terrace = max(terrace, -max(pond, (g - 1.6) - p.y));
    float kerb = max(abs(pond + 0.18) - 0.18, p.y - g - 0.3);
    vec2 rq = vec2(mod(abs(p.x - pathX(4.0, zc)) - 17.0 + 1.2, 2.4) - 1.2, mod(p.z - zc + 1.2, 2.4) - 1.2);
    float riser = max(length(rq) - 0.05, max(p.y - g + 0.05, pond + 0.8));
    terrace = min(terrace, min(kerb, riser));
    water = min(water, max(pond + 0.36, p.y - g + 0.35));
  }

  // The pipe racks: portal frames every 6 units beside the flight, two
  // tiers of pipe laid along them.
  float steel = 1e4;
  float pipes = 1e4;
  float rackBound = max(abs(adx - 5.8) - 1.6, abs(hy + 1.975) - 3.98);
  if (rackBound < 0.5) {
    float zf = mod(p.z + 3.0, 6.0) - 3.0;
    float post = sdBox(vec3(abs(adx - 5.8) - 1.2, hy + 2.3, zf), vec3(0.1, 3.6, 0.1));
    float beams = sdBox(vec3(adx - 5.8, abs(hy - 0.33) - 0.87, zf), vec3(1.35, 0.07, 0.08));
    float tie = sdBox(vec3(adx - 5.8, hy + 1.6, zf), vec3(1.35, 0.05, 0.05));
    steel = min(post, min(beams, tie));
    pipes = min(length(vec2(adx - 4.95, hy + 0.25)) - 0.22, length(vec2(adx - 5.55, hy + 0.17)) - 0.3);
    pipes = min(pipes, length(vec2(adx - 6.45, hy + 0.05)) - 0.42);
    pipes = min(pipes, min(length(vec2(adx - 5.0, hy - 1.43)) - 0.16, length(vec2(adx - 5.5, hy - 1.47)) - 0.2));
    pipes = min(pipes, length(vec2(adx - 6.25, hy - 1.61)) - 0.34);
  } else {
    steel = rackBound;
    pipes = rackBound;
  }

  // The chimneys, one in each 42 units, on alternate sides: a tapering
  // shaft on a plinth with two galleries near the top.
  float cz = floor(p.z / 42.0) * 42.0 + 21.0;
  float cs = mod(floor(p.z / 42.0), 2.0) < 0.5 ? 1.0 : -1.0;
  vec3 cq = vec3(p.x - pathX(4.0, cz) - cs * CHIM_X, p.y - coolGround(cz), p.z - cz);
  float cr = length(cq.xz);
  float chimney = max(cr - 3.5, cq.y - CHIM_H - 0.5);
  if (chimney < 1.0 && cq.y < CHIM_H + 1.0) {
    float rad = mix(2.1, 1.25, saturate(cq.y / CHIM_H));
    float shaft = max(cr - rad, max(cq.y - CHIM_H, -cq.y - 6.0)) * 0.99;
    float plinth = sdBox(cq - vec3(0.0, -2.0, 0.0), vec3(2.8, 3.2, 2.8));
    float gallery = min(max(abs(cr - rad - 0.4) - 0.5, abs(cq.y - 42.0) - 0.08),
                        max(abs(cr - rad - 0.4) - 0.5, abs(cq.y - 58.0) - 0.08));
    chimney = min(min(shaft, gallery), plinth);
  }

  float concrete = min(terrace, tower);
  float machine = min(pipes, chimney);
  vec2 r = concrete < machine ? vec2(concrete, M_CONCRETE) : vec2(machine, M_MACHINE);
  if (steel < r.x) r = vec2(steel, M_STEEL);
  return water < r.x ? vec2(water, M_WATER) : r;
}
`
