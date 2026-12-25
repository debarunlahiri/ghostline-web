import * as THREE from "three";

/** A small lit screen that only redraws when its number changes. */
export function buildCounter() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 72;
  const ctx = canvas.getContext("2d")!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  // Drawn over the gun, so no part of a model can hide it.
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.058, 0.033), material);
  mesh.rotation.y = 0.2;
  mesh.renderOrder = 2;

  let shown = "";
  const show = (text: string, low: boolean) => {
    if (shown === `${text}${low}`) return;
    shown = `${text}${low}`;
    const colour = low ? "#ff5a4d" : "#5dffb0";
    ctx.clearRect(0, 0, 128, 72);
    ctx.fillStyle = "rgba(6, 12, 16, 0.85)";
    ctx.fillRect(0, 0, 128, 72);
    ctx.strokeStyle = colour;
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 124, 68);
    ctx.fillStyle = colour;
    ctx.font = "bold 52px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 64, 39);
    texture.needsUpdate = true;
  };
  return { mesh, show };
}

/** A gloved hand and sleeve, fingers pointing away from the camera. */
export function buildHand(side: number) {
  const group = new THREE.Group();
  const glove = new THREE.MeshStandardMaterial({
    color: 0x1d1f24,
    roughness: 0.88,
  });
  const sleeve = new THREE.MeshStandardMaterial({
    color: 0x3c4133,
    roughness: 0.95,
  });
  const part = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
  ) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.x = rx;
    group.add(mesh);
  };
  part(new THREE.BoxGeometry(0.085, 0.035, 0.095), glove, 0, 0, 0);
  for (let i = 0; i < 4; i++) {
    part(
      new THREE.CapsuleGeometry(0.0095, 0.055, 3, 8),
      glove,
      (i - 1.5) * 0.022,
      -0.006,
      -0.082,
      Math.PI / 2 - 0.2,
    );
  }
  part(
    new THREE.CapsuleGeometry(0.012, 0.045, 3, 8),
    glove,
    side * 0.052,
    -0.006,
    -0.02,
    Math.PI / 2,
  );
  part(
    new THREE.CylinderGeometry(0.036, 0.058, 0.34, 12),
    sleeve,
    side * -0.02,
    -0.04,
    0.21,
    Math.PI / 2 + 0.22,
  );
  return group;
}

/** The armour plate held up while it is slotted into the vest. */
export function buildPlate() {
  const group = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({
    color: 0x2b333d,
    roughness: 0.55,
    metalness: 0.45,
  });
  const edge = new THREE.MeshBasicMaterial({
    color: 0x4db8ff,
    toneMapped: false,
  });
  // The outline of a ballistic plate: square below, corners cut on top.
  const shape = new THREE.Shape(
    [
      [-0.09, -0.12],
      [0.09, -0.12],
      [0.09, 0.07],
      [0.05, 0.12],
      [-0.05, 0.12],
      [-0.09, 0.07],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
  );
  const slab = new THREE.ExtrudeGeometry(shape, {
    depth: 0.018,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 1,
  });
  slab.translate(0, 0, -0.009);
  group.add(new THREE.Mesh(slab, body));
  for (const y of [-0.075, 0.055]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.008, 0.004), edge);
    stripe.position.set(0, y, 0.015);
    group.add(stripe);
  }
  group.scale.setScalar(0.85);
  return group;
}
