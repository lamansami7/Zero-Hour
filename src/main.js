import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

import './style.css';

import { initScene } from './scene/scene.js';
import { initInput } from './input/input.js';
import { initGameState } from './game-state/game-state.js';
import { fire, reload, finishReload, interact, collectLoot, decoy, advanceStage, nextWave, removeEnemy, clearEnemies, populateEnemies } from './combat/combat.js';
import { updateEnemies } from './enemies.js';
import { initHUD } from './hud/hud.js';
import { initAudio } from './core/audio.js';
import { initSettings } from './core/settings.js';

const $ = (s) => document.querySelector(s);
const canvas = $('#game');

// --- Initialize subsystems ---
const { scene, renderer, camera, composer, bloomPass, hemiLight, moon, mats, boxGeo, sphereGeo, cylGeo, addBox, addLight, qualityRatios, applyQuality, shadowSizes, world, missionData } = initScene();

// Initialize modules
const gameState = initGameState({ scene, renderer, camera, composer, bloomPass, mats, boxGeo, sphereGeo, cylGeo, addBox, addLight, qualityRatios, applyQuality, shadowSizes, world, missionData });
const input = initInput(camera, renderer, canvas, gameState, $('#sensitivity'), $('#volume'), $('#quality'), $('#difficulty'), $('#reduce-motion'), $('#fullscreen-toggle'));
const hud = initHUD({ $, world: gameState.world, player: gameState.player });
const audio = initAudio(0.35);

// --- Game loop ---
let animateId = null;
const clock = new THREE.Clock();

function animate() {
  const dt = Math.min(clock.getDelta(), 0.04);

  // Update subsystems
  input.update(dt);
  gameState.update(dt);
  combatUpdate(dt);

  // Render
  composer.render();
  animateId = requestAnimationFrame(animate);
}

function combatUpdate(dt) {
  updateEnemies && updateEnemies(dt);
  // Shot cleanup: remove expired bolts
  for (let i = world.shots.length - 1; i >= 0; i--) {
    if (world.shots[i].life > 0) {
      world.shots[i].life -= dt;
    }
    if (world.shots[i].life <= 0) {
      scene.remove(world.shots[i]);
      world.shots.splice(i, 1);
    }
  }
}

// Start loop
animate();

// --- Module exports for UI access ---
window.addEventListener('resize', () => {
  gameState.onResize();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  if (bloomPass) {
    bloomPass.setSize(innerWidth, innerHeight);
  }
});

// UI Event Handlers (from original main.js)
$('#dismiss-training').onclick = () => $('#training-card').classList.add('hidden');
$('#continue-campaign').onclick = () => {
  if (world.mission >= 2) { stopGame(); return; }
  const next = world.mission + 1;
  $('#mission-complete').classList.add('hidden');
  begin('campaign', next);
};
$('#resume').onclick = input.resume;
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

function pauseGame() {
  if (!world.active || !$('#mission-complete').classList.contains('hidden') || !$('#death').classList.contains('hidden')) return;
  world.firing = false;
  $('#pause').classList.remove('hidden');
  document.exitPointerLock?.();
}

function resume() {
  $('#pause').classList.add('hidden');
  canvas.requestPointerLock?.();
}

function saveGame() {
  localStorage.setItem('shadow-checkpoint', JSON.stringify({ mission: world.mission, stage: world.stage }));
}

function loadCheckpoint() {
  try {
    const s = JSON.parse(localStorage.getItem('shadow-checkpoint'));
    if (s && s.mission < 3) {
      world.mission = s.mission;
      world.stage = s.stage || 0;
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