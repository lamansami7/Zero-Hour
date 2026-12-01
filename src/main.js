import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

import './style.css';

import { initScene } from './scene/scene.js';
import { initInput } from './input/input.js';
import { initGameState } from './game-state/game-state.js';
import { fire, reload, finishReload, interact, collectLoot, decoy, advanceStage, nextWave, removeEnemy, clearEnemies, populateEnemies } from './combat/combat.js';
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
  combat.updateEnemies && combat.updateEnemies(dt);
  combat.updateShots && combat.updateShots(dt);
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