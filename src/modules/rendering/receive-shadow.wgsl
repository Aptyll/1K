// Reads the shadow map while drawing surfaces.

@group(0) @binding(2) var shadowMap: texture_depth_2d;
@group(0) @binding(3) var shadowSampler: sampler_comparison;

// How much sun reaches a point, from 0 to 1. `normal` is the mesh's own, without the normal map.
// Surfaces that face away get no sun anyway, so they skip the work.
fn sunlight(world: vec3f, normal: vec3f) -> f32 {
  let facing = dot(normal, frame.sunDirection);
  if (facing <= 0.0) { return 1.0; }
  // Looking up from a little above the surface keeps it from shading itself.
  let slant = 1.0 - saturate(facing);
  let lifted = world + normal * frame.shadowTexel * (1.0 + 2.0 * slant);
  let at = frame.shadowMatrix * vec4f(lifted, 1.0);
  // The map ends at the lowest ground. What lies deeper is still shaded by what stands above it.
  let depth = min(at.z, 1.0);
  let size = vec2f(textureDimensions(shadowMap));
  let position = (at.xy * vec2f(0.5, -0.5) + 0.5) * size;

  // A smooth 5x5 filter in nine reads: each read blends four texels, at a point
  // chosen so that the blend gives those texels their share of a tent.
  let base = floor(position + 0.5);
  let s = position + 0.5 - base;
  let weights = mat2x3f(vec3f(4.0 - 3.0 * s.x, 7.0, 1.0 + 3.0 * s.x), vec3f(4.0 - 3.0 * s.y, 7.0, 1.0 + 3.0 * s.y));
  let u = vec3f((3.0 - 2.0 * s.x) / weights[0].x - 2.0, (3.0 + s.x) / 7.0, s.x / weights[0].z + 2.0);
  let v = vec3f((3.0 - 2.0 * s.y) / weights[1].x - 2.0, (3.0 + s.y) / 7.0, s.y / weights[1].z + 2.0);
  var sum = 0.0;
  for (var j = 0; j < 3; j++) {
    for (var i = 0; i < 3; i++) {
      let uv = (base - 0.5 + vec2f(u[i], v[j])) / size;
      sum += weights[0][i] * weights[1][j] * textureSampleCompareLevel(shadowMap, shadowSampler, uv, depth);
    }
  }
  // Fades out towards the edge of the map instead of ending in a line.
  let edge = max(abs(at.x), abs(at.y));
  return mix(sum / 144.0, 1.0, smoothstep(0.96, 1.0, edge));
}
