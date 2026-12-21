// How any surface answers light. The looks themselves are in looks.wgsl.
// The renderer declares MaterialPoint and MaterialLight.

// What a look decides. respond() turns it into light.
struct Look {
  albedo: vec3f,
  metallic: f32,
  roughness: f32,
  // Of the border between light and shadow: 0 is crisp, 1 is very soft.
  softness: f32,
  // Colour the shadow side leans towards.
  shade: vec3f,
  // A clear glossy layer on top.
  coat: f32,
  coatRoughness: f32,
  // Colour of what the surface mirrors.
  mirrorTint: vec3f,
  // Light that passes through from behind, as in a leaf.
  through: vec3f,
  // Coloured gleam on the shadow side, growing as the surface turns away from the eye.
  sheen: vec3f,
  // How strongly the rim light and a bright edge outline the shape.
  rim: f32,
  emission: vec3f,
  alpha: f32,
}

// Sizes on screen, measured once because derivatives do not work inside branches.
struct Footprint {
  // Metres of the model covered by one pixel.
  metres: f32,
  // Extra roughness where the normal turns within one pixel. It stops highlights from sparkling.
  turning: f32,
}

fn footprintOf(p: MaterialPoint) -> Footprint {
  let nx = dpdx(p.normal);
  let ny = dpdy(p.normal);
  return Footprint(
    max(length(dpdx(p.world)), length(dpdy(p.world))),
    min(0.5 * (dot(nx, nx) + dot(ny, ny)), 0.18),
  );
}

fn square(x: f32) -> f32 { return x * x; }

fn luminance(color: vec3f) -> f32 { return dot(color, vec3f(0.2126, 0.7152, 0.0722)); }

fn hash3(cell: vec3i) -> f32 {
  var h = (bitcast<u32>(cell.x) * 0x8da6b343u) ^ (bitcast<u32>(cell.y) * 0xd8163841u) ^ (bitcast<u32>(cell.z) * 0xcb1ab31fu);
  h = (h ^ (h >> 15u)) * 0x2c1b3c6du;
  h = (h ^ (h >> 12u)) * 0x297a2d39u;
  return f32((h ^ (h >> 15u)) >> 8u) / 16777215.0;
}

fn slope(cell: vec3i, offset: vec3f) -> f32 {
  let h = hash3(cell);
  let angle = h * 6.2831853;
  let z = fract(h * 251.0) * 2.0 - 1.0;
  return dot(vec3f(sqrt(1.0 - z * z) * vec2f(cos(angle), sin(angle)), z), offset);
}

// Smooth noise from about -1 to 1. One blob is about one unit wide.
fn noise(position: vec3f) -> f32 {
  let c = vec3i(floor(position));
  let f = fract(position);
  let t = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  let near = mix(
    mix(slope(c, f), slope(c + vec3i(1, 0, 0), f - vec3f(1.0, 0.0, 0.0)), t.x),
    mix(slope(c + vec3i(0, 1, 0), f - vec3f(0.0, 1.0, 0.0)), slope(c + vec3i(1, 1, 0), f - vec3f(1.0, 1.0, 0.0)), t.x), t.y);
  let far = mix(
    mix(slope(c + vec3i(0, 0, 1), f - vec3f(0.0, 0.0, 1.0)), slope(c + vec3i(1, 0, 1), f - vec3f(1.0, 0.0, 1.0)), t.x),
    mix(slope(c + vec3i(0, 1, 1), f - vec3f(0.0, 1.0, 1.0)), slope(c + vec3i(1, 1, 1), f - vec3f(1.0, 1.0, 1.0)), t.x), t.y);
  return clamp(mix(near, far, t.z) * 1.6, -1.0, 1.0);
}

// Soft patches on a flat plane, from -1 to 1. Much cheaper than noise().
fn patches(position: vec2f) -> f32 {
  let c = vec3i(vec2i(floor(position)), 0);
  let f = fract(position);
  let t = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash3(c), hash3(c + vec3i(1, 0, 0)), t.x),
    mix(hash3(c + vec3i(0, 1, 0)), hash3(c + vec3i(1, 1, 0)), t.x), t.y) * 2.0 - 1.0;
}

// Noise with blobs of the given size in metres. It fades out before it gets too small to
// draw cleanly, so units stay calm and do not shimmer from the game camera.
fn detail(position: vec3f, size: f32, pixel: f32) -> f32 {
  let visible = 1.0 - smoothstep(0.2, 0.6, pixel / size);
  if (visible <= 0.0) { return 0.0; }
  return noise(position / size) * visible;
}

// A simple photo studio around the model, built from the current lights: ground below, sky above, and
// a bright soft window by the sun. Curved shells and metal need something with a shape to mirror.
fn surroundings(direction: vec3f, roughness: f32, l: MaterialLight) -> vec3f {
  let up = direction.y;
  let blur = 0.08 + roughness * 0.9;
  var color = mix(l.ground, l.sky, smoothstep(-blur, blur, up));

  let across = normalize(vec3f(l.sunDirection.z, 0.0, -l.sunDirection.x) + vec3f(0.0001, 0.0, 0.0));
  let high = normalize(l.sunDirection * vec3f(1.0, 0.75, 1.0));
  let above = cross(across, high);
  let edge = 0.05 + roughness * 0.75;
  let dim = 1.0 / (1.0 + roughness * 4.0);
  let large = window(direction, high, across, above, vec2f(0.46, 0.28), edge);
  color += (l.sunColor * 2.6 + l.sky * 2.0) * large * dim;

  // A thin bright horizon, so shoulders and rims carry a line of light all the way round.
  let line = (1.0 - smoothstep(0.03, 0.03 + edge, abs(up - 0.30))) * (0.55 + 0.45 * dot(direction.xz, -high.xz));
  return color + (l.sky * 3.0 + l.rimColor * 2.0) * max(line, 0.0) * dim;
}

fn window(direction: vec3f, center: vec3f, across: vec3f, above: vec3f, size: vec2f, edge: f32) -> f32 {
  let depth = dot(direction, center);
  if (depth <= 0.0) { return 0.0; }
  let at = abs(vec2f(dot(direction, across), dot(direction, above)) / max(depth, 0.05));
  let inside = 1.0 - smoothstep(size - edge * 0.5, size + edge, at);
  return inside.x * inside.y;
}

fn fresnel(facing: f32, low: vec3f) -> vec3f {
  return low + (1.0 - low) * pow(1.0 - facing, 5.0);
}

// The highlight of one light (GGX).
fn highlight(normal: vec3f, view: vec3f, direction: vec3f, roughness: f32, low: vec3f) -> vec3f {
  let nl = max(dot(normal, direction), 0.0);
  let nv = max(dot(normal, view), 0.001);
  let halfway = normalize(view + direction);
  let nh = max(dot(normal, halfway), 0.0);
  let a2 = square(max(roughness * roughness, 0.004));
  let shape = a2 / square(nh * nh * (a2 - 1.0) + 1.0);
  let visibility = 0.5 / (nl * sqrt(nv * nv * (1.0 - a2) + a2) + nv * sqrt(nl * nl * (1.0 - a2) + a2) + 0.0001);
  return fresnel(max(dot(view, halfway), 0.0), low) * min(shape * visibility * nl, 24.0);
}

// Light on the matte part, drawn like paint instead of measured like a photo: a lit side and a shadow
// side with a clear border between them. Fully lit and fully unlit stay 1 and 0.
fn paintedLight(facing: f32, softness: f32) -> f32 {
  let border = smoothstep(-0.03 - 0.30 * softness, 0.14 + 0.45 * softness, facing);
  return border * mix(0.60, 1.0, max(facing, 0.0));
}

// How strongly a glowing heart lights the inside of the shells around it, from 0 to 1. The outside
// faces away from the heart, so it stays clean. It reaches further than real light.
// A unit's small heart tints less than a base's sun, because warmer shells are harder to tell from nature
// with colour blindness.
fn heartLight(p: MaterialPoint, normal: vec3f) -> f32 {
  if (p.heart.w <= 0.0) { return 0.0; }
  let toHeart = p.heart.xyz - p.world;
  let apart = max(length(toHeart), p.heart.w);
  let strength = mix(0.45, 1.0, smoothstep(0.6, 0.8, p.heart.w));
  return strength * smoothstep(-0.1, 0.5, dot(normal, toHeart / apart)) * smoothstep(0.0, 0.35, square(p.heart.w / apart));
}

fn respond(look: Look, p: MaterialPoint, l: MaterialLight, normal: vec3f, turning: f32) -> vec3f {
  let nv = clamp(dot(normal, p.view), 0.0, 1.0);
  let roughness = sqrt(min(square(look.roughness) + turning, 1.0));
  let coatRoughness = sqrt(min(square(look.coatRoughness) + turning, 1.0));
  let mirrored = reflect(-p.view, normal);
  let body = look.albedo * (1.0 - look.metallic);
  let low = mix(vec3f(0.04), look.albedo, look.metallic) * look.mirrorTint;

  let facing = dot(normal, l.sunDirection);
  let sun = paintedLight(facing, look.softness);
  let fill = max(dot(normal, l.fillDirection), 0.0);
  // The shadow side turns cool and the lit side warm. Only the hue moves, so the light and dark
  // balance the lighting was tuned for stays the same. Cast shadows count as the shadow side.
  let lit = sun * smoothstep(0.0, 0.7, luminance(l.sunColor));
  let tint = mix(look.shade / luminance(look.shade), vec3f(1.03, 1.0, 0.94), lit);
  let ambient = mix(l.ground, l.sky, normal.y * 0.5 + 0.5) * p.occlusion;
  var color = body * (sun * l.sunColor + fill * l.fillColor + ambient) * tint;
  // A richer band of the surface's own colour along the border.
  color += body * body * l.sunColor * smoothstep(-0.1, 0.1, facing) * (1.0 - smoothstep(0.1, 0.45, facing)) * 0.5;

  // Light from behind the surface.
  let behind = max(dot(-normal, l.sunDirection), 0.0) * 0.7 + 0.3 * pow(max(dot(-p.view, l.sunDirection), 0.0), 3.0);
  color += look.through * l.sunColor * behind;

  let open = mix(1.0, p.occlusion, 0.8);
  color += highlight(normal, p.view, l.sunDirection, roughness, low) * l.sunColor;
  let mirror = low + (max(vec3f(1.0 - roughness), low) - low) * pow(1.0 - nv, 5.0);
  color += surroundings(mirrored, roughness, l) * mirror * open;

  if (look.coat > 0.0) {
    // Glossier than real lacquer, so the reflections still show on pale shells at game size.
    let layer = look.coat * (0.10 + 0.90 * pow(1.0 - nv, 5.0));
    color *= 1.0 - layer;
    color += surroundings(mirrored, coatRoughness, l) * layer * look.mirrorTint * open;
    color += highlight(normal, p.view, l.sunDirection, coatRoughness, vec3f(0.04)) * l.sunColor * look.coat;
  }

  color += look.sheen * (ambient + l.sunColor * 0.4) * (1.0 - lit) * smoothstep(0.35, 0.95, 1.0 - nv);
  // Pale shells turn amber instead of brighter, because orange light on white would wash out to pink.
  let warm = heartLight(p, normal);
  color = color * mix(vec3f(1.0), vec3f(1.05, 0.66, 0.30), warm) + max(body, vec3f(0.08)) * vec3f(1.0, 0.34, 0.06) * 0.5 * warm;

  // A drawn edge light. It outlines shapes against the road, but leaves flat ground alone.
  let edge = smoothstep(0.52, 0.80, 1.0 - nv) * smoothstep(0.0, 0.35, dot(normal, l.rimDirection)) * (1.0 - smoothstep(0.8, 0.98, normal.y));
  color += l.rimColor * mix(look.albedo, vec3f(1.0), 0.15) * edge * 0.55 * look.rim * p.occlusion;
  return color + look.emission;
}
