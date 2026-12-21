import { describe, expect, test } from 'bun:test'
import { cameraRay } from './camera'
import { march, normalLoop, normalTetra, occlusion, softShadow } from './march'
import { WJH_EVALS, withEvals } from './evals'


const squash = text => text.replace(/\s+/g, ' ').trim()

describe('the march kit', () => {
  test('a normal is the tetrahedron the journeys wrote, with the step as spelled', () => {
    expect(normalTetra({ map: 'mapScene', eps: '(0.0015 + 0.0016 * t)' })).toBe(`vec3 calcNormal(vec3 p, float t) {
    vec2 e = vec2(1.0, -1.0) * (0.0015 + 0.0016 * t);
    return normalize(
      e.xyy * mapScene(p + e.xyy) +
      e.yyx * mapScene(p + e.yyx) +
      e.yxy * mapScene(p + e.yxy) +
      e.xxx * mapScene(p + e.xxx));
  }`)
  })

  test('a normal with unit weights offsets by k * e, and may carry arguments to the map', () => {
    const text = normalTetra({ map: 'mapTrack', p: 'q', eps: '0.0015', unitWeights: true })
    expect(text).toContain('float e = 0.0015;')
    expect(text).toContain('k.xyy * mapTrack(q + k.xyy * e) +')

    const water = normalTetra({ map: 'map', eps: '0.5773 * 0.005', params: 'float ignoreWater', mapArgs: ', ignoreWater', read: '.x' })
    expect(water).toContain('vec3 calcNormal(vec3 p, float ignoreWater) {')
    expect(water).toContain('vec2 e = vec2(1.0, -1.0) * 0.5773 * 0.005;')
    expect(water).toContain('e.xxx * map(p + e.xxx, ignoreWater).x);')
  })

  test('the looped normal keeps its four taps in a loop', () => {
    const text = normalLoop({ map: 'map', eps: '0.0015 + t * 0.0004' })
    expect(text).toContain('for (int i = 0; i < 4; i++) {')
    expect(text.match(/map\(/g)).toHaveLength(1)
  })

  test('occlusion and the soft shadow take their constants as parameters', () => {
    const ao = occlusion({ map: 'm', taps: 'AO_STEPS', first: '0.02', spacing: 'AO_SPAN', falloff: 'AO_DECAY', gain: '2.5', tail: ' * (5.0 / float(AO_STEPS))', clamp: 'saturate' })
    expect(ao).toContain('for (int i = 0; i < AO_STEPS; i++) {')
    expect(ao).toContain('return saturate(1.0 - 2.5 * occ * (5.0 / float(AO_STEPS)));')

    const shadow = squash(softShadow({ map: 'm', t0: '0.08', steps: 14, k: '11.0', hmin: '0.09', hmax: '1.6', before: 't > maxd', hard: 'h < 0.003', params: 'vec3 q, vec3 l, float maxd', ro: 'q', rd: 'l' }))
    expect(shadow).toContain('float h = m(q + l * t);')
    expect(shadow).toContain('if (h < 0.003) return 0.0;')
    expect(shadow).toContain('res = min(res, 11.0 * h / t);')
  })

  test('the march is the loop with its hooks in order: budget, evaluation, hook, hit, step, far plane', () => {
    const text = squash(march({ map: 'mapScene', t0: '0.05', steps: '96', lod: 'lodSteps(96.0)', p: 'p', eps: '0.0025 * (1.0 + t * 0.012)', hit: 'hit = true;', step: 'd * 0.95', tMax: '70.0' }))
    expect(text).toBe('float t = 0.05; for (int i = 0; i < 96; i++) { if (float(i) >= lodSteps(96.0)) break; vec3 p = ro + rd * t; float d = mapScene(p); if (d < 0.0025 * (1.0 + t * 0.012)) { hit = true; break; } t += d * 0.95; if (t > 70.0) break; }')
  })

  test('a far plane before the step, a vec2 field and a rescue', () => {
    const text = squash(march({ map: 'map', mapArgs: ', 0.0', steps: 'N', cap: 'uHeavy < 0.5 && i >= 50', field: { name: 'res', type: 'vec2', dist: 'res.x' }, eps: 'SURF_DIST', hit: 'matID = res.y;', farFirst: true, step: 'res.x', tMax: 'MAX_DIST', rescue: { when: '!hit', then: 'hit = true;' }}))
    expect(text).toContain('if (uHeavy < 0.5 && i >= 50) break; vec2 res = map(ro + rd * t, 0.0);')
    expect(text).toContain('if (t > MAX_DIST) break; t += res.x; }')
    expect(text.endsWith('if (!hit) hit = true;')).toBe(true)
  })

  test('a hit that is a block keeps its lines, and one that returns does not break', () => {
    const text = march({ map: 'm', steps: '20', eps: '0.004', hit: 'float k = 1.0;\nreturn k;', exit: false, step: 'd', tMax: '45.0', t: 'rt' })
    expect(text).toContain('if (d < 0.004) {\n      float k = 1.0;\n      return k;\n    }')
    expect(text).not.toContain('break; }')
  })
})

describe('the relaxed march', () => {
  const site = { map: 'm', t0: '0.0', steps: 'N', eps: '0.002', hit: 'hit = 1.0;', relax: 'K', tMax: 'FAR' }

  test('it backs up where two balls do not overlap, before the hit test, and steps by the slope', () => {
    const text = squash(march(site))
    expect(text).toContain('float wjhR = 0.0, wjhS = 0.0, wjhM = -1.0; for (int i = 0; i < N; i++) { float d = m(ro + rd * t); float wjhD = d * K; if (wjhS > wjhR + max(wjhD, 0.0)) { t += wjhR - wjhS; wjhS = wjhR; wjhM = -1.0; continue; } if (d < 0.002) { hit = 1.0; break; }')
    expect(text).toContain('wjhS = 2.0 * wjhD / (1.0 - wjhM); if (t + wjhR > FAR) { t += wjhR; break; } t += wjhS; }')
  })

  // The generated loop itself, run on a field of two dimensions: GLSL this plain is JavaScript.
  const run = (field, rd, steps, relaxed) => {
    const loop = march({ ...site, ...relaxed ? {} : { relax: undefined, step: 'd * K' }})
      .replace(/\b(float|int) /g, 'let ')
      .replace('ro + rd * t', 't')
    return new Function('m', 'max', 'mix', 'clamp', `let hit = 0, n = 0; const N = ${steps}, K = 0.85, FAR = 100.0; ${loop.replace('m(t)', '(n++, m(t))')} return { hit, t, n }`)(
      t => field(rd[0] * t, rd[1] * t), Math.max, (a, b, k) => a + (b - a) * k, (x, lo, hi) => Math.min(Math.max(x, lo), hi))
  }
  // A long wall the ray skims, a thin plate across the way (0.02 thick), and nothing else.
  const scene = (x, y) => Math.min(1.5 - y, Math.max(Math.abs(x - 40) - 0.01, -10))

  test('it stops at the surface the plain march stops at, thin plates included, on fewer samples', () => {
    for (const slope of [ 0, 0.01, 0.02, 0.03 ]) {
      const rd      = [ Math.cos(slope), Math.sin(slope) ]
      const plain   = run(scene, rd, 2000, false)
      const relaxed = run(scene, rd, 2000, true)
      expect(relaxed.hit).toBe(1)
      expect(Math.abs(relaxed.t - plain.t)).toBeLessThan(0.1)
      expect(relaxed.n).toBeLessThan(plain.n * 0.75)
    }
  })

  test('a ray that starts inside something hits it there', () => {
    expect(run(() => -0.1, [ 1, 0 ], 50, true)).toEqual({ hit: 1, t: 0, n: 1 })
  })
})

describe('the pre-march seed', () => {
  const site = { map: 'mapScene', t0: '0.05', steps: 'MARCH_STEPS', eps: '0.0025 * (1.0 + t * 0.012)', hit: 'hit = true;', step: 'd * 0.95', tMax: '70.0' }

  test('a march without a seed is the loop it was', () => {
    expect(march(site)).not.toContain('WJH_')
  })

  test('the full build starts at the seed, and the coarse build has its own loop, which writes where it stopped', () => {
    const text = squash(march({ ...site, seed: {}}))
    expect(text.startsWith('float t = WJH_T0(0.05); #ifdef WJH_PREMARCH')).toBe(true)
    expect(text).toContain('float wjhCone = 0.5 * length(vec2(length(dFdx(rd)), length(dFdy(rd))));')
    expect(text).toContain('if (wjhD * (1.0 - uSeedCell.z * (1.0 + wjhCone)) < uSeedCell.y * (wjhCone * t + 0.0025 * (1.0 + t * 0.012))) break;')
    expect(text).toContain('t += uSeedCell.z * wjhD;')
    expect(text).toContain('gl_FragColor = vec4(min(t, 70.0), 0.0, 0.0, 1.0); return; #endif for (int i = 0; i < MARCH_STEPS; i++) {')
  })

  test('a field that outgrows a distance shrinks the clear ball, and a vec2 field is read at its distance', () => {
    const text = squash(march({ ...site, seed: { lipschitz: '2.1' }, field: { name: 'res', type: 'vec2', dist: 'res.x' }, mapArgs: ', 0.0' }))
    expect(text).toContain('vec2 res = mapScene(ro + rd * t, 0.0);')
    expect(text).toContain('float wjhD = res.x / 2.1;')
  })
})

describe('the camera kit', () => {
  const opts = { yaw: 'yaw', pitch: 'pitch', roll: 'roll', focal: '1.05' }

  test('right is cross(up, forward), the roll rotates the basis and the ray is built from it', () => {
    const text = cameraRay(opts)
    expect(text).toContain('vec3 rgt = normalize(cross(vec3(0.0, 1.0, 0.0), fwd));')
    expect(text).toContain('vec3 up = cross(fwd, rgt);')
    expect(text).toContain('vec3 rd = normalize(uv.x * rgt + uv.y * up + 1.05 * fwd);')
  })

  test('the mirrored screen flips the roll and the picture\'s x, and nothing else', () => {
    const mirrored = cameraRay({ ...opts, handed: -1 })
    expect(mirrored).toContain('camS = -sin(roll);')
    expect(mirrored).toContain('vec3 rd = normalize(-uv.x * rgt + uv.y * up + 1.05 * fwd);')
    expect(mirrored.replace('-sin', 'sin').replace('(-uv', '(uv')).toBe(cameraRay(opts))
  })

  test('a tilted roll is foundry\'s, and has no mirror', () => {
    expect(cameraRay({ ...opts, tilt: true, rgt: 'right', up: 'upv' })).toContain('vec3 wup = normalize(vec3(sin(roll), cos(roll), 0.0));')
    expect(() => cameraRay({ ...opts, tilt: true, handed: -1 })).toThrow()
  })
})

describe('the evals kit', () => {
  const source = '#version 300 es\nprecision highp float;\nout vec4 fragColor;\nvoid main() {\n  EVAL_TICK\n  fragColor = vec4(1.0);\n}\n'

  test('a program without the define compiles as it did: the tick is empty', () => {
    expect(WJH_EVALS.source).toContain('#define EVAL_TICK\n')
    expect(WJH_EVALS.source).toContain('#ifdef WJH_EVALS')
  })

  test('withEvals defines it after #version, renames main, and writes the count as R * 256 + G', () => {
    const text = withEvals(source)
    expect(text.startsWith('#version 300 es\n#define WJH_EVALS\n')).toBe(true)
    expect(text).toContain('void wjhMain()')
    expect(text).toContain('fragColor = vec4(floor(gEvals / 256.0) / 255.0, mod(gEvals, 256.0) / 255.0, 0.0, 1.0);')
  })

  test('the pre-march\'s coarse pass keeps its seed in R and counts in float, in G', () => {
    expect(withEvals(source)).toContain('#ifdef WJH_PREMARCH\n  fragColor = vec4(fragColor.x, gEvals, 0.0, 1.0);\n#else')
  })

  test('a source with no main is left alone', () => {
    expect(withEvals('void f() {}')).toBe('void f() {}')
  })
})
