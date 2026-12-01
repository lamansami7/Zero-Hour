/* HUD Module for Zero Hour — DOM updates and UI state */

/* Initialize HUD module and return API object */
export function initHUD({ $, world, player, updateWaypoint }) {
  /* HUD initialization - can bind event listeners, set up initial state */
  return {
    updateHUD: function() { updateHUD(world, player); },
    updateWaypoint: function() { updateWaypoint(); }
  };
}

/* Update HUD elements from world state */
export function updateHUD(world, player) {
  // Health and armor
  $('#health-number').textContent = Math.ceil(player.health);
  $('#armor-number').textContent = Math.ceil(player.armor);
  $('#health-bar').style.width = `${player.health}%`;
  $('#armor-bar').style.width = `${player.armor / 60 * 100}%`;

  // Stamina
  $('#stamina-number').textContent = Math.ceil(player.stamina);
  $('#stamina-bar').style.width = `${player.stamina}%`;

  // Weapon and ammo
  const names = [
    ['FIELD ISSUE // PULSE', 'K-17', 'ARC RIFLE'],
    ['FIELD ISSUE // ENERGY', 'LX-4', 'LUMEN DRIVER'],
    ['FIELD ISSUE // PRECISION', 'S-90', 'SABLE LANCE']
  ];
  const w = player.weapon;
  $('#weapon-type').textContent = names[0][w];
  $('#weapon-name').innerHTML = `${names[1][w]} <span>${names[2][w]}</span>`;
  $('#ammo').textContent = String(player.ammo).padStart(2, '0');
  $('#reserve').textContent = String(player.reserve).padStart(3, '0');
  $('#ammo-state').textContent = world.reloading > 0 ? 'RECHARGING...' : 'CHARGE';

  // Heading / direction
  $('#heading').textContent = String(Math.round((THREE.MathUtils.radToDeg(world.yaw) + 360) % 360)).padStart(3, '0') + '°';

  // Mode and stats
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

  // HUD hit damage flash
  if (world.hitFlash) {
    $('#hud').classList.add('hit');
    setTimeout(() => $('#hud').classList.remove('hit'), 120);
  }

  // HUD damaged flash
  if (world.damageFlash) {
    $('#hud').classList.add('damaged');
    setTimeout(() => $('#hud').classList.remove('damaged'), 200);
  }
}

/* Update waypoint and interact prompt */
export function updateWaypoint(world, camera, objectiveMarker, lootCaches) {
  const el = $('#waypoint');
  const prompt = $('#interact-prompt');
  if (!world.active) return;

  // Find closest loot cache
  const cache = lootCaches.filter(c => !c.claimed)
    .map(c => ({ cache: c, d: Math.hypot(camera.position.x - c.x, camera.position.z - c.z) }))
    .sort((a, b) => a.d - b.d)[0];

  const objectiveDistance = objectiveMarker
    ? camera.position.distanceTo(objectiveMarker.getWorldPosition(new THREE.Vector3()))
    : Infinity;

  // Interact prompt
  if (cache && cache.d < 2.4) {
    prompt.textContent = 'PRESS F // FIELD CACHE';
    prompt.classList.remove('hidden');
  } else if (world.mode === 'campaign' && objectiveDistance < 3.1) {
    prompt.textContent = 'PRESS E // ACCESS RELAY';
    prompt.classList.remove('hidden');
  } else {
    prompt.classList.add('hidden');
  }

  // Waypoint visibility
  if (!objectiveMarker || world.mode === 'survival' || world.mode === 'training') {
    el.classList.add('hidden');
    return;
  }
  el.classList.remove('hidden');

  // Waypoint distance
  $('#waypoint-distance').textContent = objectiveDistance < 3.1 ? 'PRESS E' : Math.round(objectiveDistance) + ' M';

  // Objective distance text
  $('#objective-distance').textContent = objectiveDistance < 3.1 ? 'IN RANGE // PRESS E' : `SIGNAL // ${Math.round(objectiveDistance)} M`;

  // Waypoint position calculation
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

  // Arrow indicator
  const arrow = $('#waypoint-arrow');
  arrow.textContent = inside ? '⌖' : '▲';
  arrow.style.transform = inside ? '' : `rotate(${Math.atan2(px - w / 2, -(py - h / 2))}rad)`;
}

/* Update mission briefing */
export function updateMissionBrief(world, missionData) {
  const m = missionData[world.mission];
  $('#area-name').textContent = m.area;
  $('#mission-label').textContent = m.name;
  $('#objective-text').textContent = m.objectives[world.stage] || 'Mission complete';
  $('#objective-kicker').textContent = `PRIMARY OBJECTIVE // 0${world.stage + 1}`;
}