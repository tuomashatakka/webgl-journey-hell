// Threads: what hangs and what is spun. A thread of the black with a drop on
// its end, from a tentacle's tip (sdDrip, asked by sdLimb) and from a beam
// (sdDrips); and the webs, a net of silk and root that the brood has spun
// where it could make it fast. brood.ts asks all of them where they are, and
// shade draws a web as M_BONE with tag y 2 or 3.
//
// A web is a fan of spokes in a plane and a spiral between them. The spokes
// are its sectors' edges, so a point is asked of its own sector only, and the
// spiral of the chords either side of it; what bends the plane is the
// caller's, through webBend, and so is the slope that adds.

export const threadsGlsl = /* glsl */`
  // The drop on the end of a hanging tentacle. q is from the tip and y is up;
  // tipR is the tip's radius and fall how far a drop may go. A thread hangs
  // from the tip and swells a drop on its end, which lets go, falls and is
  // gone, on a clock of its own (three and a half to six seconds); the thread
  // snaps back to a bead. It keeps inside a cylinder of 0.4 m about the tip's
  // line, and that is what is handed back from anywhere else.
  float sdDrip (vec3 q, float tipR, float seed, float on, float fall) {
    float b = max(length(q.xz) - 0.4, max(q.y - 0.4, -fall - 0.4 - q.y));
    if (b > 0.25) return b;
    float per = 3.4 + 2.6 * hash11(seed * 7.3 + 1.0);
    float ph  = fract(gT / per + hash11(seed * 3.1 + 5.0));
    float sw  = sat(ph / 0.68);
    float tau = max(ph - 0.68, 0.0) * per;
    float rd  = on * min(0.1 + 0.25 * tipR, 0.26) * (0.5 + 0.5 * sw);
    float yd  = ph < 0.68 ? -(0.12 + 0.8 * sw * sw) : -0.92 - 4.9 * tau * tau;
    float top = ph < 0.68 ? yd : -0.12 * (1.0 - sat(tau * 5.0));
    float th  = length(vec2(length(q.xz), q.y - clamp(q.y, top, 0.0))) - 0.4 * rd;
    float dr  = yd > -fall ? length(q - vec3(0.0, yd, 0.0)) - rd : 1e5;
    return smin(th, dr, 0.05) * 0.9;
  }

  // What drips from the underside of a beam that runs across the route: a
  // thread of the black to a slot, with a drop on the end of it, in more of
  // the slots and longer every lap. q is from the middle of the beam's
  // underside, x along it and z across; wide is half the beam's length, pitch
  // a slot's width and reach the longest thread. A thread keeps a hand clear
  // of its slot's sides, and that stands in for the next one.
  float sdDrips (vec3 q, float wide, float pitch, float reach, float seed) {
    // Nothing drips yet: no slot has filled.
    if (uRot.x < 0.2) return 1e5;
    float slab = max(max(abs(q.z) - 0.14, abs(q.x) - wide), max(-reach - 0.2 - q.y, q.y - 0.1));
    if (slab > 0.3) return slab;
    float xi  = floor(q.x / pitch);
    float xl  = q.x - (xi + 0.5) * pitch;
    float h   = hash11(xi * 3.7 + seed);
    float on  = smoothstep(0.0, 0.25, 0.9 * uRot.x - 0.18 - h);
    float gap = 0.5 * pitch - abs(xl) + 0.06;
    if (on <= 0.0) return gap;
    float len = reach * (0.12 + 0.88 * fract(h * 7.1) * fract(h * 7.1)) * on * (0.9 + 0.1 * sin(gT * 0.5 + h * 40.0));
    vec2  o   = vec2(xl - 0.3 * pitch * (fract(h * 13.3) - 0.5), q.z);
    float t   = sat(-q.y / len);
    float r   = mix(0.11, 0.03, t) + 0.08 * smoothstep(0.88, 1.0, t);
    return min((length(vec2(length(o), q.y - clamp(q.y, -len, 0.0))) - r) * 0.9, gap);
  }

  // A web: what the stalks have spun where they could make it fast, a net of
  // silk and root. In its own plane q is from its hub (x across, y up), and s
  // is off the plane. Its spokes fan from the angle 'from' across 'span', n
  // sectors of them, from r0 out to r1, knotted along their length like a
  // root. Between them a spiral about 'gap' apart, from 0.3 m past r0, each
  // chord of it up to half a gap out of true; a chord is gone where its
  // number is under 'tear', which is tear.x at r0 and tear.y at r1 (over 1
  // where it was torn through). On some of the knots where a chord meets a
  // spoke a growth has come up. 'thick' is the spokes' radius at r0 and at
  // r1, the chords', the growths'; px the least any of it may be, a pixel
  // where it is. The caller bends the plane it is in (webBend). The spokes
  // are the sectors' edges, so a point is asked of its own sector only: the
  // chords either side of it, and of the rest how far off the nearest could
  // be. gWeb: x how far out along it the point is, y 1 on a growth.
  vec2 gWeb;
  float sdWeb (vec2 q, float s, float from, float span, float n, float r0, float r1, float gap, vec2 tear, float seed, vec4 thick, float px) {
    float r  = length(q);
    float w  = span / n;
    float a  = mod(atan(q.y, q.x) - from - 0.5 * span + PI, TAU) - PI + 0.5 * span;
    float k  = clamp(floor(a / w), 0.0, n - 1.0);
    float b  = a - (k + 0.5) * w;
    vec2  e  = r * vec2(cos(b), sin(b));
    vec2  cs = vec2(cos(0.5 * w), sin(0.5 * w));
    // The nearer spoke: the one on the point's side of its sector's middle.
    vec2  f  = vec2(e.x, abs(e.y));
    float sp = clamp(dot(f, cs), r0, r1);
    float ki = k + step(0.0, e.y);
    float rs = max(mix(thick.x, thick.y, (sp - r0) / (r1 - r0)) * (1.0 + 0.25 * sin(sp * 5.0 + ki * 2.3)), px);
    float d  = length(vec2(length(f - sp * cs), s)) - rs;
    gWeb     = vec2(sp, 0.0);
    // The spiral hangs slack between the spokes: each chord bows in toward
    // the hub, by a quarter of its half-length at its middle and not at all
    // where it is made fast, so the net is scalloped as silk is and not
    // ruled across like a ladder. That is a warp of the sector across (ex),
    // whose slope is half across and 1.09 along at most (1.19), so the
    // spiral's distances are scaled 0.84.
    float hc = r * cs.y;
    float tt = clamp(e.y / max(hc, 1e-4), -1.0, 1.0);
    float ex = e.x + 0.25 * hc * (1.0 - tt * tt);
    // The spiral, counted in gaps: chord j is at j and up to half a gap past
    // it, so the nearest below and above the point are among j - 1 to j + 1,
    // and every other one is a gap off at least.
    float u    = (ex / cs.x - r0 - 0.3) / gap - k / n;
    float j    = floor(u);
    float last = floor((r1 - r0 - 0.45) / gap - k / n - 0.5);
    float rc   = max(thick.z, px);
    d = min(d, (min(u - j + 1.5, j + 2.0 - u) * gap * cs.x - rc) * 0.84);
    for (int i = -1; i < 2; i++) {
      float ji = j + float(i);
      if (ji < 0.0 || ji > last) continue;
      float h   = hash21(vec2(ji * 7.0 + k, seed));
      float rho = r0 + 0.3 + gap * (ji + 0.5 * fract(h * 3.1) + k / n);
      float x   = sat((rho - r0) / (r1 - r0));
      if (h < mix(tear.x, tear.y, x * (2.0 - x))) continue;
      float dc = (length(vec2(length(vec2(ex - rho * cs.x, max(abs(e.y) - rho * cs.y, 0.0))), s)) - rc) * 0.84;
      if (dc < d) { d = dc; gWeb = vec2(rho, 0.0); }
      if (fract(h * 13.7) < 0.45) {
        float dk = length(vec3(f - rho * cs, s)) - max(thick.w * (0.6 + 0.8 * fract(h * 5.3)), px);
        if (dk < d) { d = dk; gWeb = vec2(rho, 1.0); }
      }
    }
    return d;
  }

  // The plane a web is in, bent: q wanders up to 'wave' metres either way, a
  // turn in about 4.5 m, so that its spokes run like roots and its spiral is
  // out of true, and the whole of it hangs 'sag' lower toward its free edge,
  // where 'free' is 1. What that adds to the slope is 1.4 wave, and 2 sag
  // over the metres 'free' rises in: the caller divides by it.
  vec2 webBend (vec2 q, float wave, float sag, float free, float seed) {
    return q + wave * vec2(sin(1.4 * q.y + seed), sin(1.4 * q.x + 2.0 * seed)) + vec2(0.0, sag * free * free);
  }
`

// perf: map-side. A drop is a thread, a ball and a smooth minimum, inside a
// cylinder about where it can be; a beam's drips one slot of them, behind a
// slab. A web only within its reach (brood.ts keeps it behind a ball or a
// ring, and a half-plane): an atan, two sines and two cosines, a spoke, and up
// to three chords, each a hash, two lengths and a growth's one.
