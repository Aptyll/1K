// Used when no module supplies other looks.
fn shadeMaterial(p: MaterialPoint, l: MaterialLight) -> vec4f {
  return vec4f(standardMaterial(p, l), p.alpha);
}
