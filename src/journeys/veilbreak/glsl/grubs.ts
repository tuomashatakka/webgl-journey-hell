// What is on the tide at the end: the grubs, their snow, and the tide where a
// ray meets it.
//
// Needs the sky's tideAt, the light's strips and the storm's arcLight.

export const grubsGlsl = /* glsl */`
  // --- what is on the tide at the end ----------------------------------------------------

  // A number for a whole place on a plane. hash21 comes round again every
  // fifty whole numbers one way and twenty the other, which a field this fine
  // shows as rows.
  float hashAt (vec2 i) { return hash11(i.x + 7100.0 * hash11(i.y + 0.5)); }

  // How much of the tide at zw, in the last of the third lap, has them on it:
  // in patches as the long span ends, and all of it by the stop.
  float matOf (vec2 x, float zw) {
    float far = 1.0 - smoothstep(96.0, 130.0, abs(lapDz(zw, Z5 + 84.0)));
    float th  = mix(0.95, -0.25, smoothstep(0.905, 0.985, uRot.x));
    return far * smoothstep(th - 0.08, th + 0.08, fbm2(x * 0.06 + 13.0));
  }

  // One layer of what the tide is covered in, at g (in cells of the field,
  // one grub to a cell and scattered off it), a pixel aa of a cell wide: the
  // grub that is on top there, as how high it stands (under nought: none).
  // Each is a maggot: a blunt tail and a body that tapers to the point of its
  // head, bending as it works and turning in its own time. 'at' is left with
  // how far along it the point is (-1 its tail, 1 its head), how far across
  // (-1..1), its tone and the way it lies.
  float grubLayer (vec2 g, float aa, float salt, out vec4 at) {
    vec2  id   = floor(g);
    vec2  f    = g - id;
    float best = -1.0;
    at = vec4(0.0);
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2  o   = vec2(float(i), float(j));
        float h   = hashAt(id + o + salt);
        float th  = h * 40.0 + 0.8 * sin(gT * (1.4 + 2.0 * fract(h * 7.1)) + h * 90.0);
        vec2  dir = vec2(cos(th), sin(th));
        vec2  c   = o + 0.5 + 0.8 * (vec2(fract(h * 13.3), fract(h * 29.7)) - 0.5) + dir * 0.1 * sin(gT * 0.9 + h * 50.0);
        vec2  q   = f - c;
        float u   = dot(q, dir);
        float v   = dot(q, vec2(-dir.y, dir.x)) + 0.045 * sin(u * 5.5 + gT * (3.5 + 3.0 * fract(h * 3.7)) + h * 70.0);
        float len = 0.36 + 0.16 * fract(h * 5.3);
        float s   = clamp(u / len, -1.0, 1.0);
        float r   = (0.16 + 0.055 * fract(h * 11.7)) * (1.0 - (s > 0.0 ? 0.62 : 0.12) * s * s);
        float d   = length(vec2(max(abs(u) - len, 0.0), v)) - r;
        // The one on top is the one that stands highest here.
        float up  = sat(-d / r) + 0.3 * h;
        if (d < aa && up > best) {
          best = up;
          at   = vec4(s, clamp(v / r, -1.0, 1.0), 0.75 + 0.5 * fract(h * 17.9), th);
        }
      }
    }
    return best;
  }

  // What the tide is covered in there: grubs, a finger long, pale and wet,
  // heaped: those on top, and in the gaps between them those underneath, in
  // their shade, and under those the dark. x is metres on the tide (across
  // the route, and past the first gate: the field's seam is under the gate),
  // px how much of it a pixel takes. Their cover in a and their colour before
  // the light in rgb; n is the way the nearest of them faces, and 'wet' how
  // much of the light it gives back. Near, each has its twelve rolls and the
  // creases between them, the dark of its gut down its back and the black of
  // the hooks in its point. A long way off they are less than a pixel each,
  // and what is left of them is that they do not keep still.
  vec4 maggots (vec2 x, float px, out vec3 n, out float wet) {
    const float C = 0.11;
    const vec3  CREAM = vec3(0.8, 0.72, 0.56);
    vec2  g    = x / C;
    float aa   = px / C;
    vec4  at;
    float top  = grubLayer(g, aa, 0.0, at);
    float lay  = 1.0;
    if (top < -0.5) {
      top = grubLayer(g + 17.37, aa, 31.0, at);
      lay = 0.58;
    }
    vec3 col = CREAM * 0.11;
    n   = vec3(0.0, 1.0, 0.0);
    wet = 0.1;
    if (top > -0.5) {
      float s    = at.x;
      float v    = at.y;
      vec2  dir  = vec2(cos(at.w), sin(at.w));
      float dome = sqrt(sat(1.0 - v * v));
      // What is finer than a pixel is let go: the rolls first.
      float near = 1.0 - smoothstep(0.03, 0.08, aa);
      float sg   = fract((0.5 * s + 0.5) * 12.0);
      float cr   = (1.0 - smoothstep(0.0, 0.22, min(sg, 1.0 - sg))) * near;
      vec2  lean = vec2(-dir.y, dir.x) * v - dir * (sg - 0.5) * 0.55 * near * dome;
      n   = normalize(vec3(lean.x, 1.2 * dome + 0.25, lean.y));
      col = mix(CREAM, vec3(0.86, 0.66, 0.5), fract(at.z * 7.3) * 0.5) * at.z * (0.22 + 0.78 * dome) * (1.0 - 0.4 * cr);
      // It is half clear: paler at its edges, and the gut dark down its back.
      col  = mix(col, vec3(0.95, 0.9, 0.78) * at.z * 0.8, 0.35 * (1.0 - dome));
      col *= 1.0 - 0.3 * exp(-v * v / 0.07) * smoothstep(-0.8, -0.4, s) * smoothstep(0.75, 0.3, s) * near;
      col  = mix(col, vec3(0.03, 0.022, 0.018), smoothstep(0.86, 0.94, s) * (1.0 - smoothstep(0.3, 0.6, abs(v))) * near);
      col *= lay;
      wet  = lay;
    }
    // Past where one can be told from the next: their mean, which heaves in
    // slow swells over the tide. Never a noise of the pixel's own: that is a
    // shimmer, and the whole floor would boil with it.
    float blur = smoothstep(0.15, 0.6, aa);
    float see  = 0.6 * vnoise(x * 2.3 + vec2(gT * 0.4, -gT * 0.3)) + 0.4 * vnoise(x * 0.7 - gT * 0.2);
    col = mix(col, CREAM * (0.3 + 0.3 * see), blur);
    wet = mix(wet, 0.6, blur);
    n   = normalize(mix(n, vec3(0.0, 1.0, 0.0), blur));
    return vec4(col, mix(1.0, 0.85 + 0.15 * see, blur));
  }

  // Every now and then, for a few frames, there are no grubs: what was taken
  // for them is the picture's own noise. One burst in every 4.3 s, a tenth to
  // a third of a second of it, and one in three of them comes twice.
  float snow () {
    float ev  = floor(gT / 4.3);
    float h   = hash11(ev + 7.0);
    float age = gT - ev * 4.3 - 3.6 * fract(h * 9.7);
    float dur = 0.1 + 0.22 * h;
    return step(0.0, age) * step(age, dur) + step(0.67, h) * step(dur + 0.12, age) * step(age, dur + 0.2);
  }

  // The tide where a ray meets it, t along it: black, and the veil in it;
  // and at the end, what is on it.
  vec3 seaAt (vec3 ro, vec3 rd, float t) {
    vec3  col = tideAt(ro, rd, t);
    vec3  p   = ro + rd * t;
    float zw  = lapZ(p.z);
    float mat = uRot.x > 0.9 ? matOf(p.xz, zw) : 0.0;
    if (mat <= 0.0) return col;
    // Where they are, the tide is not a mirror.
    gWet *= 1.0 - mat;

    if (snow() > 0.5) {
      // Snow: the same every way it is looked at, because it is not out there.
      vec2  cell = floor(gl_FragCoord.xy * (540.0 / iResolution.y) * vec2(0.5, 1.0));
      float s    = hashAt(cell + 31.0 * floor(gT * 30.0));
      float line = step(0.93, hash11(cell.y + 5.0 * floor(gT * 30.0)));
      return mix(col, vec3(0.015 + 0.4 * s * s + 0.2 * line * s), mat);
    }

    vec3  n;
    float gl;
    float px = t / (0.9 * iResolution.y) / max(abs(rd.y), 0.08);
    vec4  m  = maggots(vec2(p.x, zw), px, n, gl);
    // They are lit as anything is: the air, the tear overhead, the strips, an arc.
    float ch = chapterAt(zw);
    vec4  sa, sb;
    stripsOf(ch, sa, sb);
    vec3  r     = reflect(rd, n);
    float gw    = 0.05 + 0.0013 * t;
    vec3  strip = stripAt(p, n, r, sa, zw, 1.0, 0.3, t, gw) + stripAt(p, n, r, sb, zw, 2.0, 0.3, t, gw);
    vec3  light = uAir.rgb * (6.0 + 6.0 * n.y) + uSun * leak(p) * sat(dot(n, SUN)) + stripHue(ch) * strip.x * 1.7 * (1.0 - 0.45 * uRot.x) + arcLight(p, n);
    vec3  wet   = (uSun * leak(p) * pow(max(dot(r, SUN), 0.0), 40.0) + stripHue(ch) * strip.y + uAir.rgb * 14.0 * pow(clamp(r.y, 0.0, 1.0), 6.0)) * 0.5 * gl;
    return mix(col, m.rgb * light + wet, mat * m.a);
  }
`

// perf: nothing until the rot is past 0.9, and then only where a ray meets the
// tide: nine cells of grubs (nine hashes, eighteen sines), and nine more for
// those underneath only where none of the first is on top, or the snow's two
// hashes. No map.
