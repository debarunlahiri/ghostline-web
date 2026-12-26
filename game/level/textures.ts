import * as THREE from "three";
import type { Theme } from "../themes";

export function canvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d")!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Brushed panel with seams and bolts, tinted by the material colour. */
export function panelTexture(): THREE.CanvasTexture {
  const texture = canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = "#d8d8d8";
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      const shade = 190 + Math.floor(Math.random() * 55);
      ctx.fillStyle = `rgba(${shade},${shade},${shade},0.35)`;
      ctx.fillRect(
        Math.random() * 256,
        Math.random() * 256,
        1 + Math.random() * 5,
        1,
      );
    }
    // Grime: soft dark blotches, and streaks running down from the top seam.
    for (let i = 0; i < 14; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const radius = 18 + Math.random() * 46;
      const stain = ctx.createRadialGradient(x, y, 0, x, y, radius);
      stain.addColorStop(0, "rgba(60,52,48,0.16)");
      stain.addColorStop(1, "rgba(60,52,48,0)");
      ctx.fillStyle = stain;
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
    ctx.fillStyle = "rgba(50,45,45,0.09)";
    for (let i = 0; i < 18; i++) {
      ctx.fillRect(
        Math.random() * 256,
        4,
        1 + Math.random() * 3,
        30 + Math.random() * 120,
      );
    }
    ctx.strokeStyle = "#6f6f6f";
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 252);
    ctx.strokeStyle = "#f4f4f4";
    ctx.lineWidth = 1;
    ctx.strokeRect(6, 6, 244, 244);
    ctx.fillStyle = "#777";
    for (const x of [16, 240]) {
      for (const y of [16, 240]) {
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Upright ribs, as on the side of a shipping container. */
export function corrugatedTexture(): THREE.CanvasTexture {
  const texture = canvasTexture(256, 256, (ctx) => {
    for (let x = 0; x < 256; x += 32) {
      ctx.fillStyle = "#e8e8e8";
      ctx.fillRect(x, 0, 16, 256);
      ctx.fillStyle = "#a8a8a8";
      ctx.fillRect(x + 16, 0, 16, 256);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(x, 0, 3, 256);
      ctx.fillStyle = "#777777";
      ctx.fillRect(x + 29, 0, 3, 256);
    }
    ctx.fillStyle = "rgba(90,50,30,0.12)";
    for (let i = 0; i < 30; i++)
      ctx.fillRect(Math.random() * 256, Math.random() * 200, 3, 50);
    ctx.strokeStyle = "#666666";
    ctx.lineWidth = 8;
    ctx.strokeRect(0, 0, 256, 256);
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Speckled tarmac with the joints between slabs. */
export function asphaltTexture(): THREE.CanvasTexture {
  const texture = canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = "#cfcfcf";
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5000; i++) {
      const shade = 140 + Math.floor(Math.random() * 110);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    ctx.fillStyle = "#8a8a8a";
    ctx.fillRect(0, 0, 256, 2);
    ctx.fillRect(0, 0, 2, 256);
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** A gradient sky. It turns with the view. */
export function skyTexture(colours: Theme["sky"]): THREE.CanvasTexture {
  const texture = canvasTexture(64, 512, (ctx) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, 512);
    [0, 0.3, 0.45, 0.5, 0.55, 1].forEach((at, i) =>
      gradient.addColorStop(at, colours[i]),
    );
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 512);
  });
  texture.mapping = THREE.EquirectangularReflectionMapping;
  return texture;
}

export function signTexture(title: string, subtitle: string): THREE.CanvasTexture {
  return canvasTexture(512, 256, (ctx) => {
    ctx.fillStyle = "#0b0f18";
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = "#39e6d8";
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 492, 236);
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 46px system-ui, sans-serif";
    ctx.fillText(title, 256, 112);
    ctx.fillStyle = "#39e6d8";
    ctx.font = "30px system-ui, sans-serif";
    ctx.fillText(subtitle, 256, 176);
  });
}
