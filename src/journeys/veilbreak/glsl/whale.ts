// What swims over the city: not in the map, and not there for long.
//
// A stub until they are drawn: main() asks whales() once a pixel, after the
// far field and before the arcs.

export const whaleGlsl = /* glsl */`
  // The whales over what the march and the far field found. 'reach' is how
  // far that is: a whale goes over it only where it is nearer, and then the
  // air is seen only as far as the whale.
  vec3 whales (vec3 col, vec3 ro, vec3 rd, inout float reach) {
    return col;
  }
`

// perf: nothing yet.
