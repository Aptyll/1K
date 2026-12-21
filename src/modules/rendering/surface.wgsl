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
}

fn placeVertex(vertex: Vertex, instance: Instance, pose: mat4x4f) -> Varyings {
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
  return out;
}

const STILL = mat4x4f(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);

@vertex
fn vertexMain(@builtin(instance_index) index: u32, vertex: Vertex) -> Varyings {
  return placeVertex(vertex, instances[index], STILL);
}

@vertex
fn vertexSkinned(
  @builtin(instance_index) index: u32,
  vertex: Vertex,
  @location(8) joints: vec4u,
  @location(9) weights: vec4f,
) -> Varyings {
  let instance = instances[index];
  return placeVertex(vertex, instance, skinMatrix(instance.firstJoint, joints, weights));
}

override CUTOUT = false;
override BLENDED = false;

@fragment
fn fragmentMain(in: Varyings, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  let material = materials[in.material];
  let color = textureSample(colorMap, surfaceSampler, in.uv) * material.color * in.color;
  let surface = textureSample(surfaceMap, surfaceSampler, in.uv);
  let bump = textureSample(normalMap, surfaceSampler, in.uv).xyz * 2.0 - 1.0;
  let emission = textureSample(emissionMap, surfaceSampler, in.uv).rgb * material.emission;
  let occlusion = textureSample(occlusionMap, surfaceSampler, in.uv).r;

  var alpha = color.a;
  if (CUTOUT) {
    // Smaller copies of a texture lose thin leaves, so the edge grows with distance.
    let texel = in.uv * vec2f(textureDimensions(colorMap));
    let level = max(0.0, 0.5 * log2(max(dot(dpdx(texel), dpdx(texel)), dot(dpdy(texel), dpdy(texel)))));
    alpha *= 1.0 + level * 0.25;
    // An edge one pixel wide, which multisampling turns into coverage.
    alpha = saturate((alpha - material.cutoff) / max(fwidth(alpha), 1e-4) + 0.5);
    if (alpha <= 0.0) { discard; }
  }

  // The frame is only normalized at the end, which is what MikkTSpace expects.
  let bitangent = cross(in.normal, in.tangent.xyz) * in.tangent.w;
  let slope = bump.xy * material.bumpiness;
  var normal = normalize(slope.x * in.tangent.xyz + slope.y * bitangent + bump.z * in.normal);
  if (!front) { normal = -normal; }

  // Detail smaller than a pixel becomes roughness instead of sparkle: the first
  // term is from the normal map's own mip levels, the second from the mesh.
  let kept = clamp(length(bump), 0.5, 1.0);
  let fromMap = select(0.0, (1.0 - kept) / kept, material.bumpiness > 0.0);
  let turnX = dpdx(in.normal);
  let turnY = dpdy(in.normal);
  let fromMesh = min(0.25 * (dot(turnX, turnX) + dot(turnY, turnY)) / max(dot(in.normal, in.normal), 1e-6), 0.18);
  let roughness = clamp(material.roughness * surface.g, 0.05, 1.0);
  let softened = sqrt(sqrt(saturate(pow(roughness, 4.0) + fromMap + fromMesh)));

  var point: MaterialPoint;
  point.material = material.look;
  point.world = in.world;
  point.local = in.local;
  point.normal = normal;
  point.view = normalize(frame.eye - in.world);
  point.baseColor = color.rgb * in.tint;
  point.alpha = color.a;
  point.metallic = saturate(material.metallic * surface.b);
  point.roughness = softened;
  point.emission = emission * in.tint;
  point.occlusion = mix(1.0, occlusion, material.occlusion);
  point.time = frame.time;

  var light: MaterialLight;
  light.sunDirection = frame.sunDirection;
  light.sunColor = frame.sunColor;
  light.sky = frame.skyColor;
  light.ground = frame.groundColor;
  light.fillDirection = frame.fillDirection;
  light.fillColor = frame.fillColor;
  light.rimDirection = frame.rimDirection;
  light.rimColor = frame.rimColor;

  let shaded = shadeMaterial(point, light);
  let fog = 1.0 - exp(-distance(in.world, frame.eye) * frame.fogDensity);
  let lit = mix(shaded.rgb, frame.fogColor, fog);
  if (BLENDED) { return vec4f(lit * shaded.a, shaded.a); }
  return vec4f(lit, alpha);
}
