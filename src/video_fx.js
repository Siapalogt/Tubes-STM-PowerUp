const FACE_OVAL = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288,
  397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136,
  172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109
];

/**
 * Merender frame video webcam beserta efek aura, rambut menyala, getaran layar, dan HUD performa.
 * @param {CanvasRenderingContext2D} ctx - Konteks 2D canvas.
 * @param {HTMLVideoElement} video - Elemen video webcam.
 * @param {Array<Object>|null} landmarks - Koordinat titik wajah MediaPipe.
 * @param {number} volume - Tingkat volume mikrofon saat ini.
 * @param {boolean} isPowerUp - Status aktif mode power-up.
 * @param {number} fps - Nilai FPS terukur.
 * @param {number} latencyMs - Latensi pemrosesan frame dalam ms.
 */
export function renderFrame(ctx, video, landmarks, volume, isPowerUp, fps, latencyMs) {
  const { width, height } = ctx.canvas;
  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // Efek layar bergetar (screen shake) saat volume melonjak
  if (isPowerUp) {
    const intensity = Math.min(12, (volume - 35) * 0.25);
    const shakeX = (Math.random() - 0.5) * intensity;
    const shakeY = (Math.random() - 0.5) * intensity;
    ctx.translate(shakeX, shakeY);
  }

  // Gambar video webcam secara mirror
  ctx.save();
  ctx.translate(width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, 0, 0, width, height);
  ctx.restore();

  if (landmarks) {
    // Konversi koordinat mirror X
    const pt = (idx) => ({
      x: (1 - landmarks[idx].x) * width,
      y: landmarks[idx].y * height
    });

    // 1. Efek Aura Cahaya di sekeliling kontur wajah (reaktif volume)
    ctx.save();
    ctx.beginPath();
    FACE_OVAL.forEach((idx, i) => {
      const p = pt(idx);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.lineWidth = isPowerUp ? 6 : 2;
    ctx.strokeStyle = isPowerUp ? "rgba(250, 204, 21, 0.9)" : "rgba(56, 189, 248, 0.45)";
    ctx.shadowColor = isPowerUp ? "#facc15" : "#38bdf8";
    ctx.shadowBlur = Math.min(45, 8 + volume * 0.6);
    ctx.stroke();
    ctx.restore();

    // 2. Efek Rambut Menyala di atas dahi saat mode Power-Up aktif
    if (isPowerUp) {
      const forehead = pt(10);
      const leftCheek = pt(454); // Setelah di-mirror
      const rightCheek = pt(234);
      const faceWidth = Math.hypot(rightCheek.x - leftCheek.x, rightCheek.y - leftCheek.y);
      const angle = Math.atan2(rightCheek.y - leftCheek.y, rightCheek.x - leftCheek.x);

      ctx.save();
      ctx.translate(forehead.x, forehead.y);
      ctx.rotate(angle);
      ctx.fillStyle = "rgba(253, 224, 71, 0.88)";
      ctx.shadowColor = "#f59e0b";
      ctx.shadowBlur = 25;

      // Gambar 5 poligon rambut runcing mengikuti lebar dan kemiringan kepala
      const spikes = [-0.55, -0.28, 0, 0.28, 0.55];
      spikes.forEach((offset, idx) => {
        const spikeHeight = faceWidth * (idx === 2 ? 0.85 : 0.65);
        const baseW = faceWidth * 0.18;
        const centerX = offset * faceWidth;

        ctx.beginPath();
        ctx.moveTo(centerX - baseW, 5);
        ctx.lineTo(centerX + offset * 25, -spikeHeight);
        ctx.lineTo(centerX + baseW, 5);
        ctx.closePath();
        ctx.fill();
      });
      ctx.restore();
    }
  }

  ctx.restore();

  // HUD Performa (FPS, Latensi, Status Mode)
  ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
  ctx.fillRect(12, 12, 330, 34);
  ctx.fillStyle = isPowerUp ? "#facc15" : "#f8fafc";
  ctx.font = "bold 13px monospace";
  ctx.fillText(
    `FPS: ${fps} | Latensi: ${latencyMs.toFixed(1)} ms | ${isPowerUp ? "POWER-UP!" : "NORMAL"}`,
    22,
    33
  );
}