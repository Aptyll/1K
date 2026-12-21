// Shared by every pass that draws the world. Joined in front of the other shaders.

struct Frame {
  viewProjection: mat4x4f,
  eye: vec3f,
  time: f32,
  sunDirection: vec3f,
  // Size of a shadow texel in metres.
  shadowTexel: f32,
  sunColor: vec3f,
  skyColor: vec3f,
  groundColor: vec3f,
  fogColor: vec3f,
  fogDensity: f32,
  fillDirection: vec3f,
  fillColor: vec3f,
  rimDirection: vec3f,
  rimColor: vec3f,
  shadowMatrix: mat4x4f,
}

struct Instance {
  model: mat4x4f,
  tint: vec3f,
  // First pose matrix of a skinned copy.
  firstJoint: u32,
}

// Factors that multiply the textures. Matches encodeMaterials in material.ts.
struct Material {
  color: vec4f,
  emission: vec3f,
  metallic: f32,
  roughness: f32,
  bumpiness: f32,
  occlusion: f32,
  cutoff: f32,
  look: u32,
  // The joint that carries the heart, on animated models.
  heartJoint: u32,
  // The model's glowing heart in its rest pose: centre and radius, or zeros. The same for every material.
  heart: vec4f,
}

@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var<storage, read> instances: array<Instance>;

@group(1) @binding(0) var<storage, read> materials: array<Material>;
@group(1) @binding(1) var surfaceSampler: sampler;
@group(1) @binding(2) var colorMap: texture_2d<f32>;
// Roughness in green and metallic in blue, as glTF stores them.
@group(1) @binding(3) var surfaceMap: texture_2d<f32>;
@group(1) @binding(4) var normalMap: texture_2d<f32>;
@group(1) @binding(5) var emissionMap: texture_2d<f32>;
@group(1) @binding(6) var occlusionMap: texture_2d<f32>;
