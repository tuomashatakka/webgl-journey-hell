import { cameraRay } from '𐕣/glsl/camera'
import { march } from '𐕣/glsl/march'


export const mainGlsl = `  // ---- main ----------------------------------------------------------------

  // The attendant (docs/the-attendant.md): on THE BOARDING PLATFORM, two lamps
  // down the line. Every lamp the cart passes, he is on the other platform, and
  // still two lamps down.
  vec3 attendant(vec3 col, vec3 rd, vec3 air, float den, float px, float reach) {
    for (int i = 0; i < 3; i++) {
      if (abs(uSecA[i].z - T_PLATFORM) > 0.5) continue;
      float z0   = uSecA[i].x;
      float lamp = uSecB[i].z;
      float past = max(-z0, 0.0) / lamp;
      float k    = floor(past);
      float z    = z0 + (k + 2.6) * lamp;
      if (z > uSecA[i].y - 8.0) return col;
      vec2  b    = bendAt(z);
      vec3  at   = vec3((mod(k, 2.0) < 0.5 ? 2.7 : -2.7) + b.x, STATION_DECK + b.y - uCart.w, z);
      float torn = past > 0.0 ? 0.8 * (1.0 - smoothstep(0.0, 0.10, fract(past))) + 0.8 * smoothstep(0.93, 1.0, fract(past)) : 0.0;
      float far;
      float cover = attendantTorn(vec3(0.0), rd, at, 1.0, reach, px, torn, floor(iTime * 12.0), far);
      return attendantOver(col, air, den, far, cover);
    }
    return col;
  }

  void main() {
    vec2 uv = (WJH_PRE_FRAGCOORD(gl_FragCoord.xy) - 0.5 * iResolution.xy) / iResolution.y;

    // The camera does not move and does not turn — the world bends around it.
    // These three are the only angles in the journey, and none of them belongs to
    // the track: where the rider is looking, and how far their head has lagged
    // the car's roll.
    float yaw   = uRide.x + uPointer.x * 0.55;
    float pitch = uRide.y + uPointer.y * 0.33;
    float roll  = uRide.z;

    // Speed widens the lens. Oldest trick in the coaster-cam book, worth every
    // one of its three instructions: nothing else makes 60 km/h feel like 60 km/h
    // in a picture with no motion blur in it.
    float rush = clamp(uCart.y / 20.0, 0.0, 1.0);

    // uCart.y pins rush at twenty metres a second, which was the fastest this
    // railway ever went. The fall goes past that by two orders of magnitude, so
    // the lens keeps opening on a term that has no ceiling in it either.
    ${cameraRay({ yaw: 'yaw', pitch: 'pitch', roll: 'roll', focal: '(mix(1.20, 0.80, rush) - uFall.y * 0.30)', indent: 4 })}

    // --- march, in camera space, the one place the ray is straight ---
    //
    // The hit epsilon widens with distance at roughly one pixel per metre of
    // depth, which is the whole reason this journey can be shot down a
    // three-metre bore at all. A ray fired down a long narrow tunnel is grazing
    // the wall for its entire length: every step is small, positive and useless,
    // and with a tight epsilon it burns all hundred and ten of them without ever
    // converging. A cone epsilon ends those rays where the surface is already
    // sub-pixel, and it can only ever stop a march *earlier*, never overshoot it.
    // 0.92 rather than natatorium's 0.95: the chapel's fold is a Chebyshev
    // bound rather than a euclidean distance — honest, but slack — and the
    // extra three percent is what stops its ribs stippling.
    bool hit = false;
    ${march({ map: 'mapScene', ro: '', t0: '0.03', seed: {}, steps: 'MARCH_STEPS', lod: 'lodSteps(float(MARCH_STEPS))', eps: '0.0022 + t * 0.0016', hit: 'hit = true;', step: 'd * 0.92', tMax: 'T_MAX', indent: 4 })}

    // A ray that ran out of iterations short of T_MAX did not miss — it is
    // crawling along a surface it never quite touched. Calling that a miss is
    // how the chalk drift came to have a sunset in it: one wing-shaped hole
    // through the roof of a tunnel, in exactly the shape of the tunnel.
    if (!hit && t < T_MAX) hit = true;

    float tEnd = min(t, T_MAX);
    vec3 col;

    // A room is a range of *depth*, and a ray that is not looking straight down
    // the track covers less depth than distance. roomAt(tEnd) says a ray fired
    // sideways at ninety metres is ninety metres down the line, which is how the
    // chalk drift came to be lit — and skied — by the room two portals away.
    float zEnd = rd.z * tEnd;

    // A ray that hit nothing went to infinity through open air, so it never
    // entered a room with walls, whatever depth the march limit puts its end at.
    // Reading its sky and its air off that depth put the overlook's far rays in
    // the tunnel beyond the portal: the sky switched rooms along contours of
    // depth, terraces down the sunset and rings round the vanishing point.
    // So does one that ended on the outside of the shaft's masonry.
    if (!hit || zEnd >= railEndZ()) zEnd = openReach(zEnd, toTrack(rd * tEnd));

    // The air near the cart, which is what the motes are floating in and what the
    // rush glow is picking up. Not the room at the far end of the ray.
    Room near = roomAt(rd.z * 2.0);

    // What is behind everything, seen from here. Evaluated once: it is both the
    // miss colour and, weighted by how open each room is, the colour the fog
    // tends to — which is the same statement twice, and writing it as two
    // different colours is what turned the overlook's sunset into a grey card.
    vec3 skyC = skyColor(toTrackDir(rd, 45.0), roomAt(zEnd).type, uAtm.y);

    if (hit) {
      vec3 p = rd * t;
      vec3 q = toTrack(p);                       // the one crossing, and it is exact
      vec3 n = calcNormal(q, t);
      // A ray out of steps can stop where the field has no slope to take: it faces
      // the lens, since normalize(0) is a NaN and the bloom makes a star of it.
      if (!(dot(n, n) > 0.5)) n = -toTrackDir(rd, p.z);

      // Re-evaluate at the converged point so gMat describes the surface actually
      // hit rather than wherever the normal's last tap happened to land.
      mapTrack(q);

      Room r = roomAt(q.z);

      // One occlusion for both surfaces, taken after the albedo: its taps run the
      // map, which rewrites gMat, and the material has to be read before that.
      bool  hl = onHeadland(q, r);
      float rough = 0.0;
      vec3  emit  = vec3(0.0);
      vec3  albedo = hl ? headlandAlbedo(q, n, t) : materialAlbedo(gMat, q, n, r, t, rough, emit);
      float ao = calcAO(q, n);

      if (hl) {
        col = albedo * headlandLight(q, n, ao);
      }
      else {
        vec3 vdir = -toTrackDir(rd, p.z);
        col = albedo * directLight(q, n, vdir, rough, ao) + emit;
      }
    }
    else {
      col = skyC;
    }

    // --- atmosphere ---
    //
    // Sampled along the ray rather than taken from whatever it ended up hitting.
    // Rooms genuinely have different air, and the boundary between two of them is
    // a portal you can see through — so a ray that crosses one is carrying a
    // mixture, and reading the far room's fog all the way back to the lens turns
    // every portal into a colour that snaps.
    //
    // A ray that hit nothing is fogged too, and has to be. It only *looks* like a
    // ray to infinity; in a mine it is fifty metres of the drift's dust and then
    // the hole at the end of it, and skipping the fog there paints the far sky
    // over the near air at full strength.
    //
    // Each sample's fog tends toward the sky in proportion to how open its room
    // is, so a room with the roof off fogs toward exactly what is behind it and
    // the mix is a no-op — which is the only way an open section can have honest
    // aerial perspective on its trestle without laying haze over its own sunset.
    vec3 fogCol = vec3(0.0);
    float dens = 0.0;
    for (int k = 0; k < 3; k++) {
      Room fr = roomAt(zEnd * (0.2 + 0.35 * float(k)));
      fogCol += fr.type > T_FALL - 0.5 ? fallAbyss(toTrackDir(rd, 45.0)) : mix(roomFog(fr.type, fr.grime), skyC, fr.sky);
      dens += fogDensity(fr.type);
    }
    fogCol /= 3.0;
    dens *= (1.0 + uAtm.y * 0.5) / 3.0;

    // The fog has to be *complete* by the march limit, not merely thick.
    //
    // T_MAX is where a ray gives up, and either side of that limit it renders
    // two different things: the sky, or whatever it was about to hit. If any of
    // the surface still shows through at ninety-two metres, the boundary between
    // those two is a step — and since the boundary is the set of directions that
    // just barely reach something, it is a smooth curve across the picture. Over
    // the overlook it was a perfect dark arc hanging in the sunset with no object
    // anywhere near it.
    //
    // Forcing the last quarter of the range to full fog costs nothing (it is
    // already at a few percent there) and makes the seam unrepresentable.
    float f = exp(-tEnd * dens) * (1.0 - smoothstep(T_MAX * 0.72, T_MAX, tEnd));
    col = mix(fogCol, col, f);
    col = attendant(col, rd, fogCol, dens, 1.0 / iResolution.y, tEnd);

    col += lampGlow(rd, tEnd);
    col += shafts(rd, tEnd) * (0.55 + uHeavy * 0.45);
    col += naveShafts(rd, tEnd);
    col += fallBlades(rd, tEnd);
    col += motes(rd, tEnd, near.type, uAtm.y);

    // Grid Run's atmosphere accumulator, which is as close as a single pass gets
    // to motion blur: light picked up along the whole ray, brightest where the
    // ray is shortest — so the walls whipping past the cart glow and the far end
    // of the hall does not. In the void it takes Grid Run's hue ramp with it,
    // because in a room with no light and no colour of its own, the only thing
    // left to tell you how fast you are going is what the steel is doing.
    float pickup = 0.05 / (0.05 + tEnd * 0.6);
    vec3 rushTint = near.type > T_DRIFT + 0.5 && near.type < T_CONCOURSE - 0.5
      ? hue(0.35 + tEnd * 0.02 + uCart.x * 0.004) * 1.4
      : lampTint(near.type);
    col += rushTint * pickup * rush * 0.45 * (1.0 + uFall.y * 2.4);

    // --- what stays of the post ---
    //
    // The vignette, the bloom, the Reinhard curve, the grade and the grain are the
    // shared film's (look.ts, 𐕣/gl/filmPass): this shader hands it linear light.

    // A power cut arriving one lap at a time.
    // The tick wrapped before it is hashed: sin() of an hour's ticks stops varying.
    col *= 1.0 - uAtm.x * 0.28 * step(0.965, hash21(vec2(mod(floor(iTime * 15.0), 1009.0), 3.0)));

    // Where the device has no float targets the scene is 8-bit and encoded.
    if (uEncode > 0.5) col = postEncode(col);

    gl_FragColor = vec4(col, 1.0);
  }

`
