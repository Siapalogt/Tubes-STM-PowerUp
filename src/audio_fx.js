/**
 * Menginisialisasi Web Audio API untuk analisis volume dan efek suara (bass boost + echo).
 * @param {MediaStream} stream - MediaStream dari mikrofon.
 * @returns {Object} Kumpulan node audio dan stream output terproses untuk rekaman.
 */
export function initAudioFx(stream) {
  const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  const source = audioCtx.createMediaStreamSource(stream);

  // Analyser untuk membaca intensitas volume suara
  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 256;

  // Jalur suara normal (dry)
  const dryGain = audioCtx.createGain();
  dryGain.gain.value = 1.0;

  // Jalur suara efek anime power-up (bass boost + echo)
  const bassFilter = audioCtx.createBiquadFilter();
  bassFilter.type = "lowshelf";
  bassFilter.frequency.value = 260;
  bassFilter.gain.value = 16;

  const delayNode = audioCtx.createDelay();
  delayNode.delayTime.value = 0.2;

  const feedbackGain = audioCtx.createGain();
  feedbackGain.gain.value = 0.35;

  const wetGain = audioCtx.createGain();
  wetGain.gain.value = 0.0; // Nonaktif saat suara pelan

  // Routing node audio
  source.connect(analyser);
  source.connect(dryGain);

  source.connect(bassFilter);
  bassFilter.connect(delayNode);
  delayNode.connect(feedbackGain);
  feedbackGain.connect(delayNode);
  bassFilter.connect(wetGain);
  delayNode.connect(wetGain);

  // Output gabungan untuk direkam oleh MediaRecorder
  const recordDest = audioCtx.createMediaStreamDestination();
  dryGain.connect(recordDest);
  wetGain.connect(recordDest);

  // Output opsional ke speaker (untuk monitoring via headset)
  const monitorGain = audioCtx.createGain();
  monitorGain.gain.value = 0.0;
  dryGain.connect(monitorGain);
  wetGain.connect(monitorGain);
  monitorGain.connect(audioCtx.destination);

  return {
    audioCtx,
    analyser,
    dryGain,
    wetGain,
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
  fxState.wetGain.gain.setTargetAtTime(isActive ? 1.0 : 0.0, now, 0.05);
  fxState.dryGain.gain.setTargetAtTime(isActive ? 0.35 : 1.0, now, 0.05);
}