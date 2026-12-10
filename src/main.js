import { initMediaStream } from "./capture.js";
import { initFaceLandmarker, detectFace, isMouthOpen } from "./landmark.js";
import { initAudioFx, getAudioVolume, setPowerUpAudio } from "./audio_fx.js";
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
  let currentFps = 0;

  function loop() {
    const t0 = performance.now();

    const landmarks = detectFace(faceLandmarker, video, t0);
    const volume = getAudioVolume(audioFx.analyser);
    const loudVoice = volume >= threshold;
    const mouthWide = isMouthOpen(landmarks);

    // Efek audio aktif saat suara keras ATAU mulut terbuka lebar
    setPowerUpAudio(audioFx, loudVoice || mouthWide);

    const latencyMs = performance.now() - t0;
    frameCount++;
    if (t0 - lastFpsTime >= 1000) {
      currentFps = frameCount;
      frameCount = 0;
      lastFpsTime = t0;
    }

    renderFrame(ctx, video, landmarks, volume, loudVoice, currentFps, latencyMs);
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
});