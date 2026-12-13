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

  // What the tide is covered in there: grubs, a finger long, pale, each one
  // bending and turning in its own time, on top of one another. x is metres
  // on the tide (across the route, and past the first gate: the field's seam is
  // under the gate), px how much of it a pixel takes. Their cover in a and their
  // colour before the light in rgb; n is the way the nearest of them faces.
  // A long way off they are less than a pixel each, and what is left of them
  // is that they do not keep still.
  vec4 maggots (vec2 x, float px, out vec3 n) {
    const float C = 0.11;
    vec2  g    = x / C;
    vec2  id   = floor(g);
    vec2  f    = g - id;
    float aa   = px / C;
    float best = -1.0;
    float band = 0.0;
    float tone = 0.0;
    vec2  lean = vec2(0.0);
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2  o   = vec2(float(i), float(j));
        float h   = hashAt(id + o);
        float th  = h * 40.0 + 0.8 * sin(gT * (1.4 + 2.0 * fract(h * 7.1)) + h * 90.0);
        vec2  dir = vec2(cos(th), sin(th));
        vec2  c   = o + 0.5 + 0.8 * (vec2(fract(h * 13.3), fract(h * 29.7)) - 0.5) + dir * 0.1 * sin(gT * 0.9 + h * 50.0);
        vec2  q   = f - c;
        float u   = dot(q, dir);
        float v   = dot(q, vec2(-dir.y, dir.x)) + 0.07 * sin(u * 8.0 + gT * (3.5 + 3.0 * fract(h * 3.7)) + h * 70.0);
        float len = 0.3 + 0.16 * fract(h * 5.3);
        float r   = 0.15 * (1.0 - 0.5 * sat(abs(u) / len) * sat(abs(u) / len));
        float d   = length(vec2(max(abs(u) - len, 0.0), v)) - r;
        // The one on top is the one that stands highest here.
        float up  = sat(-d / r) + 0.3 * h;
        if (d < aa && up > best) {
          best = up;
          band = 0.8 + 0.2 * sin(u * 52.0 + h * 9.0) * (1.0 - smoothstep(0.01, 0.04, aa));
          tone = 0.75 + 0.5 * fract(h * 17.9);
          lean = vec2(-dir.y, dir.x) * v / r;
        }
      }
    }
    float cover = best > -0.5 ? 1.0 : 0.0;
    float dome  = sqrt(sat(1.0 - dot(lean, lean)));
    n = normalize(vec3(lean.x, 1.2 * dome + 0.25, lean.y));
    vec3 col = vec3(0.8, 0.72, 0.56) * tone * band * (0.22 + 0.78 * dome);
    // Past where one can be told from the next: their mean, which heaves in
    // slow swells over the tide. Never a noise of the pixel's own: that is a
    // shimmer, and the whole floor would boil with it.
    float blur = smoothstep(0.15, 0.6, aa);
    float see  = 0.6 * vnoise(x * 2.3 + vec2(gT * 0.4, -gT * 0.3)) + 0.4 * vnoise(x * 0.7 - gT * 0.2);
    col   = mix(col, vec3(0.8, 0.72, 0.56) * (0.3 + 0.4 * see), blur);
    cover = mix(cover, 0.7 + 0.3 * see, blur);
    n     = normalize(mix(n, vec3(0.0, 1.0, 0.0), blur));
    return vec4(col, cover);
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
    float px = t / (0.9 * iResolution.y) / max(abs(rd.y), 0.08);
    vec4  m  = maggots(vec2(p.x, zw), px, n);
    // They are lit as anything is: the air, the tear overhead, the strips, an arc.
    float ch = chapterAt(zw);
    vec4  sa, sb;
    stripsOf(ch, sa, sb);
    vec3  r     = reflect(rd, n);
    float gw    = 0.05 + 0.0013 * t;
    vec3  strip = stripAt(p, n, r, sa, zw, 1.0, 0.3, t, gw) + stripAt(p, n, r, sb, zw, 2.0, 0.3, t, gw);
    vec3  light = uAir.rgb * (6.0 + 6.0 * n.y) + uSun * leak(p) * sat(dot(n, SUN)) + stripHue(ch) * strip.x * 1.7 * (1.0 - 0.45 * uRot.x) + arcLight(p, n);
    vec3  wet   = (uSun * leak(p) * pow(max(dot(r, SUN), 0.0), 40.0) + stripHue(ch) * strip.y + uAir.rgb * 14.0 * pow(clamp(r.y, 0.0, 1.0), 6.0)) * 0.5;
    return mix(col, m.rgb * light + wet, mat * m.a);
  }
`

// perf: nothing until the rot is past 0.9, and then only where a ray meets the
// tide: nine cells of grubs (nine hashes, eighteen sines), or the snow's two
// hashes. No map.
