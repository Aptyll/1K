// Turns the HDR picture into display colours.

struct Finish {
  exposure: f32,
}

@group(0) @binding(0) var<uniform> finish: Finish;
@group(0) @binding(1) var picture: texture_multisampled_2d<f32>;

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

@fragment
fn fragmentMain(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let pixel = vec2i(position.xy);
  // Each sample is converted before they are averaged, so edges against bright glows stay smooth.
  var sum = vec3f(0.0);
  for (var i = 0; i < 4; i++) {
    sum += neutral(max(textureLoad(picture, pixel, i).rgb, vec3f(0.0)) * finish.exposure);
  }
  // A little noise hides the steps between the 256 levels of a display.
  let noise = fract(52.9829189 * fract(dot(position.xy, vec2f(0.06711056, 0.00583715)))) - 0.5;
  return vec4f(encodeSrgb(sum / 4.0) + noise / 255.0, 1.0);
}
