// How surfaces answer light. All colours are linear.
//
// Light units: a white matte surface facing a light gives back exactly that
// light's colour, so there is no division by pi for diffuse light.

const PI = 3.14159265;

struct MaterialPoint {
  material: u32,
  world: vec3f,
  // Position in the model's rest pose, so patterns stick to a moving unit.
  local: vec3f,
  normal: vec3f,
  // Unit vector from the surface to the eye.
  view: vec3f,
  baseColor: vec3f,
  alpha: f32,
  metallic: f32,
  roughness: f32,
  emission: vec3f,
  occlusion: f32,
  time: f32,
  // Centre of the model's glowing heart in the world, and its radius. Zeros if it has none.
  heart: vec4f,
}

struct MaterialLight {
  sunDirection: vec3f,
  // Already dimmed by shadows.
  sunColor: vec3f,
  sky: vec3f,
  ground: vec3f,
  fillDirection: vec3f,
  fillColor: vec3f,
  rimDirection: vec3f,
  rimColor: vec3f,
}

// Reflectance looking straight at the surface. Plastic, wood and stone reflect about 4%.
fn mirrorColor(p: MaterialPoint) -> vec3f {
  return mix(vec3f(0.04), p.baseColor, p.metallic);
}

// Matte light and a GGX highlight from one direction.
fn directLight(p: MaterialPoint, direction: vec3f, color: vec3f) -> vec3f {
  let facing = saturate(dot(p.normal, direction));
  let halfway = normalize(direction + p.view);
  let nh = saturate(dot(p.normal, halfway));
  let nv = max(dot(p.normal, p.view), 1e-3);
  let a = p.roughness * p.roughness;
  let a2 = a * a;
  let spread = nh * nh * (a2 - 1.0) + 1.0;
  let distribution = a2 / (PI * spread * spread);
  let visibility = 0.5 / max(facing * sqrt(nv * nv * (1.0 - a2) + a2) + nv * sqrt(facing * facing * (1.0 - a2) + a2), 1e-4);
  let f0 = mirrorColor(p);
  let fresnel = f0 + (1.0 - f0) * pow(1.0 - saturate(dot(direction, halfway)), 5.0);
  let matte = p.baseColor * (1.0 - p.metallic) * (1.0 - fresnel);
  return (matte + fresnel * distribution * visibility * PI) * color * facing;
}

// Light from the whole sky and ground, matte and mirrored.
fn ambientLight(p: MaterialPoint, sky: vec3f, ground: vec3f) -> vec3f {
  let matte = p.baseColor * (1.0 - p.metallic) * mix(ground, sky, p.normal.y * 0.5 + 0.5);
  let mirrored = reflect(-p.view, p.normal);
  // A polished surface shows the horizon as a line, a rough one as a gradient.
  let blur = mix(0.12, 1.0, p.roughness);
  let surroundings = mix(ground, sky, smoothstep(-blur, blur, mirrored.y));
  // Karis' fit of how much a rough surface reflects at each angle.
  let nv = saturate(dot(p.normal, p.view));
  let r = p.roughness * vec4f(-1.0, -0.0275, -0.572, 0.022) + vec4f(1.0, 0.0425, 1.04, -0.04);
  let edge = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y;
  let scale = vec2f(-1.04, 1.04) * edge + r.zw;
  return (matte + surroundings * (mirrorColor(p) * scale.x + scale.y)) * p.occlusion;
}

// Outlines units: strong where the surface turns away from the eye. Flat ground
// is left out, or a low camera would see all of it glow.
fn rimLight(p: MaterialPoint, direction: vec3f, color: vec3f) -> vec3f {
  let edge = 1.0 - saturate(dot(p.normal, p.view));
  return color * edge * edge * edge * saturate(dot(p.normal, direction)) * p.occlusion * (1.0 - smoothstep(0.8, 0.98, p.normal.y));
}

// The standard look, physically based.
fn standardMaterial(p: MaterialPoint, l: MaterialLight) -> vec3f {
  return directLight(p, l.sunDirection, l.sunColor)
    + directLight(p, l.fillDirection, l.fillColor)
    + ambientLight(p, l.sky, l.ground)
    + rimLight(p, l.rimDirection, l.rimColor)
    + p.emission;
}
