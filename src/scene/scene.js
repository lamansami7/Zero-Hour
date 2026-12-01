/* Scene Module for Zero Hour — Three.js scene, renderer, camera, lights, post-processing */

/* Initialize the Three.js scene and all rendering infrastructure.
   Returns an object with all relevant references for other modules. */
export function initScene() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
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

  const camera = new THREE.PerspectiveCamera(74, innerWidth / innerHeight, 0.08, 240);
  camera.rotation.order = 'YXZ';
  camera.position.set(0, 1.7, 9);
  camera.rotation.set(-0.035, 0, 0);
  scene.add(camera);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.42, 0.38, 0.82);
  composer.addPass(bloomPass);

  // Material factory
  const mats = {};
  const mat = (name, color, roughness = 0.8, metalness = 0.05, extra = {}) =>
    mats[name] = new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

  mat('road', 0x202a30, 0.28, 0.35);
  mat('concrete', 0x555c5e, 0.92);
  mat('dark', 0x111a20, 0.55, 0.45);
  mat('steel', 0x687a7e, 0.34, 0.72);
  mat('glass', 0x16282e, 0.18, 0.7, { emissive: 0x10212a, emissiveIntensity: 0.5 });
  mat('neonBlue', 0x33d9ff, 0.25, 0.35, { emissive: 0x16bce8, emissiveIntensity: 2.5 });
  mat('neonOrange', 0xff7138, 0.3, 0.3, { emissive: 0xe74c22, emissiveIntensity: 2.0 });
  mat('neonGreen', 0x39ff14, 0.3, 0.2, { emissive: 0x00ff00, emissiveIntensity: 1.8 });
  mat('neonPurple', 0x9b59b6, 0.3, 0.25, { emissive: 0x8e44ad, emissiveIntensity: 1.5 });
  mat('concreteLight', 0x788c92, 0.75, 0.1);
  mat('concreteMedium', 0x60757d, 0.8, 0.05);
  mat('concreteDark', 0x384048, 0.85, 0.05);
  mat('robotBody', 0x333e42, 0.4, 0.65);
  mat('robotAccent', 0xb5c4c4, 0.2, 0.8);
  mat('robotEye', 0xff343c, 0.1, 0.8);
  mat('skyBlue', 0x89c8e1, 0.1, 0.05);
  mat('roadDark', 0x1a252e, 0.3, 0.15);
  mat('puddle', 0x16252c, 0.12, 0.82, { transparent: true, opacity: 0.72 });
  mat('neonPool', 0x1e3a5f, 0.15, 0.05, { emissive: 0x0d1f35, emissiveIntensity: 1.2 });

  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const sphereGeo = new THREE.SphereGeometry(1, 12, 8);
  const cylGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);

  // Helper functions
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

  // Handcrafted district from reusable procedural architecture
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

  // Ground
  const ground = addBox(scene, mats.road, 0, -0.18, -35, 42, 0.35, 150, false);

  // Window sets for instanced buildings
  const windowSets = { glass: [], blue: [], orange: [] };

  for (let side of [-1, 1]) {
    addBox(scene, mats.concrete, side * 5.9, 0.02, -34, 2, 0.2, 150, false);

    for (let i = 0; i < 15; i++) {
      const z = 15 - i * 9.4;
      const x = side * (10.5 + Math.random() * 5);
      const w = 7 + Math.random() * 5;
      const d = 8 + Math.random() * 5;
      const h = 12 + Math.random() * 35;

      const b = addBox(scene, i % 4 === 0 ? mats.dark : mats.concrete, x, h / 2 - 0.05, z, w, h, d);
      b.rotation.y = (Math.random() - 0.5) * 0.08;

      addBox(scene, mats.dark, x, h + 0.12, z, w + 0.25, 0.25, d + 0.25, false);

      // Lit and dark window bays make the towers read at a distance without a texture download
      const rows = Math.min(12, Math.floor(h / 2.5));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < Math.floor(d / 1.7); c++) {
          if (Math.random() > 0.67) continue;
          const wx = x - side * (w / 2 + 0.028);
          const wy = 1.25 + r * 2.15;
          const wz = z - d / 2 + 0.8 + c * 1.65;

          // Varied window tinting: lower floors have neon, upper floors have colored glass
          let tint = 'glass';
          if (r === 0) tint = Math.random() > 0.8 ? mats.neonOrange : 'glass';
          else if (r < 3) tint = Math.random() > 0.7 ? mats.neonBlue : 'glass';
          else if (r < 7) tint = Math.random() > 0.6 ? mats.neonGreen : 'glass';
          else tint = Math.random() > 0.5 ? mats.neonPurple : 'glass';

          windowSets[tint].push([wx, wy, wz]);
        }
      }

      // Facade ribs and recessed panel lines
      for (let c = -1; c <= 1; c++) {
        addBox(scene, mats.dark, x + c * w * 0.32, h * 0.52, z - d * 0.505, 0.13, h * 0.94, 0.18, false);
        addBox(scene, mats.steel, x + c * w * 0.32, h * 0.55, z - d * 0.5, 0.06, h * 0.88, 0.03, false);
      }

      // Vertical neon trim on every 3rd building
      if (i % 3 === 1) {
        const trimColor = i % 2 === 0 ? mats.neonBlue : mats.neonOrange;
        addBox(scene, trimColor, x + side * (w * 0.51), h * 0.32, z - d * 0.52, 0.12, 3.2, 0.22, false);
      }

      // Occasional rooftop neon accent
      if (Math.random() > 0.7) {
        addBox(scene, mats.neonPurple, x + side * (w * 0.1), h + 0.1, z - d * 0.5, w * 0.2, 0.1, 0.5, false);
        addBox(scene, mats.neonGreen, x - side * (w * 0.1), h + 0.1, z - d * 0.7, w * 0.2, 0.1, 0.5, false);
      }
    }
  }

  // Batched emissive facade windows keep a rich skyline inexpensive to draw
  for (const [tint, locations] of Object.entries(windowSets)) {
    if (!locations.length) continue;
    const material = tint === 'orange' ? mats.orange : tint === 'blue' ? mats.blue : mats.glass;
    const instances = new THREE.InstancedMesh(boxGeo, material, locations.length);
    const dummy = new THREE.Object3D();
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

  // Road lines
  for (let z = 15; z > -115; z -= 8) {
    addBox(scene, mats.yellow, 0, -0.001, z, 0.09, 0.015, 3.4, false);
  }

  // Puddles
  for (let i = 0; i < 27; i++) {
    const puddle = new THREE.Mesh(
      new THREE.CircleGeometry(0.55 + Math.random() * 1.25, 20),
      mats.puddle
    );
    puddle.rotation.x = -Math.PI / 2;
    puddle.rotation.z = Math.random() * Math.PI;
    puddle.scale.y = 0.35 + Math.random() * 0.8;
    puddle.position.set((Math.random() - 0.5) * 7, 0.008, 10 - Math.random() * 110);
    scene.add(puddle);
  }

  // Slabs and street furniture
  for (let i = 0; i < 34; i++) {
    const side = Math.random() > 0.5 ? 1 : -1;
    const x = side * (4.8 + Math.random() * 3.8);
    const z = 12 - Math.random() * 115;
    const slab = addBox(scene, i % 3 === 0 ? mats.steel : mats.concrete, x, 0.07, z, 0.3 + Math.random() * 1.4, 0.12, 0.3 + Math.random() * 1.2);
    slab.rotation.y = Math.random() * 2;
    if (i % 5 === 0) {
      const post = addBox(scene, mats.dark, x, 0.95, z, 0.13, 1.8, 0.13);
      post.rotation.z = 0.15;
    }
    if (i % 7 === 0) {
      // Overgrown planter
      addBox(scene, mats.dark, x, 0.35, z, 1.7, 0.65, 0.9);
      for (let j = 0; j < 4; j++) {
        const leaf = new THREE.Mesh(sphereGeo, mats.foliage);
        leaf.position.set(x + (Math.random() - 0.5), 0.8 + Math.random() * 0.4, z + (Math.random() - 0.5));
        leaf.scale.set(0.22, 0.7, 0.22);
        scene.add(leaf);
      }
    }
  }

  // Abandoned vehicles
  const carColliders = [];
  function makeCar(x, z, rot = 0) {
    const g = new THREE.Group();
    g.position.set(x, 0.1, z);
    g.rotation.y = rot;
    scene.add(g);
    addBox(g, mats.dark, 0, 0.55, 0, 2.1, 0.75, 4.2);
    addBox(g, mats.steel, 0, 1.05, -0.2, 1.65, 0.68, 1.8);
    addBox(g, mats.glass, 0, 1.12, -0.24, 1.48, 0.45, 1.55, false);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const w = new THREE.Mesh(cylGeo, mats.dark);
        w.rotation.z = Math.PI / 2;
        w.scale.set(0.42, 0.22, 0.42);
        w.position.set(sx * 1.08, 0.32, sz * 1.25);
        g.add(w);
      }
    }
    for (const sx of [-0.72, 0.72]) {
      addBox(g, mats.orange, sx, 0.52, 2.1, 0.32, 0.16, 0.08, false);
    }
    carColliders.push({ x, z, r: 1.55 });
    return g;
  }
  makeCar(-2.7, -15, -0.15);
  makeCar(2.6, -42, 0.32);
  makeCar(-2.7, -75, 0.1);

  // Loot caches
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
      mats.orange
    );
    beacon.position.set(0, 0.83, 0);
    g.add(beacon);
    lootCaches.push({ group: g, beacon, x, z, claimed: false });
    return g;
  }
  makeLoot(-1.9, -30);
  makeLoot(2.1, -58);
  makeLoot(-1.8, -91);

  // Street lamps and hanging cables
  for (let z = 10; z > -100; z -= 18) {
    for (let side of [-1, 1]) {
      const x = side * 5.15;
      addBox(scene, mats.dark, x, 3.1, z, 0.12, 6.2, 0.12);
      const arm = addBox(scene, mats.dark, x - side * 0.82, 6.1, z, 0.1, 0.1, 1.65);
      const bulb = addBox(scene, mats.blue, x - side * 1.55, 6, z, 0.28, 0.12, 0.3, false);
      addLight(0x62cfff, 1.7, 11, x - side * 1.5, 5.8, z);
    }
  }

  // Distant skyline with neon silhouettes and atmospheric variety
  for (let i = 0; i < 30; i++) {
    const x = (Math.random() - 0.5) * 110;
    const z = -95 - Math.random() * 38;
    const h = 20 + Math.random() * 50;

    if (Math.random() > 0.7) {
      const accentColor = Math.random() > 0.5 ? mats.neonBlue : Math.random() > 0.5 ? mats.neonOrange : mats.neonGreen;
      addBox(scene, accentColor, x, h / 2, z, 4 + Math.random() * 6, h * 0.8, 4 + Math.random() * 6, false);
      addBox(scene, mats.neonOrange, x + (Math.random() > 0.5 ? 1 : -1) * (h * 0.15), h * 0.85, z - 0.1, 0.1, h * 0.15, 0.3, false);
      addBox(scene, mats.neonBlue, x - (Math.random() > 0.5 ? 1 : -1) * (h * 0.15), h * 0.85, z - 0.1, 0.1, h * 0.15, 0.3, false);
    } else {
      addBox(scene, mats.dark, x, h / 2, z, 5 + Math.random() * 10, h * 0.9, 5 + Math.random() * 10, false);
    }
    if (Math.random() > 0.85) {
      addBox(scene, mats.neonGreen, x + Math.random() * 8 - 4, h + 0.5, z - 0.5, 1, 0.2, 0.1, false);
    }
  }

  // Rain streak field with layered depth and varying intensity
  const rainCount = 1200;
  const rainPositions = new Float32Array(rainCount * 3);
  const rainLengths = new Float32Array(rainCount);

  for (let i = 0; i < rainCount; i++) {
    const layer = Math.floor(Math.random() * 3);
    if (layer === 0) {
      rainPositions[i * 3] = (Math.random() - 0.5) * 30;
      rainPositions[i * 3 + 1] = Math.random() * 12;
      rainPositions[i * 3 + 2] = Math.random() * 50 - 25;
      rainLengths[i] = Math.random() * 20 + 10;
    } else if (layer === 1) {
      rainPositions[i * 3] = (Math.random() - 0.5) * 42;
      rainPositions[i * 3 + 1] = Math.random() * 18 - 3;
      rainPositions[i * 3 + 2] = Math.random() * 50 - 20;
      rainLengths[i] = Math.random() * 15 + 5;
    } else {
      rainPositions[i * 3] = (Math.random() - 0.5) * 54;
      rainPositions[i * 3 + 1] = Math.random() * 24 - 6;
      rainPositions[i * 3 + 2] = Math.random() * 60 - 10;
      rainLengths[i] = Math.random() * 8 + 3;
    }
  }

  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  rainGeo.setAttribute('aLength', new THREE.BufferAttribute(rainLengths, 1));

  const rainMat = new THREE.PointsMaterial({
    color: 0x8ab4c9,
    size: 0.035,
    transparent: true,
    opacity: 0.6,
    sizeAttenuation: true,
    depthWrite: false
  });
  const rain = new THREE.Points(rainGeo, rainMat);
  scene.add(rain);

  // World state
  const world = {
    active: false,
    mode: 'campaign',
    mission: 0,
    stage: 0,
    player: { health: 100, armor: 60, stamina: 100, ammo: 24, reserve: 96, weapon: 0 },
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
    gateOpen: false,
    quality: 'HIGH'
  };

  // Decoy beacon
  const decoyBeacon = new THREE.Group();
  const decoyGlow = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), mats.orange);
  const decoyRing = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.035, 8, 24), mats.orange);
  decoyRing.rotation.x = Math.PI / 2;
  decoyBeacon.add(decoyGlow, decoyRing);
  decoyBeacon.visible = false;
  scene.add(decoyBeacon);

  // Mission data
  const missionData = [
    {
      area: 'NOVA-7 / DOWNTOWN',
      name: 'SIGNAL IN THE STATIC',
      objectives: ['Reach the relay beacon', 'Purge the sentinel patrol', 'Access the emergency uplink'],
      points: [[0, 0, -27], [0, 0, -42], [0, 0, -53]],
      story: 'A dead city has started transmitting. The signal is coming from below.'
    },
    {
      area: 'NOVA-7 / CHECKPOINT 09',
      name: 'GHOSTS AT THE GATE',
      objectives: ['Find the checkpoint access key', 'Neutralize the security units', 'Open the blast door'],
      points: [[5, 0, -35], [-2, 0, -43], [0, 0, -58]],
      story: 'ZERO has repurposed the old military perimeter. Someone made it inside.'
    },
    {
      area: 'NOVA-7 / BLACKSITE',
      name: 'SHADOW PROTOCOL',
      objectives: ['Locate the buried control core', 'Disable the defense network', 'Confront the source'],
      points: [[-4, 0, -47], [3, 0, -57], [0, 0, -70]],
      story: 'The blackout was not a failure. It was a choice.'
    }
  ];

  // Objective marker
  let objectiveMarker;
  function createBeacon() {
    if (objectiveMarker) {
      scene.remove(objectiveMarker);
      objectiveMarker.traverse(o => {
        if (o.geometry && o.geometry !== boxGeo && o.geometry !== sphereGeo && o.geometry !== cylGeo) o.geometry.dispose();
        if (o.material && !Object.values(mats).includes(o.material)) o.material.dispose();
      });
    }
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.045, 8, 40), mats.blue);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.12;
    g.add(ring);
    addBox(g, mats.dark, 0, 0.22, 0, 1.2, 0.42, 0.88, false);
    addBox(g, mats.steel, 0, 0.46, -0.02, 1.04, 0.1, 0.78, false);
    addBox(g, mats.dark, 0, 1.07, -0.28, 0.82, 1.08, 0.17, false);
    addBox(g, mats.blue, 0, 1.08, -0.185, 0.62, 0.72, 0.025, false);
    for (let x of [-0.36, 0.36]) addBox(g, mats.orange, x, 0.72, 0.02, 0.055, 0.12, 0.04, false);
    const p = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.22, 2.1, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x48dfff, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false })
    );
    p.position.y = 1.55;
    g.add(p);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), mats.blue);
    core.position.y = 2.55;
    g.add(core);
    g.position.set(...missionData[world.mission].points[world.stage]);
    scene.add(g);
    objectiveMarker = g;
  }

  // Enemy creation
  function makeEnemy(x, z, training = false) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    scene.add(g);
    const kind = world.enemies.length % 3;
    const legs = [];

    const torso = addBox(g, mats.robot, 0, 1.25, 0, 0.82, 1.05, 0.45);
    addBox(g, mats.robotLight, 0, 1.98, 0, 0.54, 0.55, 0.48);
    addBox(g, mats.dark, 0, 1.27, 0, 0.48, 0.52, 0.045, false);

    const eye = addBox(g, training ? mats.blue : mats.red, 0, 2, 0.275, 0.23, 0.11, 0.05, false);

    for (const sx of [-1, 1]) {
      addBox(g, mats.robot, sx * 0.52, 1.25, 0, 0.2, 0.82, 0.22);
      const leg = addBox(g, mats.robot, sx * 0.27, 0.48, 0, 0.25, 0.95, 0.3);
      legs.push(leg);
    }

    const gun = addBox(g, mats.dark, 0.55, 1.1, -0.42, kind === 1 ? 0.19 : 0.16, 0.18, kind === 1 ? 1.05 : 0.72);
    addBox(g, kind === 1 ? mats.orange : mats.blue, 0.55, 1.1, -0.6, 0.035, 0.04, 0.18, false);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.025, 6, 24), training ? mats.blue : mats.orange);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 2.52;
    g.add(ring);

    let healthSprite = null;
    let healthCtx = null;
    let healthTexture = null;

    if (!training) {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 16;
      healthCtx = c.getContext('2d');
      healthCtx.fillStyle = '#071015';
      healthCtx.fillRect(0, 0, 128, 16);
      healthCtx.fillStyle = '#e85f4d';
      healthCtx.fillRect(2, 2, 124, 12);
      healthTexture = new THREE.CanvasTexture(c);
      healthTexture.colorSpace = THREE.SRGBColorSpace;
      healthSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: healthTexture, transparent: true, depthWrite: false }));
      healthSprite.scale.set(1.05, 0.13, 1);
      healthSprite.position.y = 2.72;
      g.add(healthSprite);
    }

    g.userData = {
      hp: training ? 1 : 100,
      maxHp: training ? 1 : 100,
      training,
      mode: 'patrol',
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
      healthSprite
    };

    world.enemies.push(g);
    return g;
  }

  // Enemy health bar refresh
  function refreshEnemyBar(e) {
    const u = e.userData;
    if (!u.healthCtx) return;
    const c = u.healthCtx;
    c.clearRect(0, 0, 128, 16);
    c.fillStyle = '#071015';
    c.fillRect(0, 0, 128, 16);
    c.fillStyle = u.hp < 35 ? '#ff554b' : '#63d6dc';
    c.fillRect(2, 2, 124 * Math.max(0, u.hp / u.maxHp), 12);
    u.healthTexture.needsUpdate = true;
  }

  // Remove enemy
  function removeEnemy(e) {
    scene.remove(e);
    e.userData.ring?.geometry.dispose();
    e.userData.healthTexture?.dispose();
    e.userData.healthSprite?.material.dispose();
  }

  // Clear all enemies
  function clearEnemies() {
    for (const e of world.enemies) removeEnemy(e);
    world.enemies = [];
  }

  // Sync objective UI
  function syncObjective() {
    const m = missionData[world.mission];
    $('#area-name').textContent = m.area;
    $('#mission-label').textContent = m.name;
    $('#objective-text').textContent = m.objectives[world.stage] || 'Mission complete';
    $('#objective-kicker').textContent = `PRIMARY OBJECTIVE // 0${world.stage + 1}`;
    createBeacon();
  }

  // Mission banner
  let bannerTimer;
  function showMissionBanner(title, story, kicker = 'NOVA-7 // FIELD BRIEF') {
    const el = $('#mission-banner');
    $('#banner-title').textContent = title;
    $('#banner-story').textContent = story;
    $('#banner-kicker').textContent = kicker;
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = 'briefIn .55s ease-out forwards';
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => { el.style.opacity = '0'; }, 5200);
  }

  // Waypoint update
  function updateWaypoint() {
    const el = $('#waypoint');
    const prompt = $('#interact-prompt');
    if (!world.active) return;

    const cache = lootCaches.filter(c => !c.claimed)
      .map(c => ({ cache: c, d: Math.hypot(camera.position.x - c.x, camera.position.z - c.z) }))
      .sort((a, b) => a.d - b.d)[0];

    const objectiveDistance = objectiveMarker
      ? camera.position.distanceTo(objectiveMarker.getWorldPosition(new THREE.Vector3()))
      : Infinity;

    if (cache && cache.d < 2.4) {
      prompt.textContent = 'PRESS F // FIELD CACHE';
      prompt.classList.remove('hidden');
    } else if (world.mode === 'campaign' && objectiveDistance < 3.1) {
      prompt.textContent = 'PRESS E // ACCESS RELAY';
      prompt.classList.remove('hidden');
    } else {
      prompt.classList.add('hidden');
    }

    if (!objectiveMarker || world.mode === 'survival' || world.mode === 'training') {
      el.classList.add('hidden');
      return;
    }
    el.classList.remove('hidden');

    $('#waypoint-distance').textContent = objectiveDistance < 3.1 ? 'PRESS E' : Math.round(objectiveDistance) + ' M';
    $('#objective-distance').textContent = objectiveDistance < 3.1 ? 'IN RANGE // PRESS E' : `SIGNAL // ${Math.round(objectiveDistance)} M`;

    const p = objectiveMarker.getWorldPosition(new THREE.Vector3()).project(camera);
    const w = innerWidth;
    const h = innerHeight;
    const behind = p.z > 1;
    if (behind) {
      p.x = -p.x;
      p.y = -p.y;
    }
    const px = (p.x * 0.5 + 0.5) * w;
    const py = (-p.y * 0.5 + 0.5) * h;
    const inside = !behind && px > 55 && px < w - 55 && py > 55 && py < h - 55;

    el.style.left = inside ? px + 'px' : THREE.MathUtils.clamp(px, 42, w - 42) + 'px';
    el.style.top = inside ? py + 'px' : THREE.MathUtils.clamp(py, 60, h - 60) + 'px';

    const arrow = $('#waypoint-arrow');
    arrow.textContent = inside ? '⌖' : '▲';
    arrow.style.transform = inside ? '' : `rotate(${Math.atan2(px - w / 2, -(py - h / 2))}rad)`;
  }

  // Populate enemies
  function populateEnemies(count = 4) {
    clearEnemies();
    for (let i = 0; i < count; i++) {
      const z = -18 - i * 7 - Math.random() * 5;
      const x = (Math.random() > 0.5 ? 1 : -1) * (1.55 + Math.random() * 2.25);
      makeEnemy(x, z, world.mode === 'training');
    }
  }

  // Quality presets
  const qualityRatios = { LOW: 1, MEDIUM: 1.2, HIGH: 1.5, ULTRA: 1.8, CINEMATIC: 2 };
  const fogMults = { LOW: 0.75, MEDIUM: 0.9, HIGH: 1, ULTRA: 1.15, CINEMATIC: 1.15 };
  const missionDensities = [0.012, 0.014, 0.017];

  function applyQuality(q = $('#quality').value) {
    const ratio = Math.min(devicePixelRatio, qualityRatios[q] || 1.5);
    renderer.setPixelRatio(ratio);
    renderer.setSize(innerWidth, innerHeight);
    composer.setPixelRatio(ratio);
    composer.setSize(innerWidth, innerHeight);
    renderer.shadowMap.enabled = q !== 'LOW';
    renderer.shadowMap.type = q === 'CINEMATIC' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    moon.shadow.mapSize.set(shadowSizes[q] || shadowSizes.MEDIUM, shadowSizes[q] || shadowSizes.MEDIUM);
    if (moon.shadow.map) {
      moon.shadow.map.dispose();
      moon.shadow.map = null;
    }
    const postFX = !['LOW', 'MEDIUM'].includes(q);
    bloomPass.strength = q === 'CINEMATIC' ? 0.62 : q === 'ULTRA' ? 0.48 : 0.32;
    bloomPass.threshold = q === 'CINEMATIC' ? 0.72 : 0.84;
    bloomPass.radius = q === 'CINEMATIC' ? 0.55 : 0.32;
    renderer.toneMappingExposure = q === 'LOW' ? 0.98 : q === 'CINEMATIC' ? 1.22 : 1.12;
    rain.material.opacity = q === 'LOW' ? 0.25 : q === 'MEDIUM' ? 0.38 : 0.55;
    const density = world.mode === 'campaign' ? (missionDensities[world.mission] || 0.012) * fogMults[q] : 0.012;
    scene.fog.density = density;
    return postFX;
  }

  // Persist settings
  function persistSettings() {
    const data = {
      sensitivity: Number($('#sensitivity').value),
      volume: Number($('#volume').value),
      quality: $('#quality').value,
      difficulty: $('#difficulty').value,
      reduceMotion: $('#reduce-motion').checked,
      fullscreen: $('#fullscreen-toggle').checked
    };
    localStorage.setItem('shadow-settings', JSON.stringify(data));
  }

  // Load settings
  function loadSettings() {
    try {
      const d = JSON.parse(localStorage.getItem('shadow-settings') || '{}');
      if (d.sensitivity) $('#sensitivity').value = d.sensitivity;
      if (d.volume !== undefined) $('#volume').value = d.volume;
      if (d.quality && qualityRatios[d.quality]) $('#quality').value = d.quality;
      if (d.difficulty) $('#difficulty').value = d.difficulty;
      $('#reduce-motion').checked = !!d.reduceMotion;
      $('#fullscreen-toggle').checked = !!document.fullscreenElement;
    } catch { }
    $('#sensitivity').nextElementSibling.value = Number($('#sensitivity').value).toFixed(1);
    $('#volume').nextElementSibling.value = Math.round(Number($('#volume').value) * 100) + '%';
    document.documentElement.classList.toggle('reduce-motion', $('#reduce-motion').checked);
    applyQuality();
  }

  // Event listeners
  $('#volume').addEventListener('input', e => {
    if (audio.masterGain) audio.masterGain.gain.setTargetAtTime(Number(e.target.value), audioCtx.currentTime, 0.04);
    e.target.nextElementSibling.value = Math.round(e.target.value * 100) + '%';
    persistSettings();
  });

  $('#sensitivity').addEventListener('input', e => {
    e.target.nextElementSibling.value = Number(e.target.value).toFixed(1);
    persistSettings();
  });

  $('#quality').addEventListener('change', () => {
    applyQuality();
    persistSettings();
  });

  $('#difficulty').addEventListener('change', persistSettings);

  $('#reduce-motion').addEventListener('change', e => {
    document.documentElement.classList.toggle('reduce-motion', e.target.checked);
    persistSettings();
  });

  $('#fullscreen-toggle').addEventListener('change', e => {
    if (e.target.checked) document.documentElement.requestFullscreen?.();
    else if (document.fullscreenElement) document.exitFullscreen?.();
    persistSettings();
  });

  document.addEventListener('fullscreenchange', () => {
    $('#fullscreen-toggle').checked = !!document.fullscreenElement;
  });

  loadSettings();

  // Return everything other modules need
  return {
    scene,
    renderer,
    camera,
    composer,
    bloomPass,
    hemiLight,
    moon,
    mats,
    boxGeo,
    sphereGeo,
    cylGeo,
    addBox,
    addLight,
    qualityRatios,
    applyQuality,
    shadowSizes: { LOW: 512, MEDIUM: 768, HIGH: 1024, ULTRA: 1536, CINEMATIC: 2048 },
    world,
    missionData,
    createBeacon,
    makeEnemy,
    refreshEnemyBar,
    removeEnemy,
    clearEnemies,
    populateEnemies,
    syncObjective,
    showMissionBanner,
    updateWaypoint,
    lootCaches,
    applyQuality // alias
  };
}