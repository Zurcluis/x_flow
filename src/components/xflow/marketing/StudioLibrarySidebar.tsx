"use client";
/* eslint-disable @next/next/no-img-element */

import React, { useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BadgeCheck,
  Eye,
  EyeOff,
  ImagePlus,
  Layers,
  LayoutTemplate,
  Minus,
  Shield,
  Square,
  Trash2,
  Type,
  Upload,
} from "lucide-react";
import {
  STUDIO_TEMPLATES,
  type StudioLayer,
  type StudioTemplateMeta,
} from "@/domains/marketing/studio";
import {
  ALL_EXISTING_CONTENT_RECIPES,
  STUDIO_BASE_PHOTOS,
  type ExistingContentRecipeMeta,
} from "@/domains/marketing/studio-presets";
import { cn } from "@/lib/utils";

export interface StudioLibraryAsset {
  id: string;
  label: string;
  src: string;
}

interface StudioLibrarySidebarProps {
  activeLeftTab: "templates" | "elements" | "photos" | "layers";
  onChangeLeftTab: (tab: "templates" | "elements" | "photos" | "layers") => void;
  layers: StudioLayer[];
  selectedLayerId: string | null;
  libraryAssets: StudioLibraryAsset[];
  savedRecipeIds?: Set<string>;
  onApplyTemplate: (template: StudioTemplateMeta) => void;
  onLoadExistingRecipe: (recipe: ExistingContentRecipeMeta) => void;
  onAddText: (kind: "title" | "subtitle" | "eyebrow") => void;
  onAddLogo: (variant: "v2" | "horizontal") => void;
  onAddPlate: () => void;
  onAddShape: (kind: "rect" | "line") => void;
  onAddPhoto: (src: string, asBackground: boolean, label?: string) => void;
  onUploadFile: (file: File, asBackground: boolean) => void;
  onSelectLayer: (id: string) => void;
  onToggleLayerVisibility: (id: string) => void;
  onReorderLayer: (id: string, dir: "up" | "down") => void;
  onDeleteLayer: (id: string) => void;
}

export function StudioLibrarySidebar({
  activeLeftTab,
  onChangeLeftTab,
  layers,
  selectedLayerId,
  libraryAssets,
  savedRecipeIds,
  onApplyTemplate,
  onLoadExistingRecipe,
  onAddText,
  onAddLogo,
  onAddPlate,
  onAddShape,
  onAddPhoto,
  onUploadFile,
  onSelectLayer,
  onToggleLayerVisibility,
  onReorderLayer,
  onDeleteLayer,
}: StudioLibrarySidebarProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bgUploadRef = useRef<HTMLInputElement | null>(null);
  const [recipeGroupFilter, setRecipeGroupFilter] = useState<string>("all");

  const filteredRecipes = useMemo(() => {
    if (recipeGroupFilter === "all") return ALL_EXISTING_CONTENT_RECIPES;
    return ALL_EXISTING_CONTENT_RECIPES.filter((r) => r.group === recipeGroupFilter);
  }, [recipeGroupFilter]);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>, asBackground: boolean) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    onUploadFile(file, asBackground);
  };

  return (
    <aside className="flex flex-col rounded-2xl border border-white/[0.08] bg-[#0b0d0e] overflow-hidden h-full">
      <div className="grid grid-cols-4 border-b border-white/[0.08]">
        {(
          [
            { key: "templates", label: "Modelos", Icon: LayoutTemplate },
            { key: "elements", label: "Peças", Icon: Type },
            { key: "photos", label: "Fotos", Icon: ImagePlus },
            { key: "layers", label: `Camadas`, Icon: Layers },
          ] as const
        ).map(({ key, label, Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => onChangeLeftTab(key)}
            className={cn(
              "flex flex-col items-center justify-center gap-1 py-2.5 px-1 text-[11px] font-semibold transition-colors cursor-pointer",
              activeLeftTab === key
                ? "bg-[#1f1b14] text-[#f7d46d] border-b-2 border-[#d3a548]"
                : "text-[#a9adae] hover:text-[#f1ede5]"
            )}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      <div className="p-3.5 space-y-3 overflow-y-auto max-h-[680px]">
        {activeLeftTab === "templates" ? (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#d3a548]">
                  Conteúdos já criados ({ALL_EXISTING_CONTENT_RECIPES.length})
                </p>
              </div>
              <select
                value={recipeGroupFilter}
                onChange={(e) => setRecipeGroupFilter(e.target.value)}
                aria-label="Filtrar conteúdos já criados"
                className="w-full rounded-lg border border-white/[0.1] bg-[#050606] px-2.5 py-1.5 text-xs text-[#f1ede5]"
              >
                <option value="all">Todos os conteúdos ({ALL_EXISTING_CONTENT_RECIPES.length})</option>
                <option value="Transição">Transição Quarta 19h (4)</option>
                <option value="Carrossel 01">Carrossel 01 · Car Wrap (5)</option>
                <option value="Carrossel 02">Carrossel 02 · Zonas PPF (5)</option>
                <option value="Carrossel 03">Carrossel 03 · Especiais (5)</option>
                <option value="Posts">Posts Estáticos (4)</option>
                <option value="Stories Escuros">Stories Escuros (10)</option>
                <option value="Stories Claros">Stories Claros (10)</option>
              </select>

              <div className="space-y-1.5 max-h-[260px] overflow-y-auto pr-1">
                {filteredRecipes.map((recipe) => {
                  const isEdited = Boolean(savedRecipeIds?.has(recipe.id));
                  return (
                    <button
                      key={recipe.id}
                      type="button"
                      onClick={() => onLoadExistingRecipe(recipe)}
                      className="w-full text-left rounded-lg border border-white/[0.08] bg-[#050606] px-2.5 py-2 hover:border-[#d3a548]/50 transition-colors cursor-pointer flex items-center justify-between gap-2"
                    >
                      <span className="text-xs font-medium text-[#f1ede5] truncate">
                        {recipe.label}
                      </span>
                      <span
                        className={cn(
                          "shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold",
                          isEdited
                            ? "bg-emerald-950/50 border-emerald-400/40 text-emerald-200"
                            : "bg-[#1f1b14] border-[#d3a548]/30 text-[#f7d46d]"
                        )}
                      >
                        {isEdited ? "Editado" : "Editar"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 border-t border-white/[0.08] space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8a9092]">
                Modelos base em branco
              </p>
              {STUDIO_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => onApplyTemplate(tpl)}
                  className="w-full text-left rounded-xl border border-white/[0.09] bg-[#050606] p-3 hover:border-[#d3a548]/50 transition-colors cursor-pointer space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#f1ede5]">{tpl.name}</span>
                    <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-semibold text-[#d3a548] uppercase">
                      {tpl.preset === "story" ? "9:16" : tpl.preset === "feed" ? "4:5" : "1:1"}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#8a9092] leading-snug">{tpl.description}</p>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {activeLeftTab === "elements" ? (
          <div className="space-y-4">
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8a9092]">
                Tipografia
              </p>
              <button
                type="button"
                onClick={() => onAddText("title")}
                className="w-full flex items-center gap-2 rounded-lg border border-white/[0.1] bg-[#050606] px-3 py-2 text-left text-xs font-bold text-[#f1ede5] hover:border-[#d3a548]/50 cursor-pointer"
              >
                <Type className="h-3.5 w-3.5 text-[#d3a548]" />
                Adicionar título forte
              </button>
              <button
                type="button"
                onClick={() => onAddText("subtitle")}
                className="w-full flex items-center gap-2 rounded-lg border border-white/[0.1] bg-[#050606] px-3 py-2 text-left text-xs font-medium text-[#d4d0c5] hover:border-[#d3a548]/50 cursor-pointer"
              >
                <Type className="h-3.5 w-3.5 text-[#a9adae]" />
                Adicionar subtítulo
              </button>
              <button
                type="button"
                onClick={() => onAddText("eyebrow")}
                className="w-full flex items-center gap-2 rounded-lg border border-white/[0.1] bg-[#050606] px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-[0.14em] text-[#c5aa79] hover:border-[#d3a548]/50 cursor-pointer"
              >
                <Type className="h-3.5 w-3.5 text-[#c5aa79]" />
                Adicionar etiqueta
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8a9092]">
                Marca e Proteção
              </p>
              <button
                type="button"
                onClick={onAddPlate}
                className="w-full flex items-center justify-between gap-2 rounded-lg border border-[#d3a548]/35 bg-[#1f1b14] px-3 py-2 text-xs font-semibold text-[#f7d46d] hover:bg-[#2a2419] cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Shield className="h-3.5 w-3.5" />
                  Placa X-Motion
                </span>
                <span className="text-[10px] opacity-80">Tapar matrícula</span>
              </button>
              <button
                type="button"
                onClick={() => onAddLogo("v2")}
                className="w-full flex items-center gap-2 rounded-lg border border-white/[0.1] bg-[#050606] px-3 py-2 text-xs font-medium text-[#f1ede5] hover:border-[#d3a548]/50 cursor-pointer"
              >
                <BadgeCheck className="h-3.5 w-3.5 text-[#c5aa79]" />
                Logo Original (XX)
              </button>
              <button
                type="button"
                onClick={() => onAddLogo("horizontal")}
                className="w-full flex items-center gap-2 rounded-lg border border-white/[0.1] bg-[#050606] px-3 py-2 text-xs font-medium text-[#f1ede5] hover:border-[#d3a548]/50 cursor-pointer"
              >
                <BadgeCheck className="h-3.5 w-3.5 text-[#a9adae]" />
                Logo Horizontal
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8a9092]">
                Formas e Filetes
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onAddShape("rect")}
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#050606] px-2.5 py-2 text-xs text-[#f1ede5] hover:border-[#d3a548]/50 cursor-pointer"
                >
                  <Square className="h-3.5 w-3.5" />
                  Retângulo
                </button>
                <button
                  type="button"
                  onClick={() => onAddShape("line")}
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#050606] px-2.5 py-2 text-xs text-[#c5aa79] hover:border-[#d3a548]/50 cursor-pointer"
                >
                  <Minus className="h-3.5 w-3.5" />
                  Filete
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {activeLeftTab === "photos" ? (
          <div className="space-y-3">
            <input
              ref={bgUploadRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => handleFile(e, true)}
            />
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => handleFile(e, false)}
            />

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => bgUploadRef.current?.click()}
                className="flex items-center justify-center gap-1.5 rounded-lg bg-[#d3a548] px-2.5 py-2 text-[11px] font-semibold text-[#050606] hover:bg-[#e1b75f] cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                Foto de fundo
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#050606] px-2.5 py-2 text-[11px] font-semibold text-[#f1ede5] hover:border-[#d3a548]/50 cursor-pointer"
              >
                <ImagePlus className="h-3.5 w-3.5 text-[#d3a548]" />
                Foto por cima
              </button>
            </div>

            <div className="pt-2 border-t border-white/[0.06] space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#d3a548]">
                Fotos limpas X-Motion ({STUDIO_BASE_PHOTOS.length})
              </p>
              <div className="grid grid-cols-2 gap-2">
                {STUDIO_BASE_PHOTOS.map((asset) => (
                  <div
                    key={asset.id}
                    className="group relative rounded-lg border border-white/[0.08] bg-[#050606] overflow-hidden"
                  >
                    <img
                      src={asset.src}
                      alt={asset.label}
                      className="h-24 w-full object-cover"
                    />
                    <div className="p-1.5">
                      <p className="text-[10px] text-[#d4d0c5] truncate">{asset.label}</p>
                      <div className="mt-1 flex gap-1">
                        <button
                          type="button"
                          onClick={() => onAddPhoto(asset.src, true, asset.label)}
                          className="flex-1 rounded bg-white/[0.08] py-0.5 text-[10px] font-medium text-[#f1ede5] hover:bg-[#d3a548] hover:text-[#050606] cursor-pointer"
                        >
                          Fundo
                        </button>
                        <button
                          type="button"
                          onClick={() => onAddPhoto(asset.src, false, asset.label)}
                          className="flex-1 rounded bg-white/[0.08] py-0.5 text-[10px] font-medium text-[#f1ede5] hover:bg-[#d3a548] hover:text-[#050606] cursor-pointer"
                        >
                          + Camada
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {libraryAssets.length > 0 ? (
              <div className="pt-2 border-t border-white/[0.06] space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8a9092]">
                  Slides do Plano ({libraryAssets.length})
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {libraryAssets.map((asset) => (
                    <div
                      key={asset.id}
                      className="group relative rounded-lg border border-white/[0.08] bg-[#050606] overflow-hidden"
                    >
                      <img
                        src={asset.src}
                        alt={asset.label}
                        className="h-24 w-full object-cover"
                      />
                      <div className="p-1.5">
                        <p className="text-[10px] text-[#d4d0c5] truncate">{asset.label}</p>
                        <div className="mt-1 flex gap-1">
                          <button
                            type="button"
                            onClick={() => onAddPhoto(asset.src, true, asset.label)}
                            className="flex-1 rounded bg-white/[0.08] py-0.5 text-[10px] font-medium text-[#f1ede5] hover:bg-[#d3a548] hover:text-[#050606] cursor-pointer"
                          >
                            Fundo
                          </button>
                          <button
                            type="button"
                            onClick={() => onAddPhoto(asset.src, false, asset.label)}
                            className="flex-1 rounded bg-white/[0.08] py-0.5 text-[10px] font-medium text-[#f1ede5] hover:bg-[#d3a548] hover:text-[#050606] cursor-pointer"
                          >
                            + Camada
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {activeLeftTab === "layers" ? (
          <div className="space-y-1.5">
            {layers.length === 0 ? (
              <p className="text-xs text-[#8a9092] py-4 text-center">
                Sem camadas. Adiciona um modelo ou elemento.
              </p>
            ) : (
              [...layers].reverse().map((layer) => (
                <div
                  key={layer.id}
                  onClick={() => onSelectLayer(layer.id)}
                  className={cn(
                    "flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs cursor-pointer transition-colors",
                    selectedLayerId === layer.id
                      ? "border-[#d3a548] bg-[#1f1b14] text-[#f7d46d]"
                      : "border-white/[0.08] bg-[#050606] text-[#d4d0c5] hover:border-white/20"
                  )}
                >
                  <span className="truncate font-medium">{layer.name}</span>
                  <div
                    className="flex items-center gap-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => onToggleLayerVisibility(layer.id)}
                      className="p-1 text-[#8a9092] hover:text-white cursor-pointer"
                      title={layer.visible ? "Ocultar" : "Mostrar"}
                    >
                      {layer.visible ? (
                        <Eye className="h-3.5 w-3.5" />
                      ) : (
                        <EyeOff className="h-3.5 w-3.5 opacity-50" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onReorderLayer(layer.id, "up")}
                      className="p-1 text-[#8a9092] hover:text-white cursor-pointer"
                      title="Subir"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onReorderLayer(layer.id, "down")}
                      className="p-1 text-[#8a9092] hover:text-white cursor-pointer"
                      title="Descer"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteLayer(layer.id)}
                      className="p-1 text-[#8a9092] hover:text-red-400 cursor-pointer"
                      title="Apagar"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : null}
      </div>
    </aside>
  );
}
