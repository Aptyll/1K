// Turns the HDR picture into display colours.

struct Finish {
  exposure: f32,
  bloom: f32,
}

@group(0) @binding(0) var<uniform> finish: Finish;
@group(0) @binding(1) var picture: texture_multisampled_2d<f32>;
@group(0) @binding(2) var glow: texture_2d<f32>;
@group(0) @binding(3) var linearSampler: sampler;

@vertex
fn vertexMain(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
  // One triangle that covers the screen.
  return vec4f(f32(index & 1) * 4.0 - 1.0, f32(index >> 1) * 4.0 - 1.0, 0.0, 1.0);
}

// Khronos PBR Neutral, from its public specification. Blender has the same view
// transform, so a model looks alike in both. Colours below about 0.8 keep their hue and brightness.
fn neutral(input: vec3f) -> vec3f {
  const START = 0.8 - 0.04;
  const DESATURATION = 0.15;
  let low = min(input.r, min(input.g, input.b));
  let offset = select(0.04, low - 6.25 * low * low, low < 0.08);
  let color = input - offset;
  let peak = max(color.r, max(color.g, color.b));
  if (peak < START) { return color; }
  const ROOM = 1.0 - START;
  let newPeak = 1.0 - ROOM * ROOM / (peak + ROOM - START);
  let whiten = 1.0 - 1.0 / (DESATURATION * (peak - newPeak) + 1.0);
  return mix(color * newPeak / peak, vec3f(newPeak), whiten);
}

fn encodeSrgb(color: vec3f) -> vec3f {
  let c = saturate(color);
  return select(1.055 * pow(c, vec3f(1.0 / 2.4)) - 0.055, c * 12.92, c <= vec3f(0.0031308));
}

fn load(pixel: vec2i, sample: i32) -> vec3f {
  return max(textureLoad(picture, pixel, sample).rgb, vec3f(0.0)) * finish.exposure;
}

@fragment
fn fragmentMain(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let pixel = vec2i(position.xy);
  // Each sample is converted before they are averaged, so edges against bright glows stay smooth.
  // Away from edges all four are the same, and one is enough.
  var added = vec3f(0.0);
  if (finish.bloom > 0.0) {
    let uv = position.xy / vec2f(textureDimensions(picture));
    added = textureSampleLevel(glow, linearSampler, uv, 0.0).rgb * finish.bloom;
  }
  let samples = array(load(pixel, 0) + added, load(pixel, 1) + added, load(pixel, 2) + added, load(pixel, 3) + added);
  var color = neutral(samples[0]);
  if (any(samples[1] != samples[0]) || any(samples[2] != samples[0]) || any(samples[3] != samples[0])) {
    color = (color + neutral(samples[1]) + neutral(samples[2]) + neutral(samples[3])) / 4.0;
  }
  // A little noise hides the steps between the 256 levels of a display.
  let noise = fract(52.9829189 * fract(dot(position.xy, vec2f(0.06711056, 0.00583715)))) - 0.5;
  return vec4f(encodeSrgb(color) + noise / 255.0, 1.0);
}
