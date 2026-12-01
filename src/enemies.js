/* Enemy Module for Zero Hour */
const qualityRatios = { LOW: 1, MEDIUM: 1.2, HIGH: 1.5, ULTRA: 1.8, CINEMATIC: 2 };

/* Create a new enemy at position (x, z) */
export function makeEnemy(x, z, training = false) {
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
    const healthCtxLocal = c.getContext('2d');
    healthCtxLocal.fillStyle = '#071015';
    healthCtxLocal.fillRect(0, 0, 128, 16);
    healthCtxLocal.fillStyle = '#e85f4d';
    healthCtxLocal.fillRect(2, 2, 124, 12);
    healthTexture = new THREE.CanvasTexture(healthCtxLocal.canvas);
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
    healthCtx: training ? null : healthCtxLocal,
    healthTexture: training ? null : healthTexture,
    healthSprite: training ? null : healthSprite
  };

  world.enemies.push(g);
  return g;
}

/* Refresh enemy health bar */
export function refreshEnemyBar(e) {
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

/* Remove an enemy from the scene and world */
export function removeEnemy(e) {
  scene.remove(e);
  e.userData.ring?.geometry.dispose();
  e.userData.healthTexture?.dispose();
  e.userData.healthSprite?.material.dispose();
}

/* Clear all enemies */
export function clearEnemies() {
  for (const e of world.enemies) removeEnemy(e);
  world.enemies = [];
}

/* Update all enemies */
export function updateEnemies(dt) {
  const now = performance.now();
  for (const e of [...world.enemies]) {
    const u = e.userData;
    u.shot -= dt;

    if (u.training) {
      e.position.x = u.baseX + Math.sin(now * 0.00065 + u.phase) * 1.35;
      u.legs.forEach((leg, i) => leg.rotation.x = Math.sin(now * 0.003 + u.phase + i * Math.PI) * 0.35);
      continue;
    }

    const awareness = world.move.length() > 6 ? 34 : 27;
    u.distracted = Math.max(0, (u.distracted || 0) - dt);

    if (u.distracted > 0) {
      u.mode = 'search';
      u.lastSeen = world.decoyPosition;
    } else if (dist < awareness) {
      if (!u.alerted) {
        u.alerted = true;
        playSound('alert');
        u.mode = 'search';
        u.timer = 5;
        u.lastSeen = world.decoyPosition !== undefined ? world.decoyPosition.clone() : camera.position.clone();
      }
      for (const peer of world.enemies) {
        if (peer === e || peer.userData.training) continue;
        if (peer.position.distanceTo(e.position) < 30) {
          peer.userData.alerted = true;
          peer.userData.mode = 'search';
          peer.userData.timer = 4;
          peer.userData.lastSeen = camera.position.clone();
        }
      }
    }
    u.lastSeen = camera.position.clone();
    u.timer = 5;
    u.mode = u.hp < 35 ? 'retreat' : dist < 11 ? 'attack' : 'search';
  }
}