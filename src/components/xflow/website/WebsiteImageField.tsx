"use client";

import React, { useRef, useState } from "react";
import { ImagePlus, Images, Loader2, X } from "lucide-react";
import { uploadWebsiteCmsAssetAction } from "@/app/actions/website-cms";
import type { WebsiteCmsAssetSummary } from "@/domains/website-cms/types";

interface WebsiteImageFieldProps {
  label: string;
  src: string;
  alt: string;
  width: number;
  height: number;
  assets: WebsiteCmsAssetSummary[];
  siteBaseUrl: string | null;
  onAssetUploaded: (asset: WebsiteCmsAssetSummary) => void;
  onChange: (next: { src: string; alt: string; width: number; height: number }) => void;
  compact?: boolean;
}

function resolvePreviewSrc(src: string, siteBaseUrl: string | null): string {
  if (!src) return "";
  if (src.startsWith("/api/site/assets/") || src.startsWith("http://") || src.startsWith("https://")) {
    return src;
  }
  if (src.startsWith("/") && siteBaseUrl) {
    return `${siteBaseUrl}${src}`;
  }
  return src;
}

async function prepareImageUpload(file: File): Promise<{
  filename: string;
  mimeType: "image/webp" | "image/jpeg" | "image/png";
  base64Data: string;
  width: number;
  height: number;
}> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new window.Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Não foi possível ler o ficheiro selecionado."));
      el.src = objectUrl;
    });

    const maxDim = 2000;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height, 1));
    const width = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Erro ao preparar a imagem no browser.");
    }
    ctx.drawImage(img, 0, 0, width, height);

    let dataUrl = canvas.toDataURL("image/webp", 0.9);
    let mimeType: "image/webp" | "image/jpeg" = "image/webp";
    if (!dataUrl.startsWith("data:image/webp")) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.9);
      mimeType = "image/jpeg";
    }
    if (dataUrl.length > 5_800_000) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.82);
      mimeType = "image/jpeg";
    }

    const base64Data = dataUrl.split(",")[1] ?? "";
    const baseName = (file.name || "imagem").replace(/\.\w+$/, "");
    return {
      filename: `${baseName}.${mimeType === "image/webp" ? "webp" : "jpg"}`,
      mimeType,
      base64Data,
      width,
      height,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function WebsiteImageField({
  label,
  src,
  alt,
  width,
  height,
  assets,
  siteBaseUrl,
  onAssetUploaded,
  onChange,
  compact = false,
}: WebsiteImageFieldProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewSrc = resolvePreviewSrc(src, siteBaseUrl);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Selecione uma imagem JPG, PNG ou WebP.");
      return;
    }

    setError(null);
    setUploading(true);
    try {
      const prepared = await prepareImageUpload(file);
      const res = await uploadWebsiteCmsAssetAction({
        ...prepared,
        altText: alt,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onAssetUploaded(res.asset);
      onChange({
        src: res.asset.url,
        alt: alt || res.asset.filename,
        width: res.asset.width ?? prepared.width,
        height: res.asset.height ?? prepared.height,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar imagem.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="rounded-lg border border-white/[0.08] bg-[#101315] p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#d8dad6]">{label}</span>
        <div className="flex items-center gap-1.5">
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/*"
            className="hidden"
            onChange={handleFileChange}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#d3a548]/40 bg-[#1f1b14] px-2.5 py-1.5 text-xs font-medium text-[#f7d46d] hover:border-[#d3a548] disabled:opacity-50"
          >
            {uploading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ImagePlus className="h-3.5 w-3.5" />
            )}
            {uploading ? "A enviar…" : "Carregar foto"}
          </button>
          {assets.length > 0 && (
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.12] bg-white/[0.04] px-2.5 py-1.5 text-xs text-[#d8dad6] hover:bg-white/[0.08]"
            >
              <Images className="h-3.5 w-3.5" />
              Biblioteca ({assets.length})
            </button>
          )}
        </div>
      </div>

      <div className={compact ? "flex items-start gap-3" : "grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-3 items-start"}>
        <div className={compact ? "h-20 w-24 shrink-0 overflow-hidden rounded border border-white/10 bg-black/40" : "h-28 w-full overflow-hidden rounded border border-white/10 bg-black/40"}>
          {previewSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewSrc}
              alt={alt || "Pré-visualização"}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[11px] text-[#7c8284]">
              Sem foto
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-2">
          <div>
            <label className="block text-[11px] text-[#8a9092] mb-1">Caminho ou URL da imagem</label>
            <input
              type="text"
              value={src}
              onChange={(e) => onChange({ src: e.target.value, alt, width, height })}
              placeholder="/images/... ou /api/site/assets/..."
              className="w-full rounded border border-white/[0.1] bg-[#090b0c] px-2.5 py-1.5 text-xs text-[#f1ede5] focus:border-[#d3a548] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#8a9092] mb-1">Texto alternativo (SEO / acessibilidade)</label>
            <input
              type="text"
              value={alt}
              onChange={(e) => onChange({ src, alt: e.target.value, width, height })}
              placeholder="Descrição clara da fotografia"
              className="w-full rounded border border-white/[0.1] bg-[#090b0c] px-2.5 py-1.5 text-xs text-[#f1ede5] focus:border-[#d3a548] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {error && (
        <p className="text-xs text-red-400">{error}</p>
      )}

      {pickerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="max-h-[85vh] w-full max-w-3xl overflow-hidden rounded-xl border border-white/15 bg-[#101315] shadow-2xl flex flex-col">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <h4 className="text-sm font-semibold text-[#f1ede5]">Escolher fotografia da biblioteca</h4>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="rounded p-1 text-[#8a9092] hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 overflow-y-auto p-4">
              {assets.map((asset) => (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => {
                    onChange({
                      src: asset.url,
                      alt: alt || asset.altText || asset.filename,
                      width: asset.width ?? width,
                      height: asset.height ?? height,
                    });
                    setPickerOpen(false);
                  }}
                  className="group overflow-hidden rounded-lg border border-white/10 bg-[#090b0c] text-left hover:border-[#d3a548]"
                >
                  <div className="aspect-[4/3] overflow-hidden bg-black/40">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={asset.url}
                      alt={asset.altText || asset.filename}
                      className="h-full w-full object-cover transition-transform group-hover:scale-105"
                    />
                  </div>
                  <div className="p-2">
                    <p className="truncate text-[11px] font-medium text-[#f1ede5]">{asset.filename}</p>
                    <p className="text-[10px] text-[#8a9092]">
                      {asset.width ?? "?"}×{asset.height ?? "?"} px
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
