// Procedural High-Resolution PBR Textures (100% local, zero external image requests)
import * as THREE from 'three';

function createMarbleTexture({ baseColor, veinColor, goldVein = false, seed = 1 }) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Soft base gradient
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, baseColor[0]);
  grad.addColorStop(0.5, baseColor[1]);
  grad.addColorStop(1, baseColor[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  let s = seed * 9301 + 49297;
  const rand = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };

  // Subtle mineral clouding
  for (let i = 0; i < 42; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 35 + rand() * 110;
    const rg = ctx.createRadialGradient(x, y, 2, x, y, r);
    rg.addColorStop(0, veinColor[0]);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Organic meandering marble veins
  for (let v = 0; v < 14; v++) {
    ctx.beginPath();
    let x = rand() * size;
    let y = rand() < 0.5 ? 0 : rand() * size;
    ctx.moveTo(x, y);
    const steps = 18;
    const dir = rand() * Math.PI * 2;
    for (let k = 0; k < steps; k++) {
      x += Math.cos(dir + (rand() - 0.5) * 1.1) * (size / steps) * 1.15;
      y += Math.sin(dir + (rand() - 0.5) * 1.1) * (size / steps) * 1.15;
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = goldVein && v % 4 === 0 ? 'rgba(218, 172, 62, 0.28)' : veinColor[1];
    ctx.lineWidth = 0.8 + rand() * 2.4;
    ctx.stroke();
  }

  // Fine stone grain
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let i = 0; i < 550; i++) {
    ctx.fillRect(rand() * size, rand() * size, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

function createWalnutTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#24150c';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 2) {
    const wave = Math.sin(y * 0.04) * 12 + Math.sin(y * 0.11) * 5;
    const tone = Math.floor(24 + ((Math.sin((y + wave) * 0.16) + 1) * 0.5) * 24);
    ctx.fillStyle = `rgb(${tone + 20}, ${Math.floor(tone * 0.62) + 8}, ${Math.floor(tone * 0.34) + 3})`;
    ctx.fillRect(0, y, size, 2);
  }

  // Darker grain streaks
  ctx.strokeStyle = 'rgba(8, 4, 2, 0.25)';
  for (let i = 0; i < 55; i++) {
    const y = (i / 55) * size;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(size * 0.33, y + Math.sin(i) * 9, size * 0.66, y - Math.cos(i) * 9, size, y);
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

export function createBoardTextures() {
  const lightMarble = createMarbleTexture({
    baseColor: ['#efe5d0', '#e3d4b8', '#d8c5a1'],
    veinColor: ['rgba(170, 145, 108, 0.08)', 'rgba(138, 114, 82, 0.22)'],
    goldVein: true,
    seed: 17,
  });

  const darkMarble = createMarbleTexture({
    baseColor: ['#262328', '#1b191f', '#131217'],
    veinColor: ['rgba(80, 72, 92, 0.09)', 'rgba(130, 118, 96, 0.17)'],
    goldVein: true,
    seed: 43,
  });

  const walnut = createWalnutTexture();
  return { lightMarble, darkMarble, walnut };
}

export function createCoordLabelTexture(char) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  ctx.font = '800 72px "Segoe UI", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e5be5a';
  ctx.shadowColor = 'rgba(0,0,0,0.75)';
  ctx.shadowBlur = 6;
  ctx.fillText(char, size / 2, size / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
