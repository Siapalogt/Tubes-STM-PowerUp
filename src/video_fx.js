const FACE_OVAL = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288,
  397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136,
  172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109
];

const baseHairImg = new Image();
baseHairImg.src = "./assets/goku_base.png?v=2";

const ssjHairImg = new Image();
let hasCustomSsjAsset = false;
ssjHairImg.onload = () => {
  hasCustomSsjAsset = true;
};
ssjHairImg.src = "./assets/goku_ssj.png";

const ssjAuraImg = new Image();
ssjAuraImg.src = "./assets/supersaiyan_aura.png?v=2";

let generatedGoldHairCanvas = null;

/**
 * Mengonversi gambar rambut base berwarna hitam/abu menjadi versi emas Super Saiyan
 * secara otomatis menggunakan offscreen canvas.
 * @param {HTMLImageElement} img - Elemen gambar rambut base yang sudah dimuat.
 * @returns {HTMLCanvasElement} Canvas berisi aset rambut berwarna emas menyala.
 */
function createGoldenHairCanvas(img) {
  const offCanvas = document.createElement("canvas");
  offCanvas.width = img.naturalWidth;
  offCanvas.height = img.naturalHeight;
  const offCtx = offCanvas.getContext("2d");

  offCtx.drawImage(img, 0, 0);
  const imageData = offCtx.getImageData(0, 0, offCanvas.width, offCanvas.height);
  const data = imageData.data;

  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3];
    if (alpha === 0) continue;

    const brightness = (data[i] + data[i + 1] + data[i + 2]) / 3;

    if (brightness > 35) {
      data[i] = 254;     // R
      data[i + 1] = 240; // G
      data[i + 2] = 138; // B
    } else {
      data[i] = 250;     // R
      data[i + 1] = 204; // G
      data[i + 2] = 21;  // B
    }
  }

  offCtx.putImageData(imageData, 0, 0);
  return offCanvas;
}

/**
 * Menggambar aura Super Saiyan di sekeliling kepala dan bahu dengan efek berdenyut
 * mengikuti volume suara.
 * @param {CanvasRenderingContext2D} ctx - Konteks 2D canvas utama.
 * @param {Object} forehead - Koordinat titik dahi (landmark 10).
 * @param {number} faceWidth - Lebar wajah dalam piksel.
 * @param {number} angle - Sudut kemiringan kepala dalam radian.
 * @param {number} volume - Tingkat volume mikrofon saat ini.
 */
function drawSuperSaiyanAura(ctx, forehead, faceWidth, angle, volume, powerUpLevel) {
  if (!ssjAuraImg.complete || ssjAuraImg.naturalWidth === 0 || powerUpLevel <= 0) return;

  // Efek aura berdenyut cepat dan membesar sesuai kerasnya teriakan
  const flicker = Math.sin(performance.now() * 0.03) * 0.03;
  const volumeBoost = Math.min(0.22, Math.max(0, (volume - 30) * 0.004));
  const scale = 1 + flicker + volumeBoost;

  const auraWidth = faceWidth * 3.3 * scale;
  const aspectRatio = ssjAuraImg.naturalHeight / ssjAuraImg.naturalWidth;
  const auraHeight = auraWidth * aspectRatio;

  ctx.save();
  ctx.translate(forehead.x, forehead.y);
  // Kemiringan aura dibuat lebih halus (40% dari sudut kepala) agar tetap natural di bahu
  ctx.rotate(angle * 0.4);

  // Mode 'screen' membuat pendaran cahaya menyatu dengan video tanpa menutupi wajah
  ctx.globalCompositeOperation = "screen";
  ctx.globalAlpha = Math.min(0.95, 0.75 + (volume / 255) * 0.25) * powerUpLevel;

  ctx.drawImage(
    ssjAuraImg,
    -auraWidth * 0.5,
    -faceWidth * 1.35,
    auraWidth,
    auraHeight
  );

  ctx.restore();
}

const HAIR_LAYOUT = {
  base: { widthFactor: 2.7, anchorX: 0.49, anchorY: 0.58 },
  ssj: { widthFactor: 2.28, anchorX: 0.52, anchorY: 0.75 }
};

function drawHairLayer(ctx, forehead, faceWidth, angle, source, layout, alpha, glowBlur) {
  if (alpha <= 0.01) return;

  const hairWidth = faceWidth * layout.widthFactor;
  const aspectRatio = source.height / source.width;
  const hairHeight = hairWidth * aspectRatio;

  ctx.save();
  ctx.translate(forehead.x, forehead.y);
  ctx.rotate(angle);
  ctx.globalAlpha = alpha;

  if (glowBlur > 0) {
    ctx.shadowColor = "#facc15";
    ctx.shadowBlur = glowBlur;
  }

  ctx.drawImage(
    source,
    -hairWidth * layout.anchorX,
    -hairHeight * layout.anchorY,
    hairWidth,
    hairHeight
  );

  ctx.restore();
}

/**
 * Menggambar aset rambut Goku (Base atau Super Saiyan) dengan transisi fade halus.
 * @param {CanvasRenderingContext2D} ctx - Konteks 2D canvas utama.
 * @param {Object} forehead - Koordinat titik dahi (landmark 10).
 * @param {number} faceWidth - Lebar wajah dalam piksel.
 * @param {number} angle - Sudut kemiringan kepala dalam radian.
 * @param {number} powerUpLevel - Intensitas mode Super Saiyan (0.0 - 1.0).
 */
function drawGokuHair(ctx, forehead, faceWidth, angle, powerUpLevel) {
  if (!baseHairImg.complete || baseHairImg.naturalWidth === 0) return;

  if (!generatedGoldHairCanvas) {
    generatedGoldHairCanvas = createGoldenHairCanvas(baseHairImg);
  }

  if (powerUpLevel < 1) {
    drawHairLayer(ctx, forehead, faceWidth, angle, baseHairImg, HAIR_LAYOUT.base, 1 - powerUpLevel, 0);
  }

  if (powerUpLevel > 0) {
    const ssjSource = hasCustomSsjAsset ? ssjHairImg : generatedGoldHairCanvas;
    const ssjLayout = hasCustomSsjAsset ? HAIR_LAYOUT.ssj : HAIR_LAYOUT.base;
    drawHairLayer(ctx, forehead, faceWidth, angle, ssjSource, ssjLayout, powerUpLevel, 28 * powerUpLevel);
  }
}

/**
 * Merender frame video webcam beserta aura SSJ, transformasi rambut, getaran layar, dan HUD.
 * @param {CanvasRenderingContext2D} ctx - Konteks 2D canvas.
 * @param {HTMLVideoElement} video - Elemen video webcam.
 * @param {Array<Object>|null} landmarks - Koordinat titik wajah MediaPipe.
 * @param {number} volume - Tingkat volume mikrofon saat ini.
 * @param {number|boolean} powerUp - Level intensitas Super Saiyan (0.0 - 1.0) atau boolean.
 * @param {number} fps - Nilai FPS terukur.
 * @param {number} latencyMs - Latensi pemrosesan frame dalam ms.
 */
export function renderFrame(ctx, video, landmarks, volume, powerUp, fps, latencyMs) {
  const powerUpLevel = typeof powerUp === "number" ? Math.max(0, Math.min(1, powerUp)) : (powerUp ? 1 : 0);
  const { width, height } = ctx.canvas;
  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // Efek layar bergetar (screen shake) saat mode Super Saiyan aktif & mereda saat fade out
  if (powerUpLevel > 0.01) {
    const intensity = Math.max(3, Math.min(14, (volume - 20) * 0.3)) * powerUpLevel;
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
    const pt = (idx) => ({
      x: (1 - landmarks[idx].x) * width,
      y: landmarks[idx].y * height
    });

    const forehead = pt(10);
    const leftTemple = pt(454);
    const rightTemple = pt(234);
    const faceWidth = Math.hypot(rightTemple.x - leftTemple.x, rightTemple.y - leftTemple.y);
    const angle = Math.atan2(rightTemple.y - leftTemple.y, rightTemple.x - leftTemple.x);

    // 1. Gambar Aura PNG saat masuk mode Super Saiyan
    if (powerUpLevel > 0.01) {
      drawSuperSaiyanAura(ctx, forehead, faceWidth, angle, volume, powerUpLevel);
    }

    // 2. Efek pendaran halus di kontur wajah (transisi biru <-> emas)
    ctx.save();
    ctx.beginPath();
    FACE_OVAL.forEach((idx, i) => {
      const p = pt(idx);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.globalCompositeOperation = "screen";

    if (powerUpLevel < 1) {
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = `rgba(56, 189, 248, ${(0.22 * (1 - powerUpLevel)).toFixed(3)})`;
      ctx.shadowColor = "#38bdf8";
      ctx.shadowBlur = Math.min(24, 6 + volume * 0.35);
      ctx.stroke();
    }

    if (powerUpLevel > 0.01) {
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = `rgba(250, 204, 21, ${(0.3 * powerUpLevel).toFixed(3)})`;
      ctx.shadowColor = "#facc15";
      ctx.shadowBlur = Math.min(36, 6 + volume * 0.45) * powerUpLevel;
      ctx.stroke();
    }
    ctx.restore();

    // 3. Gambar rambut Goku di lapisan paling atas
    drawGokuHair(ctx, forehead, faceWidth, angle, powerUpLevel);
  }

  ctx.restore();

  // HUD Performa (FPS, Latensi, Status Transformasi)
  const hudStatus = powerUpLevel >= 0.95
    ? "SUPER SAIYAN!"
    : powerUpLevel > 0.01
      ? "POWER DOWN..."
      : "BASE FORM";

  ctx.fillStyle = "rgba(15, 23, 42, 0.75)";
  ctx.fillRect(12, 12, 355, 34);
  ctx.fillStyle = powerUpLevel > 0.01 ? "#facc15" : "#f8fafc";
  ctx.font = "bold 13px monospace";
  ctx.fillText(
    `FPS: ${fps} | Latensi: ${latencyMs.toFixed(1)} ms | ${hudStatus}`,
    22,
    33
  );
}