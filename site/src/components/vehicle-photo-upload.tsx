"use client";

import { Camera, X } from "lucide-react";
import { useState, type ChangeEvent } from "react";
import type { ProposalPhoto } from "@/lib/proposal";

export const MAX_PROPOSAL_PHOTOS = 4;

/** Compresses a user-selected image to a bounded JPEG data URL for email/proposal delivery. */
export async function compressVehiclePhoto(file: File): Promise<ProposalPhoto> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new window.Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Não foi possível ler a imagem selecionada."));
      el.src = objectUrl;
    });
    const maxDim = 1400;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Não foi possível processar a imagem.");
    }
    ctx.drawImage(img, 0, 0, width, height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.78);
    if (dataUrl.length > 980_000) {
      throw new Error("A imagem continua demasiado grande após compressão.");
    }
    return {
      name: file.name || "viatura.jpg",
      mimeType: "image/jpeg",
      dataUrl,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

type VehiclePhotoUploadProps = {
  photos: ProposalPhoto[];
  onPhotosChange: (updater: (prev: ProposalPhoto[]) => ProposalPhoto[]) => void;
  error?: string;
  onErrorChange: (error?: string) => void;
  onBusyChange?: (busy: boolean) => void;
};

/** Multi-photo upload field with client-side resizing, preview grid, and per-photo removal. */
export function VehiclePhotoUpload({
  photos,
  onPhotosChange,
  error,
  onErrorChange,
  onBusyChange,
}: VehiclePhotoUploadProps) {
  const [busy, setBusy] = useState(false);

  async function onFilesSelected(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;

    const remaining = MAX_PROPOSAL_PHOTOS - photos.length;
    if (remaining <= 0) {
      onErrorChange(`Pode anexar no máximo ${MAX_PROPOSAL_PHOTOS} fotografias.`);
      return;
    }

    onErrorChange(undefined);
    setBusy(true);
    onBusyChange?.(true);
    try {
      const nextPhotos: ProposalPhoto[] = [];
      let skippedNonImage = false;
      for (const file of files.slice(0, remaining)) {
        if (!file.type.startsWith("image/")) {
          skippedNonImage = true;
          continue;
        }
        nextPhotos.push(await compressVehiclePhoto(file));
      }
      if (nextPhotos.length > 0) {
        onPhotosChange((prev) => [...prev, ...nextPhotos].slice(0, MAX_PROPOSAL_PHOTOS));
      } else if (skippedNonImage) {
        onErrorChange("Selecione fotografias em formato JPG, PNG ou WebP.");
      }
    } catch (err) {
      onErrorChange(err instanceof Error ? err.message : "Não foi possível carregar a imagem.");
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  }

  return (
    <div className="photo-upload-field">
      <div className="photo-upload-head">
        <span>
          Fotografias da viatura{" "}
          <span className="optional">opcional (até {MAX_PROPOSAL_PHOTOS})</span>
        </span>
      </div>
      <label className="photo-upload-box">
        <input
          type="file"
          name="photos"
          accept="image/jpeg,image/png,image/webp,image/*"
          multiple
          disabled={busy || photos.length >= MAX_PROPOSAL_PHOTOS}
          aria-invalid={Boolean(error)}
          onChange={onFilesSelected}
          className="sr-only"
        />
        <Camera size={18} aria-hidden="true" />
        <span>
          {busy
            ? "A preparar fotografias…"
            : photos.length >= MAX_PROPOSAL_PHOTOS
              ? `Limite de ${MAX_PROPOSAL_PHOTOS} fotografias atingido`
              : "Carregar fotografias da viatura"}
        </span>
      </label>
      {photos.length > 0 ? (
        <div className="photo-preview-grid">
          {photos.map((photo, index) => (
            <div key={`${photo.name}-${index}`} className="photo-preview-item">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.dataUrl} alt={photo.name} />
              <button
                type="button"
                aria-label={`Remover ${photo.name}`}
                className="photo-remove-btn"
                onClick={() => {
                  onErrorChange(undefined);
                  onPhotosChange((prev) => prev.filter((_, i) => i !== index));
                }}
              >
                <X size={13} aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      ) : null}
      {error ? (
        <span className="field-error" role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}
