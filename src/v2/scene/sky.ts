import * as THREE from 'three';
import { discTexture } from './textures';

/** Gradient sky dome, sun (or moon) disc and daytime clouds. */
export class Sky {
  private readonly skyMesh: THREE.Mesh;
  readonly sunDisc: THREE.Sprite;
  readonly clouds: THREE.Sprite[] = [];

  constructor(scene: THREE.Scene) {
    const geo = new THREE.SphereGeometry(1100, 32, 16);
    const n = geo.attributes.position.count;
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.skyMesh = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }),
    );
    this.skyMesh.renderOrder = -10;
    scene.add(this.skyMesh);
    this.paint(['#04060F', '#0A1024', '#14213F', '#22355E']);
    this.sunDisc = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: discTexture(),
        transparent: true,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      }),
    );
    this.sunDisc.renderOrder = -9;
    scene.add(this.sunDisc);

    // a thin layer of soft clouds, daytime only
    const cc = document.createElement('canvas');
    cc.width = 256;
    cc.height = 128;
    const cx = cc.getContext('2d')!;
    for (let i = 0; i < 14; i++) {
      const x = 40 + Math.random() * 176;
      const y = 40 + Math.random() * 48;
      const r = 20 + Math.random() * 26;
      const g = cx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.55)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      cx.fillStyle = g;
      cx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const cloudTex = new THREE.CanvasTexture(cc);
    cloudTex.colorSpace = THREE.SRGBColorSpace;
    for (let i = 0; i < 16; i++) {
      const az = (i / 16) * Math.PI * 2 + (i % 3) * 0.2;
      const el = 0.16 + ((i * 7) % 9) * 0.07;
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: cloudTex,
          transparent: true,
          opacity: 0.8,
          depthWrite: false,
          fog: false,
          toneMapped: false,
        }),
      );
      sp.position.set(Math.cos(az) * Math.cos(el) * 980, Math.sin(el) * 980, Math.sin(az) * Math.cos(el) * 980);
      sp.scale.set(420 + (i % 4) * 90, 170 + (i % 3) * 40, 1);
      sp.renderOrder = -8;
      this.clouds.push(sp);
      scene.add(sp);
    }
  }

  paint(stops: [string, string, string, string]) {
    const geo = this.skyMesh.geometry;
    const pos = geo.attributes.position;
    const col = geo.attributes.color as THREE.BufferAttribute;
    // stops run zenith -> horizon; k = 0 at the horizon, 1 at the zenith
    const [top, upper, lower, horizon] = stops.map((h) => new THREE.Color(h));
    const ladder = [horizon, lower, upper, top];
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const k = Math.min(1, Math.max(0, pos.getY(i) / 820));
      const f = Math.pow(k, 0.8) * 3;
      const i0 = Math.min(2, Math.floor(f));
      c.copy(ladder[i0]).lerp(ladder[i0 + 1], f - i0);
      col.setXYZ(i, c.r, c.g, c.b);
    }
    col.needsUpdate = true;
  }
}
