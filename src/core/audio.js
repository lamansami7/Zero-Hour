/* Audio module for Zero Hour */
let audioCtx = null;
let masterGain = null;
let ambienceSource = null;
let noiseBuffer = null;

const qualityRatios = { LOW: 1, MEDIUM: 1.2, HIGH: 1.5, ULTRA: 1.8, CINEMATIC: 2 };

function initAudio(volume = 0.5) {
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = volume;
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
  } catch (e) {}
}

function playSound(type, weaponIndex = 0) {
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
      o.frequency.setValueAtTime(72, now);
      o.frequency.exponentialRampToValueAtTime(48, now + 0.09);
      g.gain.setValueAtTime(0.022, now);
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
  } catch (e) {}
}

export { initAudio, playSound };