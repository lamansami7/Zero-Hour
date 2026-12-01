/* Game State Module for Zero Hour — manages world state, settings, save/load, and game flow */

/* Initialize game state and return API object */
export function initGameState({ scene, renderer, camera, composer, bloomPass, mats, boxGeo, sphereGeo, cylGeo, addBox, addLight, qualityRatios, applyQuality, shadowSizes, world, missionData }) {
  const player = { ...world.player };

  /* Apply quality preset */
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
    const missionDensities = [0.012, 0.014, 0.017];
    const fogMults = { LOW: 0.75, MEDIUM: 0.9, HIGH: 1, ULTRA: 1.15, CINEMATIC: 1.15 };
    const density = world.mode === 'campaign' ? (missionDensities[world.mission] || 0.012) * fogMults[q] : 0.012;
    scene.fog.density = density;
  }

  /* Persist settings to localStorage */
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

  /* Load settings from localStorage */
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

  /* On window resize */
  function onResize() {
    renderer.setSize(innerWidth, innerHeight);
    composer.setSize(innerWidth, innerHeight);
  }

  /* Initialize settings event listeners */
  function initSettings() {
    $('#volume').addEventListener('input', e => {
      if (masterGain) masterGain.gain.setTargetAtTime(Number(e.target.value), audioCtx.currentTime, 0.04);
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
  }

  /* Initialize world with default state */
  function initWorld() {
    world.active = false;
    world.mode = 'campaign';
    world.mission = 0;
    world.stage = 0;
    world.player = { health: 100, armor: 60, stamina: 100, ammo: 24, reserve: 96, weapon: 0, lastDamage: 0 };
    world.yaw = 0;
    world.pitch = 0;
    aim = false;
    crouch = false;
    move = new THREE.Vector3();
    lastDamage = 0;
    score = 0;
    wave = 1;
    modeStart = 0;
    spawnTimer = 0;
    enemies = [];
    interactable = null;
    shots = [];
    lastSave = 0;
    jump = 0;
    jumpOffset = 0;
    jumpQueued = false;
    bob = 0;
    fireCooldown = 0;
    reloading = 0;
    firing = false;
    weaponKick = 0;
    viewKick = 0;
    decoyCooldown = 0;
    decoyTimer = 0;
    decoyPosition = new THREE.Vector3();
    stepTimer = 0;
    gateOpen = false;
    quality = 'HIGH';
  }

  /* Begin game */
  function begin(mode = 'campaign', mission = world.mission, resumeStage = 0) {
    world.mode = mode;
    world.mission = mission % missionData.length;
    world.stage = resumeStage;
    $('#continue-campaign').innerHTML = 'CONTINUE <b>↗</b>';
    world.gateOpen = mode !== 'campaign' || world.mission !== 2 || world.stage >= 2;
    blacksiteGate.visible = mode === 'campaign' && world.mission === 2;
    gateProgress = world.gateOpen ? 1 : 0;
    gateLeaves[0].position.x = -1.08 - gateProgress * 2.8;
    gateLeaves[1].position.x = 1.08 + gateProgress * 2.8;
    for (const c of lootCaches) { c.claimed = false; c.group.visible = true; }

    const moods = [
      { sky: 0x101a22, fog: 0x101a22, density: 0.012, light: 0x9acbdf },
      { sky: 0x1b1719, fog: 0x21191a, density: 0.014, light: 0xffbd91 },
      { sky: 0x10131e, fog: 0x111321, density: 0.017, light: 0x9aabff }
    ];
    const mood = moods[world.mission];
    scene.background.setHex(mood.sky);
    scene.fog.color.setHex(mood.fog);
    scene.fog.density = mood.density;
    moon.color.setHex(mood.light);
    hemiLight.color.setHex(mood.light);
    applyQuality();
    world.active = true;
    world.player = { health: 100, armor: 60, stamina: 100, ammo: 24, reserve: 96, weapon: 0, lastDamage: performance.now() };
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
    $('#menu').classList.add('hidden');
    $('#hud').classList.remove('hidden');
    $('#pause').classList.add('hidden');
    $('#death').classList.add('hidden');
    $('#mission-complete').classList.add('hidden');
    syncObjective();
    populateEnemies(mode === 'training' ? 3 : 4);
    $('#training-card').classList.toggle('hidden', mode !== 'training');
    if (mode === 'survival') {
      $('#objective-text').textContent = 'Survive the incoming hostiles';
      $('#objective-kicker').textContent = 'SURVIVAL // WAVE 01';
      showMissionBanner('SURVIVAL PROTOCOL', 'Hold the street. Hostiles are inbound.', 'SIMULATION // NO EXTRACTION');
    } else if (mode === 'training') {
      $('#objective-text').textContent = 'Practice movement and neutralize the training targets';
      showMissionBanner('FIELD TRAINING', 'Basic movement and target drills // Non-lethal simulation.', 'SIMULATION // SAFE MODE');
      toast('TRAINING SIMULATION // Targets are non-lethal. Move, aim, and fire.');
    } else showMissionBanner(missionData[world.mission].name, missionData[world.mission].story);
    updateHUD();
    startAudio();
    canvas.requestPointerLock?.();
    if (mode === 'campaign') saveGame();
  }

  /* Stop game */
  function stopGame() {
    world.active = false;
    weaponRigs.forEach(r => r.visible = false);
    $('#training-card').classList.add('hidden');
    document.exitPointerLock?.();
    $('#hud').classList.add('hidden');
    $('#menu').classList.remove('hidden');
    $('#pause').classList.add('hidden');
    $('#mission-complete').classList.add('hidden');
    $('#death').classList.add('hidden');
  }

  /* Pause game */
  function pauseGame() {
    if (!world.active || !$('#mission-complete').classList.contains('hidden') || !$('#death').classList.contains('hidden')) return;
    world.firing = false;
    $('#pause').classList.remove('hidden');
    document.exitPointerLock?.();
  }

  /* Resume game */
  function resume() {
    $('#pause').classList.add('hidden');
    canvas.requestPointerLock?.();
  }

  /* Save game */
  function saveGame() {
    localStorage.setItem('shadow-checkpoint', JSON.stringify({ mission: world.mission, stage: world.stage }));
  }

  /* Load checkpoint */
  function loadCheckpoint() {
    try {
      const s = JSON.parse(localStorage.getItem('shadow-checkpoint'));
      if (s && s.mission < 3) {
        world.mission = s.mission;
        world.stage = s.stage || 0;
      }
    } catch { }
  }

  /* Reset to defaults */
  function resetSettings() {
    $('#sensitivity').value = 1;
    $('#volume').value = 0.35;
    $('#quality').value = 'MEDIUM';
    $('#difficulty').value = 'story';
    $('#reduce-motion').checked = false;
    $('#fullscreen-toggle').checked = false;
    persistSettings();
    applyQuality();
    $('#sensitivity').nextElementSibling.value = '1.0';
    $('#volume').nextElementSibling.value = '35%';
    document.documentElement.classList.toggle('reduce-motion', false);
  }

  /* Weapon kick decay */
  function updateKickDecay(dt) {
    if (world.viewKick > 0) {
      world.viewKick -= dt * 3;
      if (world.viewKick < 0) world.viewKick = 0;
    }
    if (world.weaponKick > 0) {
      world.weaponKick -= dt * 5;
      if (world.weaponKick < 0) world.weaponKick = 0;
    }
  }

  /* Update HUD */
  function updateHUD() {
    const p = world.player;
    $('#health-number').textContent = Math.ceil(p.health);
    $('#armor-number').textContent = Math.ceil(p.armor);
    $('#health-bar').style.width = `${p.health}%`;
    $('#armor-bar').style.width = `${p.armor / 60 * 100}%`;
    $('#stamina-number').textContent = Math.ceil(p.stamina);
    $('#stamina-bar').style.width = `${p.stamina}%`;
    $('#ammo').textContent = String(p.ammo).padStart(2, '0');
    $('#reserve').textContent = String(p.reserve).padStart(3, '0');
    $('#ammo-state').textContent = world.reloading > 0 ? 'RECHARGING...' : 'CHARGE';
    $('#heading').textContent = String(Math.round((THREE.MathUtils.radToDeg(world.yaw) + 360) % 360)).padStart(3, '0') + '°';

    const modeStats = $('#mode-stats');
    modeStats.classList.toggle('hidden', world.mode !== 'campaign');
    if (world.mode !== 'campaign') {
      $('#mode-label').textContent = world.mode === 'survival'
        ? `SURVIVAL // WAVE ${String(world.wave).padStart(2, '0')}`
        : `TRAINING // TARGET DRILL`;
      $('#mode-score').textContent = String(world.score).padStart(6, '0');
      const elapsed = Math.floor((performance.now() - world.modeStart) / 1000);
      $('#mode-time').textContent = `${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}`;
    }
  }

  /* Waypoint update */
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

  /* Sync objective UI */
  function syncObjective() {
    const m = missionData[world.mission];
    $('#area-name').textContent = m.area;
    $('#mission-label').textContent = m.name;
    $('#objective-text').textContent = m.objectives[world.stage] || 'Mission complete';
    $('#objective-kicker').textContent = `PRIMARY OBJECTIVE // 0${world.stage + 1}`;
    createBeacon();
  }

  /* Show mission banner */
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

  /* Populate enemies */
  function populateEnemies(count = 4) {
    clearEnemies();
    for (let i = 0; i < count; i++) {
      const z = -18 - i * 7 - Math.random() * 5;
      const x = (Math.random() > 0.5 ? 1 : -1) * (1.55 + Math.random() * 2.25);
      makeEnemy(x, z, world.mode === 'training');
    }
  }

  /* Make enemy */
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

  /* Refresh enemy bar */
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

  /* Remove enemy */
  function removeEnemy(e) {
    scene.remove(e);
    e.userData.ring?.geometry.dispose();
    e.userData.healthTexture?.dispose();
    e.userData.healthSprite?.material.dispose();
  }

  /* Clear all enemies */
  function clearEnemies() {
    for (const e of world.enemies) removeEnemy(e);
    world.enemies = [];
  }

  /* Fire function */
  function fire() {
    const p = world.player;
    const cost = [1, 2, 3][p.weapon];
    if (!world.active || world.reloading > 0 || world.fireCooldown > 0) return;
    if (p.ammo < cost) {
      toast('ENERGY CELL EMPTY // PRESS R');
      world.firing = false;
      return;
    }
    p.ammo -= cost;
    world.fireCooldown = [.14, .38, .68][p.weapon];
    const motionScale = $('#reduce-motion') ? ($('#reduce-motion').checked ? .35 : 1) : 1;
    world.weaponKick = Math.min(.15, world.weaponKick + .075 * motionScale);
    world.viewKick = Math.min(.09, world.viewKick + [.012, .028, .052][p.weapon] * motionScale);
    muzzleFlash.intensity = p.weapon === 1 ? 5 : 3.8;
    updateHUD();
    sound('shot', p.weapon);

    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(0, 0), camera);
    let hitEnemy = null;
    let dist = Infinity;

    for (const e of world.enemies) {
      if (e.userData.hp <= 0) continue;
      const torso = e.userData.torso;
      if (!torso) continue;
      const box = new THREE.Box3().setFromObject(torso);
      const h = ray.ray.intersectBox(box, new THREE.Vector3());
      if (h) {
        const d = h.distanceTo(camera.position);
        if (d < dist) {
          dist = d;
          hitEnemy = e;
        }
      }
    }

    if (hitEnemy && dist < 48) {
      hitEnemy.userData.hp -= p.weapon === 1 ? 60 : p.weapon === 2 ? 88 : 42;
      refreshEnemyBar(hitEnemy);
      if (hitEnemy.userData.hp < 35 && !hitEnemy.userData.training) {
        const side = hitEnemy.position.x >= camera.position.x ? 1 : -1;
        hitEnemy.userData.mode = 'retreat';
        hitEnemy.userData.retreatPoint = new THREE.Vector3(
          THREE.MathUtils.clamp(hitEnemy.position.x + side * 2, -3.8, 3.8),
          0,
          hitEnemy.position.z + 2
        );
        hitEnemy.userData.timer = 3;
      }
      sound('hit');
      $('#hud').classList.add('hit');
      setTimeout(() => $('#hud').classList.remove('hit'), 120);
      if (hitEnemy.userData.hp <= 0) {
        removeEnemy(hitEnemy);
        world.enemies = world.enemies.filter(e => e !== hitEnemy);
        world.score += 100;
        toast(world.mode === 'training' ? 'TARGET CONFIRMED // +100' : 'SENTINEL DISABLED // +100');
        if (world.mode === 'campaign' && world.stage === 1 && world.enemies.length === 0)
          setTimeout(() => { if (world.active && world.mode === 'campaign' && world.stage === 1) advanceStage(); }, 500);
        if (world.mode === 'survival' && world.enemies.length === 0) world.spawnTimer = 0;
        if (world.mode === 'training' && world.enemies.length === 0)
          setTimeout(() => { if (world.active && world.mode === 'training' && world.enemies.length === 0) {
            populateEnemies(3);
            toast('NEXT DRILL // THREE TARGETS');
          }}, 1100);
      }
    }

    const dir = camera.getWorldDirection(new THREE.Vector3());
    const bolt = new THREE.Mesh(sphereGeo, mats.blue);
    bolt.scale.setScalar(.045);
    bolt.position.copy(camera.position).addScaledVector(dir, .7);
    bolt.userData = { vel: dir.multiplyScalar(55), life: .34 };
    scene.add(bolt);
    world.shots.push(bolt);
  }

  /* Reload */
  function reload() {
    if (world.reloading > 0 || world.player.ammo >= 24 || world.player.reserve <= 0) return;
    world.firing = false;
    world.reloading = 1.15;
    toast('ENERGY CELL RECHARGING');
    sound('ui');
    updateHUD();
  }

  /* Finish reload */
  function finishReload() {
    const p = world.player;
    const n = Math.min(24 - p.ammo, p.reserve);
    p.ammo += n;
    p.reserve -= n;
    world.reloading = 0;
    updateHUD();
    sound('ui');
    toast('CELL RESEATED // READY');
  }

  /* Interact */
  function interact() {
    if (world.mode !== 'campaign') {
      toast('NO INTERACTIVE OBJECTIVE IN THIS SIMULATION');
      return;
    }
    if (!objectiveMarker) return;
    const p = objectiveMarker.position;
    const d = new THREE.Vector2(camera.position.x - p.x, camera.position.z - p.z).length();
    if (d < 3.1) {
      sound('ui');
      if (world.mode === 'campaign' && world.stage === 1) {
        if (world.enemies.length) {
          toast('HOSTILES ACTIVE // CLEAR THE AREA');
          return;
        }
      }
      advanceStage();
    } else {
      toast(`RELAY ${Math.max(0, Math.round(d - 2))}M // MOVE CLOSER`);
    }
  }

  /* Collect loot */
  function collectLoot() {
    const cache = lootCaches.find(c => !c.claimed && Math.hypot(camera.position.x - c.x, camera.position.z - c.z) < 2.2);
    if (!cache) {
      toast('NO SUPPLY CACHE IN RANGE');
      return;
    }
    cache.claimed = true;
    cache.group.visible = false;
    world.player.reserve = Math.min(180, world.player.reserve + 24);
    world.player.armor = Math.min(60, world.player.armor + 20);
    world.player.health = Math.min(100, world.player.health + 12);
    updateHUD();
    sound('ui');
    toast('FIELD CACHE SECURED // +24 CHARGE · ARMOR RESTORED');
  }

  /* Decoy */
  function decoy() {
    if (world.decoyCooldown > 0) {
      toast(`DECOY RECHARGING // ${Math.ceil(world.decoyCooldown)}S`);
      return;
    }
    const forward = camera.getWorldDirection(new THREE.Vector3());
    world.decoyPosition.set(camera.position.x + forward.x * 4, 0, camera.position.z + forward.z * 4);
    world.decoyPosition.x = THREE.MathUtils.clamp(world.decoyPosition.x, -3.8, 3.8);
    decoyBeacon.position.copy(world.decoyPosition);
    decoyBeacon.visible = true;
    world.decoyTimer = 6;
    world.decoyCooldown = 15;
    toast('SONIC DECOY // HOSTILE ATTENTION DIVERTED');
    sound('ui');
    for (const e of world.enemies) {
      e.userData.mode = 'search';
      e.userData.alerted = true;
      e.userData.timer = 6;
      e.userData.lastSeen = world.decoyPosition.clone();
      e.userData.distracted = 6;
    }
  }

  /* Advance stage */
  function advanceStage() {
    world.stage++;
    if (world.mode === 'campaign' && world.mission === 2 && world.stage >= 2 && world.enemies.length === 0) {
      world.gateOpen = true;
      sound('ui');
      toast('BLACKSITE ACCESS GRANTED // BLAST DOOR OPEN');
    }
    if (world.mode === 'survival') {
      nextWave();
      return;
    }
    if (world.stage >= 3) {
      $('#continue-campaign').innerHTML = world.mission >= 2 ? 'RETURN TO MENU' : 'CONTINUE <b>↗</b>';
      $('#mission-summary').textContent = `${world.score} SIGNAL POINTS // OPERATOR EXFILTRATED`;
      if (world.mission < 2) {
        $('#mission-complete').classList.remove('hidden');
        document.exitPointerLock?.();
        localStorage.setItem('shadow-mission', String(Math.max(world.mission + 1, Number(localStorage.getItem('shadow-mission') || 0))));
        localStorage.setItem('shadow-checkpoint', JSON.stringify({ mission: world.mission + 1, stage: 0 }));
      } else {
        $('#mission-complete').classList.remove('hidden');
        document.exitPointerLock?.();
        localStorage.setItem('shadow-mission', '0');
        localStorage.setItem('shadow-checkpoint', JSON.stringify({ mission: 0, stage: 0 }));
      }
      return;
    }
    syncObjective();
    showMissionBanner(missionData[world.mission].objectives[world.stage], missionData[world.mission].story, 'OBJECTIVE UPDATE');
    populateEnemies(world.stage === 1 ? 5 : 3);
    toast(['', 'HOSTILE SIGNATURES // PURGE THE PATROL', 'UPLINK ACCESS // INTERACT WITH THE BEACON'][world.stage]);
    saveGame();
  }

  /* Next wave */
  function nextWave() {
    world.wave++;
    const incoming = Math.min(3 + world.wave, 9);
    $('#objective-text').textContent = `Survive wave ${world.wave} // ${incoming} hostiles`;
    $('#objective-kicker').textContent = `SURVIVAL // WAVE ${String(world.wave).padStart(2, '0')}`;
    populateEnemies(incoming);
    world.player.ammo = 24;
    world.player.reserve = Math.min(180, world.player.reserve + 24);
    world.player.health = Math.min(100, world.player.health + 12);
    updateHUD();
    showMissionBanner(`WAVE ${String(world.wave).padStart(2, '0')}`, `${incoming} hostile signatures inbound. Resupply authorized.`, 'SURVIVAL PROTOCOL');
    toast(`WAVE ${world.wave} INBOUND`);
  }

  /* Select weapon */
  function selectWeapon(i) {
    if (!world.player) return;
    world.player.weapon = i;
    updateHUD();
    toast(['K-17 ARC RIFLE SELECTED', 'LX-4 LUMEN DRIVER SELECTED', 'S-90 SABLE LANCE SELECTED'][i]);
  }

  /* Toast */
  function toast(text) {
    const el = $('#toast');
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2500);
  }

  /* Per-frame update */
  function update(dt) {
    updateKickDecay(dt);
  }

  /* Damage player */
  function damagePlayer(n) {
    if (world.mode === 'training') return;
    const p = world.player;
    const absorbed = Math.min(p.armor, n * 0.75);
    p.armor -= Math.abs(absorbed);
    p.health -= n - absorbed;
    p.health = Math.max(0, p.health);
    p.lastDamage = performance.now();
    updateHUD();
    $('#hud').classList.add('damaged');
    setTimeout(() => $('#hud').classList.remove('damaged'), 200);
    sound('hit');
    if (p.health <= 0) {
      let best = 0;
      if (world.mode === 'survival') {
        best = Number(localStorage.getItem('shadow-survival-best') || 0);
        if (world.score > best) {
          best = world.score;
          localStorage.setItem('shadow-survival-best', String(best));
        }
      }
      $('#death-summary').textContent = world.mode === 'survival' ? `SCORE ${world.score} // PERSONAL BEST ${best}` : `${world.score} SIGNAL POINTS // Checkpoint saved`;
      world.firing = false;
      $('#death').classList.remove('hidden');
      document.exitPointerLock?.();
    }
  }

  /* Initialize */
  initSettings();
  loadSettings();

  /* Return API */
  return {
    world,
    player,
    applyQuality,
    persistSettings,
    loadSettings,
    onResize,
    initSettings,
    begin,
    stopGame,
    pauseGame,
    resume,
    saveGame,
    loadCheckpoint,
    resetSettings,
    updateKickDecay,
    update,
    updateHUD,
    updateWaypoint,
    syncObjective,
    showMissionBanner,
    populateEnemies,
    makeEnemy,
    refreshEnemyBar,
    removeEnemy,
    clearEnemies,
    fire,
    reload,
    finishReload,
    interact,
    collectLoot,
    decoy,
    advanceStage,
    nextWave,
    selectWeapon,
    toast,
    damagePlayer
  };
}