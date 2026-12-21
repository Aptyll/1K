// Fills the shadow map with how far each surface is from the sun.

struct Varyings {
  @builtin(position) clip: vec4f,
  @location(0) uv: vec2f,
  @location(1) alpha: f32,
  @location(2) @interpolate(flat) material: u32,
}

fn placeCaster(position: vec3f, uv: vec2f, alpha: f32, material: u32, instance: Instance, pose: mat4x4f) -> Varyings {
  var out: Varyings;
  out.clip = frame.shadowMatrix * instance.model * pose * vec4f(position, 1.0);
  out.uv = uv;
  out.alpha = alpha;
  out.material = material;
  return out;
}

const STILL = mat4x4f(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);

@vertex
fn vertexMain(
  @builtin(instance_index) index: u32,
  @location(0) position: vec3f,
  @location(3) uv: vec2f,
  @location(4) color: vec4f,
  @location(5) material: u32,
) -> Varyings {
  return placeCaster(position, uv, color.a, material, instances[index], STILL);
}

@vertex
fn vertexSkinned(
  @builtin(instance_index) index: u32,
  @location(0) position: vec3f,
  @location(3) uv: vec2f,
  @location(4) color: vec4f,
  @location(5) material: u32,
  @location(8) joints: vec4u,
  @location(9) weights: vec4f,
) -> Varyings {
  let instance = instances[index];
  return placeCaster(position, uv, color.a, material, instance, skinMatrix(instance.firstJoint, joints, weights));
}

// Only cutouts need this. Solid surfaces write their depth without it.
@fragment
fn cutoutMain(in: Varyings) {
  let material = materials[in.material];
  if (textureSample(colorMap, surfaceSampler, in.uv).a * material.color.a * in.alpha < material.cutoff) { discard; }
}
