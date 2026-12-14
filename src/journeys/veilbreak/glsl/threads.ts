// Threads: what hangs and what has grown. A thread of the black with a drop on
// its end, from a tentacle's tip (sdDrip, asked by sdLimb) and from a beam
// (sdDrips); and the growths: what the brood has spun where it could make it
// fast has taken as a fungus takes, and is one. brood.ts asks all of them
// where they are, and shade draws a growth as M_BONE with tag y 2 to 5.
//
// A growth is a fan of cords in a plane, lumpy and thickest where they are
// made fast, a lace between them (a thin flesh full of round holes, each with
// a rolled rim, as a stinkhorn's veil is), a slack cord along its free edge,
// fruiting bodies on some of the cords, and slime that hangs from the free
// edge in threads and drips (sdOoze). The cords are its sectors' edges, so a
// point is asked of its own sector only, and of the lace the one cell it is
// in; what bends the plane is the caller's, through webBend, and so is the
// slope that adds.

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

  // A growth: what the stalks spun where they could make it fast, and what
  // has taken it since. In its own plane q is from its hub (x across, y up),
  // and s is off the plane. Its cords fan from the angle 'from' across
  // 'span', n sectors of them, from r0 out to r1, lumpy along their length.
  // Between them, from a quarter metre past r0, a lace: rows 'gap' deep of
  // two cells to a sector, each a thin flesh with one round hole in it, the
  // hole's rim rolled thick; a cell is torn (its hole is nearly all of it)
  // where its number is under 'tear', which is tear.x at r0 and tear.y at r1
  // (over 1 where all of it is gone). Along the free edge (r1, or r0 where
  // 'inner' is 1) a cord hangs slack from spoke to spoke, bowing in toward
  // the hub by a quarter of its half-length. On some of the cords a fruiting
  // body has come up, a cap and a smaller one beside it. 'thick' is the
  // cords' radius at r0 and at r1, the edge cord's, the caps'; px the least
  // any of it may be, a pixel where it is. The caller bends the plane it is
  // in (webBend). The slack cord is a warp of the sector across (slope 1.19:
  // its distance is scaled 0.84), and the lace's rim, its ruffle and what
  // puts its cells out of true slopes of 0.4, 0.3 and 0.3 (0.75).
  // gWeb: x how far out along it the point is; y what of it: 0 a cord, 1 a
  // cap, 2 the lace.
  vec2 gWeb;
  float sdWeb (vec2 q, float s, float from, float span, float n, float r0, float r1, float gap, vec2 tear, float seed, vec4 thick, float px, float inner) {
    float r  = length(q);
    float w  = span / n;
    float a  = mod(atan(q.y, q.x) - from - 0.5 * span + PI, TAU) - PI + 0.5 * span;
    float k  = clamp(floor(a / w), 0.0, n - 1.0);
    float b  = a - (k + 0.5) * w;
    vec2  e  = r * vec2(cos(b), sin(b));
    vec2  cs = vec2(cos(0.5 * w), sin(0.5 * w));
    // The nearer cord: the one on the point's side of its sector's middle.
    vec2  f  = vec2(e.x, abs(e.y));
    float sp = clamp(dot(f, cs), r0, r1);
    float ki = k + step(0.0, e.y);
    float rs = max(mix(thick.x, thick.y, (sp - r0) / (r1 - r0)) * (1.0 + 0.3 * sin(sp * 5.0 + ki * 2.3) + 0.2 * sin(sp * 13.0 + ki * 5.1)), px);
    float d  = length(vec2(length(f - sp * cs), s)) - rs;
    gWeb     = vec2(sp, 0.0);

    // The lace: the one cell the point is in, looked up a little out of
    // true (11 cm either way, a turn in two or three metres), so that the
    // holes do not stand in ranks. A hole keeps inside its cell, so within
    // it the nearest flesh is its own rim; where a cell is torn its hole is
    // nearly all of it, and what is left between such holes is a net of
    // strands a few centimetres through.
    float rw   = r + 0.11 * sin(b * r * 2.3 + 1.7 * k + seed);
    float bw   = b + 0.11 / max(r, 1.0) * sin(r * 2.9 + 2.3 * k + seed);
    float X    = rw - r0 - 0.25;
    float i    = floor(X / gap);
    float rows = floor((r1 - r0 - 0.25) / gap);
    if (i >= 0.0 && i < rows) {
      float rm   = r0 + 0.25 + (i + 0.5) * gap;
      float gy   = 0.5 * rm * w;
      float j    = bw < 0.0 ? 0.0 : 1.0;
      float h    = hash21(vec2(i * 7.0 + k + 31.0 * j, seed));
      float xr   = sat((rm - r0) / (r1 - r0));
      float gone = step(h, mix(tear.x, tear.y, xr * (2.0 - xr)));
      // The flesh is not flat: it ruffles off its plane by 7 cm (a slope of 0.3).
      float ruf  = 0.07 * sin(r * 3.1 + 2.0 * k + seed) * sin(b * r * 4.3 + i);
      vec2  c    = vec2(rm, (j - 0.5) * gy) + (1.0 - gone) * 0.2 * vec2(gap * (fract(h * 3.1) - 0.5), gy * (fract(h * 5.7) - 0.5));
      vec2  hr   = mix(vec2(min(gap, gy) * (0.1 + 0.2 * fract(h * 9.3))), vec2(0.45 * gap, 0.45 * gy), gone);
      vec2  o    = vec2(rw - c.x, bw * r - c.y) / hr;
      float mem  = (1.0 - length(o)) * min(hr.x, hr.y);
      float t    = max(0.014 + 0.03 * smoothstep(0.08, 0.0, -mem), px);
      float dl   = max(abs(s - ruf) - t, mem) * 0.75;
      if (dl < d) { d = dl; gWeb = vec2(r, 2.0); }
    }
    else d = min(d, length(vec2(max(-X, X - rows * gap) + 0.05, max(abs(s) - 0.09, 0.0))));

    // The cord along the free edge, slack between the spokes.
    float rf = inner > 0.5 ? r0 : r1;
    float hc = r * cs.y;
    float tt = clamp(e.y / max(hc, 1e-4), -1.0, 1.0);
    float ex = e.x + 0.25 * hc * (1.0 - tt * tt);
    float rc = max(thick.z * (1.0 + 0.3 * sin(b * r * 9.0 + 2.0 * k)), px);
    float dc = (length(vec2(length(vec2(ex - rf * cs.x, max(abs(e.y) - rf * cs.y, 0.0))), s)) - rc) * 0.84;
    if (dc < d) { d = dc; gWeb = vec2(rf, 0.0); }

    // What has fruited on the nearer cord, in the point's row and the rows either side.
    for (int m = -1; m < 2; m++) {
      float im = i + float(m);
      if (im < 0.0 || im >= rows) continue;
      float h = hash21(vec2(im * 13.0 + ki, seed + 7.0));
      if (fract(h * 13.7) > 0.42) continue;
      float rho = r0 + 0.25 + (im + 0.3 + 0.4 * fract(h * 3.3)) * gap;
      float R   = max(thick.w * (0.6 + 0.9 * fract(h * 5.3)), px);
      float sd  = fract(h * 7.7) < 0.5 ? -1.0 : 1.0;
      float dk  = min(length(vec3(f - rho * cs, s - sd * 0.6 * R)) - R, length(vec3(f - (rho + 1.1 * R) * cs, s + sd * 0.5 * R)) - 0.6 * R);
      if (dk < d) { d = dk; gWeb = vec2(rho, 1.0); }
    }
    return d;
  }

  // What a growth drips: slime, from its free edge. In the growth's own
  // plane (q, with y up, and s off it) the edge is the arc of radius rf about
  // the hub, its under side (sg -1) or its upper (sg 1), between x = xs.x and
  // xs.y; a slot every half metre along x has a thread or has none, more of
  // them with the rot. A thread hangs from a quarter metre up inside the
  // growth down to its own length under the edge ('reach' at the most,
  // breathing), thinning, and swells a bead on its end, which lets go, falls
  // 'fall' metres and is gone, on a clock of its own (2.6 to 5.6 s). It
  // keeps 0.13 m either side of its slot's middle, and that stands in for the
  // next.
  float sdOoze (vec2 q, float s, float rf, float sg, vec2 xs, float reach, float fall, float seed) {
    float xi = floor(q.x * 2.0);
    float xc = (xi + 0.5) * 0.5;
    float xl = q.x - xc;
    float t  = sg * sqrt(max(rf * rf - xc * xc, 0.0)) - q.y;
    float next = 0.37 - abs(xl);
    float h  = hash11(xi * 3.7 + seed);
    float on = smoothstep(0.0, 0.2, 1.1 * uRot.x - 0.3 - 0.6 * h) * step(xs.x, xc) * step(xc, xs.y);
    if (on <= 0.0) return next;
    float box = max(max(abs(xl) - 0.13, abs(s) - 0.1), max(-0.3 - t, t - reach - fall - 0.1));
    if (box > 0.1) return min(box, next);
    float len = reach * (0.12 + 0.88 * fract(h * 7.1) * fract(h * 7.1)) * on * (0.92 + 0.08 * sin(gT * 0.6 + h * 40.0));
    float per = 2.6 + 3.0 * fract(h * 5.3);
    float ph  = fract(gT / per + fract(h * 11.3));
    float sw  = sat(ph / 0.7);
    float tau = max(ph - 0.7, 0.0) * per;
    vec2  o   = vec2(xl - 0.12 * (fract(h * 13.3) - 0.5), s);
    float tc  = clamp(t, -0.25, len);
    float th  = length(vec2(length(o), t - tc)) - mix(0.028, 0.009, sat(tc / len));
    float bd  = length(vec3(o, t - len)) - (ph < 0.7 ? 0.018 + 0.034 * sw * sw : 0.018);
    float d   = smin(th, bd, 0.03);
    float yf  = len + 0.04 + 4.9 * tau * tau;
    if (ph >= 0.7 && yf < len + fall) d = min(d, length(vec3(o, t - yf)) - 0.045);
    return min(d * 0.9, next);
  }

  // The plane a growth is in, bent: q wanders up to 'wave' metres either way, a
  // turn in about 4.5 m, so that its cords run like roots and its lace is
  // out of true, and the whole of it hangs 'sag' lower toward its free edge,
  // where 'free' is 1. What that adds to the slope is 1.4 wave, and 2 sag
  // over the metres 'free' rises in: the caller divides by it.
  vec2 webBend (vec2 q, float wave, float sag, float free, float seed) {
    return q + wave * vec2(sin(1.4 * q.y + seed), sin(1.4 * q.x + 2.0 * seed)) + vec2(0.0, sag * free * free);
  }
`

// perf: map-side. A drop is a thread, a ball and a smooth minimum, inside a
// cylinder about where it can be; a beam's drips one slot of them, behind a
// slab. A growth only within its reach (brood.ts keeps it behind a ball or a
// ring, and a half-plane, and what it drips behind a box): an atan, four
// sines and two cosines, a cord, one cell of lace (a hash, a length and a
// smoothstep), the edge cord, and up to three caps, each a hash and two
// lengths; its slime one slot, a hash, and inside the slot's box a thread, a
// bead and a drop.
