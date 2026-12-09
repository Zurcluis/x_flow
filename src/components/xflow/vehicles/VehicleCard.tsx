"use client";

import React from "react";
import Link from "next/link";
import { User, ArrowRight, Gauge, Package, Pencil, Trash2, RotateCcw } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import { BODY_TYPE_LABELS, isObjectBodyType, Vehicle } from "@/domains/vehicles/types";
import { formatNumber } from "@/lib/formatting";

const COLOR_SWATCHES: Record<string, string> = {
  white: "#f8f9fa",
  black: "#1a1a1a",
  grey: "#7a8288",
  silver: "#c5c9cc",
  blue: "#1e40af",
  red: "#b91c1c",
  green: "#15803d",
  yellow: "#eab308",
  orange: "#ea580c",
  other: "#52525b",
};

interface VehicleCardProps {
  vehicle: Vehicle;
  coverUrl?: string;
  onEdit?: () => void;
  onRequestArchive?: () => void;
  onCancelArchive?: () => void;
  onArchive?: () => void;
  onRestore?: () => void;
  canManage?: boolean;
  confirmingArchive?: boolean;
  archivePending?: boolean;
}

export function VehicleCard({
  vehicle,
  coverUrl,
  onEdit,
  onRequestArchive,
  onCancelArchive,
  onArchive,
  onRestore,
  canManage = false,
  confirmingArchive = false,
  archivePending = false,
}: VehicleCardProps) {
  const swatchColor = COLOR_SWATCHES[vehicle.originalColorFamily] || "#52525b";
  const hasPlate = Boolean(vehicle.plateDisplay && vehicle.plateDisplay.trim().length > 0);
  const isObject = vehicle.itemType === "object" || isObjectBodyType(vehicle.bodyType);
  const bodyLabel = BODY_TYPE_LABELS[vehicle.bodyType] ?? vehicle.bodyType;
  const isArchived = vehicle.status === "archived";

  const plateBadge = hasPlate ? (
    <div className="inline-flex items-center rounded-[6px] border border-white/20 bg-[#080a0b] px-2.5 py-1 text-xs font-bold tracking-widest text-[#f1ede5] shadow-inner font-mono">
      {!isObject && (
        <span className="text-[#6e93b5] mr-1.5 text-[11px] font-sans font-black">P</span>
      )}
      <span>{vehicle.plateDisplay}</span>
    </div>
  ) : (
    <div className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#d3a548]/30 bg-[#1f1b14] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#f7d46d] shadow-inner">
      <Package className="h-3 w-3 text-[#d3a548]" />
      <span>{isObject ? "OBJETO / S/ MATRÍCULA" : "S/ MATRÍCULA"}</span>
    </div>
  );

  const iconButtonClass =
    "inline-flex h-7 w-7 items-center justify-center rounded-md text-[#8a9092] hover:text-[#f1ede5] hover:bg-white/[0.05] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed";

  return (
    <Card
      className={`flex flex-col justify-between p-5 bg-[#101314] border border-white/[0.08] hover:border-white/20 transition-all duration-150 group ${
        isArchived ? "opacity-70" : ""
      }`}
    >
      <div>
        {/* Cover: front photo of the vehicle */}
        {coverUrl ? (
          <div className="relative -mx-5 -mt-5 mb-4 h-36 overflow-hidden rounded-t-[14px] bg-[#080a0b]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={coverUrl}
              alt={`${vehicle.make} ${vehicle.model}`}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#101314] via-transparent to-transparent" />
            <div className="absolute top-3 left-5">{plateBadge}</div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            {/* Top bar: License Plate Badge & Body Type */}
            {plateBadge}

            <Badge variant="outline" className="text-[11px] uppercase tracking-wider">
              {bodyLabel}
            </Badge>
          </div>
        )}

        {/* Vehicle Make, Model & Year */}
        <div className="mt-4">
          <div className="flex items-center gap-2">
            <Link
              href={`/vehicles/${vehicle.id}`}
              className="min-w-0 font-bold text-base text-[#f1ede5] hover:text-[#f7d46d] transition-colors line-clamp-1"
            >
              {vehicle.make} {vehicle.model}
            </Link>
            {isArchived && (
              <Badge variant="outline" className="shrink-0 text-[10px] uppercase tracking-wider">
                Arquivada
              </Badge>
            )}
          </div>
          <span className="text-xs text-[#8a9092]">
            Ano {vehicle.generationYear} {vehicle.vin ? `· VIN: ...${vehicle.vin.slice(-6)}` : ""}
          </span>
        </div>

        {/* Color details */}
        <div className="flex items-center gap-2 mt-3 p-2 rounded-sm bg-[#15191a] border border-white/[0.04] text-xs">
          <div
            className="h-3.5 w-3.5 rounded-full border border-white/30 shrink-0 shadow-sm"
            style={{ backgroundColor: swatchColor }}
            title={vehicle.originalColorName}
          />
          <span className="text-xs text-[#a9adae] truncate">
            Cor Original: <strong className="text-[#f1ede5]">{vehicle.originalColorName}</strong>
          </span>
        </div>

        {/* Current Owner pill */}
        {vehicle.currentOwner && (
          <div className="flex items-center gap-2 mt-2.5 text-xs text-[#a9adae]">
            <User className="h-3.5 w-3.5 text-[#d3a548] shrink-0" />
            <span className="truncate">
              Proprietário:{" "}
              <Link
                href={`/customers/${vehicle.currentOwner.customerId}`}
                className="text-[#f1ede5] hover:text-[#f7d46d] hover:underline font-medium"
              >
                {vehicle.currentOwner.customerName}
              </Link>
            </span>
          </div>
        )}
      </div>

      {/* Footer: actions, Mileage & Link to Passport */}
      <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-white/[0.04] text-xs">
        <div className="flex items-center gap-1.5 text-[#8a9092]">
          <Gauge className="h-3.5 w-3.5" />
          <span>
            {vehicle.currentMileage !== undefined
              ? `${formatNumber(vehicle.currentMileage)} km`
              : "Sem registo"}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {onEdit && (
            <button
              type="button"
              onClick={onEdit}
              aria-label="Editar"
              title="Editar"
              className={iconButtonClass}
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}

          {canManage && isArchived && onRestore && (
            <button
              type="button"
              onClick={onRestore}
              disabled={archivePending}
              className={buttonStyles({ variant: "outline", size: "sm" })}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Restaurar</span>
            </button>
          )}

          {canManage && !isArchived && (
            confirmingArchive ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="text-[11px] text-[#f8a19b]">Eliminar?</span>
                <button
                  type="button"
                  onClick={onArchive}
                  disabled={archivePending}
                  className="text-[11px] font-semibold text-[#f8a19b] hover:text-[#f05a50] transition-colors cursor-pointer disabled:opacity-50"
                >
                  Sim
                </button>
                <button
                  type="button"
                  onClick={onCancelArchive}
                  disabled={archivePending}
                  className="text-[11px] text-[#8a9092] hover:text-[#f1ede5] transition-colors cursor-pointer disabled:opacity-50"
                >
                  Não
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={onRequestArchive}
                aria-label="Eliminar"
                title="Eliminar"
                className={`${iconButtonClass} hover:text-[#f8a19b]`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )
          )}

          <Link
            href={`/vehicles/${vehicle.id}`}
            className="inline-flex items-center gap-1 font-semibold text-[#d3a548] hover:text-[#f7d46d] transition-colors group-hover:translate-x-0.5"
          >
            <span>Passaporte</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </Card>
  );
}
