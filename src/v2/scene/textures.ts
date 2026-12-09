import * as THREE from 'three';
import type { MatchBanners } from '../match';

/** Floodlight head: a grid of lamps. */
export function lampTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 96;
  const g = c.getContext('2d')!;
  g.fillStyle = '#2b3139';
  g.fillRect(0, 0, 64, 96);
  g.fillStyle = '#f4f6f8';
  for (let y = 0; y < 10; y++) {
    for (let x = 0; x < 6; x++) {
      g.beginPath();
      g.arc(7 + x * 10.4, 7 + y * 9.4, 3.4, 0, Math.PI * 2);
      g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function beamTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, '#ffffff'); // head end
  grad.addColorStop(0.55, '#4a4a4a');
  grad.addColorStop(1, '#000000');
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 64);
  return new THREE.CanvasTexture(c);
}

/** A white disc with a soft halo, tinted per sky via the sprite colour. */
export function discTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.12, 'rgba(255,255,255,1)');
  g.addColorStop(0.15, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.14)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function glowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,246,214,1)');
  g.addColorStop(0.25, 'rgba(255,240,190,0.55)');
  g.addColorStop(1, 'rgba(255,240,190,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * The mural-covered stair tower at the C-D-E AC-box entrance. Stylised on purpose: CSK blue and yellow colour-blocking with
 * two window bands and the entrance sign. It does not depict any person.
 */
export function muralTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#2b4fb0';
  g.fillRect(0, 0, 256, 512);
  const shards: [string, number[]][] = [
    ['#39a7dc', [0, 0, 150, 0, 60, 170, 0, 120]],
    ['#f9cd05', [10, 140, 120, 90, 150, 330, 30, 400]],
    ['#ffb020', [120, 190, 256, 130, 256, 330, 160, 360]],
    ['#f9cd05', [150, 300, 256, 280, 256, 470, 130, 470]],
    ['#1d418c', [180, 20, 256, 0, 256, 120, 200, 140]],
    ['#4fc3e8', [70, 30, 190, 60, 150, 140, 60, 130]],
    ['#f15c19', [0, 330, 60, 300, 80, 440, 0, 470]],
  ];
  for (const [col, pts] of shards) {
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
    g.closePath();
    g.fill();
  }
  for (const y of [78, 205]) {
    g.fillStyle = '#26313f';
    g.fillRect(70, y, 100, 56); // window band
    g.strokeStyle = '#d7dde4';
    g.lineWidth = 3;
    g.strokeRect(70, y, 100, 56);
    g.beginPath();
    g.moveTo(120, y);
    g.lineTo(120, y + 56);
    g.moveTo(70, y + 28);
    g.lineTo(170, y + 28);
    g.stroke();
  }
  g.fillStyle = '#e4e6e2';
  g.fillRect(70, 292, 34, 150); // pale pier beside the open entrance
  g.fillStyle = '#16191f';
  g.fillRect(104, 300, 70, 142); // open entrance
  g.fillStyle = '#f9cd05';
  g.fillRect(40, 450, 176, 40);
  g.fillStyle = '#1d418c';
  g.font = 'bold 22px sans-serif';
  g.textAlign = 'center';
  g.fillText('C-D-E', 128, 468);
  g.font = 'bold 14px sans-serif';
  g.fillText('(AC BOX)', 128, 486);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function gateSign(n: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 80;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f4f1e8';
  g.beginPath();
  g.roundRect(4, 4, 120, 72, 14);
  g.fill();
  g.fillStyle = '#26203a';
  g.font = '600 18px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText('GATE', 64, 28);
  g.font = '800 40px system-ui, sans-serif';
  g.fillText(n, 64, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, toneMapped: false }),
  );
  sp.scale.set(9, 5.6, 1);
  return sp;
}

/**
 * A stand's name on a quiet dark badge that keeps the same size on screen at any zoom. It is placed
 * above the roofs; from outside the ground, walls still hide the labels behind them.
 */
export function labelSprite(text: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.height = 128;
  c.width = 56 + Math.max(72, text.length * 66);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(17, 23, 34, 0.6)';
  ctx.beginPath();
  ctx.roundRect(8, 16, c.width - 16, c.height - 32, 48);
  ctx.fill();
  ctx.font = '600 70px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e6ebf3';
  ctx.fillText(text, c.width / 2, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      sizeAttenuation: false,
      fog: false,
      toneMapped: false,
    }),
  );
  const height = 0.028; // a quiet badge, with letters about 12 px tall on a laptop screen
  sp.scale.set((height * c.width) / c.height, height, 1);
  sp.renderOrder = 10;
  return sp;
}

/** Crisp white-and-charcoal heritage signboard for Madras Cricket Club. */
export function mccSignTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 80;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f2efe8';
  g.fillRect(0, 0, 1024, 80);
  g.fillStyle = '#1e242b';
  g.font = 'bold 48px Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('MADRAS CRICKET CLUB  Estd. 1846', 512, 42);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/**
 * Generates an inward-facing fascia banner texture from a MatchConfig's `banners` settings.
 * `repeat.x = -1, offset.x = 1` un-mirrors CylinderGeometry UVs when viewed from inside the bowl.
 */
export function matchBannerTexture(banners: MatchBanners, variant: 'stand' | 'kmk' | 'lower'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = variant === 'lower' ? 1024 : 2048;
  c.height = 96;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, c.width, 0);
  const stops = banners.gradient;
  stops.forEach((col, i) => grad.addColorStop(stops.length === 1 ? 0 : i / (stops.length - 1), col));
  g.fillStyle = grad;
  g.fillRect(0, 0, c.width, c.height);

  // Subtle top/bottom border rule for crisp architectural separation
  g.fillStyle = 'rgba(255,255,255,0.22)';
  g.fillRect(0, 0, c.width, 4);
  g.fillRect(0, c.height - 4, c.width, 4);

  g.fillStyle = banners.textColor;
  g.textAlign = 'center';
  g.textBaseline = 'middle';

  if (variant === 'kmk') {
    g.font = '800 38px system-ui, sans-serif';
    g.fillText(banners.event, c.width * 0.19, 50);
    g.fillText(banners.event, c.width * 0.81, 50);
    // Centered permanent KMK plaque
    g.fillStyle = '#f8fafc';
    g.fillRect(c.width * 0.36, 18, c.width * 0.28, 60);
    g.fillStyle = '#111827';
    g.font = '800 26px system-ui, sans-serif';
    g.fillText('KALAIGNAR M. KARUNANIDHI STAND', c.width * 0.5, 49);
  } else if (variant === 'lower') {
    const city = banners.city ?? banners.event;
    g.font = '800 34px system-ui, sans-serif';
    g.fillText(city, c.width * 0.25, 50);
    g.fillText(banners.event, c.width * 0.75, 50);
  } else {
    const teams = banners.teams ?? [];
    const mid = banners.city ?? banners.event;
    const parts =
      teams.length >= 2
        ? [teams[0], mid, teams[1], banners.event]
        : teams.length === 1
          ? [banners.event, mid, teams[0]]
          : [banners.event, mid, banners.event];
    g.font = '800 34px system-ui, sans-serif';
    parts.forEach((label, i) => {
      g.fillText(label, ((i + 0.5) / parts.length) * c.width, 50);
    });
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.x = -1;
  t.offset.x = 1;
  return t;
}
