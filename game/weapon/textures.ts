import * as THREE from "three";

/** A soft round dot that fades from its centre, for glows and smoke. */
export function glowTexture(inner: string, outer: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const fill = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
  fill.addColorStop(0, inner);
  fill.addColorStop(0.45, outer);
  fill.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function paintedTexture(
  draw: (ctx: CanvasRenderingContext2D) => void,
  repeat: number,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  draw(canvas.getContext("2d")!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.setScalar(repeat);
  return texture;
}

export function woodTexture() {
  return paintedTexture((ctx) => {
    ctx.fillStyle = "#6b4226";
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 90; i++) {
      ctx.strokeStyle =
        Math.random() < 0.5 ? "rgba(40,20,8,0.45)" : "rgba(160,105,60,0.35)";
      ctx.lineWidth = 0.5 + Math.random() * 2;
      const y = Math.random() * 128;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(
        40,
        y + Math.random() * 8 - 4,
        90,
        y + Math.random() * 8 - 4,
        128,
        y,
      );
      ctx.stroke();
    }
  }, 6);
}

export function camoTexture() {
  return paintedTexture((ctx) => {
    ctx.fillStyle = "#3c4133";
    ctx.fillRect(0, 0, 128, 128);
    for (const colour of ["#565a43", "#2a2d25", "#6a634a"]) {
      ctx.fillStyle = colour;
      for (let i = 0; i < 22; i++) {
        ctx.beginPath();
        ctx.ellipse(
          Math.random() * 128,
          Math.random() * 128,
          4 + Math.random() * 13,
          3 + Math.random() * 7,
          Math.random() * 3,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
  }, 2);
}
