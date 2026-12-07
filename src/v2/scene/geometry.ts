import * as THREE from 'three';

export const DEG = Math.PI / 180;

/** A sloped ring sector between two radii. Angles are compass degrees (0 = north = -Z, clockwise). */
export function sectorSurface(
  startDeg: number,
  endDeg: number,
  rIn: number,
  yIn: number,
  rOut: number,
  yOut: number,
  segments: number,
): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= segments; i++) {
    const a = (startDeg + ((endDeg - startDeg) * i) / segments) * DEG;
    const s = Math.sin(a);
    const c = -Math.cos(a);
    pos.push(rIn * s, yIn, rIn * c, rOut * s, yOut, rOut * c);
  }
  for (let i = 0; i < segments; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** An open vertical wall following an arc. */
export function cylinderArc(
  r: number,
  h: number,
  yCenter: number,
  startDeg: number,
  endDeg: number,
  radialSegments: number,
): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(
    r,
    r,
    h,
    radialSegments,
    1,
    true,
    Math.PI - endDeg * DEG,
    (endDeg - startDeg) * DEG,
  );
  geo.translate(0, yCenter, 0);
  return geo;
}
