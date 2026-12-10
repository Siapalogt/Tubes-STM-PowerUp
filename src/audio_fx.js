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

  return {
    audioCtx,
    analyser,
    dryGain,
    fxInputGain,
    monitorGain,
    processedStream: recordDest.stream
  };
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