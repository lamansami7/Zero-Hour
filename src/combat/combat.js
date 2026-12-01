/* Combat Module for Zero Hour — shooting, reloading, hit detection, and progression */

export function fire(world, camera, muzzleFlash, player, weaponRigs, sound, updateHUD, toast) {
  const p = world.player;
  const cost = [1, 2, 3][p.weapon];
  if (!world.active || world.reloading > 0 || world.fireCooldown > 0) return;
  if (p.ammo < cost) {
    sound('empty');
    world.firing = false;
    return toast('ENERGY CELL EMPTY // PRESS R');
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
        setTimeout(() => { if (world.active && world.mode === 'campaign' && world.stage === 1) advanceStage(world); }, 500);
      if (world.mode === 'survival' && world.enemies.length === 0) world.spawnTimer = 0;
      if (world.mode === 'training' && world.enemies.length === 0)
        setTimeout(() => { if (world.active && world.mode === 'training' && world.enemies.length === 0) {
          populateEnemies(3);
          toast('NEXT DRILL // THREE TARGETS');
        }}, 1100);
    }
  }

  // Bolt projectile
  const dir = camera.getWorldDirection(new THREE.Vector3());
  const bolt = new THREE.Mesh(sphereGeo, mats.blue);
  bolt.scale.setScalar(.045);
  bolt.position.copy(camera.position).addScaledVector(dir, .7);
  bolt.userData = { vel: dir.multiplyScalar(55), life: .34 };
  scene.add(bolt);
  world.shots.push(bolt);
}

export function reload(world, sound, updateHUD, toast) {
  if (world.reloading > 0 || world.player.ammo >= 24 || world.player.reserve <= 0) return;
  world.firing = false;
  world.reloading = 1.15;
  toast('ENERGY CELL RECHARGING');
  sound('ui');
  updateHUD();
}

export function finishReload(world, player, sound, updateHUD, toast) {
  const p = world.player;
  const n = Math.min(24 - p.ammo, p.reserve);
  p.ammo += n;
  p.reserve -= n;
  world.reloading = 0;
  updateHUD();
  sound('ui');
  toast('CELL RESEATED // READY');
}

export function interact(world, sound, toast, objectiveMarker, lootCaches, advanceStage) {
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

export function collectLoot(world, sound, updateHUD, toast, lootCaches) {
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

export function decoy(world, sound, toast, enemies, decoyBeacon, decoyPosition) {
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
  for (const e of enemies) {
    e.userData.mode = 'search';
    e.userData.alerted = true;
    e.userData.timer = 6;
    e.userData.lastSeen = world.decoyPosition.clone();
    e.userData.distracted = 6;
  }
}

export function advanceStage(world, missionData, lootCaches, saveGame, toast, showMissionBanner, populateEnemies) {
  world.stage++;
  if (world.mode === 'campaign' && world.mission === 2 && world.stage >= 2 && world.enemies.length === 0) {
    world.gateOpen = true;
    sound('ui');
    toast('BLACKSITE ACCESS GRANTED // BLAST DOOR OPEN');
  }
  if (world.mode === 'survival') {
    nextWave(world, populateEnemies, updateHUD, showMissionBanner, toast);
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
  syncObjective(world, missionData);
  showMissionBanner(missionData[world.mission].objectives[world.stage], missionData[world.mission].story, 'OBJECTIVE UPDATE');
  populateEnemies(world.stage === 1 ? 5 : 3);
  toast(['', 'HOSTILE SIGNATURES // PURGE THE PATROL', 'UPLINK ACCESS // INTERACT WITH THE BEACON'][world.stage]);
  saveGame();
}

export function nextWave(world, populateEnemies, updateHUD, showMissionBanner, toast) {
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

export function removeEnemy(e) {
  scene.remove(e);
  e.userData.ring?.geometry.dispose();
  e.userData.healthTexture?.dispose();
  e.userData.healthSprite?.material.dispose();
}

export function clearEnemies() {
  for (const e of world.enemies) removeEnemy(e);
  world.enemies = [];
}

export function populateEnemies(count, training) {
  clearEnemies();
  for (let i = 0; i < count; i++) {
    const z = -18 - i * 7 - Math.random() * 5;
    const x = (Math.random() > 0.5 ? 1 : -1) * (1.55 + Math.random() * 2.25);
    makeEnemy(x, z, training);
  }
}