/**
 * Menginisialisasi Web Audio API untuk analisis volume dan efek suara (bass boost + echo).
 * @param {MediaStream} stream - MediaStream dari mikrofon.
 * @returns {Object} Kumpulan node audio dan stream output terproses untuk rekaman.
 */
export function initAudioFx(stream) {
  const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }

  const source = audioCtx.createMediaStreamSource(stream);

  // Analyser untuk membaca intensitas volume suara
  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 256;

  // Jalur suara normal (dry)
  const dryGain = audioCtx.createGain();
  dryGain.gain.value = 1.0;

  // Gate input ke rantai efek agar ekor gema (echo tail) tetap memudar alami setelah teriak berhenti
  const fxInputGain = audioCtx.createGain();
  fxInputGain.gain.value = 0.0;

  // Jalur suara efek power-up (penebalan bass + pemangkasan frekuensi tinggi agar lebih berat)
  const bassFilter = audioCtx.createBiquadFilter();
  bassFilter.type = "lowshelf";
  bassFilter.frequency.value = 280;
  bassFilter.gain.value = 18;

  const warmFilter = audioCtx.createBiquadFilter();
  warmFilter.type = "lowpass";
  warmFilter.frequency.value = 1400;
  warmFilter.Q.value = 1.2;

  const wetOutGain = audioCtx.createGain();
  wetOutGain.gain.value = 1.15;

  // Rantai echo / delay dengan umpan balik hangat
  const delayNode = audioCtx.createDelay(1.0);
  delayNode.delayTime.value = 0.22;

  const echoDampFilter = audioCtx.createBiquadFilter();
  echoDampFilter.type = "lowpass";
  echoDampFilter.frequency.value = 1200;

  const feedbackGain = audioCtx.createGain();
  feedbackGain.gain.value = 0.42;

  const echoOutGain = audioCtx.createGain();
  echoOutGain.gain.value = 0.75;

  // Kompresor ringan di output agar suara teriak + bass boost tidak pecah/clipping
  const compressor = audioCtx.createDynamicsCompressor();
  compressor.threshold.value = -24;
  compressor.knee.value = 12;
  compressor.ratio.value = 6;
  compressor.attack.value = 0.005;
  compressor.release.value = 0.15;

  // Routing node audio
  source.connect(analyser);
  source.connect(dryGain);
  source.connect(fxInputGain);

  fxInputGain.connect(bassFilter);
  bassFilter.connect(warmFilter);
  warmFilter.connect(wetOutGain);

  // Loop delay: warmFilter -> delay -> echoDamp -> feedback -> delay
  warmFilter.connect(delayNode);
  delayNode.connect(echoDampFilter);
  echoDampFilter.connect(feedbackGain);
  feedbackGain.connect(delayNode);
  echoDampFilter.connect(echoOutGain);

  // Gabungkan jalur dry, wet langsung, dan echo ke kompresor
  dryGain.connect(compressor);
  wetOutGain.connect(compressor);
  echoOutGain.connect(compressor);

  // Output gabungan untuk direkam oleh MediaRecorder
  const recordDest = audioCtx.createMediaStreamDestination();
  compressor.connect(recordDest);

  // Output opsional ke speaker (untuk monitoring via headset)
  const monitorGain = audioCtx.createGain();
  monitorGain.gain.value = 0.0;
  compressor.connect(monitorGain);
  monitorGain.connect(audioCtx.destination);

  // Jalur sound effect Super Saiyan (terdengar di speaker & ikut terekam ke video)
  const sfxGain = audioCtx.createGain();
  sfxGain.gain.value = 0.65;
  sfxGain.connect(recordDest);
  sfxGain.connect(audioCtx.destination);

  const fxState = {
    audioCtx,
    analyser,
    dryGain,
    fxInputGain,
    monitorGain,
    sfxGain,
    sfxBuffers: { 1: null, 2: null },
    activeSfxSource: null,
    currentLevel: 0,
    charge: 0,
    holdUntilTime: 0,
    isFadingOut: false,
    fadeStopTimer: null,
    processedStream: recordDest.stream
  };

  const loadSfx = (url, levelKey) => {
    fetch(url)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((buf) => (buf ? audioCtx.decodeAudioData(buf) : null))
      .then((decoded) => {
        fxState.sfxBuffers[levelKey] = decoded;
      })
      .catch(() => {});
  };

  loadSfx("./assets/saiyan.mp3", 1);
  loadSfx("./assets/supersaiyangod.mp3", 2);

  return fxState;
}

/**
 * Menghitung rata-rata amplitudo volume suara dari mikrofon (skala 0 - 255).
 * @param {AnalyserNode} analyser - Node analyser Web Audio API.
 * @returns {number} Nilai rata-rata volume saat ini.
 */
export function getAudioVolume(analyser) {
  const dataArray = new Uint8Array(analyser.frequencyBinCount);
  analyser.getByteFrequencyData(dataArray);
  let sum = 0;
  for (let i = 0; i < dataArray.length; i++) {
    sum += dataArray[i];
  }
  return sum / dataArray.length;
}

/**
 * Mengaktifkan atau menonaktifkan efek suara berat & gema secara halus.
 * @param {Object} fxState - Objek state dari initAudioFx.
 * @param {boolean} isActive - Status aktif mode aura/ekspresi.
 */
export function setPowerUpAudio(fxState, isActive) {
  const now = fxState.audioCtx.currentTime;
  fxState.fxInputGain.gain.setTargetAtTime(isActive ? 1.0 : 0.0, now, 0.04);
  fxState.dryGain.gain.setTargetAtTime(isActive ? 0.25 : 1.0, now, 0.05);
}

function startSfxBuffer(fxState, level) {
  const { audioCtx, sfxGain, sfxBuffers } = fxState;
  const buffer = sfxBuffers[level];
  if (!buffer) return;

  if (fxState.activeSfxSource) {
    try {
      fxState.activeSfxSource.stop();
    } catch {}
    fxState.activeSfxSource = null;
  }

  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }

  const src = audioCtx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  src.connect(sfxGain);
  fxState.activeSfxSource = src;
  src.onended = () => {
    if (fxState.activeSfxSource === src) {
      fxState.activeSfxSource = null;
    }
  };
  src.start();
}

/**
 * Mengatur sistem level (0: Base, 1: Super Saiyan, 2: Super Saiyan God) beserta sound effect:
 * - Level 1 & Level 2 bertahan minimal 1 kali putaran penuh sound effect.
 * - Looping otomatis selama pengguna masih berteriak.
 * - Naik ke Level 2 (Super Saiyan God) saat teriakan mengisi penuh bar energi.
 * - Fade out perlahan saat pengguna berhenti berteriak setelah putaran minimal selesai.
 * @param {Object} fxState - Objek state dari initAudioFx.
 * @param {boolean} isScreaming - True jika volume suara >= ambang batas.
 * @param {number} dtMs - Delta waktu antarframe dalam milidetik.
 * @param {number} volume - Tingkat volume mikrofon saat ini.
 * @returns {{ level: number, charge: number }} Level transformasi aktif dan progres pengisian.
 */
export function setPowerUpSfx(fxState, isScreaming, dtMs = 16.6, volume = 0) {
  const { audioCtx, sfxGain, sfxBuffers } = fxState;
  const now = audioCtx.currentTime;
  const durationFor = (lvl) => (sfxBuffers[lvl] ? sfxBuffers[lvl].duration : 5.0);

  if (isScreaming) {
    if (fxState.fadeStopTimer !== null) {
      clearTimeout(fxState.fadeStopTimer);
      fxState.fadeStopTimer = null;
    }
    fxState.isFadingOut = false;
    sfxGain.gain.setTargetAtTime(0.65, now, 0.03);

    if (fxState.currentLevel === 0) {
      fxState.currentLevel = 1;
      fxState.charge = 0;
      fxState.holdUntilTime = now + durationFor(1);
      startSfxBuffer(fxState, 1);
    } else if (fxState.currentLevel === 1) {
      const loudnessBoost = 1 + Math.min(0.45, Math.max(0, (volume - 35) * 0.01));
      fxState.charge = Math.min(1, fxState.charge + (dtMs / 4500) * loudnessBoost);

      if (fxState.charge >= 1) {
        fxState.currentLevel = 2;
        fxState.holdUntilTime = now + durationFor(2);
        startSfxBuffer(fxState, 2);
      } else if (!fxState.activeSfxSource && sfxBuffers[1]) {
        startSfxBuffer(fxState, 1);
      } else if (fxState.activeSfxSource) {
        fxState.activeSfxSource.loop = true;
      }
    } else if (fxState.currentLevel === 2) {
      if (!fxState.activeSfxSource && sfxBuffers[2]) {
        startSfxBuffer(fxState, 2);
      } else if (fxState.activeSfxSource) {
        fxState.activeSfxSource.loop = true;
      }
    }

    return { level: fxState.currentLevel, charge: fxState.charge };
  }

  if (fxState.currentLevel === 0) {
    fxState.charge = Math.max(0, fxState.charge - dtMs / 2500);
    return { level: 0, charge: fxState.charge };
  }

  // Pertahankan minimal 1 putaran penuh sound effect level saat ini sebelum boleh fade out
  if (now < fxState.holdUntilTime) {
    if (fxState.activeSfxSource) {
      fxState.activeSfxSource.loop = false;
    }
    return { level: fxState.currentLevel, charge: fxState.charge };
  }

  // Putaran minimal selesai dan user sudah tidak berteriak -> mulai fade out perlahan
  fxState.currentLevel = 0;
  fxState.charge = 0;

  if (fxState.activeSfxSource && !fxState.isFadingOut) {
    fxState.isFadingOut = true;
    const activeSrc = fxState.activeSfxSource;
    activeSrc.loop = false;
    sfxGain.gain.setTargetAtTime(0.0, now, 0.35);

    fxState.fadeStopTimer = setTimeout(() => {
      fxState.fadeStopTimer = null;
      fxState.isFadingOut = false;
      if (fxState.activeSfxSource === activeSrc) {
        try {
          activeSrc.stop();
        } catch {}
        fxState.activeSfxSource = null;
      }
    }, 1150);
  }

  return { level: 0, charge: 0 };
}