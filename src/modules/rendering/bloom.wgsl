// Glow around things that shine: keep only what is brighter than a lit surface,
// shrink it step by step, then add the steps back up, each a little blurred.

@group(0) @binding(0) var linearSampler: sampler;
@group(0) @binding(1) var source: texture_2d<f32>;
@group(0) @binding(2) var picture: texture_multisampled_2d<f32>;
@group(0) @binding(3) var<uniform> exposure: f32;

struct Varyings {
  @builtin(position) clip: vec4f,
  @location(0) uv: vec2f,
}

@vertex
fn vertexMain(@builtin(vertex_index) index: u32) -> Varyings {
  let corner = vec2f(f32(index & 1) * 4.0 - 1.0, f32(index >> 1) * 4.0 - 1.0);
  return Varyings(vec4f(corner, 0.0, 1.0), corner * vec2f(0.5, -0.5) + 0.5);
}

// A white surface in full sun reaches about 1.3, so shells and pale ground stay out.
const START = 1.5;

// The first step halves the multisampled picture. Weighing by brightness keeps
// single hot pixels from flickering as they move.
@fragment
fn brightMain(in: Varyings) -> @location(0) vec4f {
  let corner = vec2i(in.clip.xy) * 2;
  let last = vec2i(textureDimensions(picture)) - 1;
  var sum = vec4f(0.0);
  for (var i = 0; i < 4; i++) {
    let pixel = min(corner + vec2i(i & 1, i >> 1), last);
    for (var j = 0; j < 4; j++) {
      let color = max(textureLoad(picture, pixel, j).rgb, vec3f(0.0)) * exposure;
      let peak = max(color.r, max(color.g, color.b));
      let shining = color * max(peak - START, 0.0) / max(peak, 1e-4);
      sum += vec4f(shining, 1.0) / (1.0 + max(peak - START, 0.0));
    }
  }
  return vec4f(sum.rgb / sum.a, 1.0);
}

fn read(uv: vec2f) -> vec3f {
  return textureSampleLevel(source, linearSampler, uv, 0.0).rgb;
}

@fragment
fn shrinkMain(in: Varyings) -> @location(0) vec4f {
  let t = 1.0 / vec2f(textureDimensions(source));
  // Five overlapping boxes, which hold still better than one.
  let middle = read(in.uv + t * vec2f(-1, -1)) + read(in.uv + t * vec2f(1, -1)) + read(in.uv + t * vec2f(-1, 1)) + read(in.uv + t * vec2f(1, 1));
  let corners = read(in.uv + t * vec2f(-2, -2)) + read(in.uv + t * vec2f(2, -2)) + read(in.uv + t * vec2f(-2, 2)) + read(in.uv + t * vec2f(2, 2));
  let sides = read(in.uv + t * vec2f(0, -2)) + read(in.uv + t * vec2f(-2, 0)) + read(in.uv + t * vec2f(2, 0)) + read(in.uv + t * vec2f(0, 2));
  return vec4f(middle * 0.125 + corners * 0.03125 + sides * 0.0625 + read(in.uv) * 0.125, 1.0);
}

@fragment
fn growMain(in: Varyings) -> @location(0) vec4f {
  let t = 1.0 / vec2f(textureDimensions(source));
  let corners = read(in.uv + t * vec2f(-1, -1)) + read(in.uv + t * vec2f(1, -1)) + read(in.uv + t * vec2f(-1, 1)) + read(in.uv + t * vec2f(1, 1));
  let sides = read(in.uv + t * vec2f(0, -1)) + read(in.uv + t * vec2f(-1, 0)) + read(in.uv + t * vec2f(1, 0)) + read(in.uv + t * vec2f(0, 1));
  return vec4f((corners + sides * 2.0 + read(in.uv) * 4.0) / 16.0, 1.0);
}
