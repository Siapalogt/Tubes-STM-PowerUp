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

  // Penguat awal mikrofon agar suara pengguna selalu lebih dominan dibanding sound effect aura
  const micGain = audioCtx.createGain();
  micGain.gain.value = 1.45;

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
  source.connect(micGain);
  micGain.connect(dryGain);
  micGain.connect(fxInputGain);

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

  // Jalur sound effect Super Saiyan dengan audio ducking otomatis saat user berbicara/teriak
  const sfxGain = audioCtx.createGain();
  sfxGain.gain.value = 1.0;

  const sfxDuckGain = audioCtx.createGain();
  sfxDuckGain.gain.value = 1.0;
  sfxGain.connect(sfxDuckGain);

  const sfxRecordGain = audioCtx.createGain();
  sfxRecordGain.gain.value = 0.24;
  sfxDuckGain.connect(sfxRecordGain);
  sfxRecordGain.connect(recordDest);

  const sfxSpeakerGain = audioCtx.createGain();
  sfxSpeakerGain.gain.value = 0.12;
  sfxDuckGain.connect(sfxSpeakerGain);
  sfxSpeakerGain.connect(audioCtx.destination);

  const fxState = {
    audioCtx,
    analyser,
    dryGain,
    fxInputGain,
    monitorGain,
    sfxGain,
    sfxDuckGain,
    sfxSpeakerGain,
    sfxBuffers: { 1: null, 2: null },
    activeSfxSource: null,
    currentLevel: 0,
    charge: 0,
    holdUntilTime: 0,
    holdDuration: 5.0,
    cooldownUntilTime: 0,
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
 * Menghitung intensitas volume suara vokal dari mikrofon (skala 0 - 255).
 * Menggabungkan energi frekuensi vokal (~0 - 6.7 kHz) dan RMS domain waktu
 * agar teriakan panjang/sustain ("aaaaaaaa") terbaca stabil tanpa turun.
 * @param {AnalyserNode} analyser - Node analyser Web Audio API.
 * @returns {number} Nilai volume saat ini (0 - 255).
 */
export function getAudioVolume(analyser) {
  const freqData = new Uint8Array(analyser.frequencyBinCount);
  analyser.getByteFrequencyData(freqData);
  const vocalBins = Math.min(36, freqData.length);
  let freqSum = 0;
  for (let i = 1; i < vocalBins; i++) {
    freqSum += freqData[i];
  }
  const vocalAvg = freqSum / Math.max(1, vocalBins - 1);

  const timeData = new Uint8Array(analyser.fftSize);
  analyser.getByteTimeDomainData(timeData);
  let sqSum = 0;
  for (let i = 0; i < timeData.length; i++) {
    const norm = (timeData[i] - 128) / 128;
    sqSum += norm * norm;
  }
  const rmsScaled = Math.min(255, Math.sqrt(sqSum / timeData.length) * 260);

  return 0.65 * vocalAvg + 0.35 * rmsScaled;
}

/**
 * Mengaktifkan atau menonaktifkan efek suara berat & gema secara halus.
 * @param {Object} fxState - Objek state dari initAudioFx.
 * @param {boolean} isActive - Status aktif mode aura/ekspresi.
 */
export function setPowerUpAudio(fxState, isActive) {
  const now = fxState.audioCtx.currentTime;
  fxState.fxInputGain.gain.setTargetAtTime(isActive ? 1.0 : 0.0, now, 0.04);
  fxState.dryGain.gain.setTargetAtTime(isActive ? 0.35 : 1.0, now, 0.05);
}

/**
 * Mengecilkan volume sound effect aura secara halus (audio ducking) saat pengguna
 * berbicara atau berteriak agar suara pengguna tetap lebih jelas dan dominan.
 * @param {Object} fxState - Objek state dari initAudioFx.
 * @param {boolean} isVoicePresent - True jika suara pengguna sedang terdeteksi.
 */
export function setSfxDucking(fxState, isVoicePresent) {
  const now = fxState.audioCtx.currentTime;
  const target = isVoicePresent ? 0.32 : 1.0;
  const timeConstant = isVoicePresent ? 0.06 : 0.25;
  fxState.sfxDuckGain.gain.setTargetAtTime(target, now, timeConstant);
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
 * Mengatur sistem level hybrid (0: Base, 1: Super Saiyan, 2: Super Saiyan God) beserta sound effect:
 * - Level 1: bertahan minimal 1 putaran saiyan.mp3, looping saat teriak, mengisi bar menuju Level 2.
 * - Level 2 (Hybrid): durasi penuh (~5 detik) terus di-reset selama pengguna masih berteriak,
 *   dan baru mulai berkurang hingga habis lalu fade out perlahan ketika pengguna berhenti teriak.
 * - Cooldown singkat (~1 detik) saat power down agar tidak langsung terpicu ulang saat transisi.
 * @param {Object} fxState - Objek state dari initAudioFx.
 * @param {boolean} isScreaming - True jika suara melewati ambang teriak/sustain.
 * @param {number} dtMs - Delta waktu antarframe dalam milidetik.
 * @param {number} volume - Tingkat volume mikrofon saat ini.
 * @returns {{ level: number, charge: number, holdRatio: number }} Status level, progres charge, dan sisa hold minimal.
 */
export function setPowerUpSfx(fxState, isScreaming, dtMs = 16.6, volume = 0) {
  const { audioCtx, sfxGain, sfxBuffers } = fxState;
  const now = audioCtx.currentTime;
  const durationFor = (lvl) => (sfxBuffers[lvl] ? sfxBuffers[lvl].duration : 5.0);
  const getHoldRatio = () => {
    if (fxState.currentLevel === 0) return 0;
    const remaining = Math.max(0, fxState.holdUntilTime - now);
    return Math.min(1, remaining / Math.max(0.1, fxState.holdDuration));
  };

  if (isScreaming) {
    // Tunggu cooldown power-down selesai sebelum masuk Level 1 lagi dari Base Form
    if (fxState.currentLevel === 0 && now < fxState.cooldownUntilTime) {
      return { level: 0, charge: 0, holdRatio: 0 };
    }

    if (fxState.fadeStopTimer !== null) {
      clearTimeout(fxState.fadeStopTimer);
      fxState.fadeStopTimer = null;
    }
    fxState.isFadingOut = false;
    sfxGain.gain.setTargetAtTime(1.0, now, 0.03);

    if (fxState.currentLevel === 0) {
      fxState.currentLevel = 1;
      fxState.charge = 0;
      fxState.holdDuration = durationFor(1);
      fxState.holdUntilTime = now + fxState.holdDuration;
      startSfxBuffer(fxState, 1);
    } else if (fxState.currentLevel === 1) {
      const loudnessBoost = 1 + Math.min(0.45, Math.max(0, (volume - 35) * 0.01));
      fxState.charge = Math.min(1, fxState.charge + (dtMs / 3500) * loudnessBoost);
      // Selama masih berteriak di Level 1, perpanjang buffer tahan minimal 2.5 detik ke depan
      // agar berhenti sebentar untuk tarik napas tidak membuat Level 1 langsung shutdown
      fxState.holdUntilTime = Math.max(fxState.holdUntilTime, now + 2.5);

      if (fxState.charge >= 1) {
        fxState.currentLevel = 2;
        fxState.holdDuration = durationFor(2);
        fxState.holdUntilTime = now + fxState.holdDuration;
        startSfxBuffer(fxState, 2);
      } else if (!fxState.activeSfxSource && sfxBuffers[1]) {
        startSfxBuffer(fxState, 1);
      } else if (fxState.activeSfxSource) {
        fxState.activeSfxSource.loop = true;
      }
    } else if (fxState.currentLevel === 2) {
      // Selama pengguna masih berteriak, reset durasi Level 2 agar bar tetap penuh 100%
      fxState.holdDuration = durationFor(2);
      fxState.holdUntilTime = now + fxState.holdDuration;
      if (!fxState.activeSfxSource && sfxBuffers[2]) {
        startSfxBuffer(fxState, 2);
      } else if (fxState.activeSfxSource) {
        fxState.activeSfxSource.loop = true;
      }
    }

    return { level: fxState.currentLevel, charge: fxState.charge, holdRatio: getHoldRatio() };
  }

  if (fxState.currentLevel === 0) {
    fxState.charge = Math.max(0, fxState.charge - dtMs / 2500);
    return { level: 0, charge: fxState.charge, holdRatio: 0 };
  }

  // Pertahankan selama sisa durasi hold masih ada (jeda napas Level 1 & hitungan mundur Level 2)
  if (now < fxState.holdUntilTime) {
    const activeLvl = fxState.currentLevel;
    if (!fxState.activeSfxSource && sfxBuffers[activeLvl]) {
      startSfxBuffer(fxState, activeLvl);
    } else if (fxState.activeSfxSource) {
      fxState.activeSfxSource.loop = true;
    }
    return { level: fxState.currentLevel, charge: fxState.charge, holdRatio: getHoldRatio() };
  }

  // Putaran minimal selesai dan user sudah tidak berteriak -> mulai fade out perlahan + cooldown 1s
  fxState.currentLevel = 0;
  fxState.charge = 0;
  fxState.cooldownUntilTime = now + 1.0;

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

  return { level: 0, charge: 0, holdRatio: 0 };
}