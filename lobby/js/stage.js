// The 3D backdrop: one lane at sunrise, machines on the left, nature on the right,
// and a pad for every seat. The two figures are placeholders made from simple
// shapes. Swap makeMachine and makeNature for the real models when they exist.

import * as THREE from '../vendor/three.module.min.js';

const COLOR = { machines: 0xff5a2e, nature: 0xc8f04a };
const still = matchMedia('(prefers-reduced-motion: reduce)');

const mat = (color, rough = 0.8, metal = 0, more = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...more });
const glow = (color, power = 2) => mat(0x111111, 0.4, 0, { emissive: color, emissiveIntensity: power });

function part(parent, geometry, material, [x, y, z] = [0, 0, 0], scale = 1, rotation = [0, 0, 0]) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  if (Array.isArray(scale)) mesh.scale.set(...scale); else mesh.scale.setScalar(scale);
  mesh.rotation.set(...rotation);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

// Repeatable scatter, so the scene looks the same on every load.
function scatter(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

const ball = new THREE.SphereGeometry(1, 32, 24);
const pill = new THREE.CapsuleGeometry(0.5, 1, 8, 20);

function makeMachine() {
  const g = new THREE.Group();
  const shell = mat(0xf1ece4, 0.28, 0.25);
  const dark = mat(0x23282b, 0.42, 0.75);
  const light = glow(COLOR.machines, 2.6);
  for (const s of [-1, 1]) {
    part(g, pill, dark, [s * 0.26, 0.98, 0], [0.24, 0.32, 0.26]);
    part(g, pill, shell, [s * 0.29, 0.44, 0.04], [0.36, 0.36, 0.42]);
    part(g, ball, dark, [s * 0.29, 0.1, 0.12], [0.2, 0.1, 0.32]);
    part(g, ball, shell, [s * 0.7, 2.06, 0], [0.36, 0.27, 0.38], [0, 0, s * -0.35]);
    part(g, ball, light, [s * 0.86, 1.95, 0.22], [0.1, 0.035, 0.1]);
    part(g, pill, dark, [s * 0.78, 1.62, 0], [0.2, 0.26, 0.2], [0, 0, s * 0.14]);
    part(g, pill, shell, [s * 0.86, 1.14, 0.14], [0.32, 0.32, 0.34], [-0.35, 0, s * 0.06]);
    part(g, ball, dark, [s * 0.88, 0.8, 0.28], 0.14);
    part(g, new THREE.ConeGeometry(0.16, 1.25, 4), shell, [s * 0.42, 2.3, -0.42], [1, 1, 0.35], [-0.35, 0, s * -0.5]);
  }
  part(g, ball, dark, [0, 1.34, 0], [0.36, 0.32, 0.28]);
  part(g, ball, shell, [0, 1.84, 0.02], [0.58, 0.46, 0.42]);
  part(g, ball, dark, [0, 1.8, 0.2], [0.34, 0.27, 0.28]);
  part(g, ball, light, [0, 1.82, 0.4], [0.13, 0.13, 0.1]);
  part(g, pill, dark, [0, 2.26, 0], [0.22, 0.14, 0.22]);
  part(g, ball, shell, [0, 2.56, 0], [0.29, 0.33, 0.33]);
  part(g, ball, dark, [0, 2.53, 0.12], [0.25, 0.19, 0.24]);
  part(g, pill, light, [0, 2.55, 0.33], [0.05, 0.16, 0.07], [0, 0, Math.PI / 2]);
  return g;
}

function makeNature() {
  const g = new THREE.Group();
  const bark = mat(0x5b4030, 0.95);
  const pale = mat(0xb99c72, 0.85);
  const leaves = [0x2f6b34, 0x4b8a34, 0x7aa83a].map((c) => mat(c, 0.75, 0, { side: THREE.DoubleSide }));
  const light = glow(COLOR.nature, 2.4);
  const bloom = mat(0xe85d9a, 0.6, 0, { emissive: 0x9a1f55, emissiveIntensity: 0.6 });
  const next = scatter(77);
  const leaf = new THREE.SphereGeometry(1, 10, 8);

  part(g, new THREE.LatheGeometry([[0.5, 0], [0.32, 0.25], [0.3, 0.8], [0.46, 1.5], [0.52, 1.9], [0.2, 2.25], [0, 2.3]]
    .map(([x, y]) => new THREE.Vector2(x, y)), 14), bark);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    part(g, pill, bark, [Math.cos(a) * 0.45, 0.1, Math.sin(a) * 0.45], [0.2, 0.36, 0.2], [Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.1]);
  }
  // A cloak of overlapping leaves, open at the front.
  for (let row = 0; row < 7; row++) {
    const count = 15 - row;
    for (let i = 0; i < count; i++) {
      const a = Math.PI / 2 + 0.55 + (i / (count - 1)) * (Math.PI * 2 - 1.1);
      const r = 0.92 - row * 0.065;
      part(g, leaf, leaves[Math.floor(next() * 3)], [Math.cos(a) * r, 0.62 + row * 0.24, Math.sin(a) * r * 0.85],
        [0.17, 0.32, 0.05], [0.32, Math.PI / 2 - a, (next() - 0.5) * 0.4]);
    }
  }
  for (const s of [-1, 1]) {
    part(g, ball, leaves[0], [s * 0.62, 2.0, 0], [0.38, 0.26, 0.4]);
    part(g, ball, bloom, [s * 0.68, 2.24, 0.12], [0.13, 0.09, 0.13]);
    part(g, pill, bark, [s * 0.7, 1.45, 0.3], [0.2, 0.42, 0.2], [-0.5, 0, s * 0.12]);
    const horn = new THREE.CatmullRomCurve3([[0.12, 2.62, 0], [0.38, 2.95, -0.05], [0.42, 3.3, 0.02], [0.68, 3.55, 0.05]]
      .map(([x, y, z]) => new THREE.Vector3(s * x, y, z)));
    part(g, new THREE.TubeGeometry(horn, 18, 0.05, 7), pale);
    const twig = new THREE.CatmullRomCurve3([[0.38, 2.95, -0.05], [0.62, 3.05, 0], [0.8, 3.24, 0.03]]
      .map(([x, y, z]) => new THREE.Vector3(s * x, y, z)));
    part(g, new THREE.TubeGeometry(twig, 12, 0.038, 7), pale);
    part(g, ball, light, [s * 0.69, 3.57, 0.05], 0.065);
    part(g, ball, light, [s * 0.81, 3.26, 0.03], 0.055);
    part(g, ball, light, [s * 0.11, 2.53, 0.27], [0.055, 0.035, 0.04], [0, 0, s * 0.3]);
  }
  part(g, ball, pale, [0, 2.5, 0.06], [0.27, 0.34, 0.25]);
  part(g, ball, leaves[1], [0, 2.7, -0.08], [0.34, 0.22, 0.32]);
  part(g, ball, light, [0, 1.62, 0.44], [0.1, 0.16, 0.06]);
  return g;
}

function makePad(side) {
  const g = new THREE.Group();
  const base = side === 'machines' ? mat(0xd6d1c8, 0.4, 0.3) : mat(0x7b7159, 0.95);
  part(g, new THREE.CylinderGeometry(1.25, 1.4, 0.24, side === 'machines' ? 48 : 11), base, [0, 0.12, 0]);
  const ring = part(g, new THREE.TorusGeometry(1.08, 0.045, 10, 72), glow(COLOR[side], 1), [0, 0.25, 0], 1, [Math.PI / 2, 0, 0]);
  ring.castShadow = false;
  return { g, ring };
}

function makeWorld(scene) {
  const next = scatter(4242);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const many = (geometry, material, count, place) => {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    for (let i = 0; i < count; i++) {
      dummy.rotation.set(0, 0, 0);
      const tint = place(dummy, i);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (tint !== undefined) mesh.setColorAt(i, color.set(tint));
    }
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  };
  const pick = (list) => list[Math.floor(next() * list.length)];

  part(scene, new THREE.PlaneGeometry(160, 90), mat(0x5c7a34, 1), [0, -0.3, -20], 1, [-Math.PI / 2, 0, 0]);

  // Machine ground: clean plates that thin out as they reach the middle.
  many(new THREE.BoxGeometry(1.92, 0.5, 1.92), mat(0xffffff, 0.5, 0.2), 228, (d, i) => {
    const x = -1.2 - (i % 19) * 2;
    const z = 9 - Math.floor(i / 19) * 2;
    const near = Math.max(0, 1 - (-x - 1.2) / 5);
    const sunk = Math.abs(z + 5) < 2.4 || next() < near * 0.6;
    d.position.set(x, sunk ? -0.7 : -0.25 + next() * 0.06, z);
    d.scale.setScalar(1);
    return pick([0xb9b5ae, 0xc9c5bd, 0xa7a7a4, 0x8f9494]);
  });
  // Nature ground: soft mounds, grass and flowers.
  many(ball, mat(0xffffff, 1), 90, (d) => {
    const s = 0.8 + next() * 2;
    d.position.set(1.5 + next() * 32, -0.35, -8.5 - next() * 14);
    d.scale.set(s * 1.5, s * 0.28, s * 1.2);
    return pick([0x4d7a31, 0x5f8f38, 0x7fa544, 0x3f6b33]);
  });
  many(new THREE.ConeGeometry(0.035, 0.55, 4), mat(0xffffff, 0.9), 3800, (d) => {
    d.position.set(0.2 + Math.pow(next(), 0.8) * 24, 0.02, 9 - next() * 22);
    if (Math.abs(d.position.z + 5) < 1.9) d.position.z += 4.2;
    d.rotation.set((next() - 0.5) * 0.7, next() * 3, (next() - 0.5) * 0.7);
    d.scale.setScalar(0.6 + next() * 0.9);
    return pick([0x6f9c3a, 0x8fb948, 0x557f33, 0xb8cc5c]);
  });
  many(ball, mat(0xffffff, 0.6, 0, { emissive: 0x5a1230, emissiveIntensity: 0.5 }), 110, (d) => {
    d.position.set(1 + next() * 20, 0.22 + next() * 0.25, 8 - next() * 9);
    d.scale.setScalar(0.05 + next() * 0.06);
    return pick([0xf06aa6, 0xffb3cf, 0xfff2c4]);
  });

  // The lane, running left to right behind the pads, with a core at each end.
  part(scene, new THREE.BoxGeometry(80, 0.12, 3.4), mat(0xe0cda6, 0.95), [0, -0.12, -5]);
  for (const [side, sign] of [['machines', -1], ['nature', 1]]) {
    for (const z of [-6.8, -3.2]) {
      part(scene, new THREE.BoxGeometry(17, 0.05, 0.07), glow(COLOR[side], 1.4), [sign * 9.2, 0, z]).castShadow = false;
    }
  }
  const metal = mat(0xe9e3d8, 0.35, 0.3);
  const core = new THREE.Group();
  part(core, new THREE.CylinderGeometry(1.6, 2.2, 1, 6), mat(0x3a4144, 0.5, 0.6), [0, 0.5, 0]);
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2 + 0.5;
    part(core, new THREE.BoxGeometry(0.45, 5.4, 1.1), metal, [Math.cos(a) * 1.35, 3, Math.sin(a) * 1.35], 1, [0, -a, 0.14]);
  }
  part(core, new THREE.OctahedronGeometry(0.85), glow(COLOR.machines, 2.2), [0, 3.6, 0], [1, 1.7, 1]);
  core.position.set(-14.5, 0, -7);
  scene.add(core);

  // Towers fade into the haze on the left, giant trees on the right.
  many(new THREE.BoxGeometry(1, 1, 1), mat(0xffffff, 0.6, 0.2), 34, (d, i) => {
    const h = 5 + next() * 15;
    d.position.set(-7 - next() * 36, h / 2 - 1, -15 - (i % 4) * 7);
    d.scale.set(1.3 + next() * 2.6, h, 1.6 + next() * 2);
    return pick([0xd9d3c9, 0x9fa3a1, 0xbdb8b0]);
  });
  many(new THREE.BoxGeometry(0.09, 1, 0.09), glow(COLOR.machines, 1.8), 26, (d) => {
    const h = 2 + next() * 5;
    d.position.set(-7 - next() * 30, 1 + h / 2, -13 - next() * 3);
    d.scale.set(1, h, 1);
  });
  const trees = [];
  for (let i = 0; i < 19; i++) trees.push([5 + next() * 36, -13 - (i % 4) * 6, 5 + next() * 8]);
  trees.push([15, -8.5, 6.5]);
  many(new THREE.CylinderGeometry(0.28, 0.75, 1, 9), mat(0x5a4232, 1), trees.length, (d, i) => {
    const [x, z, h] = trees[i];
    d.position.set(x, h / 2 - 0.4, z);
    d.scale.set(1, h, 1);
  });
  many(new THREE.IcosahedronGeometry(1, 3), mat(0xffffff, 1), trees.length * 7, (d, i) => {
    const [x, z, h] = trees[Math.floor(i / 7)];
    const a = i * 2.4;
    const r = i % 7 ? 1.9 : 0;
    const s = 1.4 + next() * 1.2;
    d.position.set(x + Math.cos(a) * r, h + (i % 7 ? next() * 1.4 - 0.6 : 1.2), z + Math.sin(a) * r);
    d.scale.set(s, s * 0.72, s);
    return pick([0x3e7037, 0x568a3a, 0x76a042, 0x2f5f3a]);
  });
}

function makeSky(scene) {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  [[0, '#1d5a66'], [0.3, '#4f9a98'], [0.42, '#f6dcb4'], [0.49, '#f2cba4'], [1, '#f2cba4']]
    .forEach(([at, color]) => g.addColorStop(at, color));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 512);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(140, 32, 24), new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, fog: false }));
  scene.add(dome);
  return dome;
}

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const dome = makeSky(scene);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const skyOnly = new THREE.Scene().add(dome.clone());
  scene.environment = pmrem.fromScene(skyOnly).texture;
  scene.fog = new THREE.Fog(0xf2cba4, 17, 66);
  scene.add(new THREE.HemisphereLight(0xcfe6ea, 0x7a6a45, 0.9));
  const sun = new THREE.DirectionalLight(0xffe4c0, 3.4);
  sun.position.set(-9, 13, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 14, bottom: -10, near: 1, far: 45 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0xffb27a, 1.6);
  rim.position.set(6, 6, -14);
  scene.add(rim);
  makeWorld(scene);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 300);
  const models = { machines: makeMachine(), nature: makeNature() };
  let slots = [];
  let layout = '';
  let dirty = true;
  let running = 0;
  let afterFrame = () => {};

  // Two pads a side stand in a shallow V, facing the player.
  function place(seats) {
    for (const s of slots) scene.remove(s.root);
    const perSide = seats.length / 2;
    slots = seats.map((seat, i) => {
      const { g, ring } = makePad(seat.side);
      const sign = seat.side === 'machines' ? -1 : 1;
      const outer = perSide === 1 ? 0.4 : seat.side === 'machines' ? 1 - i : i - perSide;
      const x = sign * (2.05 + outer * 3.55);
      const root = new THREE.Group();
      root.position.set(x, 0, outer * 0.5);
      const figure = models[seat.side].clone();
      figure.position.y = 0.24;
      figure.rotation.y = -sign * 0.32;
      figure.visible = false;
      root.add(g, figure);
      scene.add(root);
      return { root, ring, figure, side: seat.side, who: null, landed: 1 };
    });
  }

  function update(seats) {
    const now = `${seats.length}`;
    if (now !== layout) { place(seats); layout = now; fit(); }
    seats.forEach((seat, i) => {
      const slot = slots[i];
      const who = seat.player?.id ?? null;
      if (who !== slot.who) {
        slot.who = who;
        slot.figure.visible = Boolean(who);
        slot.landed = who && !still.matches ? 0 : 1;
        slot.figure.position.y = 0.24;
      }
      slot.ring.material.emissiveIntensity = seat.lit ? 4 : who ? 1.6 : 0.35;
    });
    dirty = true;
  }

  function fit() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Step back until every pad fits across, whatever the window shape.
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const wide = layout === '2' ? 5.4 : 7.6;
    const distance = Math.max(13, wide / (half * camera.aspect));
    camera.position.set(0, 1.6 + distance * 0.17, distance);
    camera.lookAt(0, 0.75, 0);
    camera.updateProjectionMatrix();
    dirty = true;
  }

  // Where a seat's feet land on screen, as fractions of the canvas.
  const spot = new THREE.Vector3();
  function seatX(i) {
    slots[i].root.getWorldPosition(spot);
    spot.z += 1.3;
    spot.project(camera);
    return { x: spot.x / 2 + 0.5, y: 0.5 - spot.y / 2 };
  }

  const clock = new THREE.Clock();
  function draw() {
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    slots.forEach((s, i) => {
      if (!s.figure.visible) return;
      s.landed = Math.min(1, s.landed + dt * 2.2);
      const fall = (1 - s.landed) ** 3;
      s.figure.position.y = 0.24 + fall * 5;
      if (!still.matches) {
        s.figure.scale.y = 1 + Math.sin(t * 1.7 + i) * 0.008;
        s.figure.rotation.z = Math.sin(t * 0.9 + i * 2) * 0.012;
      }
    });
    renderer.render(scene, camera);
    dirty = false;
    afterFrame();
  }
  function tick() {
    running = requestAnimationFrame(tick);
    if (dirty || !still.matches) draw();
  }

  const sizes = new ResizeObserver(fit);
  sizes.observe(canvas);
  // No drawing while the tab is hidden or a match covers the lobby.
  let wanted = true;
  function play(on) {
    wanted = on;
    cancelAnimationFrame(running);
    if (wanted && !document.hidden) tick();
  }
  document.addEventListener('visibilitychange', () => play(wanted));
  play(true);

  return { update, seatX, draw, play, onFrame(fn) { afterFrame = fn; } };
}
