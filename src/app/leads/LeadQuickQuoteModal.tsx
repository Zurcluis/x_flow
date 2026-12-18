"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Mail,
  MessageCircle,
  Printer,
  Save,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { createAndLinkLeadQuickQuoteAction } from "@/app/actions/leads";
import { createStandaloneQuickQuoteAction } from "@/app/actions/quotes";
import { buildGmailComposeUrl, formatWhatsAppDigits } from "@/domains/leads/rules";
import type { LeadItem, LeadQuoteSummary } from "@/domains/leads/types";
import type { Quote } from "@/domains/quotes/types";
import {
  applyPartnerCommissionMarkup,
  buildOfficialQuoteBaseName,
  buildOfficialQuoteHtml,
  buildOriginalColorCareNote,
  buildQuoteSendEmailDraft,
  buildSimpleSendMessage,
  formatQuotePricePt,
  inferQuickQuoteServiceKey,
  parseQuotePriceNumber,
  QUICK_QUOTE_SERVICE_PRESETS,
  QUOTE_PARTNER_COMMISSION_PERCENT,
  requiresExtraDisassemblyForOriginalColor,
  type QuickQuoteMode,
  type QuickQuoteServiceKey,
  type QuickQuoteTierKind,
} from "@/domains/quotes/official-pdf-template";

export interface QuoteQuickVehicleOption {
  id: string;
  customerId: string;
  customerName: string;
  make: string;
  model: string;
  year?: number;
  plate?: string;
  color?: string;
}

export interface QuoteQuickCustomerOption {
  id: string;
  name: string;
  phone?: string;
  email?: string;
}

interface LeadQuickQuoteModalProps {
  lead?: LeadItem;
  vehicles?: QuoteQuickVehicleOption[];
  customers?: QuoteQuickCustomerOption[];
  onClose: () => void;
  onQuoteLinked?: (lead: LeadItem, quote: LeadQuoteSummary) => void;
  onQuoteCreated?: (quote: Quote) => void;
}

const inputCls =
  "w-full rounded-md border border-white/[0.08] bg-[#15191a] px-3 py-2 text-sm text-[#f1ede5] placeholder:text-[#6e7476] focus:border-[#d3a548] focus:outline-none";

const SERVICE_OPTIONS = Object.values(QUICK_QUOTE_SERVICE_PRESETS);

const PARTS_PLACEHOLDERS: Partial<Record<QuickQuoteServiceKey, string>> = {
  chrome_delete: "Ex.: Frisos das janelas, grelha frontal, barras de tejadilho e emblemas",
  vinil_interiores: "Ex.: Consola central, frisos das portas, tablier ou bancada/portas",
  peliculas_solares: "Ex.: Vidros traseiros laterais e óculo traseiro (5%)",
  publicidade_viatura: "Ex.: Laterais, capot e portão traseiro com logótipo e contactos",
  publicidade_montra: "Ex.: 2 vidros principais da montra (vinil microperfurado + recorte)",
  moto_parcial: "Ex.: Depósito, guarda-lamas dianteiro e carenagens laterais",
};

export function LeadQuickQuoteModal({
  lead,
  vehicles = [],
  customers = [],
  onClose,
  onQuoteLinked,
  onQuoteCreated,
}: LeadQuickQuoteModalProps) {
  const initialServiceKey = useMemo(
    () => inferQuickQuoteServiceKey(lead?.serviceRequested ?? ""),
    [lead?.serviceRequested],
  );
  const initialPreset = QUICK_QUOTE_SERVICE_PRESETS[initialServiceKey];

  const [selectedExistingVehicleId, setSelectedExistingVehicleId] = useState("");
  const [selectedExistingCustomerId, setSelectedExistingCustomerId] = useState("");
  const [clientName, setClientName] = useState(lead?.contactName ?? "");
  const [vehicleLabel, setVehicleLabel] = useState(lead?.vehicleText ?? "");
  const [contactPhone, setContactPhone] = useState(lead?.contactPhone ?? "");
  const [contactEmail, setContactEmail] = useState(lead?.contactEmail ?? "");
  const [originalColor, setOriginalColor] = useState("");
  const [targetColor, setTargetColor] = useState("");
  const [serviceKey, setServiceKey] = useState<QuickQuoteServiceKey>(initialServiceKey);
  const [customParts, setCustomParts] = useState("");
  const [mode, setMode] = useState<QuickQuoteMode>(
    initialPreset.isLargeJob ? "dual_essencial_premium" : "single",
  );
  const [includeDepositClause, setIncludeDepositClause] = useState(
    initialPreset.isLargeJob,
  );
  const [includePartner20, setIncludePartner20] = useState(false);
  const [priceSingle, setPriceSingle] = useState(
    initialPreset.isLargeJob ? "2000" : "295",
  );
  const [priceEssencial, setPriceEssencial] = useState("2000");
  const [priceUpper, setPriceUpper] = useState("2200");
  const [notePhysicalSample, setNotePhysicalSample] = useState(
    initialPreset.key === "car_wrap" || initialPreset.key === "color_ppf",
  );
  const [noteOriginalColorCare, setNoteOriginalColorCare] = useState(false);
  const [noteInspection, setNoteInspection] = useState(initialPreset.isLargeJob);
  const [customNote, setCustomNote] = useState("");
  const [showPdfEditor, setShowPdfEditor] = useState(false);
  const [pdfHeading, setPdfHeading] = useState(initialPreset.defaultHeading);
  const [pdfScopeLine, setPdfScopeLine] = useState(initialPreset.defaultScopeLine);
  const [pdfBulletsSingleText, setPdfBulletsSingleText] = useState(
    initialPreset.defaultBulletsSingle.join("\n"),
  );
  const [pdfBulletsEssencialText, setPdfBulletsEssencialText] = useState(
    initialPreset.defaultBulletsEssencial.join("\n"),
  );
  const [pdfBulletsUpperText, setPdfBulletsUpperText] = useState(
    initialPreset.defaultBulletsUpper.join("\n"),
  );
  const [pdfFilmStandard, setPdfFilmStandard] = useState(initialPreset.defaultFilmStandard);
  const [pdfQualityStandard, setPdfQualityStandard] = useState(
    initialPreset.defaultQualityStandard,
  );
  const [pdfFilmUpper, setPdfFilmUpper] = useState(initialPreset.defaultFilmUpper);
  const [pdfQualityUpper, setPdfQualityUpper] = useState(initialPreset.defaultQualityUpper);
  const [pdfExtraTermNote, setPdfExtraTermNote] = useState("");
  const [autoSaveAndLink, setAutoSaveAndLink] = useState(true);
  const [savingQuote, setSavingQuote] = useState(false);
  const [savedQuoteSummary, setSavedQuoteSummary] = useState<LeadQuoteSummary | null>(null);
  const [copiedMessage, setCopiedMessage] = useState(false);
  const [copiedFileKey, setCopiedFileKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const preset = QUICK_QUOTE_SERVICE_PRESETS[serviceKey];
  const isDual = mode !== "single";
  const upperLabel = mode === "dual_essencial_supremo" ? "Supremo" : "Premium";
  const upperTierKind: QuickQuoteTierKind =
    mode === "dual_essencial_supremo" ? "supremo" : "premium";

  const effectivePriceSingle = applyPartnerCommissionMarkup(priceSingle, includePartner20);
  const effectivePriceEssencial = applyPartnerCommissionMarkup(priceEssencial, includePartner20);
  const effectivePriceUpper = applyPartnerCommissionMarkup(priceUpper, includePartner20);

  function handleOriginalColorChange(nextColor: string) {
    setOriginalColor(nextColor);
    const isColorChangeService =
      serviceKey === "car_wrap" || serviceKey === "color_ppf" || serviceKey === "moto_parcial";
    if (isColorChangeService) {
      setNoteOriginalColorCare(requiresExtraDisassemblyForOriginalColor(nextColor));
    }
  }

  function syncPdfFieldsFromPreset(nextPreset: (typeof QUICK_QUOTE_SERVICE_PRESETS)[QuickQuoteServiceKey]) {
    setPdfHeading(nextPreset.defaultHeading);
    setPdfScopeLine(nextPreset.defaultScopeLine);
    setPdfBulletsSingleText(nextPreset.defaultBulletsSingle.join("\n"));
    setPdfBulletsEssencialText(nextPreset.defaultBulletsEssencial.join("\n"));
    setPdfBulletsUpperText(nextPreset.defaultBulletsUpper.join("\n"));
    setPdfFilmStandard(nextPreset.defaultFilmStandard);
    setPdfQualityStandard(nextPreset.defaultQualityStandard);
    setPdfFilmUpper(nextPreset.defaultFilmUpper);
    setPdfQualityUpper(nextPreset.defaultQualityUpper);
    setPdfExtraTermNote("");
  }

  function handleServiceChange(nextKey: QuickQuoteServiceKey) {
    const nextPreset = QUICK_QUOTE_SERVICE_PRESETS[nextKey];
    setServiceKey(nextKey);
    setIncludeDepositClause(nextPreset.isLargeJob);
    setMode(nextPreset.isLargeJob ? "dual_essencial_premium" : "single");
    setNotePhysicalSample(nextKey === "car_wrap" || nextKey === "color_ppf");
    setNoteInspection(nextPreset.isLargeJob);
    const isColorChange =
      nextKey === "car_wrap" || nextKey === "color_ppf" || nextKey === "moto_parcial";
    setNoteOriginalColorCare(
      isColorChange && requiresExtraDisassemblyForOriginalColor(originalColor),
    );
    syncPdfFieldsFromPreset(nextPreset);
  }

  function buildNotesList(): string[] {
    const notes: string[] = [];
    if (notePhysicalSample && targetColor.trim()) {
      notes.push(
        `Nota: A cor ${targetColor.trim()} foi tomada como referência. A tonalidade e o acabamento finais serão confirmados presencialmente através de amostra física no nosso espaço em Barcelos.`,
      );
    } else if (notePhysicalSample) {
      notes.push(
        "Nota: A tonalidade e o acabamento finais serão confirmados presencialmente através de amostra física no nosso espaço em Barcelos.",
      );
    }
    if (noteOriginalColorCare) {
      notes.push(buildOriginalColorCareNote(originalColor));
    }
    if (noteInspection) {
      notes.push(
        "O orçamento definitivo pressupõe inspeção presencial ao estado da pintura/verniz e confirmação de eventuais pormenores antes da adjudicação.",
      );
    }
    if (customNote.trim()) {
      notes.push(customNote.trim());
    }
    return notes;
  }

  function buildHtmlForTier(tierKind: QuickQuoteTierKind): { html: string; fileName: string } {
    const logoUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}/logo/logo-xmotion-completo.png`
        : "/logo/logo-xmotion-completo.png";

    const baseName = buildOfficialQuoteBaseName(clientName, vehicleLabel, tierKind);
    const notes = buildNotesList();
    const partsTrimmed = customParts.trim();
    const parseBulletsText = (raw: string) =>
      raw
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
    const applyPartsBullets = (rawText: string) => {
      const parsed = parseBulletsText(rawText);
      return partsTrimmed ? [`Peças / Zonas incluídas: ${partsTrimmed};`, ...parsed] : parsed;
    };
    const headingText = pdfHeading.trim() || preset.defaultHeading;
    const scopeText = pdfScopeLine.trim() || preset.defaultScopeLine;
    const filmStd = pdfFilmStandard.trim() || preset.defaultFilmStandard;
    const qualStd = pdfQualityStandard.trim() || preset.defaultQualityStandard;
    const filmUp = pdfFilmUpper.trim() || preset.defaultFilmUpper;
    const qualUp = pdfQualityUpper.trim() || preset.defaultQualityUpper;

    if (tierKind === "single") {
      return {
        fileName: `${baseName}.html`,
        html: buildOfficialQuoteHtml({
          logoUrl,
          clientName,
          vehicleLabel,
          originalColor,
          targetColor,
          contactPhone,
          tierKind,
          tierEyebrowLabel: "Orçamento Prestação de Serviços",
          serviceHeading: headingText,
          serviceRefSubtitle: partsTrimmed || scopeText,
          bullets: applyPartsBullets(pdfBulletsSingleText),
          filmSpecLabel: filmUp,
          qualitySpecLabel: qualUp,
          priceInput: effectivePriceSingle,
          notes,
          includeDepositClause,
          extraTermNote: pdfExtraTermNote.trim() || undefined,
        }),
      };
    }

    if (tierKind === "essencial") {
      return {
        fileName: `${baseName}.html`,
        html: buildOfficialQuoteHtml({
          logoUrl,
          clientName,
          vehicleLabel,
          originalColor,
          targetColor,
          contactPhone,
          tierKind,
          tierEyebrowLabel: "Orçamento Prestação de Serviços · Opção Essencial",
          serviceHeading: headingText,
          serviceRefSubtitle: partsTrimmed
            ? `${partsTrimmed} · ${filmStd}`
            : `Película ${filmStd}`,
          bullets: applyPartsBullets(pdfBulletsEssencialText),
          filmSpecLabel: filmStd,
          qualitySpecLabel: qualStd,
          priceInput: effectivePriceEssencial,
          notes,
          includeDepositClause,
          extraTermNote:
            pdfExtraTermNote.trim() ||
            `Esta opção utiliza película de gama standard, com menor durabilidade e estabilidade face à gama ${upperLabel.toLowerCase()}.`,
        }),
      };
    }

    return {
      fileName: `${baseName}.html`,
      html: buildOfficialQuoteHtml({
        logoUrl,
        clientName,
        vehicleLabel,
        originalColor,
        targetColor,
        contactPhone,
        tierKind,
        tierEyebrowLabel: `Orçamento Prestação de Serviços · Opção ${upperLabel}`,
        serviceHeading: headingText,
        serviceRefSubtitle: partsTrimmed
          ? `${partsTrimmed} · Gama ${upperLabel}`
          : `Película de Gama ${upperLabel}`,
        bullets: applyPartsBullets(pdfBulletsUpperText),
        filmSpecLabel: `Gama ${upperLabel} (${filmUp})`,
        qualitySpecLabel: qualUp,
        priceInput: effectivePriceUpper,
        notes,
        includeDepositClause,
        extraTermNote:
          pdfExtraTermNote.trim() ||
          `Esta opção utiliza película de gama ${upperLabel.toLowerCase()}, com maior durabilidade, estabilidade de cor e acabamento nos contornos.`,
      }),
    };
  }

  async function persistAndLinkQuoteIfNeeded() {
    if (!autoSaveAndLink || savedQuoteSummary || savingQuote) return;

    const optionsToSave: Array<{
      tier: "essential" | "recommended" | "premium";
      name: string;
      description?: string;
      isRecommended?: boolean;
      priceBeforeVat: number;
    }> = [];

    const headingToSave = pdfHeading.trim() || preset.defaultHeading;
    const scopeToSave = pdfScopeLine.trim() || preset.defaultScopeLine;
    const filmStdSave = pdfFilmStandard.trim() || preset.defaultFilmStandard;

    if (mode === "single") {
      const val = parseQuotePriceNumber(effectivePriceSingle);
      if (val && val > 0) {
        optionsToSave.push({
          tier: "recommended",
          name: headingToSave,
          description: customParts.trim() || scopeToSave,
          isRecommended: true,
          priceBeforeVat: val,
        });
      }
    } else {
      const essVal = parseQuotePriceNumber(effectivePriceEssencial);
      const upVal = parseQuotePriceNumber(effectivePriceUpper);
      const partsPrefix = customParts.trim() ? `${customParts.trim()} · ` : "";
      if (essVal && essVal > 0) {
        optionsToSave.push({
          tier: "essential",
          name: `${headingToSave} — Opção Essencial`,
          description: `${partsPrefix}${filmStdSave}`,
          isRecommended: false,
          priceBeforeVat: essVal,
        });
      }
      if (upVal && upVal > 0) {
        optionsToSave.push({
          tier: "premium",
          name: `${headingToSave} — Opção ${upperLabel}`,
          description: `${partsPrefix}Película de Gama ${upperLabel}`,
          isRecommended: true,
          priceBeforeVat: upVal,
        });
      }
    }

    if (optionsToSave.length === 0) {
      setActionError("Indica um valor válido (> 0 €) para guardar o orçamento na lead.");
      return;
    }

    const partnerInternalNote = includePartner20
      ? `Parceiro (+${QUOTE_PARTNER_COMMISSION_PERCENT}% incluído no orçamento)`
      : null;
    const internalNotesText = [partnerInternalNote, buildNotesList().join(" ")]
      .filter(Boolean)
      .join(" · ");

    setSavingQuote(true);
    try {
      if (lead) {
        const res = await createAndLinkLeadQuickQuoteAction({
          leadId: lead.id,
          existingCustomerId: lead.convertedCustomerId,
          existingVehicleId: lead.convertedVehicleId,
          matchedCustomerId: lead.matchedCustomer?.customerId,
          clientName,
          contactEmail: lead.contactEmail,
          contactPhone,
          vehicleLabel,
          originalColor,
          targetColor,
          serviceHeading: headingToSave,
          isLargeJob: preset.isLargeJob,
          notes: internalNotesText,
          options: optionsToSave,
        });

        if (!res.ok || !res.lead || !res.quote) {
          setActionError(res.error ?? "Não foi possível guardar e associar o orçamento à lead.");
          return;
        }

        setSavedQuoteSummary(res.quote);
        onQuoteLinked?.(res.lead, res.quote);
      } else {
        const res = await createStandaloneQuickQuoteAction({
          existingCustomerId: selectedExistingCustomerId || undefined,
          existingVehicleId: selectedExistingVehicleId || undefined,
          clientName,
          contactEmail: contactEmail.trim() || undefined,
          contactPhone: contactPhone.trim() || undefined,
          vehicleLabel,
          originalColor,
          targetColor,
          serviceHeading: headingToSave,
          isLargeJob: preset.isLargeJob,
          notes: internalNotesText,
          options: optionsToSave,
        });

        if (!res.ok) {
          setActionError(res.error ?? "Não foi possível guardar o orçamento.");
          return;
        }

        setSavedQuoteSummary({
          id: res.quote.id,
          quoteNumber: res.quote.quoteNumber,
          status: res.quote.status,
          publicToken: res.quote.publicToken,
          customerId: res.quote.customerId,
          customerName: res.quote.customerName,
          vehicleId: res.quote.vehicleId,
          vehicleLabel: vehicleLabel.trim() || res.quote.vehiclePlate || "",
          createdAt: res.quote.createdAt,
        });
        onQuoteCreated?.(res.quote);
      }
    } finally {
      setSavingQuote(false);
    }
  }

  async function openQuotePreview(tierKind: QuickQuoteTierKind) {
    setActionError(null);
    const { html } = buildHtmlForTier(tierKind);
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const popup = window.open(url, "_blank", "noopener");
    if (!popup) {
      setActionError("O navegador bloqueou a janela do orçamento. Permite popups para este site.");
      URL.revokeObjectURL(url);
      return;
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    await persistAndLinkQuoteIfNeeded();
  }

  async function downloadQuoteHtml(tierKind: QuickQuoteTierKind) {
    setActionError(null);
    const { html, fileName } = buildHtmlForTier(tierKind);
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5_000);
    await persistAndLinkQuoteIfNeeded();
  }

  async function handleCopyMessage() {
    const message = buildSimpleSendMessage({
      clientName,
      vehicleLabel,
      serviceLabel: preset.label,
      customParts,
      isDual,
    });
    try {
      await navigator.clipboard.writeText(message);
      setCopiedMessage(true);
      setTimeout(() => setCopiedMessage(false), 2500);
    } catch {
      setActionError("Não foi possível copiar automaticamente para a área de transferência.");
    }
  }

  function handleOpenWhatsappWithQuote() {
    const digits = formatWhatsAppDigits(contactPhone || lead?.contactPhone);
    if (!digits) {
      setActionError("Número de telemóvel inválido para abrir no WhatsApp.");
      return;
    }
    const message = buildSimpleSendMessage({
      clientName,
      vehicleLabel,
      serviceLabel: preset.label,
      customParts,
      isDual,
    });
    window.open(
      `https://wa.me/${digits}?text=${encodeURIComponent(message)}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  async function handleOpenOrCopyEmailWithQuote() {
    const draft = buildQuoteSendEmailDraft({
      clientName,
      vehicleLabel,
      serviceLabel: preset.label,
      customParts,
      isDual,
    });
    const targetEmail = (contactEmail || lead?.contactEmail || "").trim();
    const gmailUrl = buildGmailComposeUrl({
      email: targetEmail || undefined,
      subject: draft.subject,
      body: draft.body,
    });
    if (gmailUrl) {
      window.open(gmailUrl, "_blank", "noopener,noreferrer");
      return;
    }
    try {
      await navigator.clipboard.writeText(`Assunto: ${draft.subject}\n\n${draft.body}`);
      setCopiedMessage(true);
      setTimeout(() => setCopiedMessage(false), 2500);
    } catch {
      setActionError("Não foi possível copiar automaticamente para a área de transferência.");
    }
  }

  async function handleCopyFileName(key: string, fileBase: string) {
    try {
      await navigator.clipboard.writeText(fileBase);
      setCopiedFileKey(key);
      setTimeout(() => setCopiedFileKey(null), 2000);
    } catch {
      setActionError("Não foi possível copiar o nome automaticamente.");
    }
  }

  const singleFileBase = buildOfficialQuoteBaseName(clientName, vehicleLabel, "single");
  const essencialFileBase = buildOfficialQuoteBaseName(clientName, vehicleLabel, "essencial");
  const upperFileBase = buildOfficialQuoteBaseName(clientName, vehicleLabel, upperTierKind);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-quote-modal-title"
    >
      <div className="w-full max-w-2xl rounded-lg border border-white/[0.12] bg-[#101314] p-6 space-y-5 shadow-2xl my-auto">
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#d3a548]">
              Template Oficial A4 · X-Motion
            </p>
            <h2 id="quick-quote-modal-title" className="text-lg font-bold text-[#f1ede5] mt-0.5">
              Gerar Orçamento PDF Rápido
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar gerador de orçamento"
            className="text-[#8a9092] hover:text-[#f1ede5] p-1"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Seletor opcional de Viatura registada (quando aberto em /quotes) */}
        {!lead && vehicles.length > 0 && (
          <div className="space-y-1">
            <label htmlFor="qq-existing-vehicle" className="text-xs text-[#a9adae]">
              Partir de viatura já adicionada (opcional — preenche cliente e viatura)
            </label>
            <select
              id="qq-existing-vehicle"
              value={selectedExistingVehicleId}
              onChange={(e) => {
                const vid = e.target.value;
                setSelectedExistingVehicleId(vid);
                const v = vehicles.find((item) => item.id === vid);
                if (!v) {
                  setSelectedExistingCustomerId("");
                  return;
                }
                const cust = customers.find((c) => c.id === v.customerId);
                setSelectedExistingCustomerId(v.customerId);
                setClientName(cust?.name || v.customerName || "");
                setVehicleLabel(
                  [v.make, v.model, v.year ? String(v.year) : "", v.plate ? `(${v.plate})` : ""]
                    .filter(Boolean)
                    .join(" ")
                );
                if (v.color && v.color !== "Por identificar") {
                  handleOriginalColorChange(v.color);
                }
                setContactPhone(cust?.phone ?? "");
                setContactEmail(cust?.email ?? "");
              }}
              className={inputCls}
            >
              <option value="">— Novo cliente / viatura ou projeto livre —</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {[v.make, v.model, v.plate ? `(${v.plate})` : "", v.customerName ? `— ${v.customerName}` : ""]
                    .filter(Boolean)
                    .join(" ")}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Dados do Cliente & Viatura */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor="qq-client" className="text-xs text-[#a9adae]">
              Cliente
            </label>
            <input
              id="qq-client"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              className={inputCls}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="qq-vehicle" className="text-xs text-[#a9adae]">
              Viatura
            </label>
            <input
              id="qq-vehicle"
              value={vehicleLabel}
              onChange={(e) => setVehicleLabel(e.target.value)}
              className={inputCls}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="qq-orig-color" className="text-xs text-[#a9adae]">
              Cor original (opcional)
            </label>
            <input
              id="qq-orig-color"
              value={originalColor}
              onChange={(e) => handleOriginalColorChange(e.target.value)}
              placeholder="Ex.: Branca, Vermelho, Amarelo..."
              className={inputCls}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="qq-target-color" className="text-xs text-[#a9adae]">
              Cor / Acabamento pretendido (opcional)
            </label>
            <input
              id="qq-target-color"
              value={targetColor}
              onChange={(e) => setTargetColor(e.target.value)}
              placeholder="Ex.: Satin Burnt Copper"
              className={inputCls}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="qq-phone" className="text-xs text-[#a9adae]">
              Contacto
            </label>
            <input
              id="qq-phone"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              className={inputCls}
            />
          </div>
          {!lead && (
            <div className="space-y-1">
              <label htmlFor="qq-email" className="text-xs text-[#a9adae]">
                Email (opcional)
              </label>
              <input
                id="qq-email"
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="cliente@exemplo.pt"
                className={inputCls}
              />
            </div>
          )}
          <div className="space-y-1">
            <label htmlFor="qq-service" className="text-xs text-[#a9adae]">
              Serviço
            </label>
            <select
              id="qq-service"
              value={serviceKey}
              onChange={(e) => handleServiceChange(e.target.value as QuickQuoteServiceKey)}
              className={inputCls}
            >
              {SERVICE_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2 space-y-1">
            <label htmlFor="qq-parts" className="text-xs text-[#a9adae]">
              Peças / Zonas a fazer (vai para o PDF — opcional)
            </label>
            <input
              id="qq-parts"
              value={customParts}
              onChange={(e) => setCustomParts(e.target.value)}
              placeholder={
                PARTS_PLACEHOLDERS[serviceKey] ??
                "Ex.: Para-choques dianteiro, capot, frisos ou peças específicas"
              }
              className={inputCls}
            />
          </div>
        </div>

        {/* Formato & Valores */}
        <div className="rounded-md border border-white/[0.08] bg-[#141819] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#f1ede5]">
              Formato e Valores (+ IVA)
            </span>
            <div className="inline-flex rounded-md border border-white/[0.1] bg-[#0e1011] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setMode("single")}
                className={`px-2.5 py-1 rounded transition-colors ${
                  mode === "single"
                    ? "bg-[#d3a548] text-[#101211] font-semibold"
                    : "text-[#a9adae] hover:text-[#f1ede5]"
                }`}
              >
                Único
              </button>
              <button
                type="button"
                onClick={() => setMode("dual_essencial_premium")}
                className={`px-2.5 py-1 rounded transition-colors ${
                  mode === "dual_essencial_premium"
                    ? "bg-[#d3a548] text-[#101211] font-semibold"
                    : "text-[#a9adae] hover:text-[#f1ede5]"
                }`}
              >
                Essencial + Premium
              </button>
              <button
                type="button"
                onClick={() => setMode("dual_essencial_supremo")}
                className={`px-2.5 py-1 rounded transition-colors ${
                  mode === "dual_essencial_supremo"
                    ? "bg-[#d3a548] text-[#101211] font-semibold"
                    : "text-[#a9adae] hover:text-[#f1ede5]"
                }`}
              >
                Essencial + Supremo
              </button>
            </div>
          </div>

          {mode === "single" ? (
            <div className="space-y-1">
              <label htmlFor="qq-price-single" className="text-xs text-[#a9adae]">
                Valor base (€ + IVA) —{" "}
                {includePartner20 ? "no PDF (+20% parceiro):" : "pré-visualização:"}{" "}
                <strong className="text-[#f7d46d]">
                  {formatQuotePricePt(effectivePriceSingle)} + IVA
                </strong>
              </label>
              <input
                id="qq-price-single"
                value={priceSingle}
                onChange={(e) => setPriceSingle(e.target.value)}
                placeholder="Ex.: 295"
                className={inputCls}
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="qq-price-essencial" className="text-xs text-[#a9adae]">
                  Opção Essencial{includePartner20 ? " (c/ +20%)" : ""}:{" "}
                  <strong className="text-[#f7d46d]">
                    {formatQuotePricePt(effectivePriceEssencial)} + IVA
                  </strong>
                </label>
                <input
                  id="qq-price-essencial"
                  value={priceEssencial}
                  onChange={(e) => setPriceEssencial(e.target.value)}
                  placeholder="2000"
                  className={inputCls}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="qq-price-upper" className="text-xs text-[#a9adae]">
                  Opção {upperLabel}{includePartner20 ? " (c/ +20%)" : ""}:{" "}
                  <strong className="text-[#f7d46d]">
                    {formatQuotePricePt(effectivePriceUpper)} + IVA
                  </strong>
                </label>
                <input
                  id="qq-price-upper"
                  value={priceUpper}
                  onChange={(e) => setPriceUpper(e.target.value)}
                  placeholder="2200"
                  className={inputCls}
                />
              </div>
            </div>
          )}

          {/* Regra 20% + Parceiro + Notas */}
          <div className="pt-2 border-t border-white/[0.06] space-y-2 text-xs text-[#c7cbcc]">
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includePartner20}
                onChange={(e) => setIncludePartner20(e.target.checked)}
                className="mt-0.5 accent-[#d3a548]"
              />
              <span>
                Adicionar <strong>+{QUOTE_PARTNER_COMMISSION_PERCENT}% para o parceiro</strong>{" "}
                <span className="text-[#8a9092]">
                  (soma 20% ao valor final do PDF e em Orçamentos; não aparece discriminado ao cliente)
                </span>
              </span>
            </label>
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeDepositClause}
                onChange={(e) => setIncludeDepositClause(e.target.checked)}
                className="mt-0.5 accent-[#d3a548]"
              />
              <span>
                Incluir sinal de <strong>20% na adjudicação</strong> (para reserva de material e
                agendamento){" "}
                <span className="text-[#8a9092]">
                  {preset.isLargeJob
                    ? "— recomendado para trabalhos grandes"
                    : "— desligado por defeito em trabalhos parciais"}
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={notePhysicalSample}
                onChange={(e) => setNotePhysicalSample(e.target.checked)}
                className="mt-0.5 accent-[#d3a548]"
              />
              <span>Incluir nota de confirmação por amostra física em Barcelos</span>
            </label>

            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={noteOriginalColorCare}
                onChange={(e) => setNoteOriginalColorCare(e.target.checked)}
                className="mt-0.5 accent-[#d3a548]"
              />
              <span>
                Incluir nota de cuidado adicional / maior desmontagem pela cor original
                <span className="text-[#8a9092]"> (ativa automático em cores claras, vermelho e amarelo)</span>
              </span>
            </label>

            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={noteInspection}
                onChange={(e) => setNoteInspection(e.target.checked)}
                className="mt-0.5 accent-[#d3a548]"
              />
              <span>Incluir nota de inspeção presencial à pintura/verniz</span>
            </label>

            <input
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              placeholder="Nota adicional opcional (deixar vazio se não for preciso)..."
              className={inputCls}
            />
          </div>

          {/* Editor completo de textos do PDF */}
          <div className="pt-2 border-t border-white/[0.06] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowPdfEditor((prev) => !prev)}
                className="text-xs font-medium text-[#d3a548] hover:underline"
              >
                {showPdfEditor
                  ? "Ocultar editor completo dos textos do PDF"
                  : "Editar todos os textos do PDF (título, pontos incluídos, película, qualidade e condições)"}
              </button>
              {showPdfEditor && (
                <button
                  type="button"
                  onClick={() => syncPdfFieldsFromPreset(preset)}
                  className="text-[11px] text-[#a9adae] hover:text-[#f1ede5] underline"
                >
                  Repor textos padrão do serviço
                </button>
              )}
            </div>

            {showPdfEditor && (
              <div className="rounded-md border border-white/[0.08] bg-[#0e1011] p-3.5 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="qq-pdf-heading" className="text-[11px] text-[#a9adae]">
                      Título do serviço no PDF
                    </label>
                    <input
                      id="qq-pdf-heading"
                      value={pdfHeading}
                      onChange={(e) => setPdfHeading(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="qq-pdf-scope" className="text-[11px] text-[#a9adae]">
                      Subtítulo / Âmbito no PDF
                    </label>
                    <input
                      id="qq-pdf-scope"
                      value={pdfScopeLine}
                      onChange={(e) => setPdfScopeLine(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                </div>

                {mode === "single" ? (
                  <>
                    <div className="space-y-1">
                      <label htmlFor="qq-pdf-bullets-single" className="text-[11px] text-[#a9adae]">
                        Trabalhos incluídos no PDF (1 ponto por linha)
                      </label>
                      <textarea
                        id="qq-pdf-bullets-single"
                        rows={4}
                        value={pdfBulletsSingleText}
                        onChange={(e) => setPdfBulletsSingleText(e.target.value)}
                        className={inputCls}
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label htmlFor="qq-pdf-film-single" className="text-[11px] text-[#a9adae]">
                          Película / Material
                        </label>
                        <input
                          id="qq-pdf-film-single"
                          value={pdfFilmUpper}
                          onChange={(e) => setPdfFilmUpper(e.target.value)}
                          className={inputCls}
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="qq-pdf-qual-single" className="text-[11px] text-[#a9adae]">
                          Qualidade / Objetivo
                        </label>
                        <input
                          id="qq-pdf-qual-single"
                          value={pdfQualityUpper}
                          onChange={(e) => setPdfQualityUpper(e.target.value)}
                          className={inputCls}
                        />
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label htmlFor="qq-pdf-bullets-ess" className="text-[11px] text-[#a9adae]">
                          Pontos incluídos — Essencial (1 por linha)
                        </label>
                        <textarea
                          id="qq-pdf-bullets-ess"
                          rows={4}
                          value={pdfBulletsEssencialText}
                          onChange={(e) => setPdfBulletsEssencialText(e.target.value)}
                          className={inputCls}
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="qq-pdf-bullets-up" className="text-[11px] text-[#a9adae]">
                          Pontos incluídos — {upperLabel} (1 por linha)
                        </label>
                        <textarea
                          id="qq-pdf-bullets-up"
                          rows={4}
                          value={pdfBulletsUpperText}
                          onChange={(e) => setPdfBulletsUpperText(e.target.value)}
                          className={inputCls}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label htmlFor="qq-pdf-film-std" className="text-[11px] text-[#a9adae]">
                          Película — Essencial
                        </label>
                        <input
                          id="qq-pdf-film-std"
                          value={pdfFilmStandard}
                          onChange={(e) => setPdfFilmStandard(e.target.value)}
                          className={inputCls}
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="qq-pdf-film-up" className="text-[11px] text-[#a9adae]">
                          Película — {upperLabel}
                        </label>
                        <input
                          id="qq-pdf-film-up"
                          value={pdfFilmUpper}
                          onChange={(e) => setPdfFilmUpper(e.target.value)}
                          className={inputCls}
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="qq-pdf-qual-std" className="text-[11px] text-[#a9adae]">
                          Qualidade — Essencial
                        </label>
                        <input
                          id="qq-pdf-qual-std"
                          value={pdfQualityStandard}
                          onChange={(e) => setPdfQualityStandard(e.target.value)}
                          className={inputCls}
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="qq-pdf-qual-up" className="text-[11px] text-[#a9adae]">
                          Qualidade — {upperLabel}
                        </label>
                        <input
                          id="qq-pdf-qual-up"
                          value={pdfQualityUpper}
                          onChange={(e) => setPdfQualityUpper(e.target.value)}
                          className={inputCls}
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div className="space-y-1">
                  <label htmlFor="qq-pdf-extra-term" className="text-[11px] text-[#a9adae]">
                    Condição / Nota de gama personalizada (opcional — substitui o texto padrão)
                  </label>
                  <input
                    id="qq-pdf-extra-term"
                    value={pdfExtraTermNote}
                    onChange={(e) => setPdfExtraTermNote(e.target.value)}
                    placeholder="Ex.: Garantia de 5 anos contra descolamento e bolhas..."
                    className={inputCls}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Estado da lead + Mensagem */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <label className="flex items-center gap-2 text-[#c7cbcc] cursor-pointer">
            <input
              type="checkbox"
              checked={autoSaveAndLink}
              onChange={(e) => setAutoSaveAndLink(e.target.checked)}
              className="accent-[#d3a548]"
            />
            <span>
              {lead
                ? "Guardar e associar automaticamente à lead"
                : "Guardar automaticamente na página de Orçamentos"}
            </span>
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyMessage}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.12] bg-[#15191a] px-3 py-1.5 text-xs font-medium text-[#f1ede5] hover:border-[#d3a548]/60 transition-colors"
            >
              {copiedMessage ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#9ed3a0]" />
                  <span>Mensagem copiada</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-[#d3a548]" />
                  <span>Copiar msg WhatsApp</span>
                </>
              )}
            </button>
            {formatWhatsAppDigits(contactPhone || lead?.contactPhone) && (
              <button
                type="button"
                onClick={handleOpenWhatsappWithQuote}
                className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:border-emerald-400/60 transition-colors"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>Abrir WhatsApp</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenOrCopyEmailWithQuote}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.12] bg-[#15191a] px-3 py-1.5 text-xs font-medium text-[#f1ede5] hover:border-[#d3a548]/60 transition-colors"
            >
              <Mail className="h-3.5 w-3.5 text-[#d3a548]" />
              <span>
                {(contactEmail || lead?.contactEmail || "").trim()
                  ? "Abrir Email (Gmail)"
                  : "Copiar Email"}
              </span>
            </button>
          </div>
        </div>

        {savedQuoteSummary && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#9ed3a0]/35 bg-[#122015] px-3 py-2 text-xs text-[#9ed3a0]">
            <span>
              Orçamento <strong>{savedQuoteSummary.quoteNumber}</strong> guardado e associado à lead.
            </span>
            <Link
              href={`/quotes/${savedQuoteSummary.id}`}
              className="inline-flex items-center gap-1 font-semibold text-[#f7d46d] hover:underline"
            >
              <span>Ver em Orçamentos</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}

        {savingQuote && (
          <p className="rounded border border-[#d3a548]/30 bg-[#1f1b14] px-3 py-2 text-xs text-[#f7d46d]">
            A guardar orçamento e a associar à lead...
          </p>
        )}

        {actionError && (
          <p className="rounded border border-red-500/30 bg-red-950/30 px-3 py-2 text-xs text-red-200">
            {actionError}
          </p>
        )}

        {/* Ações principais */}
        <div className="flex flex-col gap-2 border-t border-white/[0.08] pt-4">
          {!savedQuoteSummary && (
            <div className="flex justify-end">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={savingQuote}
                onClick={() => void persistAndLinkQuoteIfNeeded()}
              >
                <Save className="h-3.5 w-3.5 text-[#d3a548]" />
                <span>{savingQuote ? "A guardar..." : "Guardar na página de Orçamentos"}</span>
              </Button>
            </div>
          )}
          {mode === "single" ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-[#8a9092] font-mono select-all">
                  {singleFileBase}.pdf
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyFileName("single", singleFileBase)}
                  className="inline-flex items-center gap-1 rounded border border-white/[0.1] bg-[#15191a] px-2 py-0.5 text-[10px] text-[#d3a548] hover:border-[#d3a548]/60"
                >
                  {copiedFileKey === "single" ? <Check className="h-3 w-3 text-[#9ed3a0]" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedFileKey === "single" ? "Copiado" : "Copiar nome"}</span>
                </button>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => downloadQuoteHtml("single")}
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>HTML</span>
                </Button>
                <Button type="button" size="sm" onClick={() => openQuotePreview("single")}>
                  <Printer className="h-3.5 w-3.5" />
                  <span>Abrir / Guardar PDF</span>
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-white/[0.06] bg-[#141819] px-3 py-2">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-[#a9adae] font-mono select-all">
                    {essencialFileBase}.pdf
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyFileName("essencial", essencialFileBase)}
                    className="inline-flex items-center gap-1 rounded border border-white/[0.1] bg-[#0e1011] px-2 py-0.5 text-[10px] text-[#d3a548] hover:border-[#d3a548]/60"
                  >
                    {copiedFileKey === "essencial" ? <Check className="h-3 w-3 text-[#9ed3a0]" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedFileKey === "essencial" ? "Copiado" : "Copiar nome"}</span>
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => downloadQuoteHtml("essencial")}
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>HTML</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => openQuotePreview("essencial")}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>Abrir PDF Essencial</span>
                  </Button>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-white/[0.06] bg-[#141819] px-3 py-2">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-[#a9adae] font-mono select-all">
                    {upperFileBase}.pdf
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyFileName("upper", upperFileBase)}
                    className="inline-flex items-center gap-1 rounded border border-white/[0.1] bg-[#0e1011] px-2 py-0.5 text-[10px] text-[#d3a548] hover:border-[#d3a548]/60"
                  >
                    {copiedFileKey === "upper" ? <Check className="h-3 w-3 text-[#9ed3a0]" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedFileKey === "upper" ? "Copiado" : "Copiar nome"}</span>
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => downloadQuoteHtml(upperTierKind)}
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>HTML</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => openQuotePreview(upperTierKind)}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>Abrir PDF {upperLabel}</span>
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
