/**
 * Membuat perekam video dari gabungan stream canvas visual dan audio terproses.
 * @param {HTMLCanvasElement} canvas - Canvas sumber visual.
 * @param {MediaStream} processedAudioStream - Stream audio yang sudah diberi efek.
 * @returns {Object} Kontrol start() dan stop() perekaman.
 */
export function createVideoRecorder(canvas, processedAudioStream) {
  const canvasStream = canvas.captureStream(30);
  const combinedTracks = [
    ...canvasStream.getVideoTracks(),
    ...processedAudioStream.getAudioTracks()
  ];
  const combinedStream = new MediaStream(combinedTracks);

  const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
    ? "video/webm;codecs=vp9,opus"
    : "video/webm";

  const recorder = new MediaRecorder(combinedStream, { mimeType });
  let chunks = [];

  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  recorder.onstop = () => {
    const blob = new Blob(chunks, { type: mimeType });
    chunks = [];
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `powerup-aura-${Date.now()}.webm`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return {
    start: () => recorder.start(),
    stop: () => recorder.stop()
  };
}