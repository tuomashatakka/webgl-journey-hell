// The route, shared by the scene and the ending: a pure function of the clock,
// the same in both. Needs PI and LOOP_Z (foundation.ts) before it.

export const ROUTE_GLSL = /* glsl */`
  /** Rotate an xz vector by heading h: +z swings towards +x (right) as h grows. */
  vec2 turnXZ(vec2 v, float h) {
    float c = cos(h), s = sin(h);
    return vec2(v.x * c + v.y * s, v.y * c - v.x * s);
  }

  // Authored straight along +z and bent around the runner by unbend(). Four
  // turns a lap, never through a set piece, summing to one full turn so the lap
  // seam carries no yaw jump: a heading of 2pi rotates exactly like 0.
  float turnHeading(float z) {
    z = mod(z, LOOP_Z);
    return -PI / 3.0 * smoothstep(188.0, 224.0, z)
      + PI * 2.0 / 3.0 * smoothstep(366.0, 414.0, z)
      + PI * smoothstep(420.0, 480.0, z)
      + PI * 2.0 / 3.0 * smoothstep(488.0, 532.0, z);
  }

  // The route's true-world track, for the things that need real distance:
  // the cloud sea's parallax and the shockfront. Each turn is integrated as an
  // arc of constant curvature, which the smoothstep headings above approximate.
  void leg(float zl, float z1, inout vec2 p, inout float z0, float h) {
    p += max(0.0, min(zl, z1) - z0) * vec2(sin(h), cos(h));
    z0 = z1;
  }
  void arc(float zl, float hw, float a, inout vec2 p, inout float z0, inout float h) {
    float len = 2.0 * hw;
    float da = a * clamp(zl - z0, 0.0, len) / len;
    float r = len / a;
    p += r * vec2(cos(h) - cos(h + da), sin(h + da) - sin(h));
    h += da;
    z0 += len;
  }
  vec2 routeLocal(float zl) {
    vec2 p = vec2(0.0);
    float h = 0.0, z0 = 0.0;
    leg(zl, 188.0, p, z0, h);
    arc(zl, 18.0, -PI / 3.0, p, z0, h);
    leg(zl, 366.0, p, z0, h);
    arc(zl, 24.0, PI * 2.0 / 3.0, p, z0, h);
    leg(zl, 420.0, p, z0, h);
    arc(zl, 30.0, PI, p, z0, h);
    leg(zl, 488.0, p, z0, h);
    arc(zl, 22.0, PI * 2.0 / 3.0, p, z0, h);
    leg(zl, LOOP_Z, p, z0, h);
    return p;
  }
  vec2 routeW(float z) {
    float lap = floor(z / LOOP_Z);
    return lap * routeLocal(LOOP_Z) + routeLocal(z - lap * LOOP_Z);
  }
`
