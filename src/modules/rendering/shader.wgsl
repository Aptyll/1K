struct Globals {
  viewProjection: mat4x4f,
  eye: vec4f,
  sunDirection: vec4f,
  sunColor: vec4f,
  skyColor: vec4f,
  groundColor: vec4f,
  fogColorAndDensity: vec4f,
}

struct Instance {
  model: mat4x4f,
  tint: vec4f,
}

@group(0) @binding(0) var<uniform> globals: Globals;
@group(0) @binding(1) var<storage, read> instances: array<Instance>;

struct Varyings {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) color: vec3f,
  @location(3) emission: vec3f,
}

@vertex
fn vertexMain(
  @builtin(instance_index) index: u32,
  @location(0) position: vec3f,
  @location(1) normal: vec3f,
  @location(2) color: vec3f,
  @location(3) emission: vec3f,
) -> Varyings {
  let instance = instances[index];
  let world = instance.model * vec4f(position, 1.0);
  var out: Varyings;
  out.clip = globals.viewProjection * world;
  out.world = world.xyz;
  // Instances only scale uniformly, so the model matrix is safe for normals.
  out.normal = (instance.model * vec4f(normal, 0.0)).xyz;
  out.color = color * instance.tint.rgb;
  out.emission = emission * instance.tint.rgb;
  return out;
}

@fragment
fn fragmentMain(in: Varyings) -> @location(0) vec4f {
  let normal = normalize(in.normal);
  let sun = max(dot(normal, globals.sunDirection.xyz), 0.0) * globals.sunColor.rgb;
  let ambient = mix(globals.groundColor.rgb, globals.skyColor.rgb, normal.y * 0.5 + 0.5);
  let lit = in.color * (sun + ambient) + in.emission;
  let fog = 1.0 - exp(-distance(in.world, globals.eye.xyz) * globals.fogColorAndDensity.w);
  return vec4f(display(mix(lit, globals.fogColorAndDensity.rgb, fog)), 1.0);
}

// Rolls off bright values, then converts linear light to sRGB.
fn display(color: vec3f) -> vec3f {
  let mapped = color * (1.0 + color / 6.0) / (1.0 + color);
  return pow(clamp(mapped, vec3f(0.0), vec3f(1.0)), vec3f(1.0 / 2.2));
}
