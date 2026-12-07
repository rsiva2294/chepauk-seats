import * as THREE from 'three';

/** Free every geometry, material and texture reachable from `root`. */
export function disposeObjectTree(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  root.traverse((object) => {
    const { geometry, material } = object as Partial<THREE.Mesh>;
    if (geometry) geometries.add(geometry);
    for (const m of material ? [material].flat() : []) materials.add(m);
    if (object instanceof THREE.InstancedMesh) object.dispose();
  });
  const textures = new Set<THREE.Texture>();
  for (const m of materials) {
    for (const value of Object.values(m)) if (value instanceof THREE.Texture) textures.add(value);
  }
  for (const g of geometries) g.dispose();
  for (const t of textures) t.dispose();
  for (const m of materials) m.dispose();
}
