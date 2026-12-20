import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/**
 * Combines a parent's direct child meshes that share a material, so static
 * scenery and gun parts cost one draw call per material instead of one each.
 * Meshes marked userData.keep are left alone.
 */
export function mergeByMaterial(parent: THREE.Object3D) {
  const batches = new Map<THREE.Material, THREE.Mesh[]>();
  for (const child of parent.children) {
    if (!(child instanceof THREE.Mesh) || child.userData.keep) continue;
    const material = child.material as THREE.Material;
    batches.set(material, [...(batches.get(material) ?? []), child]);
  }
  const originals = new Set<THREE.BufferGeometry>();
  for (const [material, meshes] of batches) {
    const geometries = meshes.map((mesh) => {
      mesh.updateMatrix();
      originals.add(mesh.geometry);
      const geometry = mesh.geometry.index
        ? mesh.geometry.toNonIndexed()
        : mesh.geometry.clone();
      return geometry.applyMatrix4(mesh.matrix);
    });
    parent.remove(...meshes);
    parent.add(new THREE.Mesh(mergeGeometries(geometries), material));
    for (const geometry of geometries) geometry.dispose();
  }
  for (const geometry of originals) geometry.dispose();
}
