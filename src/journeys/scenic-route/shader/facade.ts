import { noiseChunk, lightingChunk } from './chunks'
import { duskChunk } from './viaduct'
import { chunk } from '𐕣/glsl/chunk'


/**
 * A tower's wall as a wall: bays fitted to the face so a window never runs into
 * a corner, set back behind it, with a room behind the glass.
 *
 * Nothing here is geometry. A face is one flat sheet; the ray that meets it is
 * carried on inside, in the face's own frame (metres along, up and in), to
 * the glass or to whichever side of the opening it meets first, and the sun is
 * carried back out the same way to find what the opening shades. The openings
 * are axis-aligned boxes, so both are a divide and a min.
 *
 * Four kinds by seed: punched windows in masonry, masonry piers with the
 * windows and spandrels recessed between them, concrete with ribbon windows,
 * and a curtain wall between fins. *cont* says an opening runs on into the next
 * bay (x) or floor (y), and has no side there.
 */
export const facadeChunk = chunk('scenic/facadeChunk', /* glsl */`
struct Bay {
  vec2  cell;      // width and storey height asked for, metres
  vec2  lo;        // the opening, metres in from the bay's left and up from its floor
  vec2  hi;        // and from its right and down from its ceiling
  vec2  cont;
  float depth;     // glass behind the wall
  float corner;    // solid wall at each end of a face
  float spandrel;  // opaque panel at the glass line, metres up from the floor
  float curtain;
};
Bay bayFor (float seed) {
  float k = hash12(vec2(seed * 7.1, 3.0));
  float v = hash12(vec2(seed, 31.0));
  if (k < 0.24) return Bay(vec2(3.0 + v, 3.5), vec2(0.75, 0.85), vec2(0.75, 0.55), vec2(0.0), 0.38, 1.1, 0.0, 0.0);
  if (k < 0.45) return Bay(vec2(2.4 + v, 3.7), vec2(0.42, 0.0), vec2(0.42, 0.0), vec2(0.0, 1.0), 0.5, 1.5, 1.15, 0.0);
  if (k < 0.62) return Bay(vec2(1.6, 3.6), vec2(0.0, 1.15), vec2(0.0, 0.6), vec2(1.0, 0.0), 0.42, 0.9, 0.0, 0.0);
  return Bay(vec2(1.5 + 0.7 * v, 3.9), vec2(0.07, 0.0), vec2(0.07, 0.0), vec2(0.0, 1.0), 0.2, 0.16, 0.9, 1.0);
}

struct Opening {
  float mask;      // 1 in the opening, filtered; its average far off
  float glass;     // of that, glass and not a side, a frame or a spandrel
  float frame;
  float panel;
  vec3  n;
  float sun;       // what the wall's own depth leaves of the sun
  float ao;
  vec2  id;
  vec2  at;        // on the glass, 0..1 of the bay
  vec2  size;
  float far;
};

/** q: metres along the face and up it; len the face's length; street and roof heights. */
Opening openingAt (Bay b, vec2 q, float len, float street, float roof, vec3 T, vec3 B, vec3 N, vec3 view) {
  vec2 px = max(fwidth(q), vec2(1e-4));
  float run  = max(len - 2.0 * b.corner, 0.5);
  float cols = max(1.0, floor(run / b.cell.x + 0.5));
  float rows = max(1.0, floor((roof - street) / b.cell.y + 0.5));
  // The street's storey is a shopfront: two bays wide, glass nearly to the floor.
  bool shop = q.y < street;
  if (shop) {
    cols = max(1.0, floor(cols * 0.5));
    b.lo = vec2(0.3, 0.35);
    b.hi = vec2(0.3, 1.1);
    b.cont = vec2(0.0);
    b.depth = 0.6;
    b.spandrel = 0.0;
  }
  Opening o;
  o.size = vec2(run / cols, shop ? street : (roof - street) / rows);
  vec2 g = vec2(q.x - b.corner, shop ? q.y : q.y - street) / o.size;
  o.id = vec2(floor(g.x), shop ? -1.0 : floor(g.y));
  vec2 f = fract(g) * o.size;
  vec2 lo = b.lo;
  vec2 hi = o.size - b.hi;
  vec2 fw = px / o.size;
  o.far = smoothstep(0.1, 0.34, max(fw.x, fw.y));

  float face = step(0.0, g.x) * step(g.x, cols) * step(q.y, roof);
  vec2 aa = px * 0.75;
  vec2 m = max(smoothstep(lo - aa, lo + aa, f) * (1.0 - smoothstep(hi - aa, hi + aa, f)), b.cont);
  vec2 share = mix((hi - lo) / o.size, vec2(1.0), b.cont);
  o.mask = face * mix(m.x * m.y, share.x * share.y, o.far);

  // In the face's frame, in along +z.
  vec3 v = vec3(dot(view, T), dot(view, B), max(-dot(view, N), 0.03));
  vec3 l = vec3(dot(uSunDir, T), dot(uSunDir, B), dot(uSunDir, N));
  f = mix(clamp(f, lo + 1e-3, hi - 1e-3), f, b.cont);
  vec2 way = vec2(v.x < 0.0 ? -1.0 : 1.0, v.y < 0.0 ? -1.0 : 1.0);
  vec2 side = (mix(lo, hi, step(0.0, way)) - f) / (way * max(abs(v.xy), vec2(1e-4)));
  side = mix(side, vec2(1e4), b.cont);
  float back = b.depth / v.z;
  float t = min(back, min(side.x, side.y));
  float onSide = step(t, back - 1e-4) * (1.0 - o.far);
  vec2 hit = f + v.xy * t;
  float z = v.z * t;
  o.n = mix(N, side.x < side.y ? -way.x * T : -way.y * B, onSide);

  // Back out along the sun: it is out of the opening if it leaves inside its edges.
  float lz = max(l.z, 0.05);
  vec2 leave = hit + l.xy / lz * z;
  vec2 soft = vec2(0.02) + 0.06 * z;
  vec2 lit = max(smoothstep(lo - soft, lo + soft, leave) * (1.0 - smoothstep(hi - soft, hi + soft, leave)), b.cont);
  vec2 shade = clamp(1.0 - abs(l.xy) / lz * b.depth / max(hi - lo, 0.1), 0.0, 1.0);
  shade = mix(shade, vec2(1.0), b.cont);
  o.sun = mix(lit.x * lit.y, shade.x * shade.y, o.far);

  // Darker into the corners, darkest under the head.
  vec2 e = min(hit - lo, hi - hit);
  e = mix(e, vec2(1.0), b.cont);
  o.ao = mix(1.0, 0.45 + 0.55 * smoothstep(0.0, b.depth * 1.6, min(e.x, e.y)), z / b.depth * (1.0 - o.far));

  // The glass line: a frame round the pane, a mullion, a transom in the shops, a spandrel.
  vec2 fr = mix(e, min(fract(hit / o.size) , 1.0 - fract(hit / o.size)) * o.size, b.cont);
  float mid = b.curtain > 0.5 && !shop ? 1.0 : abs(hit.x - 0.5 * o.size.x);
  float edge = min(min(fr.x, fr.y), min(mid, shop ? abs(hit.y - hi.y + 0.7) : 1.0));
  float w = max(px.x, px.y);
  o.frame = (1.0 - smoothstep(0.045, 0.045 + w, edge)) * (1.0 - onSide) * (1.0 - o.far);
  o.panel = mix(1.0 - smoothstep(b.spandrel - w, b.spandrel + w, fract(hit.y / o.size.y) * o.size.y), b.spandrel / o.size.y, o.far) * step(0.01, b.spandrel) * (1.0 - onSide);
  o.glass = (1.0 - onSide) * (1.0 - o.frame) * (1.0 - o.panel);
  o.at = fract(hit / o.size);
  return o;
}

/**
 * The room behind a pane, as light leaving through the glass: a box one bay
 * wide and one storey tall, daylight that dies away from the window, or its
 * ceiling lights once *on*. *day* is the sky's light on the wall.
 */
vec3 roomAt (Opening o, vec3 T, vec3 B, vec3 N, vec3 view, float seed, vec3 day, float on) {
  vec3 v = vec3(dot(view, T), dot(view, B), max(-dot(view, N), 0.03));
  float pick = hash12(o.id * 1.9 + seed);
  vec3 size = vec3(o.size, 3.0 + 4.0 * pick);
  vec3 at = vec3(o.at * o.size, 0.0);
  vec2 way = vec2(v.x < 0.0 ? 0.0 : 1.0, v.y < 0.0 ? 0.0 : 1.0);
  vec2 s = (way * size.xy - at.xy) / (sign(way - 0.5) * max(abs(v.xy), vec2(1e-4)));
  float t = min(size.z / v.z, min(s.x, s.y));
  vec3 h = at + v * t;
  bool level = t == s.y;
  vec3 paint = mix(vec3(0.5, 0.47, 0.42), vec3(0.38, 0.42, 0.45), hash12(o.id + seed * 2.0));
  if (level) paint = v.y > 0.0 ? vec3(0.6) : vec3(0.16, 0.13, 0.11);
  // Something stands against the back wall: a line of furniture, never the same.
  if (t == size.z / v.z) paint *= mix(0.35, 1.0, smoothstep(0.02, 0.05, h.y / size.y - 0.2 - 0.25 * hash12(vec2(floor(h.x * 1.7), pick * 50.0))));
  vec3 lamp = mix(vec3(1.0, 0.62, 0.3), vec3(0.8, 0.88, 1.0), step(0.78, pick));
  float tubes = level && v.y > 0.0 ? smoothstep(0.14, 0.1, abs(fract(h.z / 1.8) - 0.5)) * smoothstep(0.4, 0.3, abs(h.x / size.x - 0.5)) : 0.0;
  vec3 lit = lamp * (paint * (0.55 + 0.6 * h.y / size.y) * (0.4 + 0.9 * hash12(o.id * 2.3 + seed)) + 1.4 * tubes);
  return paint * day * 0.34 * exp(-h.z * 0.55) + lit * on;
}

/**
 * What a pane has to reflect besides the sky: the other side of the street. A
 * skyline by compass direction, lower the higher the pane is; the share of
 * the sky it hides.
 */
float skylineAt (vec3 p, vec3 r) {
  float a = atan(r.x, r.z) * 11.0;
  float block = floor(a);
  float top = 0.08 + 0.42 * hash12(vec2(block, 17.0)) - (p.y - 95.0) * 0.007;
  return 1.0 - smoothstep(top - 0.012, top + 0.012, r.y);
}
`, [ noiseChunk, lightingChunk, duskChunk ])
