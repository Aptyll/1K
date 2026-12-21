struct View {
  viewProjection: mat4x4f,
  eye: vec4f,
}

// Written by encodeSprite in sprites.ts.
struct Sprite {
  center: vec3f,
  facing: f32,
  right: vec3f,
  halfWidth: f32,
  up: vec3f,
  halfHeight: f32,
  color: vec3f,
  opacity: f32,
  rim: vec3f,
  glow: f32,
  shape: f32,
  line: f32,
  portion: f32,
  turn: f32,
  lift: f32,
}

@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var<storage, read> sprites: array<Sprite>;

struct Varyings {
  @builtin(position) clip: vec4f,
  // Metres from the sprite's centre.
  @location(0) at: vec2f,
  @location(1) @interpolate(flat) index: u32,
}

const CAMERA = 0.0;
const ALONG = 1.0;
// Room around the shape for smooth edges.
const MARGIN = 0.06;

@vertex
fn vertexMain(@builtin(vertex_index) corner: u32, @builtin(instance_index) index: u32) -> Varyings {
  let sprite = sprites[index];
  let toEye = normalize(view.eye.xyz - sprite.center);
  var right = sprite.right;
  var up = sprite.up;
  if (sprite.facing == CAMERA) {
    right = normalize(cross(vec3f(0.0, 1.0, 0.0), toEye));
    up = cross(toEye, right);
  } else if (sprite.facing == ALONG) {
    // Falls back to any side when the direction points straight at the viewer.
    let side = cross(toEye, right);
    up = select(vec3f(0.0, 1.0, 0.0), normalize(side), dot(side, side) > 1e-6);
  }
  if (sprite.facing != ALONG) {
    let c = cos(sprite.turn);
    let s = sin(sprite.turn);
    let turned = right * c + up * s;
    up = up * c - right * s;
    right = turned;
  }
  let side = vec2f(f32(corner & 1u), f32(corner >> 1u)) * 2.0 - 1.0;
  let at = side * (vec2f(sprite.halfWidth, sprite.halfHeight) + MARGIN);
  let world = sprite.center + right * at.x + up * at.y;

  var out: Varyings;
  out.clip = view.viewProjection * vec4f(world, 1.0);
  // Keeps its place on screen, and takes the depth of a point nearer the viewer.
  let lifted = view.viewProjection * vec4f(world + normalize(view.eye.xyz - world) * sprite.lift, 1.0);
  out.clip.z = lifted.z / lifted.w * out.clip.w;
  out.at = at;
  out.index = index;
  return out;
}

// Distance outside a rectangle with cut corners. Negative inside.
fn cutRectangle(at: vec2f, half: vec2f, cut: f32) -> f32 {
  let q = abs(at) - half;
  return max(max(q.x, q.y), (q.x + q.y + cut) * 0.7071);
}

// x: coverage. y: 0 at the rim colour, 1 at the heart colour.
fn shapeAt(sprite: Sprite, at: vec2f, pixel: f32) -> vec2f {
  let half = vec2f(sprite.halfWidth, sprite.halfHeight);
  let unit = at / half;
  let radius = length(unit);
  // Lines never get thinner than a pixel and a half, or they would shimmer.
  let line = max(sprite.line, pixel * 1.5);
  switch u32(sprite.shape) {
    case 0u: { // glow
      let fall = saturate(1.0 - radius);
      return vec2f(fall * fall, fall * fall);
    }
    case 1u: { // disc
      let edge = (1.0 - radius) * min(half.x, half.y);
      return vec2f(saturate(edge / pixel + 0.5), saturate(1.0 - radius * radius));
    }
    case 2u, 3u: { // ring, arc
      let edge = (1.0 - radius) * min(half.x, half.y);
      var cover = saturate(edge / pixel + 0.5) * saturate((line - edge) / pixel + 0.5);
      if (u32(sprite.shape) == 3u) {
        let past = (abs(atan2(at.y, at.x)) - sprite.portion * 3.14159) * length(at);
        cover *= saturate(0.5 - past / pixel);
      }
      return vec2f(cover, saturate(1.0 - edge / line));
    }
    case 4u: { // plate
      let inside = -cutRectangle(at, half, min(half.x, half.y) * 0.2);
      let border = saturate((line - inside) / pixel + 0.5);
      return vec2f(saturate(inside / pixel + 0.5) * mix(0.35, 1.0, border), border);
    }
    case 5u, 6u: { // frame, brackets
      let inside = -cutRectangle(at, half, 0.0);
      var cover = saturate(inside / pixel + 0.5) * saturate((line - inside) / pixel + 0.5);
      if (u32(sprite.shape) == 6u) {
        let reach = min(half.x, half.y) * sprite.portion;
        let fromCorner = half - abs(at);
        cover *= saturate((reach - max(fromCorner.x, fromCorner.y)) / pixel + 0.5);
      }
      return vec2f(cover, 1.0);
    }
    case 7u: { // streak
      let along = saturate(unit.x * 0.5 + 0.5);
      // Widest near the head, which closes to a point over the last tenth.
      let width = half.y * min(along * 1.1, (1.0 - along) * 10.0);
      let inside = width - abs(at.y);
      let across = saturate(inside / max(width, 1e-4));
      return vec2f(saturate(inside / pixel + 0.5) * along * smoothstep(0.0, 0.35, across), across * along * along);
    }
    case 8u: { // spike
      let width = half.y * (1.0 - unit.x);
      let inside = min(width - abs(at.y), at.x + pixel);
      return vec2f(saturate(inside / pixel + 0.5), saturate(inside / max(width, 1e-4)) * (1.0 - unit.x));
    }
    default: { // leaf
      let width = half.y * (1.0 - unit.x * unit.x);
      let inside = width - abs(at.y);
      return vec2f(saturate(inside / pixel + 0.5), saturate(inside / max(width, 1e-4)));
    }
  }
}

@fragment
fn fragmentMain(in: Varyings) -> @location(0) vec4f {
  let sprite = sprites[in.index];
  let pixel = max(length(fwidth(in.at)) * 0.7071, 1e-4);
  let shape = shapeAt(sprite, in.at, pixel);
  let cover = shape.x * sprite.opacity;
  let color = display(mix(sprite.rim, sprite.color, shape.y));
  return vec4f(color * cover, cover * (1.0 - sprite.glow));
}

// Khronos PBR Neutral, the art guide's tone curve, then linear light to sRGB.
// Once a later pass does this for the whole picture, return the colour unchanged.
fn display(linear: vec3f) -> vec3f {
  let start = 0.76;
  let least = min(linear.r, min(linear.g, linear.b));
  var color = linear - select(0.04, least - 6.25 * least * least, least < 0.08);
  let peak = max(color.r, max(color.g, color.b));
  if (peak > start) {
    let room = 1.0 - start;
    let newPeak = 1.0 - room * room / (peak + room - start);
    color = mix(color * newPeak / peak, vec3f(newPeak), 1.0 - 1.0 / (0.15 * (peak - newPeak) + 1.0));
  }
  return pow(clamp(color, vec3f(0.0), vec3f(1.0)), vec3f(1.0 / 2.2));
}
