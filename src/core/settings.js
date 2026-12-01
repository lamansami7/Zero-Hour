/* Settings and Quality Presets Module for Zero Hour */
const qualityRatios = { LOW: 1, MEDIUM: 1.2, HIGH: 1.5, ULTRA: 1.8, CINEMATIC: 2 };

/* Apply quality preset to the renderer and post-processing */
export function applyQuality(quality, ratio, renderer, composer, bloomPass, moon, shadowSizes) {
  const ratioValue = Math.min(devicePixelRatio, qualityRatios[quality] || 1.5);
  renderer.setPixelRatio(ratioValue);
  renderer.setSize(innerWidth, innerHeight);
  composer.setPixelRatio(ratioValue);
  composer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = quality !== 'LOW';
  renderer.shadowMap.type = quality === 'CINEMATIC' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  moon.shadow.mapSize.set(shadowSizes[quality] || shadowSizes.MEDIUM, shadowSizes[quality] || shadowSizes.MEDIUM);
  if (moon.shadow.map) { moon.shadow.map.dispose(); moon.shadow.map = null; }
  let postFX = !['LOW', 'MEDIUM'].includes(quality);
  bloomPass.strength = quality === 'CINEMATIC' ? 0.62 : quality === 'ULTRA' ? 0.48 : 0.32;
  bloomPass.threshold = quality === 'CINEMATIC' ? 0.72 : 0.84;
  bloomPass.radius = quality === 'CINEMATIC' ? 0.55 : 0.32;
  renderer.toneMappingExposure = quality === 'LOW' ? 0.98 : quality === 'CINEMATIC' ? 1.22 : 1.12;
  return postFX;
}

/* Persist settings to localStorage */
export function persistSettings(quality, sensitivity, volume, difficulty, reduceMotion, fullscreen) {
  const data = {
    sensitivity: sensitivity,
    volume: volume,
    quality: quality,
    difficulty: difficulty,
    reduceMotion: reduceMotion,
    fullscreen: fullscreen
  };
  localStorage.setItem('shadow-settings', JSON.stringify(data));
}

/* Load settings from localStorage */
export function loadSettings() {
  let data = {};
  try {
    data = JSON.parse(localStorage.getItem('shadow-settings') || '{}');
  } catch { }
  return {
    sensitivity: data.sensitivity !== undefined ? data.sensitivity : 1.0,
    volume: data.volume !== undefined ? data.volume : 0.5,
    quality: data.quality && qualityRatios[data.quality] ? data.quality : 'MEDIUM',
    difficulty: data.difficulty || 'story',
    reduceMotion: data.reduceMotion !== undefined ? data.reduceMotion : false,
    fullscreen: data.fullscreen !== undefined ? data.fullscreen : false
  };
}

/* Initialize settings event listeners */
export function initSettings(masterGain, audioCtx, $) {
  /* Volume control */
  $('#volume').addEventListener('input', e => {
    if (masterGain) masterGain.gain.setTargetAtTime(Number(e.target.value), audioCtx.currentTime, 0.04);
    e.target.nextElementSibling.value = Math.round(e.target.value * 100) + '%';
    persistSettings();
  });

  /* Sensitivity control */
  $('#sensitivity').addEventListener('input', e => {
    e.target.nextElementSibling.value = Number(e.target.value).toFixed(1);
    persistSettings();
  });

  /* Quality preset change */
  $('#quality').addEventListener('change', () => {
    applyQuality($('#quality').value, ratio, renderer, composer, bloomPass, moon, shadowSizes);
    persistSettings();
  });

  /* Difficulty change */
  $('#difficulty').addEventListener('change', persistSettings);

  /* Reduce motion toggle */
  $('#reduce-motion').addEventListener('change', e => {
    document.documentElement.classList.toggle('reduce-motion', e.target.checked);
    persistSettings();
  });

  /* Fullscreen toggle */
  $('#fullscreen-toggle').addEventListener('change', e => {
    if (e.target.checked) document.documentElement.requestFullscreen?.();
    else if (document.fullscreenElement) document.exitFullscreen?.();
    persistSettings();
  });

  /* Fullscreen state change */
  document.addEventListener('fullscreenchange', () => {
    $('#fullscreen-toggle').checked = !!document.fullscreenElement;
  });
}