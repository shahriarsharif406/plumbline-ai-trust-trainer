// Plumbline 3D scene: a plumb-bob pendulum whose swing shows the gap between trust and accuracy.
import * as THREE from './three.module.js';

const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

function makeEnv(renderer) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#ffd84d'); grad.addColorStop(0.42, '#ff6a4d');
  grad.addColorStop(0.7, '#e5177f'); grad.addColorStop(1, '#5b21d6');
  g.fillStyle = grad; g.fillRect(0, 0, 512, 256);
  g.fillStyle = 'rgba(255,255,255,.95)';
  g.fillRect(60, 40, 90, 30); g.fillRect(300, 70, 120, 22);
  g.fillStyle = 'rgba(25,227,200,.9)'; g.fillRect(190, 110, 70, 18);
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromEquirectangular(tex).texture;
  tex.dispose(); pm.dispose();
  return env;
}

export function initScene(canvas) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (e) { return null; }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  scene.environment = makeEnv(renderer);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  camera.position.set(0, 1.4, 11);
  camera.lookAt(0, 1.0, 0);

  scene.add(new THREE.HemisphereLight(0xfff0d0, 0x7a2bd6, 0.7));
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(4, 8, 6); scene.add(key);
  const rim = new THREE.PointLight(0x19e3c8, 40, 20); rim.position.set(-5, 2, 3); scene.add(rim);

  // Overhead bracket
  const brass = new THREE.MeshStandardMaterial({ color: 0xffc933, metalness: 1, roughness: 0.28 });
  const beam = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.22, 0.5), brass);
  beam.position.set(0, 4.55, 0); scene.add(beam);
  for (const x of [-1.5, 1.5]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.4, 16), brass);
    post.position.set(x, 5.2, 0); scene.add(post);
  }
  const pivot = new THREE.Group(); pivot.position.set(0, 4.45, 0); scene.add(pivot);
  const pin = new THREE.Mesh(new THREE.SphereGeometry(0.14, 24, 16), brass); pivot.add(pin);

  // Plumb bob (lathe)
  const L = 5.2;
  const prof = [[0, -0.95], [0.06, -0.8], [0.22, -0.4], [0.36, 0.05], [0.4, 0.28], [0.34, 0.5], [0.2, 0.62], [0.12, 0.7], [0, 0.72]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const bobMat = new THREE.MeshStandardMaterial({ color: 0xffc933, metalness: 1, roughness: 0.22, emissive: 0x000000, emissiveIntensity: 1 });
  const bob = new THREE.Mesh(new THREE.LatheGeometry(prof, 48), bobMat);
  bob.position.y = -L - 0.72;
  const swing = new THREE.Group(); pivot.add(swing); swing.add(bob);
  const string = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, L, 8), new THREE.MeshBasicMaterial({ color: 0xfff6e0 }));
  string.position.y = -L / 2; swing.add(string);

  // Reference vertical (true calibration) + floor
  const floorY = pivot.position.y - L - 1.75;
  const plumb = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, pivot.position.y - floorY, 8),
    new THREE.MeshBasicMaterial({ color: 0x19e3c8 }));
  plumb.position.set(0, (pivot.position.y + floorY) / 2, 0); scene.add(plumb);
  const floor = new THREE.Group(); floor.position.y = floorY; scene.add(floor);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(4.2, 96).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x4a16b8, roughness: 0.55, metalness: 0.2, transparent: true, opacity: 0.55 }));
  floor.add(disc);
  for (const r of [1, 2, 3, 4]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.012, r + 0.012, 96).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: r === 1 ? 0x19e3c8 : 0xffd0e8, transparent: true, opacity: r === 1 ? 0.9 : 0.4 }));
    ring.position.y = 0.01; floor.add(ring);
  }
  const tick = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.01, 0.02), new THREE.MeshBasicMaterial({ color: 0xffd0e8, transparent: true, opacity: 0.45 }));
  tick.position.y = 0.012; floor.add(tick);
  const marker = new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffe14d }));
  marker.position.y = 0.16; floor.add(marker);
  const halo = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.32, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe14d, transparent: true, opacity: 0.7 }));
  halo.position.y = 0.02; floor.add(halo);

  // Arc showing the drift angle
  const ARC_N = 48;
  const arcGeo = new THREE.BufferGeometry();
  arcGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((ARC_N + 1) * 3), 3));
  const arcMat = new THREE.LineBasicMaterial({ color: 0xffe14d });
  const arc = new THREE.Line(arcGeo, arcMat); pivot.add(arc);

  // Ambient motes
  const N = REDUCED ? 0 : 90;
  const pg = new THREE.BufferGeometry();
  const pp = new Float32Array(N * 3), ps = new Float32Array(N);
  for (let i = 0; i < N; i++) { pp[i * 3] = (Math.random() - 0.5) * 16; pp[i * 3 + 1] = Math.random() * 10 - 3; pp[i * 3 + 2] = (Math.random() - 0.5) * 8 - 2; ps[i] = 0.1 + Math.random() * 0.4; }
  pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  const motes = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xfff0b0, size: 0.07, transparent: true, opacity: 0.8, depthWrite: false }));
  if (N) scene.add(motes);

  // State
  let target = 0, theta = 0, omega = 0, flash = 0, flashColor = new THREE.Color(0x19e3c8), popT = 0;
  const insets = { bottom: 0, right: 0 };
  let W = 1, H = 1;

  function layout() {
    const r = canvas.getBoundingClientRect();
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    const hudH = 70, availH = Math.max(120, H - insets.bottom - 24 - hudH), availW = Math.max(160, W - insets.right);
    const t = 2 * Math.tan((38 / 2) * Math.PI / 180);
    const dist = Math.max(7.9 * H / (t * availH), 8.8 * H / (t * availW));
    camera.position.set(0, 1.3, dist);
    camera.lookAt(0, 1.3, 0);
    camera.updateProjectionMatrix();
    // Move the scene into the free area (away from the card / report panel).
    const dx = insets.right / 2, dy = (insets.bottom + 24 - hudH) / 2;
    camera.setViewOffset(W, H, dx, dy, W, H);
  }
  layout();
  addEventListener('resize', layout);

  const clock = new THREE.Clock();
  let running = true;
  function frame() {
    if (!running) return;
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
    const idle = REDUCED ? 0 : Math.sin(t * 1.2) * 0.012;
    const k = 16, c = 2.4;
    omega += ((target + idle) - theta) * k * dt - omega * c * dt;
    theta += omega * dt;
    swing.rotation.z = theta;
    const tipX = Math.sin(theta) * (L + 1.75);
    marker.position.x = tipX; halo.position.x = tipX;
    // arc
    const pos = arcGeo.attributes.position;
    for (let i = 0; i <= ARC_N; i++) {
      const a = (theta * i) / ARC_N, rr = 2.6;
      pos.setXYZ(i, Math.sin(a) * rr, -Math.cos(a) * rr, 0);
    }
    pos.needsUpdate = true;
    arcMat.color.set(theta >= 0 ? 0xffe14d : 0x7cfff0);
    // flash / pop
    flash = Math.max(0, flash - dt * 1.6); popT = Math.max(0, popT - dt * 3);
    bobMat.emissive.copy(flashColor); bobMat.emissiveIntensity = flash * 1.4;
    const s = 1 + Math.sin(popT * Math.PI) * 0.18; bob.scale.setScalar(s);
    halo.scale.setScalar(1 + 0.15 * Math.sin(t * 3));
    if (N) {
      const a = pg.attributes.position;
      for (let i = 0; i < N; i++) { let y = a.getY(i) + ps[i] * dt; if (y > 8) y = -3; a.setY(i, y); }
      a.needsUpdate = true;
    }
    if (!REDUCED) { camera.position.x = Math.sin(t * 0.15) * 0.5; camera.lookAt(0, 1.3, 0); }
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', () => {
    const was = running; running = !document.hidden;
    if (running && !was) { clock.getDelta(); requestAnimationFrame(frame); }
  });

  return {
    // gap = meanConfidence - accuracy, in [-0.5, 0.5]; positive = over-trust (swings right)
    setGap(g) { target = Math.max(-0.55, Math.min(0.55, g * 2)); },
    pulse(good) { flashColor.set(good ? 0x19e3c8 : 0xff2d8a); flash = 1; popT = 1; },
    setInsets(b, r) { insets.bottom = b || 0; insets.right = r || 0; layout(); },
    renderStill(frames = 1) { for (let i = 0; i < frames; i++) renderer.render(scene, camera); },
    stop() { running = false; },
    _debug: { get theta() { return theta; } },
  };
}
