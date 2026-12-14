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

const redHairImg = new Image();
let hasRedHairAsset = false;
redHairImg.onload = () => {
  hasRedHairAsset = true;
};
redHairImg.src = "./assets/red_hair.png";

const redAuraImg = new Image();
redAuraImg.src = "./assets/supersaiyan_red.png?v=2";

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
const HAIR_LAYOUT = {
  base: { widthFactor: 2.7, anchorX: 0.49, anchorY: 0.58 },
  ssj: { widthFactor: 2.28, anchorX: 0.52, anchorY: 0.75 },
  red: { widthFactor: 2.6, anchorX: 0.5, anchorY: 0.52 }
};

function getFormStyle(formLevel) {
  if (formLevel >= 2 && hasRedHairAsset) {
    return {
      auraSource: redAuraImg.complete && redAuraImg.naturalWidth > 0 ? redAuraImg : ssjAuraImg,
      auraWidthFactor: 3.45,
      auraOffsetY: -1.55,
      hairSource: redHairImg,
      hairLayout: HAIR_LAYOUT.red,
      glowColor: "#ef4444",
      glowRgb: "239, 68, 68",
      hudColor: "#f87171",
      label: "LVL 2: SUPER SAIYAN GOD!"
    };
  }

  return {
    auraSource: ssjAuraImg,
    auraWidthFactor: 3.3,
    auraOffsetY: -1.35,
    hairSource: hasCustomSsjAsset ? ssjHairImg : generatedGoldHairCanvas,
    hairLayout: hasCustomSsjAsset ? HAIR_LAYOUT.ssj : HAIR_LAYOUT.base,
    glowColor: "#facc15",
    glowRgb: "250, 204, 21",
    hudColor: "#facc15",
    label: "LVL 1: SUPER SAIYAN!"
  };
}

/**
 * Menggambar aura transformasi (Super Saiyan / Super Saiyan God) di sekeliling kepala dan bahu.
 * @param {CanvasRenderingContext2D} ctx - Konteks 2D canvas utama.
 * @param {Object} forehead - Koordinat titik dahi (landmark 10).
 * @param {number} faceWidth - Lebar wajah dalam piksel.
 * @param {number} angle - Sudut kemiringan kepala dalam radian.
 * @param {number} volume - Tingkat volume mikrofon saat ini.
 * @param {number} powerUpLevel - Intensitas fade transformasi (0.0 - 1.0).
 * @param {Object} style - Konfigurasi gaya form aktif.
 */
function drawPowerAura(ctx, forehead, faceWidth, angle, volume, powerUpLevel, style) {
  const src = style.auraSource;
  if (!src) return;
  const srcWidth = src.naturalWidth || src.width;
  const srcHeight = src.naturalHeight || src.height;
  if (!srcWidth || !srcHeight || powerUpLevel <= 0) return;

  // Efek aura berdenyut cepat dan membesar sesuai kerasnya teriakan
  const flicker = Math.sin(performance.now() * 0.03) * 0.03;
  const volumeBoost = Math.min(0.22, Math.max(0, (volume - 30) * 0.004));
  const scale = 1 + flicker + volumeBoost;

  const auraWidth = faceWidth * style.auraWidthFactor * scale;
  const auraHeight = auraWidth * (srcHeight / srcWidth);

  ctx.save();
  ctx.translate(forehead.x, forehead.y);
  // Kemiringan aura dibuat lebih halus (40% dari sudut kepala) agar tetap natural di bahu
  ctx.rotate(angle * 0.4);

  // Mode 'screen' membuat pendaran cahaya menyatu dengan video tanpa menutupi wajah
  ctx.globalCompositeOperation = "screen";
  ctx.globalAlpha = Math.min(0.95, 0.75 + (volume / 255) * 0.25) * powerUpLevel;

  ctx.drawImage(
    src,
    -auraWidth * 0.5,
    faceWidth * style.auraOffsetY,
    auraWidth,
    auraHeight
  );

  ctx.restore();
}

function drawHairLayer(ctx, forehead, faceWidth, angle, source, layout, alpha, glowColor, glowBlur) {
  if (alpha <= 0.01 || !source) return;

  const hairWidth = faceWidth * layout.widthFactor;
  const aspectRatio = source.height / source.width;
  const hairHeight = hairWidth * aspectRatio;

  ctx.save();
  ctx.translate(forehead.x, forehead.y);
  ctx.rotate(angle);
  ctx.globalAlpha = alpha;

  if (glowBlur > 0) {
    ctx.shadowColor = glowColor;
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
 * Menggambar aset rambut Goku (Base, Super Saiyan, atau Super Saiyan God) dengan transisi fade halus.
 * @param {CanvasRenderingContext2D} ctx - Konteks 2D canvas utama.
 * @param {Object} forehead - Koordinat titik dahi (landmark 10).
 * @param {number} faceWidth - Lebar wajah dalam piksel.
 * @param {number} angle - Sudut kemiringan kepala dalam radian.
 * @param {number} powerUpLevel - Intensitas transformasi (0.0 - 1.0).
 * @param {Object} style - Konfigurasi gaya form aktif.
 */
function drawGokuHair(ctx, forehead, faceWidth, angle, powerUpLevel, style) {
  if (!baseHairImg.complete || baseHairImg.naturalWidth === 0) return;

  if (!generatedGoldHairCanvas) {
    generatedGoldHairCanvas = createGoldenHairCanvas(baseHairImg);
  }

  if (powerUpLevel < 1) {
    drawHairLayer(ctx, forehead, faceWidth, angle, baseHairImg, HAIR_LAYOUT.base, 1 - powerUpLevel, "", 0);
  }

  if (powerUpLevel > 0) {
    drawHairLayer(
      ctx,
      forehead,
      faceWidth,
      angle,
      style.hairSource,
      style.hairLayout,
      powerUpLevel,
      style.glowColor,
      28 * powerUpLevel
    );
  }
}

/**
 * Merender frame video webcam beserta aura, transformasi rambut per level, getaran layar, dan HUD.
 * @param {CanvasRenderingContext2D} ctx - Konteks 2D canvas.
 * @param {HTMLVideoElement} video - Elemen video webcam.
 * @param {Array<Object>|null} landmarks - Koordinat titik wajah MediaPipe.
 * @param {number} volume - Tingkat volume mikrofon saat ini.
 * @param {number|boolean} powerUp - Level intensitas transformasi (0.0 - 1.0) atau boolean.
 * @param {number} fps - Nilai FPS terukur.
 * @param {number} latencyMs - Latensi pemrosesan frame dalam ms.
 * @param {number} formLevel - Level transformasi aktif (1: Super Saiyan, 2: Super Saiyan God).
 * @param {number} charge - Progres pengisian energi naik ke Level 2 (0.0 - 1.0).
 */
export function renderFrame(
  ctx,
  video,
  landmarks,
  volume,
  powerUp,
  fps,
  latencyMs,
  formLevel = 1,
  charge = 0,
  holdRatio = 0,
  voiceFxActive = false
) {
  const powerUpLevel = typeof powerUp === "number" ? Math.max(0, Math.min(1, powerUp)) : (powerUp ? 1 : 0);
  const style = getFormStyle(formLevel);
  const { width, height } = ctx.canvas;
  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // Efek layar bergetar (screen shake) lebih kuat pada Level 2 dan mereda saat fade out
  if (powerUpLevel > 0.01) {
    const baseTremor = formLevel >= 2 ? 5 : 3;
    const maxShake = formLevel >= 2 ? 18 : 14;
    const intensity = Math.max(baseTremor, Math.min(maxShake, (volume - 20) * 0.34)) * powerUpLevel;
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

    // 1. Gambar Aura PNG sesuai level aktif
    if (powerUpLevel > 0.01) {
      drawPowerAura(ctx, forehead, faceWidth, angle, volume, powerUpLevel, style);
    }

    // 2. Efek pendaran halus di kontur wajah (biru base <-> emas SSJ / merah SSG)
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
      ctx.lineWidth = formLevel >= 2 ? 3 : 2.5;
      ctx.strokeStyle = `rgba(${style.glowRgb}, ${(0.35 * powerUpLevel).toFixed(3)})`;
      ctx.shadowColor = style.glowColor;
      ctx.shadowBlur = Math.min(40, 8 + volume * 0.45) * powerUpLevel;
      ctx.stroke();
    }
    ctx.restore();

    // 3. Gambar rambut Goku di lapisan paling atas
    drawGokuHair(ctx, forehead, faceWidth, angle, powerUpLevel, style);
  }

  ctx.restore();

  // HUD Performa (FPS, Latensi, Status Transformasi & Progress Naik Level)
  const hudStatus = powerUpLevel >= 0.95
    ? style.label
    : powerUpLevel > 0.01
      ? "POWER DOWN..."
      : "BASE FORM";

  const showLevel1Bar = powerUpLevel > 0.01 && formLevel === 1 && charge > 0;
  const showLevel2Bar = powerUpLevel >= 0.95 && formLevel >= 2;
  const showBar = showLevel1Bar || showLevel2Bar;

  const hudWidth = voiceFxActive ? 585 : 485;
  ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
  ctx.fillRect(12, 12, hudWidth, showBar ? 48 : 34);
  ctx.fillStyle = powerUpLevel > 0.01 ? style.hudColor : "#f8fafc";
  ctx.font = "bold 13px monospace";
  const voiceBadge = voiceFxActive ? " | VOICE FX" : "";
  ctx.fillText(
    `FPS: ${fps} | Latensi: ${latencyMs.toFixed(1)} ms | Vol: ${Math.round(volume)} | ${hudStatus}${voiceBadge}`,
    22,
    33
  );

  if (showBar) {
    const barX = 22;
    const barY = 44;
    const barW = hudWidth - 20;
    const barH = 6;
    ctx.fillStyle = "rgba(148, 163, 184, 0.3)";
    ctx.fillRect(barX, barY, barW, barH);

    if (showLevel1Bar) {
      const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      grad.addColorStop(0, "#facc15");
      grad.addColorStop(1, "#ef4444");
      ctx.fillStyle = grad;
      ctx.fillRect(barX, barY, barW * Math.min(1, charge), barH);
    } else {
      // Level 2: tetap penuh 100% selama masih berteriak, dan mulai turun hingga habis saat diam
      const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      grad.addColorStop(0, "#ef4444");
      grad.addColorStop(1, "#fb923c");
      ctx.fillStyle = grad;
      ctx.fillRect(barX, barY, barW * Math.max(0, Math.min(1, holdRatio)), barH);
    }
  }
}