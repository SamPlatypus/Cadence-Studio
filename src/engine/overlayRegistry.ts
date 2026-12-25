import type { OverlayId } from '../types/studio';

export interface OverlayDescriptor {
  id: OverlayId;
  label: string;
  description: string;
  render: (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    intensity: number, // 0..1
    time: number
  ) => void;
}

// Reusable cached grain pattern canvas for smooth zero-allocation film grain rendering
let cachedGrainCanvas: HTMLCanvasElement | null = null;
function getGrainCanvas(): HTMLCanvasElement {
  if (cachedGrainCanvas) return cachedGrainCanvas;
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 160;
  const gctx = c.getContext('2d');
  if (gctx) {
    const img = gctx.createImageData(c.width, c.height);
    let seed = 1337;
    for (let i = 0; i < img.data.length; i += 4) {
      seed = (seed * 16807) % 2147483647;
      const v = (seed & 0xff);
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    gctx.putImageData(img, 0, 0);
  }
  cachedGrainCanvas = c;
  return c;
}

export const OVERLAY_REGISTRY: OverlayDescriptor[] = [
  {
    id: 'none',
    label: 'None',
    description: 'Clean unaltered slide frame.',
    render: () => {},
  },
  {
    id: 'vignette',
    label: 'Studio Vignette',
    description: 'Soft darkroom edge falloff keeping focus on center content.',
    render: (ctx, w, h, intensity) => {
      const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.72);
      grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      grad.addColorStop(1, `rgba(6, 8, 12, ${0.78 * intensity})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    },
  },
  {
    id: 'paper-grain',
    label: 'Fine Paper Grain',
    description: 'Subtle procedural analog texture over slides and gradients.',
    render: (ctx, w, h, intensity, time) => {
      const grain = getGrainCanvas();
      ctx.save();
      ctx.globalAlpha = 0.22 * intensity;
      ctx.globalCompositeOperation = 'overlay';
      const offsetX = Math.floor((time * 24) % grain.width);
      const offsetY = Math.floor((time * 17) % grain.height);
      const pattern = ctx.createPattern(grain, 'repeat');
      if (pattern) {
        ctx.translate(-offsetX, -offsetY);
        ctx.fillStyle = pattern;
        ctx.fillRect(offsetX, offsetY, w + grain.width, h + grain.height);
      }
      ctx.restore();
    },
  },
  {
    id: 'warm-glow',
    label: 'Warm Key Glow',
    description: 'Gentle amber light bloom radiating from upper-left frame.',
    render: (ctx, w, h, intensity) => {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const grad = ctx.createRadialGradient(w * 0.12, h * 0.15, 0, w * 0.12, h * 0.15, Math.max(w, h) * 0.78);
      grad.addColorStop(0, `rgba(224, 134, 72, ${0.32 * intensity})`);
      grad.addColorStop(0.55, `rgba(180, 102, 54, ${0.1 * intensity})`);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    },
  },
  {
    id: 'scanlines',
    label: 'Subtle Scanlines',
    description: 'Delicate horizontal lines suited to technical lecture demos.',
    render: (ctx, w, h, intensity) => {
      ctx.save();
      ctx.fillStyle = `rgba(0, 0, 0, ${0.22 * intensity})`;
      const step = Math.max(3, Math.round(h / 240));
      for (let y = 0; y < h; y += step * 2) {
        ctx.fillRect(0, y, w, step);
      }
      ctx.restore();
    },
  },
  {
    id: 'editorial-frame',
    label: 'Editorial Hairline Frame',
    description: 'Precision inset border framing course slides cleanly.',
    render: (ctx, w, h, intensity) => {
      const margin = Math.round(Math.min(w, h) * 0.045);
      ctx.save();
      ctx.strokeStyle = `rgba(232, 236, 241, ${0.65 * intensity})`;
      ctx.lineWidth = Math.max(1, Math.round(Math.min(w, h) * 0.002));
      ctx.strokeRect(margin, margin, w - margin * 2, h - margin * 2);
      ctx.restore();
    },
  },
  {
    id: 'rule-of-thirds',
    label: 'Composition Grid',
    description: 'Faint rule-of-thirds guide for instructional diagrams.',
    render: (ctx, w, h, intensity) => {
      ctx.save();
      ctx.strokeStyle = `rgba(232, 236, 241, ${0.38 * intensity})`;
      ctx.lineWidth = Math.max(1, Math.round(Math.min(w, h) * 0.0015));
      ctx.beginPath();
      ctx.moveTo(w / 3, 0);
      ctx.lineTo(w / 3, h);
      ctx.moveTo((w * 2) / 3, 0);
      ctx.lineTo((w * 2) / 3, h);
      ctx.moveTo(0, h / 3);
      ctx.lineTo(w, h / 3);
      ctx.moveTo(0, (h * 2) / 3);
      ctx.lineTo(w, (h * 2) / 3);
      ctx.stroke();
      ctx.restore();
    },
  },
];

export function renderOverlay(
  ctx: CanvasRenderingContext2D,
  id: OverlayId,
  width: number,
  height: number,
  intensityPercent: number,
  time: number
): void {
  if (id === 'none' || intensityPercent <= 0) return;
  const entry = OVERLAY_REGISTRY.find((o) => o.id === id);
  if (!entry) return;
  entry.render(ctx, width, height, Math.max(0, Math.min(1, intensityPercent / 100)), time);
}
