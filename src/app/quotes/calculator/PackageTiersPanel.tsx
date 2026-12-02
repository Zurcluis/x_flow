"use client";

import React from "react";
import { Check, Layers, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatCurrency } from "@/lib/formatting";
import {
  PACKAGE_TRACK_META,
  type PackageTierComparisonItem,
  type PackageTrack,
} from "@/domains/pricing/quick-calculator";
import { cn } from "@/lib/utils";

interface PackageTiersPanelProps {
  selectedTrack: PackageTrack;
  onSelectTrack: (track: PackageTrack) => void;
  tiers: PackageTierComparisonItem[];
  activePackageId: string | null;
  onLoadPackage: (item: PackageTierComparisonItem) => void;
  clientName: string;
  onClientNameChange: (value: string) => void;
  vehicleLabel: string;
  onVehicleLabelChange: (value: string) => void;
  onCopyWhatsApp: () => void;
  whatsappCopied: boolean;
}

const TIER_TAG: Record<"best" | "better" | "good", string> = {
  best: "BEST",
  better: "BETTER",
  good: "GOOD",
};

const TRACKS: PackageTrack[] = ["ppf", "wrap"];

export function PackageTiersPanel({
  selectedTrack,
  onSelectTrack,
  tiers,
  activePackageId,
  onLoadPackage,
  clientName,
  onClientNameChange,
  vehicleLabel,
  onVehicleLabelChange,
  onCopyWhatsApp,
  whatsappCopied,
}: PackageTiersPanelProps) {
  const trackMeta = PACKAGE_TRACK_META[selectedTrack];

  return (
    <Card className="p-4 sm:p-5 bg-[#101314] border-white/[0.08] flex flex-col gap-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#d3a548]" aria-hidden="true" />
            <h2 className="text-sm sm:text-base font-bold text-[#f1ede5]">
              Pacotes 3 Níveis (Good / Better / Best)
            </h2>
          </div>
          <p className="text-xs text-[#a9adae] mt-0.5">{trackMeta.subtitle}</p>
        </div>

        <div
          className="inline-flex rounded-lg bg-[#080a0b] border border-white/[0.08] p-1 self-start md:self-auto"
          role="group"
          aria-label="Linha de serviço"
        >
          {TRACKS.map((track) => {
            const active = selectedTrack === track;
            return (
              <button
                key={track}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectTrack(track)}
                className={cn(
                  "px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d3a548]",
                  active
                    ? "bg-[#1f1b14] text-[#f7d46d] border border-[#d3a548]/50"
                    : "text-[#a9adae] hover:text-[#f1ede5] border border-transparent"
                )}
              >
                {PACKAGE_TRACK_META[track].label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {tiers.map((item) => {
          const { template, result, isCustomized } = item;
          const isSelected = activePackageId === template.id;
          const isRecommended = template.tier === "better";

          return (
            <button
              key={template.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onLoadPackage(item)}
              className={cn(
                "text-left rounded-lg p-3.5 border transition-colors flex flex-col justify-between gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d3a548]",
                isSelected
                  ? "bg-[#1f1b14] border-[#d3a548]"
                  : isRecommended
                  ? "bg-[#15191a] border-[#d3a548]/40 hover:border-[#d3a548]/80"
                  : "bg-[#080a0b] border-white/[0.08] hover:border-white/[0.2]"
              )}
            >
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#8a9092]">
                    {TIER_TAG[template.tier]} · {template.turnaroundLabel}
                  </span>
                  <span
                    className={cn(
                      "px-2 py-0.5 rounded text-[10px] font-semibold border",
                      isSelected || isRecommended
                        ? "bg-[#1f1b14] border-[#d3a548]/50 text-[#f7d46d]"
                        : "bg-[#101314] border-white/[0.1] text-[#a9adae]"
                    )}
                  >
                    {isCustomized ? "Editado" : template.badge}
                  </span>
                </div>
                <span className="text-sm font-bold text-[#f1ede5] leading-snug">
                  {template.title}
                </span>
                <span className="text-xs text-[#a9adae] leading-relaxed">
                  {template.shortDescription}
                </span>
              </div>

              <div className="pt-2.5 border-t border-white/[0.06] flex items-baseline justify-between gap-2">
                <div>
                  <span className="block text-base font-black text-[#f7d46d] tabular-nums">
                    {formatCurrency(result.finalPriceWithVat)}{" "}
                    <span className="text-[10px] font-semibold text-[#a9adae]">
                      c/ IVA
                    </span>
                  </span>
                  <span className="block text-[11px] text-[#8a9092] tabular-nums">
                    s/ IVA {formatCurrency(result.finalPriceBeforeVat)}
                  </span>
                </div>
                <span className="text-[11px] font-semibold text-[#d3a548]">
                  {isSelected ? "Carregado" : "Carregar"}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      <div className="pt-3 border-t border-white/[0.06] grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
        <div className="sm:col-span-4">
          <label
            htmlFor="pkg-client-name"
            className="block text-[11px] font-semibold uppercase tracking-wide text-[#a9adae] mb-1"
          >
            Cliente (WhatsApp)
          </label>
          <input
            id="pkg-client-name"
            type="text"
            value={clientName}
            onChange={(e) => onClientNameChange(e.target.value)}
            placeholder="Ex.: André"
            className="h-11 w-full rounded-md bg-[#080a0b] border border-white/[0.1] px-3 text-sm text-[#f1ede5] placeholder:text-[#666c6e] focus:border-[#d3a548] focus:outline-none focus:ring-1 focus:ring-[#d3a548]/40"
          />
        </div>
        <div className="sm:col-span-4">
          <label
            htmlFor="pkg-vehicle-label"
            className="block text-[11px] font-semibold uppercase tracking-wide text-[#a9adae] mb-1"
          >
            Viatura / Modelo (WhatsApp)
          </label>
          <input
            id="pkg-vehicle-label"
            type="text"
            value={vehicleLabel}
            onChange={(e) => onVehicleLabelChange(e.target.value)}
            placeholder="Ex.: Tesla Model 3"
            className="h-11 w-full rounded-md bg-[#080a0b] border border-white/[0.1] px-3 text-sm text-[#f1ede5] placeholder:text-[#666c6e] focus:border-[#d3a548] focus:outline-none focus:ring-1 focus:ring-[#d3a548]/40"
          />
        </div>
        <div className="sm:col-span-4">
          <Button
            type="button"
            variant="outline"
            onClick={onCopyWhatsApp}
            className="h-11 w-full border-[#d3a548]/50 text-[#f7d46d] hover:bg-[#1f1b14]"
          >
            {whatsappCopied ? (
              <>
                <Check className="h-4 w-4 text-[#68a46b]" />
                <span>Proposta 3 Pacotes copiada</span>
              </>
            ) : (
              <>
                <MessageSquare className="h-4 w-4" />
                <span>Copiar WhatsApp (3 Pacotes)</span>
              </>
            )}
          </Button>
        </div>
      </div>
    </Card>
  );
}
