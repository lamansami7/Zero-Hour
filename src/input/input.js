/* Input Module for Zero Hour — keyboard, mouse, pointer lock, and settings integration */

/* Initialize input system */
export function initInput(camera, renderer, canvas, gameState, sensitivityCtrl, volumeCtrl, qualityCtrl, difficultyCtrl, reduceMotionCtrl, fullscreenCtrl) {
  const world = gameState.world;
  const player = gameState.player;
  let lastMouseMove = 0;

  /* Key state tracking */
  const keys = {};
  window.addEventListener('keydown', e => {
    keys[e.code] = true;
    if (e.code === 'Space' && !e.repeat) world.jumpQueued = true;
    if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
    if (e.code === 'Escape') {
      if ($('#settings-panel').classList.contains('open')) {
        $('#settings-panel').classList.remove('open');
        return;
      }
      if ($('#credits-panel').classList.contains('open')) {
        $('#credits-panel').classList.remove('open');
        return;
      }
      if (world.active) {
        if ($('#pause').classList.contains('hidden')) pauseGame();
        else resume();
      }
    }
    if (e.code === 'Enter' && !world.active) begin('campaign');
    if (e.code === 'KeyR' && world.active) reload();
    if (e.code === 'KeyE' && world.active) interact();
    if (e.code === 'KeyG' && world.active) decoy();
    if (e.code === 'KeyF' && world.active) collectLoot();
    if (e.code === 'Digit1') selectWeapon(0);
    if (e.code === 'Digit2') selectWeapon(1);
    if (e.code === 'Digit3') selectWeapon(2);
  });

  window.addEventListener('keyup', e => keys[e.code] = false);

  /* Mouse input */
  canvas.addEventListener('mousedown', e => {
    if (!world.active) return;
    if (document.pointerLockElement !== canvas) {
      canvas.requestPointerLock?.();
      return;
    }
    if (e.button === 0) {
      world.firing = true;
      fire();
    }
    if (e.button === 2) world.aim = true;
  });

  window.addEventListener('mouseup', e => {
    if (e.button === 0) world.firing = false;
    if (e.button === 2) world.aim = false;
  });

  window.addEventListener('blur', () => {
    world.firing = false;
    world.aim = false;
    for (const k in keys) keys[k] = false;
  });

  canvas.addEventListener('contextmenu', e => e.preventDefault());

  /* Pointer lock state */
  document.addEventListener('pointerlockchange', () => {
    if (world.active && !document.pointerLockElement && $('#pause').classList.contains('hidden') && $('#death').classList.contains('hidden') && $('#mission-complete').classList.contains('hidden')) {
      world.firing = false;
      pauseGame();
    }
  });

  /* Mouse movement — look controls */
  canvas.addEventListener('mousemove', e => {
    if (!world.active || document.pointerLockElement !== canvas) return;

    const sens = Number(sensitivityCtrl.value) * 0.0017;
    world.yaw -= e.movementX * sens;
    world.pitch -= e.movementY * sens;
    world.pitch = THREE.MathUtils.clamp(world.pitch, -1.35, 1.35);
  });

  /* Game state functions — these will be overridden by game-state module */
  window.pauseGame = function() {
    world.firing = false;
    $('#pause').classList.remove('hidden');
    document.exitPointerLock?.();
  };

  window.resume = function() {
    $('#pause').classList.add('hidden');
    canvas.requestPointerLock?.();
  };

  window.fire = function() {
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
  };

  window.reload = function() {
    if (world.reloading > 0 || world.player.ammo >= 24 || world.player.reserve <= 0) return;
    world.firing = false;
    world.reloading = 1.15;
    toast('ENERGY CELL RECHARGING');
    sound('ui');
    updateHUD();
  };

  window.finishReload = function() {
    const p = world.player;
    const n = Math.min(24 - p.ammo, p.reserve);
    p.ammo += n;
    p.reserve -= n;
    world.reloading = 0;
    updateHUD();
    sound('ui');
    toast('CELL RESEATED // READY');
  };

  window.interact = function() {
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
  };

  window.collectLoot = function() {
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
  };

  window.decoy = function() {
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
  };

  window.advanceStage = function() {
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
  };

  window.nextWave = function() {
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
  };

  window.selectWeapon = function(i) {
    if (!world.player) return;
    world.player.weapon = i;
    updateHUD();
    toast(['K-17 ARC RIFLE SELECTED', 'LX-4 LUMEN DRIVER SELECTED', 'S-90 SABLE LANCE SELECTED'][i]);
  };

  window.toast = function(text) {
    const el = $('#toast');
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2500);
  };

  window.toast = toast; // alias

  window.syncObjective = function() {
    const m = missionData[world.mission];
    $('#area-name').textContent = m.area;
    $('#mission-label').textContent = m.name;
    $('#objective-text').textContent = m.objectives[world.stage] || 'Mission complete';
    $('#objective-kicker').textContent = `PRIMARY OBJECTIVE // 0${world.stage + 1}`;
    createBeacon();
  };

  window.showMissionBanner = function(title, story, kicker = 'NOVA-7 // FIELD BRIEF') {
    const el = $('#mission-banner');
    $('#banner-title').textContent = title;
    $('#banner-story').textContent = story;
    $('#banner-kicker').textContent = kicker;
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = 'briefIn .55s ease-out forwards';
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => { el.style.opacity = '0'; }, 5200);
  };

  window.populateEnemies = function(count, training) {
    clearEnemies();
    for (let i = 0; i < count; i++) {
      const z = -18 - i * 7 - Math.random() * 5;
      const x = (Math.random() > 0.5 ? 1 : -1) * (1.55 + Math.random() * 2.25);
      makeEnemy(x, z, training);
    }
  };

  window.makeEnemy = makeEnemy;
  window.refreshEnemyBar = refreshEnemyBar;
  window.removeEnemy = removeEnemy;

  /* Start audio on first user interaction if not already started */
  function ensureAudio() {
    try {
      if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        masterGain = audioCtx.createGain();
        masterGain.gain.value = 0.35;
        masterGain.connect(audioCtx.destination);

        noiseBuffer = audioCtx.createBuffer(1, audioCtx.sampleRate * 2, audioCtx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.35;

        const noise = audioCtx.createBufferSource();
        noise.buffer = noiseBuffer;
        noise.loop = true;
        const filter = audioCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 510;
        const wind = audioCtx.createGain();
        wind.gain.value = 0.08;
        noise.connect(filter);
        filter.connect(wind);
        wind.connect(masterGain);
        noise.start();

        const humOsc = audioCtx.createOscillator();
        const humGain = audioCtx.createGain();
        humOsc.type = 'sine';
        humOsc.frequency.value = 47;
        humGain.gain.value = 0.012;
        humOsc.connect(humGain);
        humGain.connect(masterGain);
        humOsc.start();
      }
      if (audioCtx.state === 'suspended') audioCtx.resume();
    } catch { }
  }

  function startAudio() { ensureAudio(); }

  function sound(type, weaponIndex = 0) {
    ensureAudio();
    if (!audioCtx) return;
    try {
      const now = audioCtx.currentTime;
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.connect(g);
      g.connect(masterGain);

      if (type === 'shot') {
        const freq = [175, 255, 105][weaponIndex] || 175;
        o.type = weaponIndex === 2 ? 'triangle' : 'sawtooth';
        o.frequency.setValueAtTime(freq, now);
        o.frequency.exponentialRampToValueAtTime(freq * 0.28, now + 0.18);
        g.gain.setValueAtTime(0.16, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        o.start();
        o.stop(now + 0.23);
        if (noiseBuffer) {
          const n = audioCtx.createBufferSource();
          const ng = audioCtx.createGain();
          n.buffer = noiseBuffer;
          ng.gain.setValueAtTime(0.07, now);
          ng.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
          n.connect(ng);
          ng.connect(masterGain);
          n.start(now);
          n.stop(now + 0.06);
        }
      } else if (type === 'hit') {
        o.type = 'triangle';
        o.frequency.setValueAtTime(840, now);
        o.frequency.exponentialRampToValueAtTime(180, now + 0.1);
        g.gain.setValueAtTime(0.09, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        o.start();
        o.stop(now + 0.14);
      } else if (type === 'step') {
        o.type = 'triangle';
        o.frequency.setValueAtTime(world.crouch ? 72 : 110, now);
        o.frequency.exponentialRampToValueAtTime(48, now + 0.09);
        g.gain.setValueAtTime(world.crouch ? 0.022 : 0.04, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        o.start();
        o.stop(now + 0.12);
      } else if (type === 'alert') {
        o.type = 'sine';
        o.frequency.setValueAtTime(640, now);
        o.frequency.exponentialRampToValueAtTime(360, now + 0.28);
        g.gain.setValueAtTime(0.045, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        o.start();
        o.stop(now + 0.31);
      } else if (type === 'enemy') {
        o.type = 'square';
        o.frequency.setValueAtTime(130, now);
        o.frequency.exponentialRampToValueAtTime(75, now + 0.12);
        g.gain.setValueAtTime(0.03, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        o.start();
        o.stop(now + 0.16);
      } else {
        o.type = 'sine';
        o.frequency.setValueAtTime(440, now);
        o.frequency.exponentialRampToValueAtTime(780, now + 0.12);
        g.gain.setValueAtTime(0.08, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
        o.start();
        o.stop(now + 0.27);
      }
    } catch { }
  }

  function toast(text) {
    const el = $('#toast');
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2500);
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

  /* Pause */
  function pauseGame() { if (!world.active || !$('#mission-complete').classList.contains('hidden') || !$('#death').classList.contains('hidden')) return; world.firing = false; $('#pause').classList.remove('hidden'); document.exitPointerLock?.(); }

  /* Resume */
  function resume() { $('#pause').classList.add('hidden'); canvas.requestPointerLock?.(); }

  /* Save */
  function saveGame() { localStorage.setItem('shadow-checkpoint', JSON.stringify({ mission: world.mission, stage: world.stage })); }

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

  /* UI event handlers */
  $('#dismiss-training').onclick = () => $('#training-card').classList.add('hidden');
  $('#continue-campaign').onclick = () => {
    if (world.mission >= 2) { stopGame(); return; }
    const next = world.mission + 1;
    $('#mission-complete').classList.add('hidden');
    begin('campaign', next);
  };
  $('#resume').onclick = resume;
  $('#restart').onclick = () => begin(world.mode, world.mission, world.mode === 'campaign' ? world.stage : 0);
  $('#retry').onclick = () => begin(world.mode, world.mission, world.mode === 'campaign' ? world.stage : 0);
  $('#return-menu').onclick = stopGame;
  $('#return-menu-complete').onclick = stopGame;
  $('#return-menu-death').onclick = stopGame;

  $('#settings-open').onclick = () => $('#settings-panel').classList.add('open');
  $('#pause-settings').onclick = () => $('#settings-panel').classList.add('open');
  $('#settings-close').onclick = () => $('#settings-panel').classList.remove('open');
  $('#credits-open').onclick = () => $('#credits-panel').classList.add('open');
  $('#credits-close').onclick = () => $('#credits-panel').classList.remove('open');
  $('#exit-game').onclick = () => { window.alert('This browser build runs in a tab. Close the tab to exit.'); };

  $('#begin-campaign').onclick = () => { loadCheckpoint(); begin('campaign', world.mission, world.stage); };
  $('#begin-training').onclick = () => begin('training');
  $('#begin-survival').onclick = () => begin('survival');

  document.querySelectorAll('[data-mode]').forEach(b => {
    b.onclick = () => {
      if (b.dataset.mode === 'campaign') { loadCheckpoint(); begin('campaign', world.mission, world.stage); }
      else begin(b.dataset.mode, world.mission, 0);
    }
  });

  /* Initial audio setup */
  startAudio();

  return { keys, world, player, sound, toast, begin, stopGame, pauseGame, resume, fire, reload, finishReload, interact, collectLoot, decoy, advanceStage, nextWave, selectWeapon, syncObjective, showMissionBanner, populateEnemies, makeEnemy, refreshEnemyBar, removeEnemy };
}