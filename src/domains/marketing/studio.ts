import type { SocialFormat } from "./types";

export type StudioAspectPreset = "story" | "feed" | "square";

export interface StudioCanvasDimensions {
  preset: StudioAspectPreset;
  label: string;
  aspectLabel: string;
  width: number;
  height: number;
}

export const STUDIO_CANVAS_PRESETS: Record<StudioAspectPreset, StudioCanvasDimensions> = {
  story: {
    preset: "story",
    label: "Story",
    aspectLabel: "9:16 · 1080×1920",
    width: 1080,
    height: 1920,
  },
  feed: {
    preset: "feed",
    label: "Publicação / Carrossel",
    aspectLabel: "4:5 · 1080×1350",
    width: 1080,
    height: 1350,
  },
  square: {
    preset: "square",
    label: "Quadrado",
    aspectLabel: "1:1 · 1080×1080",
    width: 1080,
    height: 1080,
  },
};

export interface StudioGradientOverlay {
  enabled: boolean;
  color: string;
  opacity: number; // 0..1
  coverage: number; // 0.1..0.65 (fraction of canvas height)
}

export interface StudioBackground {
  color: string;
  topGradient: StudioGradientOverlay;
  bottomGradient: StudioGradientOverlay;
}

interface StudioLayerBase {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number; // degrees
  opacity: number; // 0..1
  visible: boolean;
  locked: boolean;
}

export interface StudioImageLayer extends StudioLayerBase {
  type: "image";
  src: string;
  fit: "cover" | "contain";
  borderRadius: number;
  flipX: boolean;
  brightness: number; // 0.5..1.8 (default 1)
  contrast: number; // 0.5..1.8 (default 1)
  saturate: number; // 0..2 (default 1)
}

export interface StudioTextLayer extends StudioLayerBase {
  type: "text";
  text: string;
  fontSize: number;
  fontWeight: 400 | 500 | 600 | 700 | 800;
  color: string;
  align: "left" | "center" | "right";
  letterSpacing: number; // em-like px tracking
  lineHeight: number; // multiplier (0.9..1.8)
  uppercase: boolean;
  backgroundColor: string; // "" for transparent
  paddingX: number;
  paddingY: number;
  borderRadius: number;
  shadow: boolean;
}

export interface StudioShapeLayer extends StudioLayerBase {
  type: "shape";
  shapeKind: "rect" | "line" | "plate";
  fill: string;
  stroke: string;
  strokeWidth: number;
  borderRadius: number;
}

export type StudioLayer = StudioImageLayer | StudioTextLayer | StudioShapeLayer;

export interface StudioDocument {
  id: string;
  name: string;
  preset: StudioAspectPreset;
  width: number;
  height: number;
  background: StudioBackground;
  layers: StudioLayer[];
  sourceRecipeId?: string;
}

export interface StudioTemplateMeta {
  id: string;
  name: string;
  description: string;
  preset: StudioAspectPreset;
  accentColor: string;
  build: (options?: { imageSrc?: string; title?: string; subtitle?: string }) => StudioDocument;
}

export interface StudioGuideLine {
  axis: "x" | "y";
  position: number;
}

export function uidStudio(prefix = "layer"): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

export function formatToStudioPreset(format: SocialFormat): StudioAspectPreset {
  return format === "story" ? "story" : "feed";
}

export function defaultStudioBackground(theme: "dark" | "light" = "dark"): StudioBackground {
  if (theme === "light") {
    return {
      color: "#f2f1ec",
      topGradient: { enabled: false, color: "#f2f1ec", opacity: 0.85, coverage: 0.34 },
      bottomGradient: { enabled: false, color: "#f2f1ec", opacity: 0.9, coverage: 0.38 },
    };
  }
  return {
    color: "#0d0f0e",
    topGradient: { enabled: true, color: "#0d0f0e", opacity: 0.92, coverage: 0.34 },
    bottomGradient: { enabled: true, color: "#0d0f0e", opacity: 0.96, coverage: 0.42 },
  };
}

export function createLogoLayer(
  variant: "v2" | "horizontal" = "v2",
  overrides: Partial<StudioImageLayer> = {}
): StudioImageLayer {
  const width = variant === "v2" ? 250 : 280;
  const height = variant === "v2" ? 130 : 88;
  return {
    id: uidStudio("logo"),
    type: "image",
    name: variant === "v2" ? "Logo X-Motion" : "Logo Horizontal",
    src: variant === "v2" ? "/logo/logo-v2.png" : "/logo/logo.png",
    x: 64,
    y: 205,
    width,
    height,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    fit: "contain",
    borderRadius: 0,
    flipX: false,
    brightness: 1,
    contrast: 1,
    saturate: 1,
    ...overrides,
  };
}

export function createLicensePlateLayer(
  canvasWidth = 1080,
  canvasHeight = 1350,
  overrides: Partial<StudioShapeLayer> = {}
): StudioShapeLayer {
  const width = 280;
  const height = 66;
  return {
    id: uidStudio("plate"),
    type: "shape",
    shapeKind: "plate",
    name: "Placa X-Motion",
    x: Math.round((canvasWidth - width) / 2),
    y: Math.round(canvasHeight * 0.62),
    width,
    height,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    fill: "#0d0f0e",
    stroke: "#c5aa79",
    strokeWidth: 2,
    borderRadius: 6,
    ...overrides,
  };
}

export function createTextLayer(
  text: string,
  overrides: Partial<StudioTextLayer> = {}
): StudioTextLayer {
  return {
    id: uidStudio("text"),
    type: "text",
    name: text.trim().slice(0, 22) || "Texto",
    text,
    x: 64,
    y: 920,
    width: 952,
    height: 180,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    fontSize: 64,
    fontWeight: 700,
    color: "#f2f1ec",
    align: "left",
    letterSpacing: -1.2,
    lineHeight: 1.08,
    uppercase: false,
    backgroundColor: "",
    paddingX: 16,
    paddingY: 12,
    borderRadius: 0,
    shadow: true,
    ...overrides,
  };
}

export function createPhotoLayer(
  src: string,
  canvasWidth: number,
  canvasHeight: number,
  name = "Fotografia"
): StudioImageLayer {
  return {
    id: uidStudio("img"),
    type: "image",
    name,
    src,
    x: 0,
    y: 0,
    width: canvasWidth,
    height: canvasHeight,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    fit: "cover",
    borderRadius: 0,
    flipX: false,
    brightness: 1,
    contrast: 1,
    saturate: 1,
  };
}

export const STUDIO_TEMPLATES: StudioTemplateMeta[] = [
  {
    id: "story-dark-teaser",
    name: "Story Escuro Editorial",
    description: "Fundo #0d0f0e, degradê topo/base, logo original e título forte em zona segura.",
    preset: "story",
    accentColor: "#c5aa79",
    build: (opts) => {
      const dims = STUDIO_CANVAS_PRESETS.story;
      const layers: StudioLayer[] = [];
      if (opts?.imageSrc) {
        layers.push(createPhotoLayer(opts.imageSrc, dims.width, dims.height, "Foto de fundo"));
      }
      layers.push(
        createLogoLayer("v2", { x: 64, y: 205, width: 245, height: 126 }),
        createTextLayer("NOVO PROJETO", {
          name: "Etiqueta",
          x: 64,
          y: 1290,
          width: 680,
          height: 36,
          fontSize: 20,
          fontWeight: 600,
          color: "#c5aa79",
          letterSpacing: 4,
          lineHeight: 1.2,
          uppercase: true,
          shadow: false,
        }),
        createTextLayer(opts?.title || "Proteção integral sem comprometer o brilho.", {
          name: "Título principal",
          x: 64,
          y: 1344,
          width: 952,
          height: 220,
          fontSize: 74,
          fontWeight: 800,
          color: "#f2f1ec",
          letterSpacing: -2.2,
          lineHeight: 1.02,
        }),
        createTextLayer(opts?.subtitle || "No nosso espaço em Barcelos.", {
          name: "Subtítulo",
          x: 64,
          y: 1580,
          width: 820,
          height: 54,
          fontSize: 30,
          fontWeight: 400,
          color: "#d4d0c5",
          letterSpacing: -0.2,
          lineHeight: 1.3,
          shadow: false,
        }),
        {
          id: uidStudio("rule"),
          type: "shape",
          shapeKind: "line",
          name: "Filete dourado",
          x: 64,
          y: 1650,
          width: 64,
          height: 4,
          rotation: 0,
          opacity: 0.7,
          visible: true,
          locked: false,
          fill: "#c5aa79",
          stroke: "",
          strokeWidth: 0,
          borderRadius: 0,
        }
      );
      return {
        id: uidStudio("doc"),
        name: "Story Escuro Editorial",
        preset: "story",
        width: dims.width,
        height: dims.height,
        background: defaultStudioBackground("dark"),
        layers,
      };
    },
  },
  {
    id: "story-light-editorial",
    name: "Story Editorial Claro",
    description: "Estética marfim #f2f1ec com acento bronze e moldura limpa.",
    preset: "story",
    accentColor: "#8d7448",
    build: (opts) => {
      const dims = STUDIO_CANVAS_PRESETS.story;
      const layers: StudioLayer[] = [
        createLogoLayer("horizontal", { x: 64, y: 215, width: 250, height: 78 }),
        createTextLayer("X-MOTION · BARCELOS", {
          name: "Etiqueta",
          x: 64,
          y: 330,
          width: 680,
          height: 36,
          fontSize: 18,
          fontWeight: 600,
          color: "#8d7448",
          letterSpacing: 3.5,
          lineHeight: 1.2,
          uppercase: true,
          shadow: false,
        }),
        createTextLayer(opts?.title || "Cada contorno conta.", {
          name: "Título principal",
          x: 64,
          y: 382,
          width: 952,
          height: 150,
          fontSize: 64,
          fontWeight: 700,
          color: "#111311",
          letterSpacing: -1.8,
          lineHeight: 1.06,
          shadow: false,
        }),
        ...(opts?.imageSrc
          ? [
              {
                ...createPhotoLayer(opts.imageSrc, 952, 920, "Foto destaque"),
                x: 64,
                y: 575,
              },
            ]
          : [
              {
                id: uidStudio("frame"),
                type: "shape" as const,
                shapeKind: "rect" as const,
                name: "Área fotográfica",
                x: 64,
                y: 575,
                width: 952,
                height: 920,
                rotation: 0,
                opacity: 1,
                visible: true,
                locked: false,
                fill: "#e3e0d6",
                stroke: "#8d7448",
                strokeWidth: 2,
                borderRadius: 0,
              },
            ]),
        createTextLayer(opts?.subtitle || "Avaliação presencial por marcação.", {
          name: "Rodapé",
          x: 64,
          y: 1545,
          width: 952,
          height: 54,
          fontSize: 28,
          fontWeight: 500,
          color: "#4d4b44",
          letterSpacing: -0.2,
          lineHeight: 1.3,
          shadow: false,
        }),
      ];
      return {
        id: uidStudio("doc"),
        name: "Story Editorial Claro",
        preset: "story",
        width: dims.width,
        height: dims.height,
        background: defaultStudioBackground("light"),
        layers,
      };
    },
  },
  {
    id: "feed-carousel-cover",
    name: "Capa de Carrossel / Post 4:5",
    description: "Formato 1080×1350 com degradê de leitura, numeração e título de impacto.",
    preset: "feed",
    accentColor: "#c5aa79",
    build: (opts) => {
      const dims = STUDIO_CANVAS_PRESETS.feed;
      const layers: StudioLayer[] = [];
      if (opts?.imageSrc) {
        layers.push(createPhotoLayer(opts.imageSrc, dims.width, dims.height, "Foto principal"));
      }
      layers.push(
        createLogoLayer("v2", { x: 64, y: 56, width: 220, height: 114 }),
        createTextLayer("01 / 05", {
          name: "Slide",
          x: 820,
          y: 88,
          width: 196,
          height: 36,
          fontSize: 22,
          fontWeight: 600,
          color: "#c5aa79",
          align: "right",
          letterSpacing: 2.5,
          lineHeight: 1.2,
          shadow: true,
        }),
        createTextLayer(opts?.title || "O detalhe faz toda a diferença.", {
          name: "Título principal",
          x: 64,
          y: 940,
          width: 952,
          height: 220,
          fontSize: 72,
          fontWeight: 800,
          color: "#f2f1ec",
          letterSpacing: -2,
          lineHeight: 1.04,
        }),
        createTextLayer(opts?.subtitle || "PPF · Car Wrap · Color PPF em Barcelos", {
          name: "Subtítulo",
          x: 64,
          y: 1185,
          width: 952,
          height: 48,
          fontSize: 26,
          fontWeight: 500,
          color: "#c5aa79",
          letterSpacing: 0.4,
          lineHeight: 1.25,
          shadow: true,
        })
      );
      return {
        id: uidStudio("doc"),
        name: "Capa de Carrossel / Post 4:5",
        preset: "feed",
        width: dims.width,
        height: dims.height,
        background: {
          color: "#0d0f0e",
          topGradient: { enabled: true, color: "#0d0f0e", opacity: 0.84, coverage: 0.28 },
          bottomGradient: { enabled: true, color: "#0d0f0e", opacity: 0.96, coverage: 0.44 },
        },
        layers,
      };
    },
  },
  {
    id: "blank-feed",
    name: "Tela Limpa 4:5",
    description: "Tela em branco 1080×1350 para começar de raiz.",
    preset: "feed",
    accentColor: "#8a9092",
    build: () => {
      const dims = STUDIO_CANVAS_PRESETS.feed;
      return {
        id: uidStudio("doc"),
        name: "Novo Post 4:5",
        preset: "feed",
        width: dims.width,
        height: dims.height,
        background: {
          color: "#0d0f0e",
          topGradient: { enabled: false, color: "#0d0f0e", opacity: 0.85, coverage: 0.3 },
          bottomGradient: { enabled: false, color: "#0d0f0e", opacity: 0.92, coverage: 0.38 },
        },
        layers: [createLogoLayer("v2", { x: 64, y: 56, width: 210, height: 108 })],
      };
    },
  },
];

export function createStudioDocumentFromMedia(options: {
  src: string;
  format?: SocialFormat;
  title?: string;
  subtitle?: string;
}): StudioDocument {
  const preset = options.format ? formatToStudioPreset(options.format) : "feed";
  const dims = STUDIO_CANVAS_PRESETS[preset];
  return {
    id: uidStudio("doc"),
    name: options.title?.trim() || "Edição X-Motion",
    preset,
    width: dims.width,
    height: dims.height,
    background: {
      color: "#0d0f0e",
      topGradient: { enabled: false, color: "#0d0f0e", opacity: 0.88, coverage: 0.3 },
      bottomGradient: { enabled: false, color: "#0d0f0e", opacity: 0.94, coverage: 0.38 },
    },
    layers: [createPhotoLayer(options.src, dims.width, dims.height, "Imagem base")],
  };
}

export function resizeStudioDocumentPreset(
  doc: StudioDocument,
  nextPreset: StudioAspectPreset
): StudioDocument {
  if (doc.preset === nextPreset) return doc;
  const target = STUDIO_CANVAS_PRESETS[nextPreset];
  const scaleX = target.width / doc.width;
  const scaleY = target.height / doc.height;
  const uniformScale = Math.min(scaleX, scaleY);

  const scaledLayers = doc.layers.map((layer) => {
    if (layer.type === "image" && layer.x === 0 && layer.y === 0 && layer.width === doc.width && layer.height === doc.height) {
      return {
        ...layer,
        width: target.width,
        height: target.height,
      };
    }
    const nextLayer = {
      ...layer,
      x: Math.round(layer.x * scaleX),
      y: Math.round(layer.y * scaleY),
      width: Math.max(24, Math.round(layer.width * scaleX)),
      height: Math.max(4, Math.round(layer.height * scaleY)),
    };
    if (nextLayer.type === "text") {
      return {
        ...nextLayer,
        fontSize: Math.max(14, Math.round(nextLayer.fontSize * uniformScale)),
      };
    }
    return nextLayer;
  });

  return {
    ...doc,
    preset: nextPreset,
    width: target.width,
    height: target.height,
    layers: scaledLayers,
  };
}

export function reorderStudioLayer(
  layers: StudioLayer[],
  layerId: string,
  direction: "up" | "down" | "front" | "back"
): StudioLayer[] {
  const index = layers.findIndex((l) => l.id === layerId);
  if (index === -1) return layers;
  const next = [...layers];
  const [item] = next.splice(index, 1);
  if (direction === "up") {
    next.splice(Math.min(layers.length - 1, index + 1), 0, item);
  } else if (direction === "down") {
    next.splice(Math.max(0, index - 1), 0, item);
  } else if (direction === "front") {
    next.push(item);
  } else {
    next.unshift(item);
  }
  return next;
}

export function duplicateStudioLayer(layers: StudioLayer[], layerId: string): {
  layers: StudioLayer[];
  duplicatedId: string | null;
} {
  const index = layers.findIndex((l) => l.id === layerId);
  if (index === -1) return { layers, duplicatedId: null };
  const source = layers[index];
  const copy: StudioLayer = {
    ...source,
    id: uidStudio(source.type),
    name: `${source.name} (cópia)`,
    x: source.x + 28,
    y: source.y + 28,
    locked: false,
  };
  const next = [...layers];
  next.splice(index + 1, 0, copy);
  return { layers: next, duplicatedId: copy.id };
}

export function snapLayerPosition(
  x: number,
  y: number,
  width: number,
  height: number,
  canvasWidth: number,
  canvasHeight: number,
  threshold = 12
): { x: number; y: number; guides: StudioGuideLine[] } {
  const guides: StudioGuideLine[] = [];
  let outX = x;
  let outY = y;

  const centerX = x + width / 2;
  const canvasCenterX = canvasWidth / 2;
  if (Math.abs(centerX - canvasCenterX) <= threshold) {
    outX = Math.round(canvasCenterX - width / 2);
    guides.push({ axis: "x", position: canvasCenterX });
  } else if (Math.abs(x - 64) <= threshold) {
    outX = 64;
    guides.push({ axis: "x", position: 64 });
  } else if (Math.abs(x + width - (canvasWidth - 64)) <= threshold) {
    outX = canvasWidth - 64 - width;
    guides.push({ axis: "x", position: canvasWidth - 64 });
  }

  const centerY = y + height / 2;
  const canvasCenterY = canvasHeight / 2;
  if (Math.abs(centerY - canvasCenterY) <= threshold) {
    outY = Math.round(canvasCenterY - height / 2);
    guides.push({ axis: "y", position: canvasCenterY });
  } else if (canvasHeight >= 1800 && Math.abs(y - 210) <= threshold) {
    outY = 210;
    guides.push({ axis: "y", position: 210 });
  } else if (canvasHeight >= 1800 && Math.abs(y + height - (canvasHeight - 200)) <= threshold) {
    outY = canvasHeight - 200 - height;
    guides.push({ axis: "y", position: canvasHeight - 200 });
  }

  return { x: Math.round(outX), y: Math.round(outY), guides };
}
