import * as THREE from "three";

/** Scales box UVs by world size so the panel texture tiles instead of stretching. */
export function tiledBox(
  w: number,
  h: number,
  d: number,
  tile: number,
): THREE.BoxGeometry {
  const geometry = new THREE.BoxGeometry(w, h, d);
  const uv = geometry.attributes.uv;
  // BoxGeometry face order: +x, -x, +y, -y, +z, -z (four vertices each).
  const faces: [number, number][] = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  faces.forEach(([u, v], face) => {
    for (let i = face * 4; i < face * 4 + 4; i++) {
      uv.setXY(i, (uv.getX(i) * u) / tile, (uv.getY(i) * v) / tile);
    }
  });
  return geometry;
}

/**
 * Gets a level ready for shadows. They are cast only while the sun's castShadow
 * is on. The light is moved out along its own direction and aimed at the middle
 * of the map, so that one shadow map covers all of it.
 */
export function prepareShadows(
  group: THREE.Group,
  sun: THREE.DirectionalLight,
  centre: THREE.Vector3,
  reach: number,
  open: THREE.Material[] = [],
) {
  sun.position.setLength(reach * 2).add(centre);
  sun.target.position.copy(centre);
  group.add(sun.target);
  const { shadow } = sun;
  shadow.mapSize.set(2048, 2048);
  // Softens the edges.
  shadow.radius = 3;
  shadow.camera.left = shadow.camera.bottom = -reach;
  shadow.camera.right = shadow.camera.top = reach;
  shadow.camera.far = reach * 4;
  shadow.bias = -0.0005;
  shadow.normalBias = 0.04;
  group.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    if (!(object.material instanceof THREE.MeshLambertMaterial)) return;
    object.receiveShadow = true;
    object.castShadow = !open.includes(object.material);
  });
}
