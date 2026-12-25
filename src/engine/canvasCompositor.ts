import type {
  CalloutItem,
  FramingMode,
  LogoCorner,
  StudioProject,
  TimelineBreakdown,
  TitleCardConfig,
} from '../types/studio';
import {
  computeFadeToBlackOpacity,
  computeKenBurnsTransform,
  computeLogoAlpha,
  computeTitleCardAlpha,
  getActiveSlidesAtTime,
} from './timelineEngine';
import { renderOverlay } from './overlayRegistry';

/**
 * Draws an image with Fill (center-crop) or Fit (matte border) framing and optional Ken Burns motion.
 */
function drawFramedImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  width: number,
  height: number,
  framing: FramingMode,
  matteColor: string,
  kb: { scale: number; panX: number; panY: number },
  alpha: number
): void {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

  if (framing === 'fit') {
    ctx.fillStyle = matteColor || '#0D0F12';
    ctx.fillRect(0, 0, width, height);
  }

  const canvasRatio = width / height;
  const imgRatio = iw / ih;
  let drawW = width;
  let drawH = height;

  if (framing === 'fill') {
    if (imgRatio > canvasRatio) {
      drawH = height;
      drawW = height * imgRatio;
    } else {
      drawW = width;
      drawH = width / imgRatio;
    }
  } else {
    if (imgRatio > canvasRatio) {
      drawW = width;
      drawH = width / imgRatio;
    } else {
      drawH = height;
      drawW = height * imgRatio;
    }
  }

  ctx.translate(width / 2 + kb.panX * width, height / 2 + kb.panY * height);
  ctx.scale(kb.scale, kb.scale);
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function renderTitleCard(
  ctx: CanvasRenderingContext2D,
  titleCard: TitleCardConfig,
  alpha: number,
  width: number,
  height: number
): void {
  if (alpha <= 0.005 || !titleCard.title.trim()) return;
  const ref = Math.min(width, height) / 1080;
  const marginX = Math.round(72 * ref);
  const marginY = Math.round(88 * ref);
  const titleSize = Math.round(
    (titleCard.style === 'editorial-serif' ? 66 : titleCard.style === 'minimal-mono' ? 48 : 56) * ref
  );
  const subSize = Math.round(24 * ref);

  ctx.save();
  ctx.globalAlpha = alpha;

  const titleFont =
    titleCard.style === 'editorial-serif'
      ? `600 ${titleSize}px Georgia, "Times New Roman", serif`
      : titleCard.style === 'minimal-mono'
      ? `600 ${titleSize}px "JetBrains Mono", "SF Mono", ui-monospace, monospace`
      : `700 ${titleSize}px "SF Pro Display", "Avenir Next", system-ui, sans-serif`;

  const subFont = `400 ${subSize}px "SF Pro Display", "Avenir Next", system-ui, sans-serif`;

  ctx.font = titleFont;
  const titleWidth = ctx.measureText(titleCard.title).width;
  ctx.font = subFont;
  const subWidth = titleCard.subtitle.trim() ? ctx.measureText(titleCard.subtitle).width : 0;

  const padX = Math.round(32 * ref);
  const padY = Math.round(24 * ref);
  const hasSub = Boolean(titleCard.subtitle.trim());
  const blockW = Math.min(width - marginX * 2, Math.max(titleWidth, subWidth) + padX * 2);
  const blockH = titleSize + (hasSub ? subSize + Math.round(14 * ref) : 0) + padY * 2;

  let x = marginX;
  let y = height - marginY - blockH;
  let align: CanvasTextAlign = 'left';

  if (titleCard.position.includes('center') && titleCard.position !== 'center') {
    x = (width - blockW) / 2;
    align = 'center';
  } else if (titleCard.position.includes('right')) {
    x = width - marginX - blockW;
    align = 'right';
  }

  if (titleCard.position === 'center') {
    x = (width - blockW) / 2;
    y = (height - blockH) / 2;
    align = 'center';
  } else if (titleCard.position.startsWith('top')) {
    y = marginY;
  }

  // Style-specific backdrop
  if (titleCard.style === 'frosted-card') {
    drawRoundedRect(ctx, x, y, blockW, blockH, 16 * ref);
    ctx.fillStyle = 'rgba(13, 15, 18, 0.78)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(232, 236, 241, 0.22)';
    ctx.lineWidth = Math.max(1, 2 * ref);
    ctx.stroke();
  } else if (titleCard.style === 'lower-third') {
    ctx.fillStyle = 'rgba(13, 15, 18, 0.86)';
    ctx.fillRect(x, y, blockW, blockH);
    ctx.fillStyle = '#E07A3F';
    ctx.fillRect(x, y + blockH - Math.max(3, 5 * ref), blockW, Math.max(3, 5 * ref));
  } else if (titleCard.style === 'modern-bar') {
    const isTop = titleCard.position.startsWith('top');
    const scrimGrad = ctx.createLinearGradient(0, isTop ? 0 : y - 40 * ref, 0, isTop ? y + blockH + 56 * ref : height);
    if (isTop) {
      scrimGrad.addColorStop(0, 'rgba(0,0,0,0.58)');
      scrimGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = scrimGrad;
      ctx.fillRect(0, 0, width, y + blockH + 56 * ref);
    } else {
      scrimGrad.addColorStop(0, 'rgba(0,0,0,0)');
      scrimGrad.addColorStop(1, 'rgba(0,0,0,0.52)');
      ctx.fillStyle = scrimGrad;
      ctx.fillRect(0, y - 40 * ref, width, height - (y - 40 * ref));
    }
    if (align === 'left') {
      ctx.fillStyle = '#E07A3F';
      ctx.fillRect(x, y + padY * 0.7, Math.max(4, 6 * ref), blockH - padY * 1.4);
    }
  } else {
    // Editorial serif & minimal mono use crisp subtle drop shadow
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = Math.round(18 * ref);
    ctx.shadowOffsetY = Math.round(3 * ref);
  }

  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  const textX =
    align === 'center'
      ? x + blockW / 2
      : align === 'right'
      ? x + blockW - padX
      : x + padX + (titleCard.style === 'modern-bar' ? 14 * ref : 0);

  ctx.font = titleFont;
  ctx.fillStyle = '#F5F7FA';
  ctx.fillText(titleCard.title, textX, y + padY, blockW - padX * 2);

  if (hasSub) {
    ctx.font = subFont;
    ctx.fillStyle = 'rgba(232, 236, 241, 0.84)';
    ctx.fillText(titleCard.subtitle, textX, y + padY + titleSize + 12 * ref, blockW - padX * 2);
  }

  ctx.restore();
}

function renderLogoOverlay(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  corner: LogoCorner,
  paddingX: number,
  paddingY: number,
  scale: number,
  alpha: number,
  width: number,
  height: number
): void {
  if (alpha <= 0.005) return;
  const ref = Math.min(width, height) / 1080;
  const baseSize = 112 * ref * scale;
  const ratio = (img.naturalWidth || 1) / (img.naturalHeight || 1);
  const w = ratio >= 1 ? baseSize * ratio : baseSize;
  const h = ratio >= 1 ? baseSize : baseSize / ratio;
  const px = paddingX * ref;
  const py = paddingY * ref;

  const x = corner.includes('right') ? width - px - w : px;
  const y = corner.includes('bottom') ? height - py - h : py;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, x, y, w, h);
  ctx.restore();
}

function renderCallout(
  ctx: CanvasRenderingContext2D,
  item: CalloutItem,
  t: number,
  width: number,
  height: number
): void {
  if (t < item.startTime || t > item.endTime) return;
  const dur = Math.max(0.1, item.endTime - item.startTime);
  const ramp = Math.min(0.3, dur * 0.2);
  let alpha = 1;
  if (t < item.startTime + ramp) alpha = (t - item.startTime) / ramp;
  if (t > item.endTime - ramp) alpha = (item.endTime - t) / ramp;

  const cx = item.x * width;
  const cy = item.y * height;
  const r = item.radius * Math.min(width, height);
  const ref = Math.min(width, height) / 1080;

  ctx.save();
  ctx.globalAlpha = alpha;

  if (item.type === 'spotlight') {
    // Dim surrounding frame using even-odd clipping
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.arc(cx, cy, r, 0, Math.PI * 2, true);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
    ctx.fill('evenodd');

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = '#E07A3F';
    ctx.lineWidth = Math.max(2, 4 * ref);
    ctx.stroke();
  } else if (item.type === 'circle') {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = '#E07A3F';
    ctx.lineWidth = Math.max(3, 6 * ref);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, r + 6 * ref, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(224, 122, 63, 0.28)';
    ctx.lineWidth = Math.max(2, 4 * ref);
    ctx.stroke();
  } else if (item.type === 'arrow') {
    const startX = cx + r * 1.15;
    const startY = cy - r * 0.9;
    ctx.strokeStyle = '#E07A3F';
    ctx.fillStyle = '#E07A3F';
    ctx.lineWidth = Math.max(4, 7 * ref);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(cx, cy);
    ctx.stroke();

    const angle = Math.atan2(cy - startY, cx - startX);
    const headLen = 26 * ref;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx - headLen * Math.cos(angle - Math.PI / 6), cy - headLen * Math.sin(angle - Math.PI / 6));
    ctx.lineTo(cx - headLen * Math.cos(angle + Math.PI / 6), cy - headLen * Math.sin(angle + Math.PI / 6));
    ctx.closePath();
    ctx.fill();
  }

  if (item.label.trim()) {
    const fontSize = Math.round(24 * ref);
    ctx.font = `600 ${fontSize}px "SF Pro Display", system-ui, sans-serif`;
    const metrics = ctx.measureText(item.label);
    const bw = metrics.width + 28 * ref;
    const bh = fontSize + 18 * ref;
    const bx = Math.max(24 * ref, Math.min(width - bw - 24 * ref, cx - bw / 2));
    const by = Math.max(24 * ref, Math.min(height - bh - 24 * ref, cy + r + 18 * ref));
    drawRoundedRect(ctx, bx, by, bw, bh, 8 * ref);
    ctx.fillStyle = 'rgba(13, 15, 18, 0.88)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(224, 122, 63, 0.7)';
    ctx.lineWidth = Math.max(1, 2 * ref);
    ctx.stroke();
    ctx.fillStyle = '#F5F7FA';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(item.label, bx + bw / 2, by + bh / 2);
  }

  ctx.restore();
}

function renderCaptions(
  ctx: CanvasRenderingContext2D,
  project: StudioProject,
  t: number,
  width: number,
  height: number
): void {
  if (!project.captions.burnIn) return;
  const active = project.captions.entries.find((e) => t >= e.startTime && t <= e.endTime);
  if (!active || !active.text.trim()) return;

  const ref = Math.min(width, height) / 1080;
  const fontSize = Math.max(14, Math.round(project.captions.fontSize * ref));
  ctx.save();
  ctx.font = `500 ${fontSize}px "SF Pro Display", "Avenir Next", system-ui, sans-serif`;
  const maxLineW = width * 0.82;

  // Word-wrap lines cleanly
  const words = active.text.replace(/\n/g, ' ').split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxLineW && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);

  const lineH = fontSize * 1.32;
  const padX = Math.round(28 * ref);
  const padY = Math.round(14 * ref);
  const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
  const boxW = Math.min(width - 48 * ref, widest + padX * 2);
  const boxH = lines.length * lineH + padY * 2;
  const boxX = (width - boxW) / 2;
  const boxY =
    project.captions.position === 'top'
      ? Math.round(72 * ref)
      : height - Math.round(80 * ref) - boxH;

  if (project.captions.bgOpacity > 0) {
    drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 10 * ref);
    ctx.fillStyle = `rgba(10, 12, 16, ${Math.min(1, project.captions.bgOpacity / 100)})`;
    ctx.fill();
  }

  ctx.fillStyle = '#F7F8FA';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  lines.forEach((l, i) => {
    ctx.fillText(l, width / 2, boxY + padY + i * lineH, boxW - padX);
  });
  ctx.restore();
}

export function renderStudioFrame(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  time: number;
  project: StudioProject;
  breakdown: TimelineBreakdown;
  images: Map<string, HTMLImageElement>;
  logoImage: HTMLImageElement | null;
  outroImage: HTMLImageElement | null;
}): void {
  const { ctx, width, height, time, project, breakdown, images, logoImage, outroImage } = params;

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#07080A';
  ctx.fillRect(0, 0, width, height);

  const { layers, isOutro, outroAlpha } = getActiveSlidesAtTime(breakdown, time);

  // 1. Render active slides (with crossfade overlap + Ken Burns)
  for (const layer of layers) {
    const slide = project.slides[layer.slideIndex];
    if (!slide) continue;
    const img = images.get(slide.id);
    if (img && img.complete && img.naturalWidth > 0) {
      const kb = computeKenBurnsTransform(slide.kenBurns, slide.kenBurnsDir, layer.progress);
      drawFramedImage(ctx, img, width, height, slide.framing, slide.matteColor, kb, layer.alpha);
    } else {
      // Polished fallback canvas slide if image is still loading
      ctx.save();
      ctx.globalAlpha = layer.alpha;
      const g = ctx.createLinearGradient(0, 0, width, height);
      g.addColorStop(0, '#161A22');
      g.addColorStop(1, '#0D0F12');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#9AA6B8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `600 ${Math.round(Math.min(width, height) * 0.04)}px system-ui, sans-serif`;
      ctx.fillText(slide.chapterLabel || slide.name, width / 2, height / 2);
      ctx.restore();
    }
  }

  // 2. Render optional Outro Card slot
  if (isOutro && outroImage && outroImage.complete && outroImage.naturalWidth > 0) {
    drawFramedImage(
      ctx,
      outroImage,
      width,
      height,
      project.outroCard.framing,
      project.outroCard.matteColor,
      { scale: 1, panX: 0, panY: 0 },
      outroAlpha
    );
  }

  // 3. Modular procedural overlay layer
  renderOverlay(ctx, project.overlay.id, width, height, project.overlay.intensity, time);

  // 4. Timestamped callouts & pointers
  if (project.callouts.enabled) {
    for (const item of project.callouts.items) {
      renderCallout(ctx, item, time, width, height);
    }
  }

  // 5. Modular title card layer
  const titleAlpha = computeTitleCardAlpha(time, project.titleCard, breakdown);
  if (titleAlpha > 0) {
    renderTitleCard(ctx, project.titleCard, titleAlpha, width, height);
  }

  // 6. Logo overlay pinned to corner with pixel padding and visibility window
  const logoAlpha = computeLogoAlpha(time, project.logo);
  if (logoAlpha > 0 && logoImage && logoImage.complete && logoImage.naturalWidth > 0) {
    renderLogoOverlay(
      ctx,
      logoImage,
      project.logo.corner,
      project.logo.paddingX,
      project.logo.paddingY,
      project.logo.scale,
      logoAlpha,
      width,
      height
    );
  }

  // 7. Burn-in captions
  renderCaptions(ctx, project, time, width, height);

  // 8. Final fade-to-black
  const ftb = computeFadeToBlackOpacity(
    time,
    breakdown.totalDuration,
    breakdown.fadeToBlackDuration
  );
  if (ftb > 0) {
    ctx.fillStyle = `rgba(0, 0, 0, ${ftb})`;
    ctx.fillRect(0, 0, width, height);
  }
}
