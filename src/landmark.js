import {
  FilesetResolver,
  FaceLandmarker
} from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/vision_bundle.mjs";

/**
 * Memuat model MediaPipe FaceLandmarker untuk deteksi titik wajah real-time.
 * @returns {Promise<FaceLandmarker>} Instance FaceLandmarker yang siap digunakan.
 */
export async function initFaceLandmarker() {
  const vision = await FilesetResolver.forVisionTasks(
    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm"
  );

  return await FaceLandmarker.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath:
        "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
      delegate: "GPU"
    },
    runningMode: "VIDEO",
    numFaces: 1
  });
}

/**
 * Mendeteksi landmark wajah pada frame video saat ini.
 * @param {FaceLandmarker} faceLandmarker - Instance model FaceLandmarker.
 * @param {HTMLVideoElement} videoElement - Elemen video sumber.
 * @param {number} timestampMs - Timestamp frame dalam milidetik.
 * @returns {Array<Object>|null} Array 478 koordinat landmark wajah pertama atau null.
 */
export function detectFace(faceLandmarker, videoElement, timestampMs) {
  const result = faceLandmarker.detectForVideo(videoElement, timestampMs);
  return result.faceLandmarks && result.faceLandmarks.length > 0
    ? result.faceLandmarks[0]
    : null;
}

/**
 * Mengecek apakah pengguna sedang membuka mulut lebar berdasarkan jarak bibir atas dan bawah.
 * @param {Array<Object>} landmarks - Array landmark wajah MediaPipe.
 * @returns {boolean} True jika mulut terbuka melewati ambang batas.
 */
export function isMouthOpen(landmarks) {
  if (!landmarks) return false;
  const upperLip = landmarks[13];
  const lowerLip = landmarks[14];
  const forehead = landmarks[10];
  const chin = landmarks[152];

  const mouthGap = Math.abs(lowerLip.y - upperLip.y);
  const faceHeight = Math.abs(chin.y - forehead.y) || 1;
  return mouthGap / faceHeight > 0.065;
}