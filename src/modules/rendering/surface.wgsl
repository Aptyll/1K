// Draws models: reads the textures, then hands over to shadeMaterial.

struct Vertex {
  @location(0) position: vec3f,
  @location(1) normal: vec4f,
  @location(2) tangent: vec4f,
  @location(3) uv: vec2f,
  @location(4) color: vec4f,
  @location(5) material: u32,
}

struct Varyings {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) local: vec3f,
  @location(2) normal: vec3f,
  @location(3) tangent: vec4f,
  @location(4) uv: vec2f,
  @location(5) color: vec4f,
  @location(6) @interpolate(flat) material: u32,
  @location(7) @interpolate(flat) tint: vec3f,
  @location(8) @interpolate(flat) heart: vec4f,
}

fn placeVertex(vertex: Vertex, instance: Instance, pose: mat4x4f, heartPose: mat4x4f) -> Varyings {
  // Copies only scale uniformly, so the model matrix is safe for normals. Poses may squash, so they need more care.
  let model = instance.model * pose;
  let world = model * vec4f(vertex.position, 1.0);
  var out: Varyings;
  out.clip = frame.viewProjection * world;
  out.world = world.xyz;
  out.local = vertex.position;
  out.normal = (instance.model * vec4f(poseNormal(pose, vertex.normal.xyz), 0.0)).xyz;
  out.tangent = vec4f((model * vec4f(vertex.tangent.xyz, 0.0)).xyz, vertex.tangent.w);
  out.uv = vertex.uv;
  out.color = vertex.color;
  out.material = vertex.material;
  out.tint = instance.tint;
  let heart = materials[vertex.material].heart;
  if (heart.w > 0.0) { out.heart = vec4f((instance.model * heartPose * vec4f(heart.xyz, 1.0)).xyz, heart.w * length(instance.model[0].xyz)); }
  return out;
}

const STILL = mat4x4f(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);

@vertex
fn vertexMain(@builtin(instance_index) index: u32, vertex: Vertex) -> Varyings {
  return placeVertex(vertex, instances[index], STILL, STILL);
}

@vertex
fn vertexSkinned(
  @builtin(instance_index) index: u32,
  vertex: Vertex,
  @location(8) joints: vec4u,
  @location(9) weights: vec4f,
) -> Varyings {
  let instance = instances[index];
  // One place for the whole model, wherever this vertex moves.
  let heartPose = skinMatrix(instance.firstJoint, vec4u(materials[vertex.material].heartJoint, 0, 0, 0), vec4f(1.0, 0.0, 0.0, 0.0));
  return placeVertex(vertex, instance, skinMatrix(instance.firstJoint, joints, weights), heartPose);
}

// Which maps a material has. A map that is missing costs nothing.
override COLOR_MAP = false;
override SURFACE_MAP = false;
override NORMAL_MAP = false;
override EMISSION_MAP = false;
override OCCLUSION_MAP = false;
// The look, which shadeMaterial switches on. Each look gets its own pipeline, so it costs only itself.
override LOOK = 0u;
// The picture stores few digits for each colour, so noise hides the steps between them.
override PACKED = false;

struct Surface {
  color: vec4f,
  material: Material,
}

fn readSurface(in: Varyings) -> Surface {
  var out: Surface;
  out.material = materials[in.material];
  out.color = out.material.color * in.color;
  if (COLOR_MAP) { out.color *= textureSample(colorMap, surfaceSampler, in.uv); }
  return out;
}

// Lit colour in rgb, and how much of what is behind stays hidden in a.
fn shade(in: Varyings, front: bool, read: Surface) -> vec4f {
  let material = read.material;
  let meshNormal = normalize(select(-in.normal, in.normal, front));

  var roughness = material.roughness;
  var metallic = material.metallic;
  if (SURFACE_MAP) {
    let surface = textureSample(surfaceMap, surfaceSampler, in.uv);
    roughness *= surface.g;
    metallic *= surface.b;
  }
  // Detail smaller than a pixel becomes roughness instead of sparkle: first detail
  // of the mesh, then what the normal map's own mip levels have averaged away.
  let turnX = dpdx(in.normal);
  let turnY = dpdy(in.normal);
  var spread = min(0.25 * (dot(turnX, turnX) + dot(turnY, turnY)) / max(dot(in.normal, in.normal), 1e-6), 0.18);

  var normal = meshNormal;
  if (NORMAL_MAP) {
    let bump = textureSample(normalMap, surfaceSampler, in.uv).xyz * 2.0 - 1.0;
    // The frame is only normalized at the end, which is what MikkTSpace expects.
    let bitangent = cross(in.normal, in.tangent.xyz) * in.tangent.w;
    let slope = bump.xy * material.bumpiness;
    normal = normalize(slope.x * in.tangent.xyz + slope.y * bitangent + bump.z * in.normal);
    if (!front) { normal = -normal; }
    let kept = clamp(length(bump), 0.5, 1.0);
    spread += (1.0 - kept) / kept;
  }
  let sharpness = clamp(roughness, 0.05, 1.0) * clamp(roughness, 0.05, 1.0);

  var point: MaterialPoint;
  point.world = in.world;
  point.local = in.local;
  point.normal = normal;
  point.view = normalize(frame.eye - in.world);
  point.baseColor = read.color.rgb * in.tint;
  point.alpha = read.color.a;
  point.metallic = saturate(metallic);
  point.roughness = sqrt(sqrt(saturate(sharpness * sharpness + spread)));
  point.emission = material.emission * in.tint;
  if (EMISSION_MAP) { point.emission *= textureSample(emissionMap, surfaceSampler, in.uv).rgb; }
  point.occlusion = 1.0;
  if (OCCLUSION_MAP) { point.occlusion = mix(1.0, textureSample(occlusionMap, surfaceSampler, in.uv).r, material.occlusion); }
  point.time = frame.time;
  point.heart = in.heart;

  var light: MaterialLight;
  light.sunDirection = frame.sunDirection;
  light.sunColor = frame.sunColor * sunlight(in.world, meshNormal);
  light.sky = frame.skyColor;
  light.ground = frame.groundColor;
  light.fillDirection = frame.fillDirection;
  light.fillColor = frame.fillColor;
  light.rimDirection = frame.rimDirection;
  light.rimColor = frame.rimColor;

  let shaded = shadeMaterial(point, light);
  let fog = 1.0 - exp(-distance(in.world, frame.eye) * frame.fogDensity);
  var lit = mix(shaded.rgb, frame.fogColor, fog);
  if (PACKED) {
    // The picture has 6 binary digits for red and green, and 5 for blue.
    let noise = fract(52.9829189 * fract(dot(in.clip.xy, vec2f(0.06711056, 0.00583715)))) - 0.5;
    lit *= 1.0 + noise * vec3f(1.0 / 64.0, 1.0 / 64.0, 1.0 / 32.0);
  }
  return vec4f(lit, shaded.a);
}

@fragment
fn opaqueMain(in: Varyings, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  return vec4f(shade(in, front, readSurface(in)).rgb, 1.0);
}

@fragment
fn blendedMain(in: Varyings, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  let shaded = shade(in, front, readSurface(in));
  return vec4f(shaded.rgb * shaded.a, shaded.a);
}

struct Cutout {
  @location(0) color: vec4f,
  @builtin(sample_mask) samples: u32,
}

@fragment
fn cutoutMain(in: Varyings, @builtin(front_facing) front: bool) -> Cutout {
  let read = readSurface(in);
  // Smaller copies of a texture lose thin leaves, so the edge grows with distance.
  let texel = in.uv * vec2f(textureDimensions(colorMap));
  let level = max(0.0, 0.5 * log2(max(dot(dpdx(texel), dpdx(texel)), dot(dpdy(texel), dpdy(texel)))));
  let alpha = read.color.a * (1.0 + level * 0.25);
  // An edge one pixel wide, which hides a matching number of the pixel's samples.
  let cover = saturate((alpha - read.material.cutoff) / max(fwidth(alpha), 1e-4) + 0.5);
  let lit = shade(in, front, read);
  var out: Cutout;
  out.color = vec4f(lit.rgb, 1.0);
  out.samples = (1u << u32(round(cover * 4.0))) - 1u;
  if (out.samples == 0u) { discard; }
  return out;
}
