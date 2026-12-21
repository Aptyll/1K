// Halves a texture. Transparent texels do not bleed their colour into leaves.

@group(0) @binding(0) var larger: texture_2d<f32>;

@vertex
fn vertexMain(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
  return vec4f(f32(index & 1) * 4.0 - 1.0, f32(index >> 1) * 4.0 - 1.0, 0.0, 1.0);
}

@fragment
fn fragmentMain(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let corner = vec2i(position.xy) * 2;
  let last = vec2i(textureDimensions(larger)) - 1;
  var weighted = vec3f(0.0);
  var plain = vec3f(0.0);
  var alpha = 0.0;
  for (var i = 0; i < 4; i++) {
    let texel = textureLoad(larger, min(corner + vec2i(i & 1, i >> 1), last), 0);
    weighted += texel.rgb * texel.a;
    plain += texel.rgb;
    alpha += texel.a;
  }
  return vec4f(select(plain / 4.0, weighted / max(alpha, 1e-4), alpha > 0.0), alpha / 4.0);
}
