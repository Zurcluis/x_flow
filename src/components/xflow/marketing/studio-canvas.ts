import { MAX_MEDIA_BYTES } from "@/domains/marketing/rules";
import type {
  StudioDocument,
  StudioImageLayer,
  StudioLayer,
  StudioShapeLayer,
  StudioTextLayer,
} from "@/domains/marketing/studio";

const imageCache = new Map<string, Promise<HTMLImageElement>>();

export function loadStudioImage(src: string): Promise<HTMLImageElement> {
  const existing = imageCache.get(src);
  if (existing) return existing;

  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    if (/^https?:\/\//i.test(src)) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => resolve(img);
    img.onerror = () => {
      imageCache.delete(src);
      reject(new Error(`Não foi possível carregar a imagem: ${src}`));
    };
    img.src = src;
  });

  imageCache.set(src, promise);
  return promise;
}

function hexToRgba(hex: string, alpha: number): string {
  const cleaned = hex.trim().replace("#", "");
  const full =
    cleaned.length === 3
      ? cleaned
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : cleaned.padEnd(6, "0").slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return `rgba(13, 15, 14, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  if (radius === 0) {
    ctx.rect(x, y, w, h);
  } else {
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
  }
  ctx.closePath();
}

function drawImageLayer(
  ctx: CanvasRenderingContext2D,
  layer: StudioImageLayer,
  img: HTMLImageElement
) {
  ctx.save();
  ctx.globalAlpha = layer.opacity;

  const cx = layer.x + layer.width / 2;
  const cy = layer.y + layer.height / 2;
  ctx.translate(cx, cy);
  if (layer.rotation !== 0) {
    ctx.rotate((layer.rotation * Math.PI) / 180);
  }
  if (layer.flipX) {
    ctx.scale(-1, 1);
  }

  const dx = -layer.width / 2;
  const dy = -layer.height / 2;
  drawRoundedRectPath(ctx, dx, dy, layer.width, layer.height, layer.borderRadius);
  ctx.clip();

  if (layer.brightness !== 1 || layer.contrast !== 1 || layer.saturate !== 1) {
    ctx.filter = `brightness(${layer.brightness}) contrast(${layer.contrast}) saturate(${layer.saturate})`;
  }

  const iw = img.naturalWidth || img.width || 1;
  const ih = img.naturalHeight || img.height || 1;
  const targetRatio = layer.width / Math.max(1, layer.height);
  const srcRatio = iw / Math.max(1, ih);

  if (layer.fit === "contain") {
    let drawW = layer.width;
    let drawH = layer.height;
    if (srcRatio > targetRatio) {
      drawH = layer.width / srcRatio;
    } else {
      drawW = layer.height * srcRatio;
    }
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  } else {
    let sx = 0;
    let sy = 0;
    let sw = iw;
    let sh = ih;
    if (srcRatio > targetRatio) {
      sw = ih * targetRatio;
      sx = (iw - sw) / 2;
    } else {
      sh = iw / targetRatio;
      sy = (ih - sh) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, layer.width, layer.height);
  }
  ctx.restore();
}

function drawShapeLayer(ctx: CanvasRenderingContext2D, layer: StudioShapeLayer) {
  ctx.save();
  ctx.globalAlpha = layer.opacity;
  const cx = layer.x + layer.width / 2;
  const cy = layer.y + layer.height / 2;
  ctx.translate(cx, cy);
  if (layer.rotation !== 0) {
    ctx.rotate((layer.rotation * Math.PI) / 180);
  }

  const dx = -layer.width / 2;
  const dy = -layer.height / 2;

  if (layer.shapeKind === "plate") {
    // Official clean X-Motion cover plate: dark body, subtle gold frame, "X xx xmotion"
    drawRoundedRectPath(ctx, dx, dy, layer.width, layer.height, Math.min(8, layer.borderRadius));
    ctx.fillStyle = layer.fill || "#0d0f0e";
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, layer.strokeWidth || 2);
    ctx.strokeStyle = layer.stroke || "rgba(197, 170, 121, 0.72)";
    ctx.stroke();

    // Left accent stripe (European plate proportion)
    const bandW = Math.round(layer.width * 0.14);
    ctx.save();
    drawRoundedRectPath(ctx, dx, dy, layer.width, layer.height, Math.min(8, layer.borderRadius));
    ctx.clip();
    ctx.fillStyle = "#171a18";
    ctx.fillRect(dx, dy, bandW, layer.height);
    ctx.fillStyle = "#c5aa79";
    ctx.fillRect(dx + bandW - 1.5, dy, 1.5, layer.height);
    ctx.restore();

    const smallFont = Math.max(10, Math.round(layer.height * 0.34));
    const wordFont = Math.max(11, Math.round(layer.height * 0.31));
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.fillStyle = "#f2f1ec";
    ctx.font = `700 ${smallFont}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText("X", dx + bandW / 2, 0);

    // Double XX mark + xmotion wordmark in right main field
    const mainCx = dx + bandW + (layer.width - bandW) / 2;
    ctx.fillStyle = "#c5aa79";
    ctx.font = `700 ${Math.max(8, Math.round(layer.height * 0.2))}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText("XX", mainCx, -layer.height * 0.17);
    ctx.fillStyle = "#f2f1ec";
    ctx.font = `600 ${wordFont}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText("xmotion", mainCx, layer.height * 0.14);

    ctx.restore();
    return;
  }

  drawRoundedRectPath(ctx, dx, dy, layer.width, layer.height, layer.borderRadius);
  if (layer.fill) {
    ctx.fillStyle = layer.fill;
    ctx.fill();
  }
  if (layer.stroke && layer.strokeWidth > 0) {
    ctx.strokeStyle = layer.stroke;
    ctx.lineWidth = layer.strokeWidth;
    ctx.stroke();
  }
  ctx.restore();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  letterSpacing: number
): string[] {
  const paragraphs = text.split("\n");
  const lines: string[] = [];

  const measureLine = (str: string): number => {
    if (!str) return 0;
    const base = ctx.measureText(str).width;
    return base + Math.max(0, str.length - 1) * letterSpacing;
  };

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const candidate = `${current} ${words[i]}`;
      if (measureLine(candidate) <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

function drawTextWithTracking(
  ctx: CanvasRenderingContext2D,
  line: string,
  x: number,
  y: number,
  align: "left" | "center" | "right",
  letterSpacing: number
) {
  if (Math.abs(letterSpacing) < 0.15) {
    ctx.textAlign = align;
    ctx.fillText(line, x, y);
    return;
  }

  const chars = Array.from(line);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalWidth =
    widths.reduce((acc, w) => acc + w, 0) + Math.max(0, chars.length - 1) * letterSpacing;

  let cursorX = x;
  if (align === "center") cursorX = x - totalWidth / 2;
  else if (align === "right") cursorX = x - totalWidth;

  ctx.textAlign = "left";
  for (let i = 0; i < chars.length; i += 1) {
    ctx.fillText(chars[i], cursorX, y);
    cursorX += widths[i] + letterSpacing;
  }
}

function drawTextLayer(ctx: CanvasRenderingContext2D, layer: StudioTextLayer) {
  ctx.save();
  ctx.globalAlpha = layer.opacity;
  const cx = layer.x + layer.width / 2;
  const cy = layer.y + layer.height / 2;
  ctx.translate(cx, cy);
  if (layer.rotation !== 0) {
    ctx.rotate((layer.rotation * Math.PI) / 180);
  }

  const dx = -layer.width / 2;
  const dy = -layer.height / 2;

  if (layer.backgroundColor) {
    drawRoundedRectPath(ctx, dx, dy, layer.width, layer.height, layer.borderRadius);
    ctx.fillStyle = layer.backgroundColor;
    ctx.fill();
  }

  const content = layer.uppercase ? layer.text.toUpperCase() : layer.text;
  ctx.font = `${layer.fontWeight} ${layer.fontSize}px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.textBaseline = "top";
  ctx.fillStyle = layer.color;

  if (layer.shadow) {
    ctx.shadowColor = "rgba(0, 0, 0, 0.58)";
    ctx.shadowBlur = Math.max(8, Math.round(layer.fontSize * 0.28));
    ctx.shadowOffsetY = 3;
  }

  const padX = layer.backgroundColor ? layer.paddingX : 0;
  const padY = layer.backgroundColor ? layer.paddingY : 0;
  const innerW = Math.max(40, layer.width - padX * 2);
  const lines = wrapTextLines(ctx, content, innerW, layer.letterSpacing);
  const lineH = layer.fontSize * layer.lineHeight;

  let anchorX = dx + padX;
  if (layer.align === "center") anchorX = 0;
  else if (layer.align === "right") anchorX = dx + layer.width - padX;

  for (let i = 0; i < lines.length; i += 1) {
    drawTextWithTracking(
      ctx,
      lines[i],
      anchorX,
      dy + padY + i * lineH,
      layer.align,
      layer.letterSpacing
    );
  }
  ctx.restore();
}

function isLogoLayer(layer: StudioLayer): boolean {
  return layer.type === "image" && layer.src.includes("/logo/");
}

function drawGradients(ctx: CanvasRenderingContext2D, doc: StudioDocument) {
  const { topGradient, bottomGradient } = doc.background;
  if (topGradient.enabled && topGradient.opacity > 0) {
    const endY = Math.round(doc.height * Math.max(0.08, Math.min(0.8, topGradient.coverage)));
    const grad = ctx.createLinearGradient(0, 0, 0, endY);
    grad.addColorStop(0, hexToRgba(topGradient.color, topGradient.opacity));
    grad.addColorStop(0.55, hexToRgba(topGradient.color, topGradient.opacity * 0.55));
    grad.addColorStop(1, hexToRgba(topGradient.color, 0));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, doc.width, endY);
  }
  if (bottomGradient.enabled && bottomGradient.opacity > 0) {
    const startY = Math.round(doc.height * (1 - Math.max(0.08, Math.min(0.8, bottomGradient.coverage))));
    const grad = ctx.createLinearGradient(0, startY, 0, doc.height);
    grad.addColorStop(0, hexToRgba(bottomGradient.color, 0));
    grad.addColorStop(0.45, hexToRgba(bottomGradient.color, bottomGradient.opacity * 0.65));
    grad.addColorStop(1, hexToRgba(bottomGradient.color, bottomGradient.opacity));
    ctx.fillStyle = grad;
    ctx.fillRect(0, startY, doc.width, doc.height - startY);
  }
}

export async function renderStudioDocumentToCanvas(
  doc: StudioDocument,
  canvas: HTMLCanvasElement
): Promise<void> {
  if (canvas.width !== doc.width) canvas.width = doc.width;
  if (canvas.height !== doc.height) canvas.height = doc.height;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  if (typeof document !== "undefined" && "fonts" in document) {
    await document.fonts.ready.catch(() => undefined);
  }

  // Preload visible images in parallel
  const visibleImages = doc.layers.filter(
    (l): l is StudioImageLayer => l.visible && l.type === "image"
  );
  const loadedEntries = await Promise.all(
    visibleImages.map(async (layer) => {
      try {
        const img = await loadStudioImage(layer.src);
        return [layer.id, img] as const;
      } catch {
        return [layer.id, null] as const;
      }
    })
  );
  const imageMap = new Map(loadedEntries);

  // 1. Base background fill
  ctx.clearRect(0, 0, doc.width, doc.height);
  ctx.fillStyle = doc.background.color || "#0d0f0e";
  ctx.fillRect(0, 0, doc.width, doc.height);

  // 2. Render layers in strict Z-order, placing top/bottom vignette gradients right after background photo(s)
  let gradientsDrawn = false;
  const firstForegroundIdx = doc.layers.findIndex(
    (l) => l.visible && (l.type !== "image" || isLogoLayer(l))
  );

  for (let i = 0; i < doc.layers.length; i += 1) {
    if (!gradientsDrawn && (firstForegroundIdx === -1 ? false : i === firstForegroundIdx)) {
      drawGradients(ctx, doc);
      gradientsDrawn = true;
    }
    const layer = doc.layers[i];
    if (!layer.visible) continue;
    if (layer.type === "image") {
      const img = imageMap.get(layer.id);
      if (img) drawImageLayer(ctx, layer, img);
    } else if (layer.type === "shape") {
      drawShapeLayer(ctx, layer);
    } else if (layer.type === "text") {
      drawTextLayer(ctx, layer);
    }
  }

  if (!gradientsDrawn) {
    drawGradients(ctx, doc);
  }
}

export async function exportStudioDocumentDataUrl(
  doc: StudioDocument,
  mode: "download-png" | "post-storage"
): Promise<{ dataUrl: string; mimeType: string }> {
  const offscreen = document.createElement("canvas");
  await renderStudioDocumentToCanvas(doc, offscreen);

  if (mode === "download-png") {
    return {
      dataUrl: offscreen.toDataURL("image/png"),
      mimeType: "image/png",
    };
  }

  // Fit within MAX_MEDIA_BYTES (1.5 MB) at native 1080×1350 or 1080×1920 resolution
  const attempts: Array<[string, number]> = [
    ["image/webp", 0.92],
    ["image/webp", 0.86],
    ["image/jpeg", 0.9],
    ["image/jpeg", 0.82],
    ["image/jpeg", 0.72],
  ];

  for (const [mime, quality] of attempts) {
    const candidate = offscreen.toDataURL(mime, quality);
    const b64 = candidate.split(",")[1] ?? "";
    const byteLength = Math.floor((b64.length * 3) / 4);
    if (byteLength <= MAX_MEDIA_BYTES - 30_000 && candidate.startsWith(`data:${mime}`)) {
      return { dataUrl: candidate, mimeType: mime };
    }
  }

  const fallback = offscreen.toDataURL("image/jpeg", 0.65);
  return { dataUrl: fallback, mimeType: "image/jpeg" };
}
