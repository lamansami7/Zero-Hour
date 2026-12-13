import * as THREE from "three";
import {
  enemyShotInterval,
  isInRange,
  moveSpeed,
  recoverStamina,
  resolveDamage,
  waveSize,
} from "./game-rules.js";
import { normalizeSettings } from "./settings.js";
import {
  loadCheckpoint as loadCheckpointData,
  loadSettingsData,
  saveCheckpoint as saveCheckpointData,
  saveSettingsData,
  saveSurvivalBest,
  storage,
} from "./storage.js";
import { MAGAZINE_SIZE, MAX_RESERVE, weaponAt } from "./weapons.js";
import { MISSIONS, missionAt } from "./missions.js";
import { GAME_STATES, deriveGameState, isPlaying } from "./game-state.js";
import { createQuery } from "./dom.js";
import {
  focusableWithin,
  initialFocus,
  isFormControl,
  nextFocusIndex,
} from "./a11y.js";
import { lookDelta, prefersTouch, stickAxes } from "./input.js";
import { districtAt, enemyArchetypes, rainIntensity } from "./districts.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import "./style.css";

// Memoised lookups: the markup is static, so each selector is resolved once
// instead of on every frame and every HUD update.
const $ = createQuery(document);
const canvas = $("#game");

/** Announce a short message to assistive technology (not the visual HUD). */
let lastAnnouncement = "";
function announce(message) {
  if (!message || message === lastAnnouncement) return;
  lastAnnouncement = message;
  const region = $("#sr-status");
  if (region) region.textContent = message;
}

/**
 * Input mode. Coarse-pointer devices get on-screen controls instead of
 * pointer lock, and are detected once so every handler can branch cheaply.
 */
const touchMode = prefersTouch(
  typeof window.matchMedia === "function"
    ? window.matchMedia.bind(window)
    : null,
  "ontouchstart" in window,
);
const touch = {
  move: { x: 0, y: 0 },
  look: { x: 0, y: 0 },
  sprintWish: false,
};

/** Request pointer lock, swallowing the promise rejection browsers raise
 *  during the post-Esc cooldown so it never surfaces as an unhandled error. */
function lockPointer() {
  if (touchMode) return;
  try {
    const result = canvas.requestPointerLock?.();
    if (result && typeof result.catch === "function") result.catch(() => {});
  } catch {}
}

/* --- Modal focus management ------------------------------------------- */

let lastFocusedBeforePanel = null;

function openPanel(panel) {
  if (!panel) return;
  if (!panel.classList.contains("open"))
    lastFocusedBeforePanel = document.activeElement;
  panel.classList.add("open");
  panel.setAttribute("aria-hidden", "false");
  const target = initialFocus(panel);
  if (target && typeof target.focus === "function") target.focus();
}

function closePanel(panel) {
  if (!panel) return;
  panel.classList.remove("open");
  panel.setAttribute("aria-hidden", "true");
  const previous = lastFocusedBeforePanel;
  lastFocusedBeforePanel = null;
  if (previous && typeof previous.focus === "function") previous.focus();
}

function panelIsOpen(panel) {
  return Boolean(panel && panel.classList.contains("open"));
}

/** The dialog that currently owns keyboard focus, if any. */
function activeModal() {
  for (const panel of [$("#settings-panel"), $("#credits-panel")])
    if (panelIsOpen(panel)) return panel;
  for (const layer of [$("#pause"), $("#mission-complete"), $("#death")])
    if (layer && !layer.classList.contains("hidden")) return layer;
  return null;
}

/** Reusable scratch objects for the per-frame update paths. */
const tmpVecA = new THREE.Vector3();
const tmpVecB = new THREE.Vector3();
const tmpVecC = new THREE.Vector3();
const tmpVecD = new THREE.Vector3();
const tmpVec2 = new THREE.Vector2();
const tmpBox = new THREE.Box3();
const fireRaycaster = new THREE.Raycaster();
let renderer;
try {
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
} catch (error) {
  const panel = document.createElement("section");
  panel.className = "renderer-failure";
  panel.innerHTML =
    "<b>GRAPHICS INITIALIZATION FAILED</b><p>This game needs WebGL 2. Try a current desktop browser and enable hardware acceleration in browser settings.</p><small>Close other GPU-heavy tabs, then reload NOVA-7.</small>";
  document.body.append(panel);
  throw error;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x101a22);
scene.fog = new THREE.FogExp2(0x101a22, 0.012);
const camera = new THREE.PerspectiveCamera(
  74,
  innerWidth / innerHeight,
  0.08,
  240,
);
camera.rotation.order = "YXZ";
camera.position.set(0, 1.7, 9);
camera.rotation.set(-0.035, 0, 0);
scene.add(camera);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(innerWidth, innerHeight),
  0.42,
  0.38,
  0.82,
);
composer.addPass(bloomPass);
let postFX = true;
const muzzleFlash = new THREE.PointLight(0x59e4ff, 0, 5, 2);
muzzleFlash.position.set(0.36, -0.19, -0.92);
camera.add(muzzleFlash);

const mats = {};
const mat = (name, color, roughness = 0.8, metalness = 0.05, extra = {}) =>
  (mats[name] = new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    ...extra,
  }));
mat("road", 0x202a30, 0.28, 0.35);
mat("concrete", 0x555c5e, 0.92);
mat("dark", 0x111a20, 0.55, 0.45);
mat("steel", 0x687a7e, 0.34, 0.72);
mat("glass", 0x16282e, 0.18, 0.7, {
  emissive: 0x10212a,
  emissiveIntensity: 0.5,
});
mat("blue", 0x33d9ff, 0.25, 0.25, {
  emissive: 0x16bce8,
  emissiveIntensity: 2.2,
});
mat("orange", 0xff7138, 0.35, 0.2, {
  emissive: 0xe74c22,
  emissiveIntensity: 1.6,
});
mat("yellow", 0xd7af5d, 0.65, 0.1);
mat("robot", 0x333e42, 0.42, 0.68);
mat("robotLight", 0xb5c4c4, 0.25, 0.75);
mat("red", 0xff343c, 0.25, 0.25, {
  emissive: 0xf31326,
  emissiveIntensity: 2.8,
});
mat("foliage", 0x34483e, 0.95);
mat("rain", 0x89c8e1, 0.15, 0.1, { transparent: true, opacity: 0.45 });
mat("puddle", 0x16252c, 0.12, 0.82, { transparent: true, opacity: 0.72 });
const boxGeo = new THREE.BoxGeometry(1, 1, 1),
  sphereGeo = new THREE.SphereGeometry(1, 12, 8),
  cylGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const addBox = (parent, material, x, y, z, sx, sy, sz, cast = true) => {
  const o = new THREE.Mesh(boxGeo, material);
  o.position.set(x, y, z);
  o.scale.set(sx, sy, sz);
  o.castShadow = cast;
  o.receiveShadow = true;
  parent.add(o);
  return o;
};
const addLight = (color, intensity, distance, x, y, z) => {
  const l = new THREE.PointLight(color, intensity, distance, 2);
  l.position.set(x, y, z);
  scene.add(l);
  return l;
};
function addWorldSign(text, x, y, z, accent = "#67d6e5") {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#08151b";
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(7, 7, 498, 114);
  ctx.fillStyle = accent;
  ctx.font = "600 29px monospace";
  ctx.textAlign = "center";
  ctx.fillText(text.toUpperCase(), 256, 76);
  ctx.fillStyle = "#91a9ac";
  ctx.font = "14px monospace";
  ctx.fillText("NOVA-7 // MUNICIPAL NETWORK", 256, 101);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.3, 0.83),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }),
  );
  mesh.position.set(x, y, z);
  scene.add(mesh);
  return mesh;
}
// Detailed first-person energy weapon silhouettes are attached to the camera, not UI sprites.
const weaponRigs = [];
function buildWeaponRig(kind) {
  const rig = new THREE.Group();
  camera.add(rig);
  rig.position.set(0.39, -0.34, -0.58);
  rig.rotation.set(-0.04, -0.04, 0);
  const accent = kind === 1 ? mats.orange : mats.blue;
  addBox(rig, mats.dark, 0, 0, 0, 0.17, 0.17, 0.62, false);
  addBox(rig, mats.robot, 0, 0.035, -0.05, 0.22, 0.22, 0.39, false);
  addBox(rig, mats.dark, 0, -0.15, 0.12, 0.18, 0.19, 0.25, false);
  addBox(rig, accent, 0, 0.075, -0.24, 0.12, 0.025, 0.17, false);
  const barrel = new THREE.Mesh(cylGeo, mats.steel);
  barrel.rotation.x = Math.PI / 2;
  barrel.scale.set(0.045, 0.28, 0.045);
  barrel.position.set(0, 0.01, -0.38);
  rig.add(barrel);
  const muzzle = new THREE.Mesh(cylGeo, accent);
  muzzle.rotation.x = Math.PI / 2;
  muzzle.scale.set(0.075, 0.075, 0.075);
  muzzle.position.set(0, 0.01, -0.52);
  rig.add(muzzle);
  for (const x of [-0.13, 0.13])
    addBox(rig, mats.robotLight, x, 0.09, -0.09, 0.035, 0.035, 0.34, false);
  addBox(rig, mats.dark, 0, 0.16, -0.08, 0.09, 0.11, 0.14, false);
  addBox(rig, accent, 0, 0.22, -0.08, 0.035, 0.02, 0.045, false);
  if (kind === 1) {
    for (let i = 0; i < 3; i++) {
      const coil = new THREE.Mesh(
        new THREE.TorusGeometry(0.09, 0.018, 6, 16),
        accent,
      );
      coil.rotation.x = Math.PI / 2;
      coil.position.set(0, 0.04, -0.19 - i * 0.1);
      rig.add(coil);
    }
    rig.scale.set(1.08, 1.08, 1.1);
  }
  if (kind === 2) {
    addBox(rig, mats.robot, 0, -0.03, -0.24, 0.3, 0.25, 0.18, false);
    addBox(rig, mats.orange, 0, 0.08, -0.3, 0.1, 0.025, 0.08, false);
    rig.scale.set(1.15, 1.15, 0.9);
  }
  rig.visible = false;
  weaponRigs.push(rig);
  return rig;
}
buildWeaponRig(0);
buildWeaponRig(1);
buildWeaponRig(2);

// A deliberately handcrafted, compact district assembled from reusable procedural architecture.
const hemiLight = new THREE.HemisphereLight(0x6c91aa, 0x101319, 1.25);
scene.add(hemiLight);
const moon = new THREE.DirectionalLight(0x9acbdf, 2.1);
moon.position.set(-16, 30, 12);
moon.castShadow = true;
moon.shadow.mapSize.set(1024, 1024);
moon.shadow.camera.left = -38;
moon.shadow.camera.right = 38;
moon.shadow.camera.top = 42;
moon.shadow.camera.bottom = -42;
moon.shadow.bias = -0.0005;
scene.add(moon);
addBox(scene, mats.road, 0, -0.18, -35, 42, 0.35, 150, false);
const windowSets = { glass: [], blue: [], orange: [] };
const visionBlockers = [];
const aiRaycaster = new THREE.Raycaster();
for (const side of [-1, 1]) {
  addBox(scene, mats.concrete, side * 5.9, 0.02, -34, 2, 0.2, 150, false);
  for (let i = 0; i < 15; i++) {
    const z = 15 - i * 9.4,
      x = side * (10.5 + Math.random() * 5),
      w = 7 + Math.random() * 5,
      d = 8 + Math.random() * 5,
      h = 12 + Math.random() * 35;
    const b = addBox(
      scene,
      i % 4 === 0 ? mats.dark : mats.concrete,
      x,
      h / 2 - 0.05,
      z,
      w,
      h,
      d,
    );
    b.rotation.y = (Math.random() - 0.5) * 0.08;
    visionBlockers.push(b);
    addBox(scene, mats.dark, x, h + 0.12, z, w + 0.25, 0.25, d + 0.25, false);
    // Lit and dark window bays make the towers read at a distance without a texture download.
    const rows = Math.min(12, Math.floor(h / 2.5));
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < Math.floor(d / 1.7); c++) {
        if (Math.random() > 0.67) continue;
        const wx = x - side * (w / 2 + 0.028),
          wy = 1.25 + r * 2.15,
          wz = z - d / 2 + 0.8 + c * 1.65;
        const tint =
          Math.random() > 0.92
            ? "orange"
            : Math.random() > 0.83
              ? "blue"
              : "glass";
        windowSets[tint].push([wx, wy, wz]);
      }
    // Broken silhouettes and facade ribs.
    for (let c = -1; c <= 1; c++)
      addBox(
        scene,
        mats.dark,
        x + c * w * 0.32,
        h * 0.52,
        z - d * 0.505,
        0.13,
        h * 0.94,
        0.18,
        false,
      );
    if (i % 3 === 1) {
      addBox(
        scene,
        i % 2 ? mats.blue : mats.orange,
        x + side * (w * 0.51),
        h * 0.32,
        z - d * 0.52,
        0.12,
        3.2,
        0.22,
        false,
      );
    }
  }
}
// Batched emissive facade windows keep a rich skyline inexpensive to draw.
for (const [tint, locations] of Object.entries(windowSets)) {
  if (!locations.length) continue;
  const material =
    tint === "orange" ? mats.orange : tint === "blue" ? mats.blue : mats.glass;
  const instances = new THREE.InstancedMesh(boxGeo, material, locations.length),
    dummy = new THREE.Object3D();
  for (let i = 0; i < locations.length; i++) {
    const [x, y, z] = locations[i];
    dummy.position.set(x, y, z);
    dummy.scale.set(0.035, 1.05, 0.72);
    dummy.updateMatrix();
    instances.setMatrixAt(i, dummy.matrix);
  }
  instances.castShadow = false;
  instances.receiveShadow = true;
  scene.add(instances);
}
// Road lines, puddle-like reflective plates, scattered debris, street furniture.
for (let z = 15; z > -115; z -= 8) {
  addBox(scene, mats.yellow, 0, -0.001, z, 0.09, 0.015, 3.4, false);
}
for (let i = 0; i < 27; i++) {
  const puddle = new THREE.Mesh(
    new THREE.CircleGeometry(0.55 + Math.random() * 1.25, 20),
    mats.puddle,
  );
  puddle.rotation.x = -Math.PI / 2;
  puddle.rotation.z = Math.random() * Math.PI;
  puddle.scale.y = 0.35 + Math.random() * 0.8;
  puddle.position.set(
    (Math.random() - 0.5) * 7,
    0.008,
    10 - Math.random() * 110,
  );
  scene.add(puddle);
}

for (let i = 0; i < 34; i++) {
  const side = Math.random() > 0.5 ? 1 : -1,
    x = side * (4.8 + Math.random() * 3.8),
    z = 12 - Math.random() * 115;
  const slab = addBox(
    scene,
    i % 3 === 0 ? mats.steel : mats.concrete,
    x,
    0.07,
    z,
    0.3 + Math.random() * 1.4,
    0.12,
    0.3 + Math.random() * 1.2,
  );
  slab.rotation.y = Math.random() * 2;
  if (i % 5 === 0) {
    const post = addBox(scene, mats.dark, x, 0.95, z, 0.13, 1.8, 0.13);
    post.rotation.z = 0.15;
  }
  if (i % 7 === 0) {
    // overgrown planter
    addBox(scene, mats.dark, x, 0.35, z, 1.7, 0.65, 0.9);
    for (let j = 0; j < 4; j++) {
      const leaf = new THREE.Mesh(sphereGeo, mats.foliage);
      leaf.position.set(
        x + (Math.random() - 0.5),
        0.8 + Math.random() * 0.4,
        z + (Math.random() - 0.5),
      );
      leaf.scale.set(0.22, 0.7, 0.22);
      scene.add(leaf);
    }
  }
}
// Abandoned vehicles with body shell, windscreen, lights and wheels.
const carColliders = [],
  coverNodes = [];
function makeCar(x, z, rot = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0.1, z);
  g.rotation.y = rot;
  scene.add(g);
  addBox(g, mats.dark, 0, 0.55, 0, 2.1, 0.75, 4.2);
  addBox(g, mats.steel, 0, 1.05, -0.2, 1.65, 0.68, 1.8);
  addBox(g, mats.glass, 0, 1.12, -0.24, 1.48, 0.45, 1.55, false);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const w = new THREE.Mesh(cylGeo, mats.dark);
      w.rotation.z = Math.PI / 2;
      w.scale.set(0.42, 0.22, 0.42);
      w.position.set(sx * 1.08, 0.32, sz * 1.25);
      g.add(w);
    }
  for (const sx of [-0.72, 0.72])
    addBox(g, mats.orange, sx, 0.52, 2.1, 0.32, 0.16, 0.08, false);
  carColliders.push({ x, z, r: 1.55 });
  coverNodes.push(new THREE.Vector3(x, 0, z));
  visionBlockers.push(g);
  return g;
}
makeCar(-2.7, -15, -0.15);
makeCar(2.6, -42, 0.32);
makeCar(-2.7, -75, 0.1);
const lootCaches = [];
function makeLoot(x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0.08, z);
  scene.add(g);
  addBox(g, mats.dark, 0, 0.35, 0, 0.72, 0.65, 0.55);
  addBox(g, mats.steel, 0, 0.69, 0, 0.76, 0.08, 0.58);
  addBox(g, mats.orange, 0, 0.42, 0.29, 0.22, 0.08, 0.025, false);
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 8, 6),
    mats.orange,
  );
  beacon.position.set(0, 0.83, 0);
  g.add(beacon);
  lootCaches.push({ group: g, beacon, x, z, claimed: false });
}
makeLoot(-1.9, -30);
makeLoot(2.1, -58);
makeLoot(-1.8, -91);
// Street lamps and hanging cables.
for (let z = 10; z > -100; z -= 18)
  for (const side of [-1, 1]) {
    const x = side * 5.15;
    addBox(scene, mats.dark, x, 3.1, z, 0.12, 6.2, 0.12);
    addBox(scene, mats.dark, x - side * 0.82, 6.1, z, 0.1, 0.1, 1.65);
    addBox(scene, mats.blue, x - side * 1.55, 6, z, 0.28, 0.12, 0.3, false);
    addLight(0x62cfff, 1.7, 11, x - side * 1.5, 5.8, z);
  }
// Distinct set dressing turns the route into a downtown approach, military perimeter, and buried blacksite.
addWorldSign("METRO // LINE 07", -4.25, 3.1, -28, "#62d5e5");
addWorldSign("CHECKPOINT 09 // SECURE ZONE", 0, 4.25, -38, "#f18a57");
for (const side of [-1, 1]) {
  const barrier = addBox(
    scene,
    mats.yellow,
    side * 3.45,
    0.55,
    -41,
    1.25,
    1.1,
    0.55,
  );
  visionBlockers.push(barrier);
  coverNodes.push(new THREE.Vector3(side * 3.45, 0, -41));
  carColliders.push({ x: side * 3.45, z: -41, r: 0.85 });
  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.4, 2.7, 8),
    mats.orange,
  );
  beacon.position.set(side * 3.45, 1.9, -41);
  scene.add(beacon);
  addLight(0xff6238, 2.5, 7, side * 3.45, 2.5, -41);
}
for (const side of [-1, 1]) {
  addBox(scene, mats.dark, side * 4.65, 2.1, -63, 0.55, 4.2, 1.1);
  addBox(scene, mats.steel, side * 4.65, 4.25, -63, 0.68, 0.22, 1.25);
}
addBox(scene, mats.dark, 0, 4.25, -63, 9.3, 0.42, 1.2);
addWorldSign(
  "BLACKSITE // AUTHORIZED PERSONNEL ONLY",
  0,
  3.15,
  -62.35,
  "#a4a9ff",
);
const blacksiteGate = new THREE.Group(),
  gateLeaves = [];
let gateProgress = 0;
scene.add(blacksiteGate);
for (const side of [-1, 1]) {
  addBox(blacksiteGate, mats.steel, side * 4.35, 2, -62, 0.34, 4.1, 0.62);
  const leaf = addBox(
    blacksiteGate,
    mats.dark,
    side * 1.08,
    1.85,
    -62,
    2.13,
    3.55,
    0.42,
  );
  gateLeaves.push(leaf);
  addBox(
    blacksiteGate,
    mats.blue,
    side * 1.08,
    1.85,
    -61.77,
    0.08,
    2.8,
    0.04,
    false,
  );
  addBox(
    blacksiteGate,
    mats.orange,
    side * 1.08,
    1.85,
    -62.23,
    0.08,
    2.8,
    0.04,
    false,
  );
}
addBox(blacksiteGate, mats.dark, 0, 3.85, -62, 8.7, 0.35, 0.72);
addLight(0x6e94ff, 2.7, 14, 0, 3.4, -61.5);
visionBlockers.push(blacksiteGate);
for (const side of [-1, 1]) {
  const stripe = addBox(
    scene,
    mats.orange,
    side * 4.24,
    0.12,
    -67,
    0.18,
    0.12,
    7,
    false,
  );
  stripe.material = mats.orange;
}
// Distant skyline silhouettes
for (let i = 0; i < 24; i++) {
  const x = (Math.random() - 0.5) * 110,
    z = -95 - Math.random() * 38,
    h = 25 + Math.random() * 40;
  addBox(
    scene,
    mats.dark,
    x,
    h / 2,
    z,
    5 + Math.random() * 10,
    h,
    5 + Math.random() * 10,
    false,
  );
}

// Chapter landmarks. Each chapter gets one set piece built at startup and
// toggled when the mission begins, so chapters read differently without
// rebuilding (and risking) the shared corridor geometry.
const landmarks = {};
function buildLandmarks() {
  // Down: a municipal relay mast ringed with signal hoops.
  const relay = new THREE.Group();
  relay.position.set(-4.95, 0, -27);
  addBox(relay, mats.dark, 0, 3.2, 0, 0.32, 6.4, 0.32);
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.15 - i * 0.24, 0.045, 8, 28),
      mats.blue,
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 3.34 + i * 1.12;
    relay.add(ring);
  }
  const dish = new THREE.Mesh(
    new THREE.SphereGeometry(0.92, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    mats.steel,
  );
  dish.rotation.x = Math.PI * 0.78;
  dish.position.set(0, 6.15, 0);
  relay.add(dish);
  addLight(0x62d5e5, 2.2, 10, -4.4, 5.4, -27);
  landmarks.relay = relay;

  // Checkpoint: stacked freight containers under a floodlight.
  const checkpoint = new THREE.Group();
  checkpoint.position.set(4.95, 0, -50);
  for (let i = 0; i < 3; i++)
    addBox(
      checkpoint,
      i === 1 ? mats.orange : mats.steel,
      (i % 2) * 0.55,
      0.85 + i * 1.72,
      0,
      3.4,
      1.6,
      5.2,
    );
  addBox(checkpoint, mats.dark, 0, 5.1, -1.6, 0.18, 1.4, 0.18);
  addBox(checkpoint, mats.orange, 0, 5.75, -1.6, 0.7, 0.22, 0.5, false);
  addLight(0xff9a6b, 2.6, 12, 4.2, 5.4, -50);
  landmarks.checkpoint = checkpoint;

  // Blacksite: a buried core housing with a vertical containment beam.
  const core = new THREE.Group();
  core.position.set(4.7, 0, -70);
  addBox(core, mats.dark, 0, 1.5, 0, 3.2, 3, 3.2);
  addBox(core, mats.steel, 0, 3.06, 0, 3.5, 0.18, 3.5);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 9, 8, 1, true),
    mats.blue,
  );
  beam.position.y = 7.6;
  core.add(beam);
  for (let i = 0; i < 4; i++) {
    const plate = addBox(
      core,
      mats.blue,
      Math.cos((i / 4) * Math.PI * 2) * 1.2,
      1.5,
      Math.sin((i / 4) * Math.PI * 2) * 1.2,
      0.5,
      2.2,
      0.08,
      false,
    );
    plate.rotation.y = (i / 4) * Math.PI * 2;
  }
  addLight(0x9aabff, 2.8, 14, 4, 6, -70);
  landmarks.core = core;

  for (const group of Object.values(landmarks)) {
    group.visible = false;
    scene.add(group);
  }
}
buildLandmarks();

// Rain streak field: animated local rain is cheap and remains visible at all presets.
const rainCount = 900,
  rainPositions = new Float32Array(rainCount * 3);
for (let i = 0; i < rainCount; i++) {
  rainPositions[i * 3] = (Math.random() - 0.5) * 42;
  rainPositions[i * 3 + 1] = Math.random() * 18;
  rainPositions[i * 3 + 2] = Math.random() * 90 - 48;
}
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPositions, 3));
const rain = new THREE.Points(
  rainGeo,
  new THREE.PointsMaterial({
    color: 0x8ab4c9,
    size: 0.045,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  }),
);
scene.add(rain);

const world = {
  active: false,
  mode: "campaign",
  mission: 0,
  stage: 0,
  player: {
    health: 100,
    armor: 60,
    stamina: 100,
    ammo: 24,
    reserve: 96,
    weapon: 0,
  },
  yaw: 0,
  pitch: 0,
  aim: false,
  crouch: false,
  move: new THREE.Vector3(),
  lastDamage: 0,
  score: 0,
  wave: 1,
  modeStart: 0,
  spawnTimer: 0,
  enemies: [],
  interactable: null,
  shots: [],
  lastSave: 0,
  jump: 0,
  jumpOffset: 0,
  jumpQueued: false,
  bob: 0,
  fireCooldown: 0,
  reloading: 0,
  firing: false,
  weaponKick: 0,
  viewKick: 0,
  decoyCooldown: 0,
  decoyTimer: 0,
  decoyPosition: new THREE.Vector3(),
  stepTimer: 0,
};
const decoyBeacon = new THREE.Group();
const decoyGlow = new THREE.Mesh(
  new THREE.SphereGeometry(0.2, 12, 8),
  mats.orange,
);
const decoyRing = new THREE.Mesh(
  new THREE.TorusGeometry(0.65, 0.035, 8, 24),
  mats.orange,
);
decoyRing.rotation.x = Math.PI / 2;
decoyBeacon.add(decoyGlow, decoyRing);
decoyBeacon.visible = false;
scene.add(decoyBeacon);
let objectiveMarker, audioCtx, masterGain, humOsc;
function createBeacon() {
  if (objectiveMarker) {
    scene.remove(objectiveMarker);
    objectiveMarker.traverse((o) => {
      if (
        o.geometry &&
        o.geometry !== boxGeo &&
        o.geometry !== sphereGeo &&
        o.geometry !== cylGeo
      )
        o.geometry.dispose();
      if (o.material && !Object.values(mats).includes(o.material))
        o.material.dispose();
    });
  }
  const g = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.1, 0.045, 8, 40),
    mats.blue,
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.12;
  g.add(ring);
  addBox(g, mats.dark, 0, 0.22, 0, 1.2, 0.42, 0.88, false);
  addBox(g, mats.steel, 0, 0.46, -0.02, 1.04, 0.1, 0.78, false);
  addBox(g, mats.dark, 0, 1.07, -0.28, 0.82, 1.08, 0.17, false);
  addBox(g, mats.blue, 0, 1.08, -0.185, 0.62, 0.72, 0.025, false);
  for (const x of [-0.36, 0.36])
    addBox(g, mats.orange, x, 0.72, 0.02, 0.055, 0.12, 0.04, false);
  const p = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.22, 2.1, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x48dfff,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  p.position.y = 1.55;
  g.add(p);
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), mats.blue);
  core.position.y = 2.55;
  g.add(core);
  g.position.set(...missionAt(world.mission).points[world.stage]);
  scene.add(g);
  objectiveMarker = g;
}
function makeEnemy(x, z, training = false, archetype = null) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  scene.add(g);
  const kind =
      Number.isInteger(archetype) && archetype >= 0 && archetype <= 2
        ? archetype
        : world.enemies.length % 3,
    legs = [];
  const torso = addBox(g, mats.robot, 0, 1.25, 0, 0.82, 1.05, 0.45);
  addBox(g, mats.robotLight, 0, 1.98, 0, 0.54, 0.55, 0.48);
  addBox(g, mats.dark, 0, 1.27, 0.24, 0.48, 0.52, 0.045, false);
  const eye = addBox(
    g,
    training ? mats.blue : mats.red,
    0,
    2,
    0.275,
    0.23,
    0.11,
    0.05,
    false,
  );
  for (const sx of [-1, 1]) {
    addBox(g, mats.robot, sx * 0.52, 1.25, 0, 0.2, 0.82, 0.22);
    const leg = addBox(g, mats.robot, sx * 0.27, 0.48, 0, 0.25, 0.95, 0.3);
    legs.push(leg);
  }
  const gun = addBox(
    g,
    mats.dark,
    0.55,
    1.1,
    -0.42,
    kind === 1 ? 0.19 : 0.16,
    0.18,
    kind === 1 ? 1.05 : 0.72,
  );
  addBox(
    g,
    kind === 1 ? mats.orange : mats.blue,
    0.55,
    1.1,
    -0.6,
    0.035,
    0.04,
    0.18,
    false,
  );
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.025, 6, 24),
    training ? mats.blue : mats.orange,
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 2.52;
  g.add(ring);
  let healthSprite = null,
    healthCtx = null,
    healthTexture = null;
  if (!training) {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 16;
    healthCtx = c.getContext("2d");
    healthCtx.fillStyle = "#071015";
    healthCtx.fillRect(0, 0, 128, 16);
    healthCtx.fillStyle = "#e85f4d";
    healthCtx.fillRect(2, 2, 124, 12);
    healthTexture = new THREE.CanvasTexture(c);
    healthTexture.colorSpace = THREE.SRGBColorSpace;
    healthSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: healthTexture,
        transparent: true,
        depthWrite: false,
      }),
    );
    healthSprite.scale.set(1.05, 0.13, 1);
    healthSprite.position.y = 2.72;
    g.add(healthSprite);
  }
  g.userData = {
    hp: training ? 1 : 100,
    maxHp: training ? 1 : 100,
    training,
    mode: "patrol",
    timer: Math.random() * 2,
    shot: 1 + Math.random() * 1.5,
    baseX: x,
    phase: Math.random() * 8,
    torso,
    gun,
    legs,
    ring,
    eye,
    kind,
    alerted: false,
    healthCtx,
    healthTexture,
    healthSprite,
  };
  world.enemies.push(g);
  return g;
}
function refreshEnemyBar(e) {
  const u = e.userData;
  if (!u.healthCtx) return;
  const c = u.healthCtx;
  c.clearRect(0, 0, 128, 16);
  c.fillStyle = "#071015";
  c.fillRect(0, 0, 128, 16);
  c.fillStyle = u.hp < 35 ? "#ff554b" : "#63d6dc";
  c.fillRect(2, 2, 124 * Math.max(0, u.hp / u.maxHp), 12);
  u.healthTexture.needsUpdate = true;
}
function removeEnemy(e) {
  scene.remove(e);
  e.userData.ring?.geometry.dispose();
  e.userData.healthTexture?.dispose();
  e.userData.healthSprite?.material.dispose();
}
function clearEnemies() {
  for (const e of world.enemies) removeEnemy(e);
  world.enemies = [];
}
function syncObjective() {
  const m = missionAt(world.mission);
  $("#area-name").textContent = m.area;
  $("#mission-label").textContent = m.name;
  $("#objective-text").textContent =
    m.objectives[world.stage] || "Mission complete";
  $("#objective-kicker").textContent =
    `PRIMARY OBJECTIVE // 0${world.stage + 1}`;
  // Route through the HUD cache so updateWaypoint's writes stay in sync.
  setHudText("#objective-distance", "SIGNAL ACQUIRED");
  createBeacon();
  if (world.mode === "campaign")
    announce(`Objective ${world.stage + 1}: ${m.objectives[world.stage]}`);
}
let bannerTimer;
function showMissionBanner(title, story, kicker = "NOVA-7 // FIELD BRIEF") {
  const el = $("#mission-banner");
  $("#banner-title").textContent = title;
  $("#banner-story").textContent = story;
  $("#banner-kicker").textContent = kicker;
  el.style.animation = "none";
  void el.offsetWidth;
  el.style.opacity = "1";
  el.style.animation = "briefIn .55s ease-out forwards";
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => {
    // The forwards-filled animation overrides inline styles, so it must be
    // removed before the inline opacity can hide the banner.
    el.style.animation = "none";
    el.style.opacity = "0";
  }, 5200);
}
// Last written waypoint styling, so unchanged frames skip style writes.
const waypointStyle = { left: "", top: "", rotation: "" };

function updateWaypoint() {
  const el = $("#waypoint"),
    prompt = $("#interact-prompt");
  if (!world.active) return;
  const cache = lootCaches
    .filter((c) => !c.claimed)
    .map((c) => ({
      cache: c,
      d: Math.hypot(camera.position.x - c.x, camera.position.z - c.z),
    }))
    .sort((a, b) => a.d - b.d)[0];
  const objectiveDistance = objectiveMarker
    ? camera.position.distanceTo(objectiveMarker.getWorldPosition(tmpVecC))
    : Infinity;
  if (cache && cache.d < 2.4) {
    setHudText(
      "#interact-prompt",
      `PRESS ${codeLabel(bindings.loot)} // FIELD CACHE`,
    );
    prompt.classList.remove("hidden");
  } else if (world.mode === "campaign" && objectiveDistance < 3.1) {
    setHudText(
      "#interact-prompt",
      `PRESS ${codeLabel(bindings.interact)} // ACCESS RELAY`,
    );
    prompt.classList.remove("hidden");
  } else prompt.classList.add("hidden");
  if (
    !objectiveMarker ||
    world.mode === "survival" ||
    world.mode === "training"
  ) {
    el.classList.add("hidden");
    return;
  }
  el.classList.remove("hidden");
  setHudText(
    "#waypoint-distance",
    objectiveDistance < 3.1
      ? `PRESS ${codeLabel(bindings.interact)}`
      : `${Math.round(objectiveDistance)} M`,
  );
  setHudText(
    "#objective-distance",
    objectiveDistance < 3.1
      ? `IN RANGE // PRESS ${codeLabel(bindings.interact)}`
      : `SIGNAL // ${Math.round(objectiveDistance)} M`,
  );
  const p = objectiveMarker.getWorldPosition(tmpVecA).project(camera),
    w = innerWidth,
    h = innerHeight;
  let nx = p.x,
    ny = -p.y;
  const behind = p.z > 1;
  if (behind) {
    nx = -nx;
    ny = -ny;
  }
  const px = (nx * 0.5 + 0.5) * w,
    py = (ny * 0.5 + 0.5) * h,
    inside = !behind && px > 55 && px < w - 55 && py > 55 && py < h - 55;
  // Only touch the style object when the rounded position actually moves.
  const left = `${Math.round(inside ? px : THREE.MathUtils.clamp(px, 42, w - 42))}px`;
  const top = `${Math.round(inside ? py : THREE.MathUtils.clamp(py, 60, h - 60))}px`;
  if (left !== waypointStyle.left) {
    waypointStyle.left = left;
    el.style.left = left;
  }
  if (top !== waypointStyle.top) {
    waypointStyle.top = top;
    el.style.top = top;
  }
  const arrow = $("#waypoint-arrow");
  setHudText("#waypoint-arrow", inside ? "⌖" : "▲");
  const rotation = inside
    ? ""
    : `rotate(${Math.atan2(px - w / 2, -(py - h / 2)).toFixed(3)}rad)`;
  if (rotation !== waypointStyle.rotation) {
    waypointStyle.rotation = rotation;
    arrow.style.transform = rotation;
  }
}
function populateEnemies(count = 4) {
  clearEnemies();
  // The chapter's archetype mix decides which sentinels spawn, so a
  // blacksite stage fields marksmen while downtown sends scouts.
  const archetypes = enemyArchetypes(districtAt(world.mission), count);
  for (let i = 0; i < count; i++) {
    const z = -18 - i * 7 - Math.random() * 5,
      x = (Math.random() > 0.5 ? 1 : -1) * (1.55 + Math.random() * 2.25);
    makeEnemy(x, z, world.mode === "training", archetypes[i]);
  }
}
function begin(mode = "campaign", mission = world.mission, resumeStage = 0) {
  world.mode = mode;
  world.mission = mission % MISSIONS.length;
  world.stage = resumeStage;
  $("#continue-campaign").innerHTML = "CONTINUE <b>↗</b>";
  world.gateOpen =
    mode !== "campaign" || world.mission !== 2 || world.stage >= 2;
  blacksiteGate.visible = mode === "campaign" && world.mission === 2;
  gateProgress = world.gateOpen ? 1 : 0;
  gateLeaves[0].position.x = -1.08 - gateProgress * 2.8;
  gateLeaves[1].position.x = 1.08 + gateProgress * 2.8;
  for (const c of lootCaches) {
    c.claimed = false;
    c.group.visible = true;
  }
  const moods = [
    { sky: 0x101a22, fog: 0x101a22, density: 0.012, light: 0x9acbdf },
    { sky: 0x1b1719, fog: 0x21191a, density: 0.014, light: 0xffbd91 },
    { sky: 0x10131e, fog: 0x111321, density: 0.017, light: 0x9aabff },
  ];
  const mood = moods[world.mission];
  scene.background.setHex(mood.sky);
  scene.fog.color.setHex(mood.fog);
  scene.fog.density = mood.density;
  moon.color.setHex(mood.light);
  hemiLight.color.setHex(mood.light);

  // Chapter identity: landmark set piece, weather density and accent.
  const district = districtAt(world.mission);
  for (const [key, group] of Object.entries(landmarks))
    group.visible = mode === "campaign" && key === district.landmark;
  rain.material.opacity = rainIntensity(district);
  rain.material.size = district.rainSize;
  applyQuality();
  world.active = true;
  world.player = {
    health: 100,
    armor: 60,
    stamina: 100,
    ammo: 24,
    reserve: 96,
    weapon: 0,
    lastDamage: performance.now(),
  };
  world.score = 0;
  world.wave = 1;
  world.modeStart = performance.now();
  world.spawnTimer = 0;
  world.yaw = 0;
  world.pitch = 0;
  world.move.set(0, 0, 0);
  world.jump = 0;
  world.jumpOffset = 0;
  world.jumpQueued = false;
  world.fireCooldown = 0;
  world.reloading = 0;
  world.firing = false;
  world.aim = false;
  world.weaponKick = 0;
  world.viewKick = 0;
  world.decoyCooldown = 0;
  world.decoyTimer = 0;
  world.stepTimer = 0;
  decoyBeacon.visible = false;
  for (const s of world.shots) scene.remove(s);
  world.shots = [];
  camera.position.set(0, 1.7, 8);
  camera.rotation.set(0, 0, 0);
  $("#menu").classList.add("hidden");
  $("#hud").classList.remove("hidden");
  // Move focus off the menu button that was just hidden, so subsequent
  // key presses go to the game rather than to a stale control.
  if (document.activeElement && document.activeElement.blur)
    document.activeElement.blur();
  $("#pause").classList.add("hidden");
  $("#death").classList.add("hidden");
  $("#mission-complete").classList.add("hidden");
  syncObjective();
  populateEnemies(mode === "training" ? 3 : 4);
  $("#training-card").classList.toggle("hidden", mode !== "training");
  if (mode === "survival") {
    $("#objective-text").textContent = "Survive the incoming hostiles";
    $("#objective-kicker").textContent = "SURVIVAL // WAVE 01";
    showMissionBanner(
      "SURVIVAL PROTOCOL",
      "Hold the street. Hostiles are inbound.",
      "SIMULATION // NO EXTRACTION",
    );
  } else if (mode === "training") {
    $("#objective-text").textContent =
      "Practice movement and neutralize the training targets";
    showMissionBanner(
      "FIELD TRAINING",
      "Basic movement and target drills // Non-lethal simulation.",
      "SIMULATION // SAFE MODE",
    );
    toast(
      "TRAINING SIMULATION // Targets are non-lethal. Move, aim, and fire.",
    );
  } else
    showMissionBanner(
      missionAt(world.mission).name,
      missionAt(world.mission).story,
    );
  updateHUD();
  startAudio();
  lockPointer();
  syncTouchLayer();
  announce(
    mode === "campaign"
      ? `${district.label}. ${missionAt(world.mission).objectives[world.stage] ?? ""}`
      : `${mode === "training" ? "Training simulation" : "Survival protocol"} started.`,
  );
  if (mode === "campaign") saveGame();
}
function stopGame() {
  world.active = false;
  world.firing = false;
  world.aim = false;
  touch.move.x = 0;
  touch.move.y = 0;
  touch.look.x = 0;
  touch.look.y = 0;
  syncTouchLayer();
  weaponRigs.forEach((r) => (r.visible = false));
  $("#training-card").classList.add("hidden");
  document.exitPointerLock?.();
  $("#hud").classList.add("hidden");
  $("#menu").classList.remove("hidden");
  $("#pause").classList.add("hidden");
  $("#mission-complete").classList.add("hidden");
  $("#death").classList.add("hidden");
  refreshMenuProgress();
  announce("Returned to the main menu.");
}
function pauseGame() {
  if (
    !world.active ||
    !$("#mission-complete").classList.contains("hidden") ||
    !$("#death").classList.contains("hidden")
  )
    return;
  world.firing = false;
  world.aim = false;
  $("#pause").classList.remove("hidden");
  document.exitPointerLock?.();
}
function resume() {
  // Only resume from the pause screen; Escape on the death or
  // mission-complete screens must not re-lock the pointer.
  if (currentGameState() !== GAME_STATES.PAUSED) return;
  $("#pause").classList.add("hidden");
  lockPointer();
}
/** Single source of truth for the current game state, derived from the
 *  overlay screens that drive the UI. */
function currentGameState() {
  return deriveGameState({
    active: world.active,
    paused: !$("#pause").classList.contains("hidden"),
    dead: !$("#death").classList.contains("hidden"),
    complete: !$("#mission-complete").classList.contains("hidden"),
  });
}
const defaultBindings = {
  forward: "KeyW",
  backward: "KeyS",
  left: "KeyA",
  right: "KeyD",
  jump: "Space",
  sprint: "ShiftLeft",
  crouch: "ControlLeft",
  interact: "KeyE",
  reload: "KeyR",
  loot: "KeyF",
  decoy: "KeyG",
};
let bindings = { ...defaultBindings },
  bindingCapture = null;
const keys = {};
const isDown = (action) => Boolean(keys[bindings[action]]);
const codeLabel = (code) =>
  ({
    Space: "SPACE",
    ShiftLeft: "SHIFT",
    ShiftRight: "R SHIFT",
    ControlLeft: "CTRL",
    ControlRight: "R CTRL",
    ArrowUp: "↑",
    ArrowDown: "↓",
    ArrowLeft: "←",
    ArrowRight: "→",
  })[code] || code.replace(/^(Key|Digit)/, "");
function refreshBindings() {
  document.querySelectorAll("[data-bind]").forEach((b) => {
    b.querySelector("kbd").textContent = codeLabel(bindings[b.dataset.bind]);
    b.classList.remove("waiting");
  });
  $("#move-hint").textContent = [
    bindings.forward,
    bindings.left,
    bindings.backward,
    bindings.right,
  ]
    .map(codeLabel)
    .join(" ");
  $("#sprint-hint").textContent = codeLabel(bindings.sprint);
  $("#jump-hint").textContent = codeLabel(bindings.jump);
  $("#crouch-hint").textContent = codeLabel(bindings.crouch);
  $("#reload-hint").textContent = codeLabel(bindings.reload);
  $("#interact-hint").textContent = codeLabel(bindings.interact);
  $("#loot-hint").textContent = codeLabel(bindings.loot);
  $("#decoy-hint").textContent = codeLabel(bindings.decoy);
  $("#training-controls").textContent =
    `${codeLabel(bindings.forward)} MOVE · ${codeLabel(bindings.sprint)} SPRINT · ${codeLabel(bindings.loot)} COLLECT · 1–3 SELECT WEAPON`;
}
document.querySelectorAll("[data-bind]").forEach((b) =>
  b.addEventListener("click", () => {
    bindingCapture = b.dataset.bind;
    b.classList.add("waiting");
    b.querySelector("kbd").textContent = "PRESS KEY";
  }),
);
$("#reset-bindings").addEventListener("click", () => {
  bindings = { ...defaultBindings };
  bindingCapture = null;
  refreshBindings();
  persistSettings();
});
window.addEventListener("keydown", (e) => {
  if (bindingCapture) {
    const action = bindingCapture;
    bindingCapture = null;
    if (e.code === "Escape") {
      toast("REMAP CANCELLED");
      refreshBindings();
      return;
    }
    if (
      e.code === "Enter" ||
      e.code === "Tab" ||
      e.code === "MetaLeft" ||
      e.code === "MetaRight"
    ) {
      toast("THAT KEY IS RESERVED");
      refreshBindings();
      return;
    }
    if (
      Object.entries(bindings).some(
        ([name, code]) => name !== action && code === e.code,
      )
    ) {
      toast("KEY ALREADY ASSIGNED");
      refreshBindings();
      return;
    }
    bindings[action] = e.code;
    refreshBindings();
    persistSettings();
    e.preventDefault();
    e.stopImmediatePropagation();
    return;
  }
  // Keep Tab inside the open dialog so focus cannot wander behind it.
  if (e.code === "Tab") {
    const modal = activeModal();
    if (modal) {
      const list = focusableWithin(modal);
      if (list.length) {
        const current = list.indexOf(document.activeElement);
        const next = list[nextFocusIndex(current, list.length, e.shiftKey)];
        e.preventDefault();
        next?.focus?.();
        return;
      }
    }
  }
  // A focused slider, select or button must handle its own keys: arrow
  // keys adjust a range input, Space activates a button. Hijacking them
  // here made the settings screen unusable from the keyboard.
  const onControl = isFormControl(e.target);
  keys[e.code] = true;
  if (e.code === bindings.jump && !e.repeat) world.jumpQueued = true;
  if (
    !onControl &&
    (Object.values(bindings).includes(e.code) ||
      ["ArrowUp", "ArrowDown"].includes(e.code))
  )
    e.preventDefault();
  if (e.code === "Escape") {
    if (panelIsOpen($("#settings-panel"))) {
      closePanel($("#settings-panel"));
      bindingCapture = null;
      refreshBindings();
      return;
    }
    if (panelIsOpen($("#credits-panel"))) {
      closePanel($("#credits-panel"));
      return;
    }
    if (world.active) {
      if ($("#pause").classList.contains("hidden")) pauseGame();
      else resume();
    }
  }
  const state = currentGameState();
  const panelsOpen =
    panelIsOpen($("#settings-panel")) || panelIsOpen($("#credits-panel"));
  if (
    e.code === "Enter" &&
    state === GAME_STATES.MENU &&
    !panelsOpen &&
    !onControl
  )
    begin("campaign");
  // Gameplay actions only fire while actively playing — never behind the
  // pause, death, or mission-complete overlays, and never while a dialog
  // control has focus.
  if (state === GAME_STATES.PLAYING && !onControl) {
    if (e.code === bindings.reload) reload();
    if (e.code === bindings.interact) interact();
    if (e.code === bindings.decoy) decoy();
    if (e.code === bindings.loot) collectLoot();
    if (e.code === "Digit1") selectWeapon(0);
    if (e.code === "Digit2") selectWeapon(1);
    if (e.code === "Digit3") selectWeapon(2);
  }
});
window.addEventListener("keyup", (e) => (keys[e.code] = false));
canvas.addEventListener("mousedown", (e) => {
  if (!world.active || touchMode) return;
  if (document.pointerLockElement !== canvas) {
    lockPointer();
    return;
  }
  if (e.button === 0) {
    world.firing = true;
    fire();
  }
  if (e.button === 2) world.aim = true;
});
window.addEventListener("mouseup", (e) => {
  if (e.button === 0) world.firing = false;
  if (e.button === 2) world.aim = false;
});
window.addEventListener("blur", () => {
  world.firing = false;
  world.aim = false;
  for (const k in keys) keys[k] = false;
});
window.addEventListener("contextmenu", (e) => e.preventDefault());
document.addEventListener("pointerlockchange", () => {
  if (
    world.active &&
    !document.pointerLockElement &&
    isPlaying(currentGameState())
  ) {
    world.firing = false;
    pauseGame();
  }
});
document.addEventListener("mousemove", (e) => {
  if (!world.active || document.pointerLockElement !== canvas) return;
  const sens = Number($("#sensitivity").value) * 0.0017;
  world.yaw -= e.movementX * sens;
  world.pitch -= e.movementY * sens;
  world.pitch = THREE.MathUtils.clamp(world.pitch, -1.35, 1.35);
});
// updateHUD runs every frame; cache the last written values so unchanged
// fields do not touch the DOM.
const hudCache = new Map();
function setHudText(selector, value) {
  if (hudCache.get(selector) === value) return;
  hudCache.set(selector, value);
  $(selector).textContent = value;
}
function setHudWidth(selector, value) {
  if (hudCache.get(selector) === value) return;
  hudCache.set(selector, value);
  $(selector).style.width = value;
}
function setHudHtml(selector, value) {
  if (hudCache.get(selector) === value) return;
  hudCache.set(selector, value);
  $(selector).innerHTML = value;
}
function updateHUD() {
  const p = world.player;
  setHudText("#health-number", Math.ceil(p.health));
  setHudText("#armor-number", Math.ceil(p.armor));
  setHudWidth("#health-bar", `${p.health}%`);
  setHudWidth("#armor-bar", `${(p.armor / 60) * 100}%`);
  setHudText("#stamina-number", Math.ceil(p.stamina));
  setHudWidth("#stamina-bar", `${p.stamina}%`);
  setHudText(
    "#equipment-status",
    world.decoyCooldown > 0 ? `${Math.ceil(world.decoyCooldown)}S` : "READY",
  );
  setHudText("#ammo", String(p.ammo).padStart(2, "0"));
  setHudText("#reserve", String(p.reserve).padStart(3, "0"));
  setHudText("#ammo-state", world.reloading > 0 ? "RECHARGING..." : "CHARGE");
  setHudText(
    "#heading",
    String(
      Math.round((THREE.MathUtils.radToDeg(world.yaw) + 360) % 360),
    ).padStart(3, "0") + "°",
  );
  const stats = $("#mode-stats");
  stats.classList.toggle("hidden", world.mode === "campaign");
  if (world.mode !== "campaign") {
    setHudText(
      "#mode-label",
      world.mode === "survival"
        ? `SURVIVAL // WAVE ${String(world.wave).padStart(2, "0")}`
        : "TRAINING // TARGET DRILL",
    );
    setHudText("#mode-score", String(world.score).padStart(6, "0"));
    const elapsed = Math.floor((performance.now() - world.modeStart) / 1000);
    setHudText(
      "#mode-time",
      `${String(Math.floor(elapsed / 60)).padStart(2, "0")}:${String(elapsed % 60).padStart(2, "0")}`,
    );
  }
  const weapon = weaponAt(p.weapon);
  setHudText("#weapon-type", weapon.type);
  setHudHtml("#weapon-name", `${weapon.name} <span>${weapon.subtitle}</span>`);
  weaponRigs.forEach((r, i) => (r.visible = world.active && i === p.weapon));
}
function selectWeapon(i) {
  if (!world.player) return;
  world.player.weapon = i;
  updateHUD();
  toast(weaponAt(i).selectLabel);
}
let toastTimer;
function toast(text) {
  const el = $("#toast");
  el.textContent = text;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2500);
}
let noiseBuffer = null;
function ensureAudio() {
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = Number($("#volume").value);
      masterGain.connect(audioCtx.destination);
      noiseBuffer = audioCtx.createBuffer(
        1,
        audioCtx.sampleRate * 2,
        audioCtx.sampleRate,
      );
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++)
        data[i] = (Math.random() * 2 - 1) * 0.35;
      const noise = audioCtx.createBufferSource();
      noise.buffer = noiseBuffer;
      noise.loop = true;
      const filter = audioCtx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 510;
      const wind = audioCtx.createGain();
      wind.gain.value = 0.08;
      noise.connect(filter);
      filter.connect(wind);
      wind.connect(masterGain);
      noise.start();
      humOsc = audioCtx.createOscillator();
      const humGain = audioCtx.createGain();
      humOsc.type = "sine";
      humOsc.frequency.value = 47;
      humGain.gain.value = 0.012;
      humOsc.connect(humGain);
      humGain.connect(masterGain);
      humOsc.start();
    }
    if (audioCtx.state === "suspended") audioCtx.resume();
  } catch {}
}
function startAudio() {
  ensureAudio();
}
function sound(type = "shot") {
  ensureAudio();
  if (!audioCtx) return;
  try {
    const now = audioCtx.currentTime,
      o = audioCtx.createOscillator(),
      g = audioCtx.createGain();
    o.connect(g);
    g.connect(masterGain);
    if (type === "shot") {
      const freq = weaponAt(world.player.weapon).soundFreq;
      o.type = world.player.weapon === 2 ? "triangle" : "sawtooth";
      o.frequency.setValueAtTime(freq, now);
      o.frequency.exponentialRampToValueAtTime(freq * 0.28, now + 0.18);
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      o.start();
      o.stop(now + 0.23);
      if (noiseBuffer) {
        const n = audioCtx.createBufferSource(),
          ng = audioCtx.createGain();
        n.buffer = noiseBuffer;
        ng.gain.setValueAtTime(0.07, now);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
        n.connect(ng);
        ng.connect(masterGain);
        n.start(now);
        n.stop(now + 0.06);
      }
    } else if (type === "hit") {
      o.type = "triangle";
      o.frequency.setValueAtTime(840, now);
      o.frequency.exponentialRampToValueAtTime(180, now + 0.1);
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      o.start();
      o.stop(now + 0.14);
    } else if (type === "step") {
      o.type = "triangle";
      o.frequency.setValueAtTime(world.crouch ? 72 : 110, now);
      o.frequency.exponentialRampToValueAtTime(48, now + 0.09);
      g.gain.setValueAtTime(world.crouch ? 0.022 : 0.04, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      o.start();
      o.stop(now + 0.12);
    } else if (type === "alert") {
      o.type = "sine";
      o.frequency.setValueAtTime(640, now);
      o.frequency.exponentialRampToValueAtTime(360, now + 0.28);
      g.gain.setValueAtTime(0.045, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      o.start();
      o.stop(now + 0.31);
    } else if (type === "enemy") {
      o.type = "square";
      o.frequency.setValueAtTime(130, now);
      o.frequency.exponentialRampToValueAtTime(75, now + 0.12);
      g.gain.setValueAtTime(0.03, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      o.start();
      o.stop(now + 0.16);
    } else {
      o.type = "sine";
      o.frequency.setValueAtTime(440, now);
      o.frequency.exponentialRampToValueAtTime(780, now + 0.12);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      o.start();
      o.stop(now + 0.27);
    }
  } catch {}
}
const qualityRatios = {
  LOW: 1,
  MEDIUM: 1.2,
  HIGH: 1.5,
  ULTRA: 1.8,
  CINEMATIC: 2,
};
function applyQuality(q = $("#quality").value) {
  const ratio = Math.min(devicePixelRatio, qualityRatios[q] || 1.5),
    shadowSizes = {
      LOW: 512,
      MEDIUM: 768,
      HIGH: 1024,
      ULTRA: 1536,
      CINEMATIC: 2048,
    };
  renderer.setPixelRatio(ratio);
  renderer.setSize(innerWidth, innerHeight);
  composer.setPixelRatio(ratio);
  composer.setSize(innerWidth, innerHeight);
  const shadowsEnabled = q !== "LOW";
  if (renderer.shadowMap.enabled !== shadowsEnabled) {
    renderer.shadowMap.enabled = shadowsEnabled;
    // Toggling shadow maps at runtime requires materials to recompile.
    scene.traverse((o) => {
      if (o.material) {
        for (const m of Array.isArray(o.material) ? o.material : [o.material])
          m.needsUpdate = true;
      }
    });
  }
  renderer.shadowMap.type =
    q === "CINEMATIC" ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  moon.shadow.mapSize.set(shadowSizes[q], shadowSizes[q]);
  if (moon.shadow.map) {
    moon.shadow.map.dispose();
    moon.shadow.map = null;
  }
  postFX = !["LOW", "MEDIUM"].includes(q);
  bloomPass.strength = q === "CINEMATIC" ? 0.62 : q === "ULTRA" ? 0.48 : 0.32;
  bloomPass.threshold = q === "CINEMATIC" ? 0.72 : 0.84;
  bloomPass.radius = q === "CINEMATIC" ? 0.55 : 0.32;
  renderer.toneMappingExposure =
    q === "LOW" ? 0.98 : q === "CINEMATIC" ? 1.22 : 1.12;
  rain.material.opacity = q === "LOW" ? 0.25 : q === "MEDIUM" ? 0.38 : 0.55;
  scene.fog.density =
    (world?.mode === "campaign"
      ? [0.012, 0.014, 0.017][world.mission] || 0.012
      : 0.012) *
    (q === "LOW" ? 0.75 : q === "MEDIUM" ? 0.9 : q === "CINEMATIC" ? 1.15 : 1);
}
function persistSettings() {
  const data = {
    sensitivity: Number($("#sensitivity").value),
    volume: Number($("#volume").value),
    quality: $("#quality").value,
    difficulty: $("#difficulty").value,
    reduceMotion: $("#reduce-motion").checked,
    fullscreen: $("#fullscreen-toggle").checked,
    bindings: { ...bindings },
  };
  saveSettingsData(storage, data);
}
function loadSettings() {
  const stored = loadSettingsData(storage);
  const settings = normalizeSettings(stored, defaultBindings);
  // First run: honour the operating system's motion preference instead of
  // defaulting to full bob/sprint FOV motion.
  if (!stored) {
    try {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches)
        settings.reduceMotion = true;
    } catch {
      // A browser without matchMedia keeps the default.
    }
  }
  $("#sensitivity").value = settings.sensitivity;
  $("#volume").value = settings.volume;
  $("#quality").value = settings.quality;
  $("#difficulty").value = settings.difficulty;
  bindings = settings.bindings;
  $("#reduce-motion").checked = settings.reduceMotion;
  // Reflect the saved fullscreen intent; the browser only allows entering
  // fullscreen from a user gesture, so it is not re-entered automatically.
  $("#fullscreen-toggle").checked = settings.fullscreen;
  $("#sensitivity").nextElementSibling.value = Number(
    $("#sensitivity").value,
  ).toFixed(1);
  $("#volume").nextElementSibling.value =
    Math.round(Number($("#volume").value) * 100) + "%";
  document.documentElement.classList.toggle(
    "reduce-motion",
    $("#reduce-motion").checked,
  );
  refreshBindings();
  applyQuality();
}
$("#volume").addEventListener("input", (e) => {
  if (masterGain)
    masterGain.gain.setTargetAtTime(
      Number(e.target.value),
      audioCtx.currentTime,
      0.04,
    );
  e.target.nextElementSibling.value = Math.round(e.target.value * 100) + "%";
  persistSettings();
});
$("#sensitivity").addEventListener("input", (e) => {
  e.target.nextElementSibling.value = Number(e.target.value).toFixed(1);
  persistSettings();
});
$("#quality").addEventListener("change", () => {
  applyQuality();
  persistSettings();
});
$("#difficulty").addEventListener("change", persistSettings);
$("#reduce-motion").addEventListener("change", (e) => {
  document.documentElement.classList.toggle("reduce-motion", e.target.checked);
  persistSettings();
});
$("#fullscreen-toggle").addEventListener("change", (e) => {
  try {
    if (e.target.checked) {
      const result = document.documentElement.requestFullscreen?.();
      if (result && typeof result.catch === "function") result.catch(() => {});
    } else if (document.fullscreenElement) document.exitFullscreen?.();
  } catch {}
  persistSettings();
});
document.addEventListener("fullscreenchange", () => {
  $("#fullscreen-toggle").checked = !!document.fullscreenElement;
});

/**
 * Show the saved chapter on the menu so a returning player can tell at a
 * glance that progress exists (previously the save was invisible until
 * they pressed BEGIN CAMPAIGN).
 */
function refreshMenuProgress() {
  const el = $("#menu-progress");
  if (!el) return;
  const checkpoint = loadCheckpointData(storage);
  const hasProgress = checkpoint.mission > 0 || checkpoint.stage > 0;
  el.textContent = hasProgress
    ? `BUILD 1.2.0 // CHAPTER ${String(checkpoint.mission + 1).padStart(2, "0")} · STAGE ${checkpoint.stage + 1}`
    : "BUILD 1.2.0 // NO SAVE DATA";
}

loadSettings();
refreshMenuProgress();
function fire() {
  const p = world.player,
    weapon = weaponAt(p.weapon);
  if (!world.active || world.reloading > 0 || world.fireCooldown > 0) return;
  if (p.ammo < weapon.cost) {
    toast(`ENERGY CELL EMPTY // PRESS ${codeLabel(bindings.reload)}`);
    world.firing = false;
    return;
  }
  p.ammo -= weapon.cost;
  world.fireCooldown = weapon.cooldown;
  const motionScale = $("#reduce-motion").checked ? 0.35 : 1;
  world.weaponKick = Math.min(0.15, world.weaponKick + 0.075 * motionScale);
  world.viewKick = Math.min(0.09, world.viewKick + weapon.kick * motionScale);
  muzzleFlash.intensity = weapon.muzzleIntensity;
  updateHUD();
  sound("shot");
  fireRaycaster.setFromCamera(tmpVec2.set(0, 0), camera);
  const blockers = visionBlockers.filter(
      (o) =>
        o !== blacksiteGate || (blacksiteGate.visible && gateProgress < 0.94),
    ),
    obstruction =
      fireRaycaster.intersectObjects(blockers, true)[0]?.distance ?? Infinity;
  let hitEnemy = null,
    dist = obstruction;
  for (const e of world.enemies) {
    if (e.userData.hp <= 0) continue;
    tmpBox.setFromObject(e);
    const h = fireRaycaster.ray.intersectBox(tmpBox, tmpVecA);
    if (h) {
      const d = h.distanceTo(camera.position);
      if (d < dist) {
        dist = d;
        hitEnemy = e;
      }
    }
  }
  if (hitEnemy && dist < 48) {
    hitEnemy.userData.hp -= weapon.damage;
    refreshEnemyBar(hitEnemy);
    if (hitEnemy.userData.hp < 35 && !hitEnemy.userData.training) {
      const cover = coverNodes
          .slice()
          .sort(
            (a, b) =>
              hitEnemy.position.distanceTo(a) - hitEnemy.position.distanceTo(b),
          )[0],
        away = cover
          ? cover.clone().sub(camera.position).setY(0).normalize()
          : tmpVecB.set(
              hitEnemy.position.x >= camera.position.x ? 1 : -1,
              0,
              0,
            );
      hitEnemy.userData.mode = "retreat";
      hitEnemy.userData.retreatPoint = cover
        ? cover.clone().addScaledVector(away, 1.7)
        : new THREE.Vector3(
            THREE.MathUtils.clamp(hitEnemy.position.x + away.x * 2, -3.8, 3.8),
            0,
            hitEnemy.position.z + 2,
          );
      hitEnemy.userData.retreatPoint.x = THREE.MathUtils.clamp(
        hitEnemy.userData.retreatPoint.x,
        -3.8,
        3.8,
      );
      hitEnemy.userData.timer = 3;
    }
    sound("hit");
    $("#hud").classList.add("hit");
    setTimeout(() => $("#hud").classList.remove("hit"), 120);
    if (hitEnemy.userData.hp <= 0) {
      removeEnemy(hitEnemy);
      world.enemies = world.enemies.filter((e) => e !== hitEnemy);
      world.score += 100;
      toast(
        world.mode === "training"
          ? "TARGET CONFIRMED // +100"
          : "SENTINEL DISABLED // +100",
      );
      if (
        world.mode === "campaign" &&
        world.stage === 1 &&
        world.enemies.length === 0
      )
        setTimeout(() => {
          // Do not advance the stage under the death screen.
          if (
            world.active &&
            world.mode === "campaign" &&
            world.stage === 1 &&
            $("#death").classList.contains("hidden")
          )
            advanceStage();
        }, 500);
      if (world.mode === "survival" && world.enemies.length === 0)
        world.spawnTimer = 0;
      if (world.mode === "training" && world.enemies.length === 0)
        setTimeout(() => {
          if (
            world.active &&
            world.mode === "training" &&
            world.enemies.length === 0
          ) {
            populateEnemies(3);
            toast("NEXT DRILL // THREE TARGETS");
          }
        }, 1100);
    }
  }
  const dir = camera.getWorldDirection(tmpVecC);
  const bolt = new THREE.Mesh(sphereGeo, mats.blue);
  bolt.scale.setScalar(0.045);
  bolt.position.copy(camera.position).addScaledVector(dir, 0.7);
  bolt.userData = { vel: dir.clone().multiplyScalar(55), life: 0.34 };
  scene.add(bolt);
  world.shots.push(bolt);
}
function reload() {
  if (
    world.reloading > 0 ||
    world.player.ammo >= MAGAZINE_SIZE ||
    world.player.reserve <= 0
  )
    return;
  world.firing = false;
  world.reloading = 1.15;
  toast("ENERGY CELL RECHARGING");
  sound("ui");
  updateHUD();
}
function finishReload() {
  const p = world.player,
    n = Math.min(MAGAZINE_SIZE - p.ammo, p.reserve);
  p.ammo += n;
  p.reserve -= n;
  world.reloading = 0;
  updateHUD();
  sound("ui");
  toast("CELL RESEATED // READY");
}
function interact() {
  if (world.mode !== "campaign") {
    toast("NO INTERACTIVE OBJECTIVE IN THIS SIMULATION");
    return;
  }
  if (!objectiveMarker) return;
  const p = objectiveMarker.position,
    d = Math.hypot(camera.position.x - p.x, camera.position.z - p.z);
  if (isInRange(d, 3.1)) {
    sound("ui");
    if (world.stage === 1 && world.enemies.length) {
      toast("HOSTILES ACTIVE // CLEAR THE AREA");
      return;
    }
    advanceStage();
  } else toast(`RELAY ${Math.max(0, Math.round(d - 2))}M // MOVE CLOSER`);
}
function collectLoot() {
  // Pick the nearest unclaimed cache in range.
  let cache = null,
    cacheDistance = Infinity;
  for (const c of lootCaches) {
    if (c.claimed) continue;
    const d = Math.hypot(camera.position.x - c.x, camera.position.z - c.z);
    if (d < 2.2 && d < cacheDistance) {
      cache = c;
      cacheDistance = d;
    }
  }
  if (!cache) {
    toast("NO SUPPLY CACHE IN RANGE");
    return;
  }
  cache.claimed = true;
  cache.group.visible = false;
  world.player.reserve = Math.min(MAX_RESERVE, world.player.reserve + 24);
  world.player.armor = Math.min(60, world.player.armor + 20);
  world.player.health = Math.min(100, world.player.health + 12);
  updateHUD();
  sound("ui");
  toast("FIELD CACHE SECURED // +24 CHARGE · ARMOR RESTORED");
}
function advanceStage() {
  world.stage++;
  if (world.mode === "campaign" && world.mission === 2 && world.stage >= 2) {
    world.gateOpen = true;
    sound("ui");
    toast("BLACKSITE ACCESS GRANTED // BLAST DOOR OPEN");
  }
  if (world.stage >= 3) {
    $("#continue-campaign").innerHTML =
      world.mission >= 2 ? "RETURN TO MENU" : "CONTINUE <b>↗</b>";
    $("#mission-summary").textContent =
      `${world.score} SIGNAL POINTS // OPERATOR EXFILTRATED`;
    $("#mission-complete").classList.remove("hidden");
    document.exitPointerLock?.();
    announce(
      world.mission >= 2
        ? "Campaign complete. Mission accomplished."
        : `Mission accomplished: ${missionAt(world.mission).name}.`,
    );
    saveCheckpointData(
      storage,
      world.mission < 2
        ? { mission: world.mission + 1, stage: 0 }
        : { mission: 0, stage: 0 },
    );
    return;
  }
  syncObjective();
  showMissionBanner(
    missionAt(world.mission).objectives[world.stage],
    missionAt(world.mission).story,
    "OBJECTIVE UPDATE",
  );
  populateEnemies(world.stage === 1 ? 5 : 3);
  toast(
    [
      "",
      "HOSTILE SIGNATURES // PURGE THE PATROL",
      "UPLINK ACCESS // INTERACT WITH THE BEACON",
    ][world.stage],
  );
  saveGame();
}
function nextWave() {
  world.wave++;
  const incoming = waveSize(world.wave);
  $("#objective-text").textContent =
    `Survive wave ${world.wave} // ${incoming} hostiles`;
  $("#objective-kicker").textContent =
    `SURVIVAL // WAVE ${String(world.wave).padStart(2, "0")}`;
  populateEnemies(incoming);
  world.player.ammo = MAGAZINE_SIZE;
  world.player.reserve = Math.min(MAX_RESERVE, world.player.reserve + 24);
  world.player.health = Math.min(100, world.player.health + 12);
  updateHUD();
  showMissionBanner(
    `WAVE ${String(world.wave).padStart(2, "0")}`,
    `${incoming} hostile signatures inbound. Resupply authorized.`,
    "SURVIVAL PROTOCOL",
  );
  toast(`WAVE ${world.wave} INBOUND`);
}
function decoy() {
  if (world.decoyCooldown > 0) {
    toast(`DECOY RECHARGING // ${Math.ceil(world.decoyCooldown)}S`);
    return;
  }
  const forward = camera.getWorldDirection(tmpVecA);
  world.decoyPosition.set(
    camera.position.x + forward.x * 4,
    0,
    camera.position.z + forward.z * 4,
  );
  world.decoyPosition.x = THREE.MathUtils.clamp(
    world.decoyPosition.x,
    -3.8,
    3.8,
  );
  decoyBeacon.position.copy(world.decoyPosition);
  decoyBeacon.visible = true;
  world.decoyTimer = 6;
  world.decoyCooldown = 15;
  toast("SONIC DECOY // HOSTILE ATTENTION DIVERTED");
  sound("ui");
  for (const e of world.enemies) {
    e.userData.mode = "search";
    e.userData.alerted = true;
    e.userData.timer = 6;
    e.userData.lastSeen = world.decoyPosition.clone();
    e.userData.distracted = 6;
  }
}
function saveGame() {
  saveCheckpointData(storage, {
    mission: world.mission,
    stage: world.stage,
  });
}
function loadCheckpoint() {
  const checkpoint = loadCheckpointData(storage);
  world.mission = checkpoint.mission;
  world.stage = checkpoint.stage;
}
$("#dismiss-training").onclick = () =>
  $("#training-card").classList.add("hidden");
$("#continue-campaign").onclick = () => {
  if (world.mission >= 2) {
    stopGame();
    return;
  }
  const next = world.mission + 1;
  $("#mission-complete").classList.add("hidden");
  begin("campaign", next);
};
$("#resume").onclick = resume;
$("#restart").onclick = () =>
  begin(world.mode, world.mission, world.mode === "campaign" ? world.stage : 0);
$("#retry").onclick = () =>
  begin(world.mode, world.mission, world.mode === "campaign" ? world.stage : 0);
$("#return-menu").onclick = stopGame;
$("#return-menu-complete").onclick = stopGame;
$("#return-menu-death").onclick = stopGame;
$("#settings-open").onclick = () => openPanel($("#settings-panel"));
$("#pause-settings").onclick = () => openPanel($("#settings-panel"));
$("#settings-close").onclick = () => {
  closePanel($("#settings-panel"));
  bindingCapture = null;
  refreshBindings();
};
$("#credits-open").onclick = () => openPanel($("#credits-panel"));
$("#credits-close").onclick = () => closePanel($("#credits-panel"));
$("#exit-game").onclick = () => {
  // A web page cannot close a tab it did not open; explain instead of
  // throwing up a blocking alert dialog.
  toast("WEB BUILD // CLOSE THIS TAB TO EXIT");
  announce("This browser build runs in a tab. Close the tab to exit.");
};
document.querySelectorAll("[data-mode]").forEach(
  (b) =>
    (b.onclick = () => {
      if (b.dataset.mode === "campaign") {
        loadCheckpoint();
        begin("campaign", world.mission, world.stage);
      } else begin(b.dataset.mode, world.mission, 0);
    }),
);

function canSeePlayer(enemy) {
  const origin = tmpVecA.copy(enemy.position).add(tmpVecB.set(0, 1.35, 0)),
    target = tmpVecC.copy(camera.position);
  target.y = 1.35;
  const delta = target.sub(origin),
    distance = delta.length();
  if (distance < 0.1) return true;
  aiRaycaster.set(origin, delta.normalize());
  aiRaycaster.far = distance;
  const blockers = visionBlockers.filter(
    (o) =>
      o !== blacksiteGate || (blacksiteGate.visible && gateProgress < 0.94),
  );
  return !aiRaycaster
    .intersectObjects(blockers, true)
    .some((hit) => hit.distance < distance - 0.45);
}
function updateEnemies(dt) {
  const now = performance.now();
  for (const e of [...world.enemies]) {
    const u = e.userData;
    u.shot -= dt;
    const dx = camera.position.x - e.position.x,
      dz = camera.position.z - e.position.z,
      dist = Math.hypot(dx, dz);
    u.ring.rotation.y = now * 0.00045 + u.phase;
    if (u.training) {
      e.position.x = u.baseX + Math.sin(now * 0.00065 + u.phase) * 1.35;
      u.legs.forEach(
        (leg, i) =>
          (leg.rotation.x =
            Math.sin(now * 0.003 + u.phase + i * Math.PI) * 0.35),
      );
      continue;
    }
    const awareness = world.move.length() > 6 ? 34 : 27,
      sees = dist < awareness && canSeePlayer(e),
      hears = dist < (world.move.length() > 6 ? 19 : 6);
    u.distracted = Math.max(0, (u.distracted || 0) - dt);
    if (u.distracted > 0) {
      u.mode = "search";
      u.lastSeen = world.decoyPosition;
    } else if (sees || hears) {
      if (!u.alerted) {
        u.alerted = true;
        sound("alert");
        u.mode = "search";
        u.timer = 5;
        u.lastSeen = camera.position.clone();
        for (const peer of world.enemies) {
          if (peer === e || peer.userData.training) continue;
          if (peer.position.distanceTo(e.position) < 30) {
            peer.userData.alerted = true;
            peer.userData.mode = "search";
            peer.userData.timer = 4;
            peer.userData.lastSeen = camera.position.clone();
          }
        }
      }
      u.lastSeen = camera.position.clone();
      u.timer = 5;
      u.mode = u.hp < 35 ? "retreat" : sees && dist < 11 ? "attack" : "search";
    } else if (u.alerted) {
      if (u.mode === "attack") u.mode = "search";
      u.timer -= dt;
      if (u.timer <= 0 && dist > 38) {
        u.alerted = false;
        u.mode = "patrol";
        u.timer = 1 + Math.random() * 2;
      }
    }
    if (u.mode === "patrol") {
      const phase = now * 0.00055 + u.phase;
      e.position.x = THREE.MathUtils.clamp(
        u.baseX + Math.sin(phase) * 0.85,
        -3.8,
        3.8,
      );
      e.position.z += Math.sin(phase * 0.7) * dt * 0.2;
      u.legs.forEach(
        (leg, i) => (leg.rotation.x = Math.sin(phase * 2 + i * Math.PI) * 0.12),
      );
    }
    if (u.mode === "search") {
      const target = u.lastSeen || camera.position,
        tx = target.x - e.position.x,
        tz = target.z - e.position.z,
        td = Math.hypot(tx, tz);
      if (td > 1.5) {
        const step = Math.min(dt * (0.55 + u.kind * 0.09), td - 1.2);
        e.position.x += (tx / td) * step;
        e.position.z += (tz / td) * step;
        e.rotation.y = Math.atan2(tx, tz);
        u.legs.forEach(
          (leg, i) =>
            (leg.rotation.x =
              Math.sin(now * 0.006 + u.phase + i * Math.PI) * 0.32),
        );
      } else e.rotation.y += Math.sin(now * 0.001 + u.phase) * dt * 0.35;
    }
    if (u.mode === "attack") {
      const toward = tmpVecA.set(dx, 0, dz).normalize();
      e.rotation.y = Math.atan2(toward.x, toward.z);
      if (dist > 8)
        e.position.addScaledVector(toward, dt * (0.35 + u.kind * 0.12));
      else if (dist < 5.8) e.position.addScaledVector(toward, -dt * 0.45);
      u.legs.forEach(
        (leg, i) =>
          (leg.rotation.x =
            Math.sin(now * 0.008 + u.phase + i * Math.PI) * 0.42),
      );
      if (u.shot <= 0 && dist < 24) {
        const d = $("#difficulty").value;
        u.shot = enemyShotInterval(1.45 + Math.random() * 1.15, d, u.kind);
        enemyFire(e);
      }
    }
    if (u.mode === "retreat" && u.retreatPoint) {
      const tx = u.retreatPoint.x - e.position.x,
        tz = u.retreatPoint.z - e.position.z,
        td = Math.hypot(tx, tz);
      if (td > 0.7) {
        e.position.x += (tx / td) * dt * 0.8;
        e.position.z += (tz / td) * dt * 0.8;
      } else {
        u.mode = "search";
        u.timer = 3;
      }
    }
    u.eye.material =
      u.mode === "attack"
        ? mats.red
        : u.mode === "search" || u.mode === "retreat"
          ? mats.orange
          : mats.blue;
  }
}
function enemyFire(e) {
  if (world.mode === "training") return;
  const start = tmpVecA.copy(e.position).add(tmpVecB.set(0, 1.5, 0)),
    target = tmpVecC.copy(camera.position).addScaledVector(world.move, 0.12);
  target.add(
    tmpVecD.set(
      (Math.random() - 0.5) * (0.35 + e.userData.kind * 0.45),
      0,
      (Math.random() - 0.5) * 0.25,
    ),
  );
  const d = target.sub(start),
    travelTime = d.length() / 22;
  const beam = new THREE.Mesh(sphereGeo, mats.red);
  beam.scale.setScalar(0.09);
  beam.position.copy(start);
  beam.userData = {
    vel: d.normalize().multiplyScalar(22).clone(),
    life: travelTime + 0.2,
    enemy: true,
  };
  scene.add(beam);
  world.shots.push(beam);
  sound("enemy");
}
function updateShots(dt) {
  for (let i = world.shots.length - 1; i >= 0; i--) {
    const s = world.shots[i],
      from = tmpVecA.copy(s.position);
    s.position.addScaledVector(s.userData.vel, dt);
    s.userData.life -= dt;
    if (s.userData.life <= 0) {
      scene.remove(s);
      world.shots.splice(i, 1);
      continue;
    }
    if (s.userData.enemy) {
      const segment = tmpVecB.copy(s.position).sub(from),
        den = segment.lengthSq(),
        t = den
          ? THREE.MathUtils.clamp(
              tmpVecC.copy(camera.position).sub(from).dot(segment) / den,
              0,
              1,
            )
          : 0,
        closest = from.addScaledVector(segment, t);
      if (closest.distanceTo(camera.position) < 0.62) {
        scene.remove(s);
        world.shots.splice(i, 1);
        damagePlayer(8 + Math.random() * 5);
      }
    }
  }
}
function damagePlayer(n) {
  if (world.mode === "training") return;
  const p = world.player,
    resolved = resolveDamage(p.health, p.armor, n, $("#difficulty").value);
  p.health = resolved.health;
  p.armor = resolved.armor;
  p.lastDamage = performance.now();
  updateHUD();
  $("#hud").classList.add("damaged");
  setTimeout(() => $("#hud").classList.remove("damaged"), 200);
  sound("hit");
  // Announce only meaningful thresholds so the live region is not chatty.
  if (p.health <= 0) announce("Operator down.");
  else if (p.health <= 25) announce(`Critical: ${Math.ceil(p.health)} health.`);
  if (p.health <= 0) {
    let best = 0;
    if (world.mode === "survival") {
      best = saveSurvivalBest(storage, world.score);
    }
    $("#death-summary").textContent =
      world.mode === "survival"
        ? `SCORE ${world.score} // PERSONAL BEST ${best}`
        : `${world.score} SIGNAL POINTS // Checkpoint saved`;
    world.firing = false;
    $("#death").classList.remove("hidden");
    document.exitPointerLock?.();
  }
}
function updatePlayer(dt) {
  const p = world.player;
  camera.rotation.set(world.pitch - world.viewKick, world.yaw, 0, "YXZ");
  const fwd = tmpVecA.set(-Math.sin(world.yaw), 0, -Math.cos(world.yaw)),
    right = tmpVecB.set(Math.cos(world.yaw), 0, -Math.sin(world.yaw));
  const wish = tmpVecC.set(0, 0, 0);
  if (isDown("forward")) wish.add(fwd);
  if (isDown("backward")) wish.sub(fwd);
  if (isDown("right")) wish.add(right);
  if (isDown("left")) wish.sub(right);
  if (touchMode) {
    // Analog stick: push past the outer ring to sprint.
    const axes = stickAxes(touch.move.x, touch.move.y);
    touch.sprintWish = Math.hypot(touch.move.x, touch.move.y) > 0.92;
    if (axes.forward) wish.addScaledVector(fwd, axes.forward);
    if (axes.strafe) wish.addScaledVector(right, axes.strafe);
  }
  if (wish.lengthSq()) wish.normalize();
  const sprint =
    (isDown("sprint") || (touchMode && touch.sprintWish)) &&
    p.stamina > 0 &&
    wish.lengthSq() > 0;
  world.crouch = isDown("crouch");
  const speed = moveSpeed({ crouching: world.crouch, sprinting: sprint });
  if (wish.lengthSq() > 0) {
    world.stepTimer -= dt;
    if (world.stepTimer <= 0) {
      sound("step");
      world.stepTimer = sprint ? 0.31 : world.crouch ? 0.72 : 0.5;
    }
  } else world.stepTimer = 0;
  p.stamina = recoverStamina(p.stamina, dt, sprint);
  world.move.lerp(wish.multiplyScalar(speed), Math.min(1, dt * 9));
  const old = tmpVecD.copy(camera.position);
  camera.position.addScaledVector(world.move, dt);
  const baseY = world.crouch ? 1.15 : 1.7;
  if (world.jumpQueued && world.jumpOffset <= 0.001) {
    world.jump = 5.2;
    world.jumpQueued = false;
  }
  if (world.jump > 0 || world.jumpOffset > 0) {
    world.jumpOffset += world.jump * dt;
    world.jump -= 14 * dt;
    if (world.jumpOffset < 0) {
      world.jumpOffset = 0;
      world.jump = 0;
    }
  }
  world.bob += wish.lengthSq() > 0 ? dt * (sprint ? 13 : 9) : dt * 2;
  const bobAmp = $("#reduce-motion").checked ? 0 : 0.025;
  camera.position.y =
    baseY +
    world.jumpOffset +
    (wish.lengthSq() > 0 ? Math.sin(world.bob) * bobAmp : 0);
  camera.position.x = THREE.MathUtils.clamp(camera.position.x, -4.4, 4.4);
  camera.position.z = THREE.MathUtils.clamp(camera.position.z, -112, 13);
  if (Math.abs(camera.position.x) > 4.35) camera.position.x = old.x;
  for (const c of carColliders) {
    if (Math.hypot(camera.position.x - c.x, camera.position.z - c.z) < c.r) {
      camera.position.x = old.x;
      camera.position.z = old.z;
      break;
    }
  }
  if (
    blacksiteGate.visible &&
    gateProgress < 0.92 &&
    ((old.z > -62 && camera.position.z <= -62) ||
      (old.z < -62 && camera.position.z >= -62)) &&
    Math.abs(camera.position.x) < 4.25
  )
    camera.position.z = old.z;
  const targetFov = world.aim
    ? 52
    : sprint && !$("#reduce-motion").checked
      ? 79
      : 74;
  camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, dt * 7);
  camera.updateProjectionMatrix();
}
function updateRain(dt) {
  const a = rainGeo.attributes.position;
  for (let i = 0; i < rainCount; i++) {
    a.array[i * 3 + 1] -= dt * 17;
    if (a.array[i * 3 + 1] < 0) {
      a.array[i * 3 + 1] = 18;
      a.array[i * 3 + 2] = camera.position.z - 45 + Math.random() * 75;
      a.array[i * 3] = camera.position.x + (Math.random() - 0.5) * 42;
    }
  }
  a.needsUpdate = true;
}
/* --- On-screen (touch) controls --------------------------------------- */

/**
 * Wire a thumbstick surface to a {x, y} target in -1..1 screen space.
 * Pointer capture keeps the stick tracking a finger that slides off the
 * ring, which is what players expect from mobile shooters.
 */
function bindStick(element, target) {
  if (!element) return;
  const knob = element.querySelector("i");
  let pointerId = null;

  const apply = (event) => {
    const rect = element.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = (event.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
    const y =
      (event.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
    const length = Math.hypot(x, y) || 1;
    const scale = length > 1 ? 1 / length : 1;
    target.x = x;
    target.y = y;
    if (knob)
      knob.style.transform = `translate(${(x * scale * 30).toFixed(1)}px, ${(y * scale * 30).toFixed(1)}px)`;
  };

  const reset = () => {
    pointerId = null;
    target.x = 0;
    target.y = 0;
    if (knob) knob.style.transform = "";
  };

  element.addEventListener("pointerdown", (event) => {
    pointerId = event.pointerId;
    element.setPointerCapture?.(event.pointerId);
    apply(event);
    event.preventDefault();
  });
  element.addEventListener("pointermove", (event) => {
    if (event.pointerId !== pointerId) return;
    apply(event);
    event.preventDefault();
  });
  for (const type of ["pointerup", "pointercancel", "pointerleave"])
    element.addEventListener(type, (event) => {
      if (pointerId === null || event.pointerId === pointerId) reset();
    });
}

/** Attach the action buttons. Each maps onto the same code path as a key. */
function bindTouchButton(selector, onDown, onUp) {
  const button = $(selector);
  if (!button) return;
  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    onDown?.();
  });
  for (const type of ["pointerup", "pointercancel", "pointerleave"])
    button.addEventListener(type, () => onUp?.());
}

function setupTouchControls() {
  if (!touchMode) return;
  bindStick($("#touch-move"), touch.move);
  bindStick($("#touch-look"), touch.look);
  bindTouchButton(
    "#touch-fire",
    () => {
      if (!isPlaying(currentGameState())) return;
      world.firing = true;
      fire();
    },
    () => {
      world.firing = false;
    },
  );
  bindTouchButton("#touch-aim", () => {
    if (isPlaying(currentGameState())) world.aim = !world.aim;
  });
  bindTouchButton("#touch-reload", () => {
    if (isPlaying(currentGameState())) reload();
  });
  bindTouchButton("#touch-interact", () => {
    if (isPlaying(currentGameState())) interact();
  });
  bindTouchButton("#touch-jump", () => {
    if (isPlaying(currentGameState())) world.jumpQueued = true;
  });
}

/** Show the touch layer only while a coarse-pointer player is in a run. */
function syncTouchLayer() {
  const layer = $("#touch-controls");
  if (!layer) return;
  layer.classList.toggle("hidden", !(touchMode && world.active));
}

setupTouchControls();

let fpsFrames = 0,
  fpsStamp = performance.now();
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.04),
    t = clock.elapsedTime;
  fpsFrames++;
  const fpsNow = performance.now();
  if (fpsNow - fpsStamp >= 500) {
    $("#fps-value").textContent =
      `${Math.round((fpsFrames * 1000) / (fpsNow - fpsStamp))} FPS`;
    $("#fps-draw").textContent = `${renderer.info.render.calls} DRAW CALLS`;
    fpsFrames = 0;
    fpsStamp = fpsNow;
  }
  updateRain(dt);
  if (objectiveMarker) {
    objectiveMarker.position.y = 0.04 + Math.sin(t * 2) * 0.09;
    objectiveMarker.rotation.y = t * 0.5;
  }
  if (world.active) updateWaypoint();
  gateProgress = THREE.MathUtils.damp(
    gateProgress,
    world.gateOpen ? 1 : 0,
    2.3,
    dt,
  );
  gateLeaves[0].position.x = -1.08 - gateProgress * 2.8;
  gateLeaves[1].position.x = 1.08 + gateProgress * 2.8;
  if (isPlaying(currentGameState())) {
    world.decoyCooldown = Math.max(0, world.decoyCooldown - dt);
    if (world.decoyTimer > 0) {
      world.decoyTimer -= dt;
      decoyBeacon.rotation.y = t * 1.8;
      if (world.decoyTimer <= 0) decoyBeacon.visible = false;
    }
    world.fireCooldown = Math.max(0, world.fireCooldown - dt);
    world.weaponKick = THREE.MathUtils.damp(world.weaponKick, 0, 13, dt);
    world.viewKick = THREE.MathUtils.damp(world.viewKick, 0, 8, dt);
    muzzleFlash.intensity = Math.max(0, muzzleFlash.intensity - dt * 42);
    weaponRigs.forEach(
      (r) =>
        (r.position.z = THREE.MathUtils.damp(
          r.position.z,
          -0.58 + world.weaponKick,
          16,
          dt,
        )),
    );
    if (world.firing && world.fireCooldown <= 0 && world.reloading <= 0) fire();
    if (world.reloading > 0) {
      world.reloading -= dt;
      if (world.reloading <= 0) finishReload();
    }
    if (touchMode) {
      const delta = lookDelta(
        touch.look.x,
        touch.look.y,
        Number($("#sensitivity").value),
        dt,
      );
      if (delta.yaw) world.yaw += delta.yaw;
      if (delta.pitch)
        world.pitch = THREE.MathUtils.clamp(
          world.pitch + delta.pitch,
          -1.35,
          1.35,
        );
    }
    updatePlayer(dt);
    updateEnemies(dt);
    updateShots(dt);
    if (world.mode === "survival" && !world.enemies.length) {
      world.spawnTimer += dt;
      if (world.spawnTimer > 1) {
        world.spawnTimer = 0;
        nextWave();
      }
    }
    if (performance.now() - world.player.lastDamage > 4500) {
      world.player.health = Math.min(100, world.player.health + dt * 2.2);
      world.player.armor = Math.min(60, world.player.armor + dt * 1.2);
    }
    updateHUD();
  }
  if (postFX) composer.render();
  else renderer.render(scene, camera);
  // Drop the boot overlay once a real frame has been presented, so the
  // player never sees the menu on top of a half-built scene.
  if (!bootFrameShown) {
    bootFrameShown = true;
    $("#loading")?.classList.add("hidden");
  }
}
let bootFrameShown = false;
animate();
// Safety net: a machine that never produces a frame (or a script error that
// happens before the loop starts) must not leave the boot overlay on screen
// forever. After eight seconds the overlay steps aside so the player can at
// least see the menu and any error message the browser logged.
setTimeout(() => {
  if (bootFrameShown) return;
  const overlay = $("#loading");
  if (overlay) overlay.classList.add("hidden");
}, 8000);
window.addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  applyQuality();
});
// Ambient city tone is intentionally low and generated locally; no bundled audio required.
