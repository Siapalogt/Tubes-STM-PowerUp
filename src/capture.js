/**
 * Menginisialisasi akses live webcam dan mikrofon pengguna.
 * @param {HTMLVideoElement} videoElement - Elemen video tersembunyi untuk menampung stream kamera.
 * @returns {Promise<MediaStream>} Objek MediaStream yang berisi track video dan audio.
 */
export async function initMediaStream(videoElement) {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { width: 640, height: 480, facingMode: "user" },
    audio: {
      echoCancellation: true,
      noiseSuppression: false,
      autoGainControl: false
    }
  });

  videoElement.srcObject = stream;
  await new Promise((resolve) => {
    videoElement.onloadedmetadata = () => {
      videoElement.play();
      resolve();
    };
  });

  return stream;
}