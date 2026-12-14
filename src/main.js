import { initMediaStream } from "./capture.js";
import { initFaceLandmarker, detectFace, isMouthOpen } from "./landmark.js";
import { initAudioFx, getAudioVolume, setPowerUpAudio, setPowerUpSfx, setSfxDucking } from "./audio_fx.js";
import { renderFrame } from "./video_fx.js";
import { createVideoRecorder } from "./recorder.js";

const video = document.getElementById("webcam");
const canvas = document.getElementById("output_canvas");
const ctx = canvas.getContext("2d");

const btnStart = document.getElementById("btn_start");
const btnRecStart = document.getElementById("btn_rec_start");
const btnRecStop = document.getElementById("btn_rec_stop");
const slider = document.getElementById("threshold_slider");
const thresholdVal = document.getElementById("threshold_val");
const monitorCheckbox = document.getElementById("monitor_audio");

let threshold = Number(slider.value);
slider.addEventListener("input", () => {
  threshold = Number(slider.value);
  thresholdVal.textContent = threshold;
});

btnStart.addEventListener("click", async () => {
  btnStart.disabled = true;
  btnStart.textContent = "Memuat Model...";

  const stream = await initMediaStream(video);
  const faceLandmarker = await initFaceLandmarker();
  const audioFx = initAudioFx(stream);
  const recorder = createVideoRecorder(canvas, audioFx.processedStream);

  monitorCheckbox.addEventListener("change", () => {
    if (audioFx.audioCtx.state === "suspended") {
      audioFx.audioCtx.resume().catch(() => {});
    }
    audioFx.monitorGain.gain.value = monitorCheckbox.checked ? 0.8 : 0.0;
    audioFx.sfxSpeakerGain.gain.value = monitorCheckbox.checked ? 0.28 : 0.12;
  });

  btnRecStart.disabled = false;
  btnRecStart.addEventListener("click", () => {
    recorder.start();
    btnRecStart.disabled = true;
    btnRecStop.disabled = false;
  });

  btnRecStop.addEventListener("click", () => {
    recorder.stop();
    btnRecStart.disabled = false;
    btnRecStop.disabled = true;
  });

  btnStart.textContent = "Aktif";

  let frameCount = 0;
  let lastFpsTime = performance.now();
  let lastFrameTime = lastFpsTime;
  let currentFps = 0;
  let powerUpLevel = 0;
  let activeVisualForm = 1;
  let isSustainingScream = false;
  let screamGraceMs = 0;
  let mouthFxGraceMs = 0;

  function loop() {
    const t0 = performance.now();
    const dt = Math.max(0, t0 - lastFrameTime);
    lastFrameTime = t0;

    const landmarks = detectFace(faceLandmarker, video, t0);
    const volume = getAudioVolume(audioFx.analyser);

    // Histeresis + jeda napas: Level 1 lebih toleran (0.45x) untuk pengisian sustain,
    // Level 2 sedikit lebih tegas (0.65x) agar setelah 5 detik minimal mudah fade out saat diam
    const sustainFactor = audioFx.currentLevel >= 2 ? 0.65 : 0.45;
    const sustainThreshold = Math.max(audioFx.currentLevel >= 2 ? 8 : 5, threshold * sustainFactor);
    const canSustain = isSustainingScream || audioFx.currentLevel > 0;
    if (volume >= threshold || (canSustain && volume >= sustainThreshold)) {
      isSustainingScream = true;
      screamGraceMs = audioFx.currentLevel >= 2 ? 500 : 800;
    } else if (screamGraceMs > 0) {
      screamGraceMs = Math.max(0, screamGraceMs - dt);
      if (screamGraceMs === 0) {
        isSustainingScream = false;
      }
    }

    const loudVoice = isSustainingScream;
    const mouthWide = isMouthOpen(landmarks);

    // Pemicu 1 (Suara): Sistem level hybrid (0: Base, 1: Super Saiyan, 2: Super Saiyan God) & SFX aura
    const { level, charge, holdRatio } = setPowerUpSfx(audioFx, loudVoice, dt, volume);

    // Audio ducking: kecilkan suara aura secara halus saat pengguna berbicara / berteriak
    const isSpeaking = volume >= Math.max(8, threshold * 0.45);
    setSfxDucking(audioFx, isSpeaking);

    // Pemicu 2 (Ekspresi Wajah - Mulut Terbuka Lebar): Efek suara berat & bergema
    if (mouthWide) {
      mouthFxGraceMs = 200;
    } else if (mouthFxGraceMs > 0) {
      mouthFxGraceMs = Math.max(0, mouthFxGraceMs - dt);
    }
    const voiceFxActive = mouthFxGraceMs > 0;
    setPowerUpAudio(audioFx, voiceFxActive);

    if (level > 0) {
      activeVisualForm = level;
      powerUpLevel = Math.min(1, powerUpLevel + dt / 180);
    } else {
      powerUpLevel = Math.max(0, powerUpLevel - dt / 1200);
    }

    const latencyMs = performance.now() - t0;
    frameCount++;
    if (t0 - lastFpsTime >= 1000) {
      currentFps = frameCount;
      frameCount = 0;
      lastFpsTime = t0;
    }

    renderFrame(
      ctx,
      video,
      landmarks,
      volume,
      powerUpLevel,
      currentFps,
      latencyMs,
      activeVisualForm,
      charge,
      holdRatio,
      voiceFxActive
    );
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
});