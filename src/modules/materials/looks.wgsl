// One function per look. Each starts from the model's own colour, so artists stay in control of it.

fn plain(p: MaterialPoint) -> Look {
  return Look(p.baseColor, p.metallic, p.roughness, 0.1, vec3f(1.0), 0.0, 0.2, vec3f(1.0), vec3f(0.0), vec3f(0.0), 1.0, p.emission, 1.0);
}

// Polished pearl: a clean pale body under a clear coat, turning cool gray in shadow. It stays almost
// neutral, so it reads apart from violet shields and glass, and never drifts towards nature's pink.
fn pearlShell(p: MaterialPoint) -> Look {
  var look = plain(p);
  let turn = 1.0 - clamp(dot(p.normal, p.view), 0.0, 1.0);
  // Slightly cool, because the sun is warm: the lit side ends up close to the artist's colour.
  look.albedo = p.baseColor * vec3f(0.74, 0.78, 0.79);
  look.metallic = 0.0;
  look.roughness = 0.42;
  look.softness = 0.30;
  look.shade = vec3f(0.80, 0.84, 1.0);
  look.coat = 1.0;
  look.coatRoughness = 0.09;
  look.mirrorTint = mix(vec3f(1.08, 1.06, 1.04), vec3f(0.94, 0.97, 1.06), smoothstep(0.35, 0.75, turn));
  look.sheen = vec3f(0.20, 0.20, 0.30);
  look.rim = 1.0;
  return look;
}

// Satin graphite for joints and frames. It keeps a visible edge, so dark legs do not vanish on the road.
fn darkFrame(p: MaterialPoint) -> Look {
  var look = plain(p);
  look.metallic = 0.35;
  look.roughness = 0.38;
  look.shade = vec3f(0.60, 0.62, 1.0);
  look.mirrorTint = vec3f(1.5, 1.5, 1.7);
  look.rim = 1.5;
  return look;
}

// Darker and browner than the heart, so the one bright orange on a robot is its light.
fn copperTrim(p: MaterialPoint) -> Look {
  var look = plain(p);
  look.albedo = p.baseColor * vec3f(0.62, 0.68, 0.78);
  look.metallic = 0.5;
  look.shade = vec3f(0.95, 0.55, 0.70);
  look.roughness = 0.26;
  look.mirrorTint = vec3f(1.05, 1.10, 1.20);
  look.rim = 0.7;
  return look;
}

// Thick enamel paint over metal, for the orange panels and plain robot armour.
fn paintedMetal(p: MaterialPoint) -> Look {
  var look = plain(p);
  look.metallic = 0.0;
  look.roughness = 0.45;
  look.softness = 0.10;
  look.shade = vec3f(0.95, 0.55, 0.75);
  look.coat = 0.7;
  look.coatRoughness = 0.24;
  look.rim = 0.8;
  return look;
}

// The warm heart: a pale core, a golden body and a deep red-orange edge, each its own soft step, so it
// reads as a drawn light and not as a shiny ball. Slow currents bend the steps, and it pulses calmly.
fn heartGlow(p: MaterialPoint, foot: Footprint) -> vec4f {
  let nv = clamp(dot(p.normal, p.view), 0.0, 1.0);
  let flow = vec3f(0.0, -p.time * 0.12, p.time * 0.05);
  let heat = nv + 0.12 * detail(p.local + flow, 0.30, foot.metres);
  let edge = p.baseColor * vec3f(1.0, 0.24, 0.35);
  let gold = p.baseColor * vec3f(1.15, 1.10, 1.0);
  let core = mix(p.baseColor, vec3f(1.0, 0.88, 0.58), 0.85) * 1.9;
  let color = mix(mix(edge, gold, smoothstep(0.30, 0.62, heat)), core, smoothstep(0.74, 0.92, heat));
  return vec4f(color * (1.0 + 0.08 * sin(p.time * 2.2)), 1.0);
}

// Solid light in any colour, for blades, nodes, eyes and lamps: full colour at the edge, and a hotter middle
// where it faces the eye. Orange heats up towards gold like fire, because white would turn it to salmon.
fn lampGlow(p: MaterialPoint) -> vec4f {
  let nv = clamp(dot(p.normal, p.view), 0.0, 1.0);
  let color = p.baseColor;
  let strongest = max(max(color.r, color.g), max(color.b, 0.001));
  let orange = smoothstep(0.0, 0.03, min(color.r - color.g, color.g - color.b) / strongest);
  let hot = mix(vec3f(1.0), vec3f(1.0, 0.62, 0.12) * strongest, orange);
  let core = mix(color, hot, 0.25 * smoothstep(0.35, 0.95, nv));
  return vec4f(core * mix(0.85, 1.25, nv), 1.0);
}

// A sheet of light: nearly clear when seen straight on, bright where it curves away, with slow upward bands.
fn lightShield(p: MaterialPoint, foot: Footprint) -> vec4f {
  let nv = abs(dot(p.normal, p.view));
  let edge = pow(1.0 - nv, 2.0);
  let bend = 0.06 * sin(p.local.x * 3.1 + p.local.y * 1.7) + 0.04 * sin(p.local.z * 4.3);
  let calm = 1.0 - smoothstep(0.1, 0.35, foot.metres / 0.35);
  let wave = 0.5 + 0.5 * sin((p.local.y + bend - p.time * 0.16) * 18.0);
  let bands = pow(wave, 6.0) * calm;
  let color = mix(p.baseColor * 1.05, vec3f(1.0), 0.25 * edge + 0.2 * bands);
  return vec4f(color, clamp(0.30 + 0.55 * edge + 0.16 * bands, 0.0, 0.92));
}

// Living wood in three broad flat tones that follow the form: `crown` on top, the model's own colour on
// the sides, deep plum underneath. There is no pattern on purpose, because even detail reads as
// camouflage on horns and legs. Grooves belong in the model, where they can follow the growth.
fn wood(p: MaterialPoint, foot: Footprint, crown: vec3f) -> Look {
  var look = plain(p);
  // Bends the borders between the tones, so they look drawn by hand.
  let height = p.normal.y + 0.16 * detail(p.local, 0.9, foot.metres);
  let under = 1.0 - smoothstep(-0.32, -0.20, height);
  let top = smoothstep(0.52, 0.64, height);
  look.albedo = p.baseColor * mix(mix(vec3f(0.95), vec3f(0.55, 0.50, 0.72), under), crown, top);
  look.metallic = 0.0;
  look.roughness = 0.70;
  look.softness = 0.20;
  look.shade = vec3f(0.62, 0.52, 1.0);
  return look;
}

// Trees, roots and the lane's edge. Nearly the model's own colour, without an edge light, so it stays behind the units.
fn bark(p: MaterialPoint, foot: Footprint) -> Look {
  var look = wood(p, foot, vec3f(1.05));
  look.rim = 0.0;
  return look;
}

// Horns, legs and backs of creatures. The pale top lifts the dark plum off the mossy ground.
fn creatureBark(p: MaterialPoint, foot: Footprint) -> Look {
  var look = wood(p, foot, vec3f(2.2, 2.9, 2.4));
  look.rim = 0.9;
  return look;
}

// Waxy leaf: soft light on top, warm yellow-green where the sun comes through from behind.
fn leaf(p: MaterialPoint, foot: Footprint) -> Look {
  var look = plain(p);
  let blotches = detail(p.local, 0.45, foot.metres);
  let warmth = vec3f(1.12, 1.04, 0.80);
  look.albedo = p.baseColor * 0.78 * (1.0 + 0.10 * blotches) * mix(vec3f(0.80, 0.86, 0.84), warmth, 0.25 + 0.25 * blotches);
  look.metallic = 0.0;
  look.roughness = 0.62;
  look.softness = 0.20;
  look.shade = vec3f(0.30, 1.0, 0.52);
  look.coat = 0.55;
  look.coatRoughness = 0.30;
  look.mirrorTint = vec3f(0.95, 1.05, 0.85);
  look.through = p.baseColor * vec3f(1.5, 1.25, 0.35) * 0.30;
  look.rim = 0.9;
  return look;
}

// Leaves of trees and undergrowth. Quieter than a creature's: no edge light and no gloss, so the
// scenery stays behind the fight.
fn foliage(p: MaterialPoint, foot: Footprint) -> Look {
  var look = leaf(p, foot);
  look.softness = 0.5;
  look.coat = 0.0;
  look.roughness = 0.85;
  look.rim = 0.0;
  return look;
}

// Blossom: a petal lit from within, deeper at the edge.
fn blossomGlow(p: MaterialPoint, l: MaterialLight) -> vec4f {
  let nv = clamp(dot(p.normal, p.view), 0.0, 1.0);
  let breath = 1.0 + 0.10 * sin(p.time * 1.4 + p.local.x * 2.0);
  let color = mix(p.baseColor * vec3f(0.80, 0.55, 0.85), mix(p.baseColor, vec3f(1.0, 0.85, 0.80), 0.30), smoothstep(0.1, 0.9, nv));
  let form = mix(0.78, 1.15, clamp(dot(p.normal, l.sunDirection) * 0.5 + 0.5, 0.0, 1.0));
  return vec4f(color * breath * form, 1.0);
}

// The road stays the calmest thing on screen: wide, quiet changes only, no highlight and no rim. It
// fills the screen, so it is also the cheapest look. The pattern uses the world position, so
// repeated tiles do not repeat it.
fn groundLook(p: MaterialPoint, l: MaterialLight, strength: f32) -> vec3f {
  // The added part stands for the pale sheen of dust and wet stone.
  let albedo = p.baseColor * (1.0 + strength * patches(p.world.xz / 4.0)) + 0.012;
  let sun = max(dot(p.normal, l.sunDirection), 0.0) * l.sunColor;
  let fill = max(dot(p.normal, l.fillDirection), 0.0) * l.fillColor;
  return albedo * (sun + fill + mix(l.ground, l.sky, p.normal.y * 0.5 + 0.5) * p.occlusion) + p.emission;
}

fn shadeMaterial(p: MaterialPoint, l: MaterialLight) -> vec4f {
  // LOOK is fixed for each pipeline, so the compiler drops every other look.
  if (LOOK == STANDARD) { return vec4f(standardMaterial(p, l), p.alpha); }
  let foot = footprintOf(p);
  var look: Look;
  switch (LOOK) {
    case HEART_GLOW: { return heartGlow(p, foot); }
    case LAMP_GLOW: { return lampGlow(p); }
    case LIGHT_SHIELD: { return lightShield(p, foot); }
    case BLOSSOM_GLOW: { return blossomGlow(p, l); }
    case PEARL_SHELL: { look = pearlShell(p); }
    case DARK_FRAME: { look = darkFrame(p); }
    case COPPER_TRIM: { look = copperTrim(p); }
    case PAINTED_METAL: { look = paintedMetal(p); }
    case BARK: { look = bark(p, foot); }
    case CREATURE_BARK: { look = creatureBark(p, foot); }
    case FOLIAGE: { look = foliage(p, foot); }
    case LEAF: { look = leaf(p, foot); }
    case GROUND_PAVED: { return vec4f(groundLook(p, l, 0.06), 1.0); }
    case GROUND_MOSS: { return vec4f(groundLook(p, l, 0.10), 1.0); }
    default: { return vec4f(standardMaterial(p, l), p.alpha); }
  }
  return vec4f(respond(look, p, l, p.normal, foot.turning), look.alpha);
}
