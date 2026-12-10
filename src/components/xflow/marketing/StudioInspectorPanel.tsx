"use client";

import React from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Copy,
  FlipHorizontal2,
  Lock,
  Trash2,
  Unlock,
} from "lucide-react";
import type { StudioDocument, StudioLayer } from "@/domains/marketing/studio";
import { cn } from "@/lib/utils";

const BRAND_SWATCHES = ["#0d0f0e", "#141715", "#f2f1ec", "#c5aa79", "#8d7448", "#ffffff"];

interface StudioInspectorPanelProps {
  doc: StudioDocument;
  selectedLayer: StudioLayer | null;
  inspectorTab: "layer" | "background";
  onChangeTab: (tab: "layer" | "background") => void;
  onUpdateLayer: (layerId: string, patch: Partial<StudioLayer>) => void;
  onUpdateBackground: (patch: Partial<StudioDocument["background"]>) => void;
  onReorderLayer: (layerId: string, dir: "up" | "down") => void;
  onDuplicateLayer: (layerId: string) => void;
  onDeleteLayer: (layerId: string) => void;
  textInputRef?: React.RefObject<HTMLTextAreaElement | null>;
}

export function StudioInspectorPanel({
  doc,
  selectedLayer,
  inspectorTab,
  onChangeTab,
  onUpdateLayer,
  onUpdateBackground,
  onReorderLayer,
  onDuplicateLayer,
  onDeleteLayer,
  textInputRef,
}: StudioInspectorPanelProps) {
  const showLayerTab = inspectorTab === "layer" && selectedLayer !== null;

  return (
    <aside className="flex flex-col rounded-2xl border border-white/[0.08] bg-[#0b0d0e] overflow-hidden h-full">
      <div className="grid grid-cols-2 border-b border-white/[0.08]">
        <button
          type="button"
          onClick={() => onChangeTab("layer")}
          disabled={!selectedLayer}
          className={cn(
            "py-2.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed",
            showLayerTab
              ? "bg-[#1f1b14] text-[#f7d46d] border-b-2 border-[#d3a548]"
              : "text-[#a9adae] hover:text-[#f1ede5]"
          )}
        >
          Camada
        </button>
        <button
          type="button"
          onClick={() => onChangeTab("background")}
          className={cn(
            "py-2.5 text-xs font-semibold transition-colors cursor-pointer",
            !showLayerTab
              ? "bg-[#1f1b14] text-[#f7d46d] border-b-2 border-[#d3a548]"
              : "text-[#a9adae] hover:text-[#f1ede5]"
          )}
        >
          Fundo e Degradê
        </button>
      </div>

      <div className="p-4 space-y-4 overflow-y-auto max-h-[680px]">
        {showLayerTab && selectedLayer ? (
          <>
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/[0.06]">
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-[0.14em] text-[#d3a548]">
                  {selectedLayer.type === "text"
                    ? "Texto"
                    : selectedLayer.type === "image"
                      ? "Imagem"
                      : selectedLayer.shapeKind === "plate"
                        ? "Placa X-Motion"
                        : "Forma"}
                </p>
                <p className="text-xs font-semibold text-[#f1ede5] truncate">
                  {selectedLayer.name}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  title="Subir camada"
                  onClick={() => onReorderLayer(selectedLayer.id, "up")}
                  className="p-1.5 rounded-lg border border-white/[0.08] text-[#a9adae] hover:text-white cursor-pointer"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Descer camada"
                  onClick={() => onReorderLayer(selectedLayer.id, "down")}
                  className="p-1.5 rounded-lg border border-white/[0.08] text-[#a9adae] hover:text-white cursor-pointer"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Duplicar"
                  onClick={() => onDuplicateLayer(selectedLayer.id)}
                  className="p-1.5 rounded-lg border border-white/[0.08] text-[#a9adae] hover:text-[#f7d46d] cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title={selectedLayer.locked ? "Desbloquear" : "Bloquear"}
                  onClick={() =>
                    onUpdateLayer(selectedLayer.id, { locked: !selectedLayer.locked })
                  }
                  className="p-1.5 rounded-lg border border-white/[0.08] text-[#a9adae] hover:text-white cursor-pointer"
                >
                  {selectedLayer.locked ? (
                    <Lock className="h-3.5 w-3.5 text-[#d3a548]" />
                  ) : (
                    <Unlock className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  title="Apagar camada"
                  onClick={() => onDeleteLayer(selectedLayer.id)}
                  className="p-1.5 rounded-lg border border-white/[0.08] text-[#a9adae] hover:text-red-400 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Text controls */}
            {selectedLayer.type === "text" ? (
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-medium text-[#a9adae] mb-1">
                    Conteúdo
                  </label>
                  <textarea
                    ref={textInputRef}
                    rows={3}
                    value={selectedLayer.text}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, { text: e.target.value })
                    }
                    className="w-full rounded-lg border border-white/[0.12] bg-[#050606] px-2.5 py-2 text-xs text-[#f1ede5] focus:border-[#d3a548] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-[#a9adae] mb-1">
                      Tamanho ({selectedLayer.fontSize}px)
                    </label>
                    <input
                      type="range"
                      min={14}
                      max={160}
                      value={selectedLayer.fontSize}
                      onChange={(e) =>
                        onUpdateLayer(selectedLayer.id, { fontSize: Number(e.target.value) })
                      }
                      className="w-full accent-[#d3a548]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#a9adae] mb-1">Peso</label>
                    <select
                      value={selectedLayer.fontWeight}
                      onChange={(e) =>
                        onUpdateLayer(selectedLayer.id, {
                          fontWeight: Number(e.target.value) as 400 | 500 | 600 | 700 | 800,
                        })
                      }
                      className="w-full rounded-lg border border-white/[0.12] bg-[#050606] px-2 py-1.5 text-xs text-[#f1ede5]"
                    >
                      <option value={400}>Regular (400)</option>
                      <option value={500}>Médio (500)</option>
                      <option value={600}>Semi-Negrito (600)</option>
                      <option value={700}>Negrito (700)</option>
                      <option value={800}>Extra-Forte (800)</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    {(["left", "center", "right"] as const).map((align) => (
                      <button
                        key={align}
                        type="button"
                        onClick={() => onUpdateLayer(selectedLayer.id, { align })}
                        className={cn(
                          "p-1.5 rounded-lg border text-xs cursor-pointer",
                          selectedLayer.align === align
                            ? "border-[#d3a548] bg-[#1f1b14] text-[#f7d46d]"
                            : "border-white/[0.1] text-[#a9adae]"
                        )}
                      >
                        {align === "left" ? (
                          <AlignLeft className="h-3.5 w-3.5" />
                        ) : align === "center" ? (
                          <AlignCenter className="h-3.5 w-3.5" />
                        ) : (
                          <AlignRight className="h-3.5 w-3.5" />
                        )}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateLayer(selectedLayer.id, { uppercase: !selectedLayer.uppercase })
                      }
                      className={cn(
                        "rounded-lg border px-2 py-1 text-[11px] font-semibold cursor-pointer",
                        selectedLayer.uppercase
                          ? "border-[#d3a548] bg-[#1f1b14] text-[#f7d46d]"
                          : "border-white/[0.1] text-[#a9adae]"
                      )}
                    >
                      AA
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateLayer(selectedLayer.id, { shadow: !selectedLayer.shadow })
                      }
                      className={cn(
                        "rounded-lg border px-2 py-1 text-[11px] font-semibold cursor-pointer",
                        selectedLayer.shadow
                          ? "border-[#d3a548] bg-[#1f1b14] text-[#f7d46d]"
                          : "border-white/[0.1] text-[#a9adae]"
                      )}
                    >
                      Sombra
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-[#a9adae] mb-1.5">Cor do texto</label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {BRAND_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => onUpdateLayer(selectedLayer.id, { color: hex })}
                        style={{ backgroundColor: hex }}
                        className={cn(
                          "h-6 w-6 rounded-full border cursor-pointer",
                          selectedLayer.color.toLowerCase() === hex
                            ? "border-[#d3a548] ring-2 ring-[#d3a548]/40"
                            : "border-white/25"
                        )}
                        title={hex}
                      />
                    ))}
                    <input
                      type="color"
                      value={selectedLayer.color}
                      onChange={(e) => onUpdateLayer(selectedLayer.id, { color: e.target.value })}
                      className="h-6 w-8 rounded border border-white/15 bg-transparent cursor-pointer"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-[#a9adae] mb-1">
                      Espaço letras ({selectedLayer.letterSpacing}px)
                    </label>
                    <input
                      type="range"
                      min={-4}
                      max={12}
                      step={0.5}
                      value={selectedLayer.letterSpacing}
                      onChange={(e) =>
                        onUpdateLayer(selectedLayer.id, {
                          letterSpacing: Number(e.target.value),
                        })
                      }
                      className="w-full accent-[#d3a548]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#a9adae] mb-1">
                      Entrelinha ({selectedLayer.lineHeight.toFixed(2)})
                    </label>
                    <input
                      type="range"
                      min={0.9}
                      max={1.7}
                      step={0.05}
                      value={selectedLayer.lineHeight}
                      onChange={(e) =>
                        onUpdateLayer(selectedLayer.id, {
                          lineHeight: Number(e.target.value),
                        })
                      }
                      className="w-full accent-[#d3a548]"
                    />
                  </div>
                </div>
              </div>
            ) : null}

            {/* Image controls */}
            {selectedLayer.type === "image" ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onUpdateLayer(selectedLayer.id, { fit: "cover" })}
                    className={cn(
                      "flex-1 rounded-lg border py-1.5 text-[11px] font-semibold cursor-pointer",
                      selectedLayer.fit === "cover"
                        ? "border-[#d3a548] bg-[#1f1b14] text-[#f7d46d]"
                        : "border-white/[0.1] text-[#a9adae]"
                    )}
                  >
                    Preencher
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateLayer(selectedLayer.id, { fit: "contain" })}
                    className={cn(
                      "flex-1 rounded-lg border py-1.5 text-[11px] font-semibold cursor-pointer",
                      selectedLayer.fit === "contain"
                        ? "border-[#d3a548] bg-[#1f1b14] text-[#f7d46d]"
                        : "border-white/[0.1] text-[#a9adae]"
                    )}
                  >
                    Inteira
                  </button>
                  <button
                    type="button"
                    title="Espelhar horizontalmente"
                    onClick={() =>
                      onUpdateLayer(selectedLayer.id, { flipX: !selectedLayer.flipX })
                    }
                    className={cn(
                      "rounded-lg border p-1.5 cursor-pointer",
                      selectedLayer.flipX
                        ? "border-[#d3a548] bg-[#1f1b14] text-[#f7d46d]"
                        : "border-white/[0.1] text-[#a9adae]"
                    )}
                  >
                    <FlipHorizontal2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] text-[#a9adae] mb-1">
                    Brilho ({Math.round(selectedLayer.brightness * 100)}%)
                  </label>
                  <input
                    type="range"
                    min={0.5}
                    max={1.6}
                    step={0.05}
                    value={selectedLayer.brightness}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, { brightness: Number(e.target.value) })
                    }
                    className="w-full accent-[#d3a548]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#a9adae] mb-1">
                    Contraste ({Math.round(selectedLayer.contrast * 100)}%)
                  </label>
                  <input
                    type="range"
                    min={0.5}
                    max={1.6}
                    step={0.05}
                    value={selectedLayer.contrast}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, { contrast: Number(e.target.value) })
                    }
                    className="w-full accent-[#d3a548]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#a9adae] mb-1">
                    Saturação ({Math.round(selectedLayer.saturate * 100)}%)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={1.8}
                    step={0.05}
                    value={selectedLayer.saturate}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, { saturate: Number(e.target.value) })
                    }
                    className="w-full accent-[#d3a548]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#a9adae] mb-1">
                    Cantos ({selectedLayer.borderRadius}px)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={48}
                    value={selectedLayer.borderRadius}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, {
                        borderRadius: Number(e.target.value),
                      })
                    }
                    className="w-full accent-[#d3a548]"
                  />
                </div>
              </div>
            ) : null}

            {/* Shape controls */}
            {selectedLayer.type === "shape" ? (
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] text-[#a9adae] mb-1.5">Cor</label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {BRAND_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => onUpdateLayer(selectedLayer.id, { fill: hex })}
                        style={{ backgroundColor: hex }}
                        className={cn(
                          "h-6 w-6 rounded-full border cursor-pointer",
                          selectedLayer.fill.toLowerCase() === hex
                            ? "border-[#d3a548] ring-2 ring-[#d3a548]/40"
                            : "border-white/25"
                        )}
                      />
                    ))}
                    <input
                      type="color"
                      value={selectedLayer.fill || "#0d0f0e"}
                      onChange={(e) => onUpdateLayer(selectedLayer.id, { fill: e.target.value })}
                      className="h-6 w-8 rounded border border-white/15 bg-transparent cursor-pointer"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-[#a9adae] mb-1">
                    Cantos ({selectedLayer.borderRadius}px)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={48}
                    value={selectedLayer.borderRadius}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, {
                        borderRadius: Number(e.target.value),
                      })
                    }
                    className="w-full accent-[#d3a548]"
                  />
                </div>
              </div>
            ) : null}

            {/* Shared geometry / opacity / rotation */}
            <div className="pt-3 border-t border-white/[0.06] space-y-2.5">
              <div>
                <label className="block text-[11px] text-[#a9adae] mb-1">
                  Opacidade ({Math.round(selectedLayer.opacity * 100)}%)
                </label>
                <input
                  type="range"
                  min={0.05}
                  max={1}
                  step={0.05}
                  value={selectedLayer.opacity}
                  onChange={(e) =>
                    onUpdateLayer(selectedLayer.id, { opacity: Number(e.target.value) })
                  }
                  className="w-full accent-[#d3a548]"
                />
              </div>

              <div>
                <label className="block text-[11px] text-[#a9adae] mb-1">
                  Rotação ({Math.round(selectedLayer.rotation)}°)
                </label>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  step={1}
                  value={selectedLayer.rotation}
                  onChange={(e) =>
                    onUpdateLayer(selectedLayer.id, { rotation: Number(e.target.value) })
                  }
                  className="w-full accent-[#d3a548]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <label className="text-[#8a9092]">
                  X
                  <input
                    type="number"
                    value={Math.round(selectedLayer.x)}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, { x: Number(e.target.value) || 0 })
                    }
                    className="mt-0.5 w-full rounded border border-white/[0.1] bg-[#050606] px-2 py-1 text-xs text-[#f1ede5]"
                  />
                </label>
                <label className="text-[#8a9092]">
                  Y
                  <input
                    type="number"
                    value={Math.round(selectedLayer.y)}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, { y: Number(e.target.value) || 0 })
                    }
                    className="mt-0.5 w-full rounded border border-white/[0.1] bg-[#050606] px-2 py-1 text-xs text-[#f1ede5]"
                  />
                </label>
                <label className="text-[#8a9092]">
                  Largura
                  <input
                    type="number"
                    min={12}
                    value={Math.round(selectedLayer.width)}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, {
                        width: Math.max(12, Number(e.target.value) || 12),
                      })
                    }
                    className="mt-0.5 w-full rounded border border-white/[0.1] bg-[#050606] px-2 py-1 text-xs text-[#f1ede5]"
                  />
                </label>
                <label className="text-[#8a9092]">
                  Altura
                  <input
                    type="number"
                    min={2}
                    value={Math.round(selectedLayer.height)}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, {
                        height: Math.max(2, Number(e.target.value) || 2),
                      })
                    }
                    className="mt-0.5 w-full rounded border border-white/[0.1] bg-[#050606] px-2 py-1 text-xs text-[#f1ede5]"
                  />
                </label>
              </div>
            </div>
          </>
        ) : (
          /* Background & Gradients tab */
          <div className="space-y-4">
            <div>
              <label className="block text-[11px] font-semibold text-[#f1ede5] mb-2">
                Cor base do fundo
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {BRAND_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => onUpdateBackground({ color: hex })}
                    style={{ backgroundColor: hex }}
                    className={cn(
                      "h-7 w-7 rounded-full border cursor-pointer",
                      doc.background.color.toLowerCase() === hex
                        ? "border-[#d3a548] ring-2 ring-[#d3a548]/40"
                        : "border-white/25"
                    )}
                    title={hex}
                  />
                ))}
                <input
                  type="color"
                  value={doc.background.color}
                  onChange={(e) => onUpdateBackground({ color: e.target.value })}
                  className="h-7 w-9 rounded border border-white/15 bg-transparent cursor-pointer"
                />
              </div>
            </div>

            {/* Top gradient */}
            <div className="rounded-xl border border-white/[0.08] bg-[#050606] p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#f1ede5]">Degradê superior</span>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-[#a9adae] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={doc.background.topGradient.enabled}
                    onChange={(e) =>
                      onUpdateBackground({
                        topGradient: { ...doc.background.topGradient, enabled: e.target.checked },
                      })
                    }
                    className="accent-[#d3a548]"
                  />
                  Ativo
                </label>
              </div>
              {doc.background.topGradient.enabled ? (
                <>
                  <div className="flex items-center justify-between text-[11px] text-[#a9adae]">
                    <span>Cor</span>
                    <input
                      type="color"
                      value={doc.background.topGradient.color}
                      onChange={(e) =>
                        onUpdateBackground({
                          topGradient: { ...doc.background.topGradient, color: e.target.value },
                        })
                      }
                      className="h-6 w-8 rounded border border-white/15 bg-transparent cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#a9adae]">
                      Força ({Math.round(doc.background.topGradient.opacity * 100)}%)
                    </label>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={doc.background.topGradient.opacity}
                      onChange={(e) =>
                        onUpdateBackground({
                          topGradient: {
                            ...doc.background.topGradient,
                            opacity: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full accent-[#d3a548]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#a9adae]">
                      Altura ({Math.round(doc.background.topGradient.coverage * 100)}%)
                    </label>
                    <input
                      type="range"
                      min={0.12}
                      max={0.6}
                      step={0.02}
                      value={doc.background.topGradient.coverage}
                      onChange={(e) =>
                        onUpdateBackground({
                          topGradient: {
                            ...doc.background.topGradient,
                            coverage: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full accent-[#d3a548]"
                    />
                  </div>
                </>
              ) : null}
            </div>

            {/* Bottom gradient */}
            <div className="rounded-xl border border-white/[0.08] bg-[#050606] p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#f1ede5]">Degradê inferior</span>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-[#a9adae] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={doc.background.bottomGradient.enabled}
                    onChange={(e) =>
                      onUpdateBackground({
                        bottomGradient: {
                          ...doc.background.bottomGradient,
                          enabled: e.target.checked,
                        },
                      })
                    }
                    className="accent-[#d3a548]"
                  />
                  Ativo
                </label>
              </div>
              {doc.background.bottomGradient.enabled ? (
                <>
                  <div className="flex items-center justify-between text-[11px] text-[#a9adae]">
                    <span>Cor</span>
                    <input
                      type="color"
                      value={doc.background.bottomGradient.color}
                      onChange={(e) =>
                        onUpdateBackground({
                          bottomGradient: {
                            ...doc.background.bottomGradient,
                            color: e.target.value,
                          },
                        })
                      }
                      className="h-6 w-8 rounded border border-white/15 bg-transparent cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#a9adae]">
                      Força ({Math.round(doc.background.bottomGradient.opacity * 100)}%)
                    </label>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={doc.background.bottomGradient.opacity}
                      onChange={(e) =>
                        onUpdateBackground({
                          bottomGradient: {
                            ...doc.background.bottomGradient,
                            opacity: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full accent-[#d3a548]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#a9adae]">
                      Altura ({Math.round(doc.background.bottomGradient.coverage * 100)}%)
                    </label>
                    <input
                      type="range"
                      min={0.12}
                      max={0.65}
                      step={0.02}
                      value={doc.background.bottomGradient.coverage}
                      onChange={(e) =>
                        onUpdateBackground({
                          bottomGradient: {
                            ...doc.background.bottomGradient,
                            coverage: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full accent-[#d3a548]"
                    />
                  </div>
                </>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
