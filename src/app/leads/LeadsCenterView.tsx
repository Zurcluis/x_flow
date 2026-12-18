"use client";

import React, { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useUrlState } from "@/lib/url-state";
import {
  AlertTriangle,
  ArrowRight,
  Car,
  CheckCircle2,
  Clock,
  ExternalLink,
  FilePlus2,
  FileText,
  Filter,
  Globe,
  Mail,
  Megaphone,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Sparkles,
  Target,
  UserPlus,
  X,
} from "lucide-react";

import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LeadQuickQuoteModal } from "./LeadQuickQuoteModal";
import {
  addMetaFormSourceAction,
  convertLeadAction,
  createManualLeadAction,
  linkLeadQuoteAction,
  loadLeadActivitiesAction,
  loadLeadWhatsappMessagesAction,
  logLeadEmailAction,
  logLeadWhatsappAction,
  sendLeadWhatsappMessageAction,
  syncMetaLeadsAction,
  updateLeadStatusAction,
} from "@/app/actions/leads";
import {
  buildEmailLeadReply,
  buildGmailComposeUrl,
  buildWhatsAppLeadReplyMessage,
  buildWhatsAppLeadReplyUrl,
  formatWhatsAppDigits,
  resolveDefaultWhatsAppTemplate,
  type WhatsAppLeadTemplateType,
  getNonWorkingDayLabel,
  isLeadSlaOverdue,
  parseVehicleText,
} from "@/domains/leads/rules";
import {
  LEAD_CHANNEL_LABELS,
  LEAD_SERVICE_LABELS,
  LEAD_STATUS_LABELS,
  LEAD_URGENCY_LABELS,
  type LeadActivityItem,
  type LeadItem,
  type LeadQuoteSummary,
  type LeadSourceChannel,
  type LeadSourceItem,
  type LeadStatus,
  type LeadSummaryMetrics,
  type LeadUrgencyWindow,
  type LeadWhatsappMessageItem,
  type WhatsappCloudConfigStatus,
} from "@/domains/leads/types";
import { formatCurrency } from "@/lib/formatting";
import type { BodyType } from "@/domains/vehicles/types";

interface LeadsCenterViewProps {
  initialLeads: LeadItem[];
  initialSources: LeadSourceItem[];
  initialSummary: LeadSummaryMetrics;
  initialRecentQuotes?: LeadQuoteSummary[];
  initialSelectedLeadId: string | null;
  initialActivities: LeadActivityItem[];
  initialWhatsappMessages?: LeadWhatsappMessageItem[];
  whatsappCloudStatus?: WhatsappCloudConfigStatus;
  autoSyncNeeded?: boolean;
}

const QUOTE_STATUS_LABELS: Record<string, string> = {
  draft: "Rascunho",
  sent: "Enviado",
  viewed: "Visto",
  approved: "Aprovado",
  rejected: "Rejeitado",
  expired: "Expirado",
};

type StatusFilter = "all" | "active" | LeadStatus;
type ChannelFilter = "all" | LeadSourceChannel;

const BODY_TYPE_OPTIONS: ReadonlyArray<{ value: BodyType; label: string }> = [
  { value: "sedan", label: "Berlina / Sedan" },
  { value: "suv", label: "SUV / Jipe" },
  { value: "coupe", label: "Coupé / Desportivo" },
  { value: "wagon", label: "Carrinha / Touring" },
  { value: "hatchback", label: "Compacto / Hatchback" },
  { value: "cabrio", label: "Cabrio" },
  { value: "van", label: "Carrinha Comercial / Van" },
  { value: "motorcycle", label: "Mota" },
  { value: "other", label: "Outro" },
];

const STATUS_TRANSITIONS: ReadonlyArray<LeadStatus> = [
  "new",
  "contacted",
  "contacted_phone",
  "qualified",
  "quoted",
  "won",
  "lost",
  "duplicate",
  "spam",
];

const inputCls =
  "h-10 w-full rounded-md bg-[#080a0b] border border-white/[0.08] px-3 text-sm text-[#f1ede5] placeholder:text-[#8a9092] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d3a548]";

function statusBadgeVariant(status: LeadStatus): BadgeProps["variant"] {
  switch (status) {
    case "new":
      return "gold";
    case "contacted":
    case "contacted_phone":
      return "in_progress";
    case "qualified":
      return "waiting_parts";
    case "quoted":
    case "won":
      return "success";
    case "lost":
    case "spam":
      return "danger";
    default:
      return "default";
  }
}

function urgencyBadgeVariant(urgency: LeadUrgencyWindow): BadgeProps["variant"] {
  switch (urgency) {
    case "este_mes":
      return "gold";
    case "1_3_meses":
      return "in_progress";
    default:
      return "outline";
  }
}

function formatAnswerKey(rawKey: string): string {
  const k = rawKey.trim().toLowerCase();
  if (k === "veiculo" || k === "vehicle" || k === "viatura") return "Viatura indicada";
  if (k === "servico" || k === "service") return "Serviço pretendido";
  if (k === "cor_acabamento" || k === "cor" || k === "color") return "Cor / acabamento";
  if (k === "prazo" || k === "timeline") return "Prazo pretendido";
  return rawKey.replace(/_/g, " ");
}

function formatAnswerValue(rawKey: string, val: string | string[]): string {
  const k = rawKey.trim().toLowerCase();
  const str = Array.isArray(val) ? val.join(", ") : val;
  if (k === "servico" || k === "service") {
    return LEAD_SERVICE_LABELS[str] ?? str;
  }
  if (k === "prazo" || k === "timeline") {
    return LEAD_URGENCY_LABELS[str as LeadUrgencyWindow] ?? str;
  }
  return str;
}

function formatLisbonDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("pt-PT", {
    timeZone: "Europe/Lisbon",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function computeSummaryFromList(leads: LeadItem[]): LeadSummaryMetrics {
  const now = new Date();
  let newCount = 0;
  let slaAlertCount = 0;
  let urgentThisMonthCount = 0;
  let activePipelineCount = 0;
  let wonCount = 0;

  for (const lead of leads) {
    if (lead.status === "new") {
      newCount += 1;
      if (isLeadSlaOverdue(lead.leadCreatedAt, now)) slaAlertCount += 1;
    }
    if (
      lead.urgencyWindow === "este_mes" &&
      lead.status !== "lost" &&
      lead.status !== "spam" &&
      lead.status !== "duplicate" &&
      lead.status !== "won"
    ) {
      urgentThisMonthCount += 1;
    }
    if (
      lead.status === "contacted" ||
      lead.status === "contacted_phone" ||
      lead.status === "qualified" ||
      lead.status === "quoted"
    ) {
      activePipelineCount += 1;
    }
    if (lead.status === "won") wonCount += 1;
  }

  return {
    total: leads.length,
    newCount,
    slaAlertCount,
    urgentThisMonthCount,
    activePipelineCount,
    wonCount,
  };
}

export function LeadsCenterView({
  initialLeads,
  initialSources,
  initialRecentQuotes = [],
  initialSelectedLeadId,
  initialActivities,
  initialWhatsappMessages = [],
  whatsappCloudStatus = { configured: false },
  autoSyncNeeded = false,
}: LeadsCenterViewProps) {
  const router = useRouter();
  const [leads, setLeads] = useState<LeadItem[]>(initialLeads);
  const [sources, setSources] = useState<LeadSourceItem[]>(initialSources);
  const [recentQuotes, setRecentQuotes] = useState<LeadQuoteSummary[]>(initialRecentQuotes);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(initialSelectedLeadId);
  const selectedLeadIdRef = useRef<string | null>(initialSelectedLeadId);
  const detailPanelRef = useRef<HTMLDivElement | null>(null);
  const autoSyncTriggeredRef = useRef(false);
  const [activities, setActivities] = useState<LeadActivityItem[]>(initialActivities);
  const [loadingActivities, setLoadingActivities] = useState(false);
  const [whatsappMessages, setWhatsappMessages] = useState<LeadWhatsappMessageItem[]>(
    initialWhatsappMessages
  );
  const [sendingWhatsapp, setSendingWhatsapp] = useState(false);

  const [statusFilter, setStatusFilter] = useUrlState<StatusFilter>("status", "active");
  const [channelFilter, setChannelFilter] = useUrlState<ChannelFilter>("channel", "all");
  const [serviceFilter, setServiceFilter] = useUrlState<string>("service", "all");
  const [searchQuery, setSearchQuery] = useState("");

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [syncing, startSync] = useTransition();
  const [saving, startSave] = useTransition();

  // Notas editáveis da lead selecionada
  const selectedLead = useMemo(
    () => leads.find((l) => l.id === selectedLeadId) ?? null,
    [leads, selectedLeadId]
  );

  const [notesDraft, setNotesDraft] = useState<string>(selectedLead?.notes ?? "");
  const [lostReasonDraft, setLostReasonDraft] = useState<string>(
    selectedLead?.lostReason ?? ""
  );
  const [whatsappTemplate, setWhatsappTemplate] = useState<WhatsAppLeadTemplateType>(() =>
    resolveDefaultWhatsAppTemplate(selectedLead?.status)
  );
  const [whatsappDraft, setWhatsappDraft] = useState<string>(() =>
    selectedLead
      ? buildWhatsAppLeadReplyMessage({
          contactName: selectedLead.contactName,
          vehicleText: selectedLead.vehicleText,
          serviceRequested: selectedLead.serviceRequested,
          urgencyWindow: selectedLead.urgencyWindow,
          qualificationAnswers: selectedLead.qualificationAnswers,
          template: resolveDefaultWhatsAppTemplate(selectedLead.status),
        })
      : ""
  );

  // Modal de conversão
  const [convertModalOpen, setConvertModalOpen] = useState(false);
  const [useExistingCustomer, setUseExistingCustomer] = useState(true);
  const [convertMake, setConvertMake] = useState("");
  const [convertModel, setConvertModel] = useState("");
  const [convertYear, setConvertYear] = useState<string>("");
  const [convertBodyType, setConvertBodyType] = useState<BodyType>("sedan");
  const [convertPlate, setConvertPlate] = useState("");
  const [converting, setConverting] = useState(false);

  // Modal nova lead manual
  const [manualOpen, setManualOpen] = useState(false);
  const [manualName, setManualName] = useState("");
  const [manualPhone, setManualPhone] = useState("");
  const [manualEmail, setManualEmail] = useState("");
  const [manualVehicle, setManualVehicle] = useState("");
  const [manualService, setManualService] = useState("ppf");
  const [manualUrgency, setManualUrgency] = useState<LeadUrgencyWindow>("este_mes");
  const [manualNotes, setManualNotes] = useState("");

  // Modal formulários Meta
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [newFormId, setNewFormId] = useState("");
  const [newFormName, setNewFormName] = useState("");
  const [selectedQuoteToLink, setSelectedQuoteToLink] = useState("");
  const [quickQuoteOpen, setQuickQuoteOpen] = useState(false);
  const [showEmailPanel, setShowEmailPanel] = useState(false);
  const [emailSubjectDraft, setEmailSubjectDraft] = useState<string>(() =>
    selectedLead
      ? buildEmailLeadReply({
          email: selectedLead.contactEmail,
          contactName: selectedLead.contactName,
          vehicleText: selectedLead.vehicleText,
          serviceRequested: selectedLead.serviceRequested,
          qualificationAnswers: selectedLead.qualificationAnswers,
        }).subject
      : ""
  );
  const [emailBodyDraft, setEmailBodyDraft] = useState<string>(() =>
    selectedLead
      ? buildEmailLeadReply({
          email: selectedLead.contactEmail,
          contactName: selectedLead.contactName,
          vehicleText: selectedLead.vehicleText,
          serviceRequested: selectedLead.serviceRequested,
          qualificationAnswers: selectedLead.qualificationAnswers,
        }).body
      : ""
  );

  const baseFilteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leads.filter((lead) => {
      if (channelFilter !== "all" && lead.sourceChannel !== channelFilter) return false;
      if (serviceFilter !== "all" && lead.serviceRequested !== serviceFilter) return false;

      if (q) {
        const hay = [
          lead.vehicleText,
          lead.vehicleMake,
          lead.vehicleModel,
          lead.contactName,
          lead.contactPhone,
          lead.contactEmail,
          lead.adName,
          lead.reference,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [leads, channelFilter, serviceFilter, searchQuery]);

  const summary = useMemo(() => computeSummaryFromList(baseFilteredLeads), [baseFilteredLeads]);
  const nonWorkingDayLabel = useMemo(() => getNonWorkingDayLabel(), []);

  const statusTabCounts = useMemo(() => {
    const counts: Record<StatusFilter, number> = {
      active: 0,
      new: 0,
      contacted: 0,
      contacted_phone: 0,
      qualified: 0,
      quoted: 0,
      won: 0,
      lost: 0,
      spam: 0,
      duplicate: 0,
      all: baseFilteredLeads.length,
    };

    for (const lead of baseFilteredLeads) {
      counts[lead.status] += 1;
      if (lead.status !== "lost" && lead.status !== "spam" && lead.status !== "duplicate") {
        counts.active += 1;
      }
    }

    return counts;
  }, [baseFilteredLeads]);

  const filteredLeads = useMemo(() => {
    return baseFilteredLeads.filter((lead) => {
      if (statusFilter === "active") {
        return lead.status !== "lost" && lead.status !== "spam" && lead.status !== "duplicate";
      }
      if (statusFilter !== "all") {
        return lead.status === statusFilter;
      }
      return true;
    });
  }, [baseFilteredLeads, statusFilter]);

  async function selectLead(lead: LeadItem) {
    selectedLeadIdRef.current = lead.id;
    setSelectedLeadId(lead.id);
    detailPanelRef.current?.scrollTo({ top: 0 });
    setNotesDraft(lead.notes ?? "");
    setLostReasonDraft(lead.lostReason ?? "");
    const nextTemplate = resolveDefaultWhatsAppTemplate(lead.status);
    setWhatsappTemplate(nextTemplate);
    setWhatsappDraft(
      buildWhatsAppLeadReplyMessage({
        contactName: lead.contactName,
        vehicleText: lead.vehicleText,
        serviceRequested: lead.serviceRequested,
        urgencyWindow: lead.urgencyWindow,
        qualificationAnswers: lead.qualificationAnswers,
        template: nextTemplate,
      })
    );
    const emailReply = buildEmailLeadReply({
      email: lead.contactEmail,
      contactName: lead.contactName,
      vehicleText: lead.vehicleText,
      serviceRequested: lead.serviceRequested,
      qualificationAnswers: lead.qualificationAnswers,
    });
    setEmailSubjectDraft(emailReply.subject);
    setEmailBodyDraft(emailReply.body);
    setShowEmailPanel(false);
    setLoadingActivities(true);
    try {
      const [res, waRes] = await Promise.all([
        loadLeadActivitiesAction(lead.id),
        loadLeadWhatsappMessagesAction(lead.id),
      ]);
      if (selectedLeadIdRef.current !== lead.id) return;
      if (res.ok && res.activities) {
        setActivities(res.activities);
      } else {
        setActivities([]);
      }
      if (waRes.ok && waRes.messages) {
        setWhatsappMessages(waRes.messages);
      } else {
        setWhatsappMessages([]);
      }
    } catch {
      if (selectedLeadIdRef.current !== lead.id) return;
      setActivities([]);
      setWhatsappMessages([]);
    } finally {
      if (selectedLeadIdRef.current === lead.id) {
        setLoadingActivities(false);
      }
    }
  }

  function mergeUpdatedLead(updated: LeadItem) {
    setLeads((prev) =>
      prev.map((item) =>
        item.id === updated.id
          ? { ...updated, matchedCustomer: item.matchedCustomer }
          : item
      )
    );
  }

  function handleSyncMeta() {
    setFeedback(null);
    startSync(async () => {
      const res = await syncMetaLeadsAction();
      if (!res.ok || !res.report) {
        setFeedback({
          type: "error",
          text: res.error ?? "Não foi possível sincronizar as leads da Meta.",
        });
        return;
      }
      if (res.leads) setLeads(res.leads);
      if (res.sources) setSources(res.sources);
      if (res.recentQuotes) setRecentQuotes(res.recentQuotes);
      const r = res.report;
      if (r.errors.length > 0 && r.leadsFetched === 0) {
        setFeedback({ type: "error", text: r.errors[0] });
      } else {
        setFeedback({
          type: "success",
          text: `Sincronização concluída (${r.provider}): ${r.leadsFetched} leads lidas · ${r.leadsInserted} novas · ${r.leadsUpdated} atualizadas.`,
        });
      }
    });
  }

  useEffect(() => {
    if (!autoSyncNeeded || autoSyncTriggeredRef.current) return;
    autoSyncTriggeredRef.current = true;
    startSync(async () => {
      const res = await syncMetaLeadsAction();
      if (res.ok) {
        if (res.leads) setLeads(res.leads);
        if (res.sources) setSources(res.sources);
        if (res.recentQuotes) setRecentQuotes(res.recentQuotes);
      }
    });
  }, [autoSyncNeeded]);

  function handleStatusChange(nextStatus: LeadStatus) {
    if (!selectedLead) return;
    setFeedback(null);
    startSave(async () => {
      const res = await updateLeadStatusAction(selectedLead.id, {
        status: nextStatus,
        lostReason: nextStatus === "lost" ? lostReasonDraft : undefined,
        notes: notesDraft,
      });
      if (!res.ok || !res.lead) {
        setFeedback({ type: "error", text: res.error ?? "Erro ao atualizar estado." });
        return;
      }
      mergeUpdatedLead(res.lead);
      setFeedback({
        type: "success",
        text: `Estado atualizado para ${LEAD_STATUS_LABELS[nextStatus]}.`,
      });
      const actRes = await loadLeadActivitiesAction(selectedLead.id);
      if (actRes.ok && actRes.activities) setActivities(actRes.activities);
    });
  }

  function handleLinkQuote() {
    if (!selectedLead || !selectedQuoteToLink) return;
    setFeedback(null);
    startSave(async () => {
      const res = await linkLeadQuoteAction(selectedLead.id, selectedQuoteToLink);
      if (!res.ok || !res.lead || !res.quote) {
        setFeedback({ type: "error", text: res.error ?? "Erro ao associar orçamento." });
        return;
      }
      setLeads((prev) =>
        prev.map((item) => {
          if (item.id !== res.lead!.id) return item;
          const prevQuotes = item.linkedQuotes ?? [];
          const merged = prevQuotes.some((q) => q.id === res.quote!.id)
            ? prevQuotes
            : [res.quote!, ...prevQuotes];
          return {
            ...res.lead!,
            matchedCustomer: item.matchedCustomer,
            linkedQuotes: merged,
          };
        })
      );
      setSelectedQuoteToLink("");
      setFeedback({
        type: "success",
        text: `Orçamento ${res.quote.quoteNumber} associado à lead.`,
      });
      const actRes = await loadLeadActivitiesAction(selectedLead.id);
      if (actRes.ok && actRes.activities) setActivities(actRes.activities);
    });
  }

  function handleSaveNotes() {
    if (!selectedLead) return;
    setFeedback(null);
    startSave(async () => {
      const res = await updateLeadStatusAction(selectedLead.id, {
        notes: notesDraft,
        lostReason: selectedLead.status === "lost" ? lostReasonDraft : undefined,
      });
      if (!res.ok || !res.lead) {
        setFeedback({ type: "error", text: res.error ?? "Erro ao guardar notas." });
        return;
      }
      mergeUpdatedLead(res.lead);
      setFeedback({ type: "success", text: "Notas guardadas." });
      const actRes = await loadLeadActivitiesAction(selectedLead.id);
      if (actRes.ok && actRes.activities) setActivities(actRes.activities);
    });
  }

  async function handleWhatsappClick(lead: LeadItem) {
    const url = buildWhatsAppLeadReplyUrl({
      phone: lead.contactPhone,
      contactName: lead.contactName,
      vehicleText: lead.vehicleText,
      serviceRequested: lead.serviceRequested,
      urgencyWindow: lead.urgencyWindow,
      qualificationAnswers: lead.qualificationAnswers,
      customMessage: whatsappDraft,
    });
    if (!url) return;

    const previousLead = lead;
    if (lead.status === "new") {
      mergeUpdatedLead({
        ...lead,
        status: "contacted",
        firstResponseAt: lead.firstResponseAt ?? new Date().toISOString(),
      });
    }

    window.open(url, "_blank", "noopener,noreferrer");
    const res = await logLeadWhatsappAction(lead.id);
    if (res.ok && res.lead) {
      mergeUpdatedLead(res.lead);
      const actRes = await loadLeadActivitiesAction(lead.id);
      if (actRes.ok && actRes.activities) setActivities(actRes.activities);
    } else {
      mergeUpdatedLead(previousLead);
      setFeedback({
        type: "error",
        text: res.error ?? "Não foi possível registar o contacto WhatsApp.",
      });
    }
  }

  async function handleWhatsappCloudSend(lead: LeadItem) {
    if (!whatsappDraft.trim()) {
      setFeedback({ type: "error", text: "Escreve a mensagem antes de enviar." });
      return;
    }
    setFeedback(null);
    setSendingWhatsapp(true);
    const res = await sendLeadWhatsappMessageAction(lead.id, whatsappDraft);
    setSendingWhatsapp(false);
    if (!res.ok) {
      setFeedback({
        type: "error",
        text: res.error ?? "Não foi possível enviar pelo WhatsApp Cloud API.",
      });
      return;
    }
    if (res.lead) mergeUpdatedLead(res.lead);
    if (res.message) {
      setWhatsappMessages((prev) => [...prev, res.message!]);
    }
    setFeedback({ type: "success", text: "Mensagem enviada pelo WhatsApp Business." });
    const actRes = await loadLeadActivitiesAction(lead.id);
    if (actRes.ok && actRes.activities) setActivities(actRes.activities);
  }

  async function handleEmailClick(lead: LeadItem) {
    const gmailUrl = buildGmailComposeUrl({
      email: lead.contactEmail,
      subject: emailSubjectDraft,
      body: emailBodyDraft,
    });
    if (!gmailUrl) return;
    window.open(gmailUrl, "_blank", "noopener,noreferrer");
    const res = await logLeadEmailAction(lead.id);
    if (res.ok && res.lead) {
      mergeUpdatedLead(res.lead);
      const actRes = await loadLeadActivitiesAction(lead.id);
      if (actRes.ok && actRes.activities) setActivities(actRes.activities);
    }
  }

  async function handleCopyEmail() {
    try {
      await navigator.clipboard.writeText(`${emailSubjectDraft}\n\n${emailBodyDraft}`);
      setFeedback({ type: "success", text: "Texto do email copiado." });
    } catch {
      setFeedback({ type: "error", text: "Não foi possível copiar o email." });
    }
  }

  function openConvertModal(lead: LeadItem) {
    const parsed = parseVehicleText(lead.vehicleText);
    setConvertMake(lead.vehicleMake || parsed.make || "");
    setConvertModel(lead.vehicleModel || parsed.model || "");
    setConvertYear(
      lead.vehicleYear
        ? String(lead.vehicleYear)
        : parsed.year
        ? String(parsed.year)
        : ""
    );
    setConvertBodyType(lead.serviceRequested === "motorcycle" ? "motorcycle" : "sedan");
    setConvertPlate("");
    setUseExistingCustomer(Boolean(lead.matchedCustomer));
    setConvertModalOpen(true);
  }

  async function handleConfirmConvert(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedLead) return;
    setConverting(true);
    setFeedback(null);

    const parsedYear = convertYear.trim() ? Number(convertYear.trim()) : undefined;
    const res = await convertLeadAction(selectedLead.id, {
      existingCustomerId:
        useExistingCustomer && selectedLead.matchedCustomer
          ? selectedLead.matchedCustomer.customerId
          : undefined,
      vehicleMake: convertMake,
      vehicleModel: convertModel,
      vehicleYear: Number.isFinite(parsedYear) ? parsedYear : undefined,
      vehicleBodyType: convertBodyType,
      plateDisplay: convertPlate.trim() || undefined,
    });

    setConverting(false);
    if (!res.ok || !res.lead || !res.customerId || !res.vehicleId) {
      setFeedback({ type: "error", text: res.error ?? "Erro ao converter lead." });
      return;
    }

    setConvertModalOpen(false);
    setLeads((prev) =>
      prev.map((item) =>
        item.id === res.lead!.id
          ? { ...res.lead!, matchedCustomer: undefined }
          : item
      )
    );
    setFeedback({
      type: "success",
      text: "Lead convertida em cliente e viatura. Podes criar o orçamento agora.",
    });
    const actRes = await loadLeadActivitiesAction(selectedLead.id);
    if (actRes.ok && actRes.activities) setActivities(actRes.activities);
  }

  async function handleCreateManualLead(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startSave(async () => {
      const res = await createManualLeadAction({
        contactName: manualName,
        contactPhone: manualPhone,
        contactEmail: manualEmail,
        vehicleText: manualVehicle,
        serviceRequested: manualService,
        urgencyWindow: manualUrgency,
        notes: manualNotes,
      });
      if (!res.ok || !res.lead) {
        setFeedback({ type: "error", text: res.error ?? "Erro ao registar lead." });
        return;
      }
      setLeads((prev) => [res.lead!, ...prev]);
      setSelectedLeadId(res.lead.id);
      setManualOpen(false);
      setManualName("");
      setManualPhone("");
      setManualEmail("");
      setManualVehicle("");
      setManualNotes("");
      setFeedback({ type: "success", text: `Lead ${res.lead.reference} criada.` });
    });
  }

  async function handleAddFormSource(e: React.FormEvent) {
    e.preventDefault();
    const res = await addMetaFormSourceAction({
      formId: newFormId,
      displayName: newFormName,
    });
    if (!res.ok || !res.source) {
      setFeedback({ type: "error", text: res.error ?? "Erro ao adicionar formulário." });
      return;
    }
    setSources((prev) => {
      const others = prev.filter((s) => s.id !== res.source!.id);
      return [...others, res.source!];
    });
    setNewFormId("");
    setNewFormName("");
    setFeedback({ type: "success", text: `Formulário ${res.source.displayName} guardado.` });
  }

  const whatsappDigits = selectedLead
    ? formatWhatsAppDigits(selectedLead.contactPhone)
    : null;
  const answerEntries = selectedLead
    ? Object.entries(selectedLead.qualificationAnswers ?? {})
    : [];

  return (
    <div className="flex flex-col gap-6">
      {/* Cabeçalho */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-white/[0.06]">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-[#a9adae]">
            Comercial · Negócio
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-[#f1ede5]">
              Centro de Leads
            </h1>
            {nonWorkingDayLabel && (
              <Badge variant="outline" className="gap-1.5 text-[#a9adae]">
                <Clock className="h-3 w-3 text-[#d3a548]" aria-hidden="true" />
                <span>{nonWorkingDayLabel}</span>
              </Badge>
            )}
            {summary.slaAlertCount > 0 && (
              <Badge variant="danger" className="gap-1.5">
                <Clock className="h-3 w-3" aria-hidden="true" />
                <span className="tabular-nums">
                  {summary.slaAlertCount} por contactar há +2h
                </span>
              </Badge>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="secondary" size="sm" onClick={() => setSourcesOpen(true)}>
            <Settings2 className="h-4 w-4" aria-hidden="true" />
            <span>Formulários Meta ({sources.length})</span>
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setManualOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Nova lead</span>
          </Button>
          <Button variant="primary" size="sm" onClick={handleSyncMeta} disabled={syncing}>
            <RefreshCw
              className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>{syncing ? "A sincronizar..." : "Sincronizar Meta Ads"}</span>
          </Button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
            feedback.type === "error"
              ? "border-[#f05a50]/35 bg-[#f05a50]/10 text-[#ffb4ae]"
              : "border-[#68a46b]/35 bg-[#68a46b]/10 text-[#b7e2b9]"
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Fechar aviso"
            className="text-current opacity-80 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* KPI Strip orientada a ação */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-lg border border-white/[0.08] bg-[#101314] p-4">
          <span className="text-xs text-[#8a9092]">Por contactar</span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold tabular-nums text-[#f7d46d]">
              {summary.newCount}
            </span>
            {summary.slaAlertCount > 0 && (
              <span className="text-xs font-medium text-[#f05a50]">
                {summary.slaAlertCount} urgentes
              </span>
            )}
          </div>
        </div>

        <div className="rounded-lg border border-white/[0.08] bg-[#101314] p-4">
          <span className="text-xs text-[#8a9092]">Prazo este mês</span>
          <div className="mt-1 text-2xl font-bold tabular-nums text-[#f1ede5]">
            {summary.urgentThisMonthCount}
          </div>
        </div>

        <div className="rounded-lg border border-white/[0.08] bg-[#101314] p-4">
          <span className="text-xs text-[#8a9092]">Em seguimento / Orçamento</span>
          <div className="mt-1 text-2xl font-bold tabular-nums text-[#f1ede5]">
            {summary.activePipelineCount}
          </div>
        </div>

        <div className="rounded-lg border border-white/[0.08] bg-[#101314] p-4">
          <span className="text-xs text-[#8a9092]">Adjudicadas</span>
          <div className="mt-1 text-2xl font-bold tabular-nums text-[#9ed3a0]">
            {summary.wonCount}
          </div>
        </div>
      </div>

      {/* Filtros */}
      <div className="flex flex-col gap-3 rounded-lg border border-white/[0.08] bg-[#101314] p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "active", label: "Ativas" },
              { id: "new", label: "Novas" },
              { id: "contacted", label: "Contactadas" },
              { id: "contacted_phone", label: "Contactada por telefone" },
              { id: "qualified", label: "Qualificadas" },
              { id: "quoted", label: "Orçamentadas" },
              { id: "won", label: "Adjudicadas" },
              { id: "lost", label: "Perdidas" },
              { id: "all", label: "Todas" },
            ] as const
          ).map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => setStatusFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d3a548] ${
                  active
                    ? "bg-[#1f1b14] text-[#f7d46d] border border-[#d3a548]/40"
                    : "text-[#a9adae] hover:text-[#f1ede5] border border-transparent hover:bg-[#15191a]"
                }`}
              >
                <span>{tab.label}</span>
                <span className="tabular-nums opacity-80">({statusTabCounts[tab.id]})</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_180px_180px] gap-2.5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8a9092]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Procurar viatura, contacto, telemóvel ou anúncio..."
              className="h-9 w-full rounded-md bg-[#080a0b] border border-white/[0.08] pl-9 pr-3 text-xs text-[#f1ede5] placeholder:text-[#8a9092] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d3a548]"
            />
          </div>

          <div className="relative flex items-center">
            <Filter className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#8a9092]" />
            <select
              aria-label="Filtrar por origem"
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value as ChannelFilter)}
              className="h-9 w-full rounded-md bg-[#080a0b] border border-white/[0.08] pl-8 pr-2 text-xs text-[#f1ede5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d3a548]"
            >
              <option value="all">Todas as origens</option>
              <option value="meta_lead_ad">Meta Ads</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="instagram_dm">Instagram DM</option>
              <option value="website">Site</option>
              <option value="gmail">Email</option>
              <option value="manual">Manual</option>
            </select>
          </div>

          <select
            aria-label="Filtrar por serviço"
            value={serviceFilter}
            onChange={(e) => setServiceFilter(e.target.value)}
            className="h-9 w-full rounded-md bg-[#080a0b] border border-white/[0.08] px-3 text-xs text-[#f1ede5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d3a548]"
          >
            <option value="all">Todos os serviços</option>
            {Object.entries(LEAD_SERVICE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Master / Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-[400px_minmax(0,1fr)] gap-4 items-start">
        {/* Lista de Leads */}
        <div className="flex flex-col gap-2.5 lg:max-h-[calc(100vh-12rem)] lg:overflow-y-auto lg:pr-1.5">
          {filteredLeads.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-white/[0.08] bg-[#101314] p-8 text-center">
              <Target className="h-8 w-8 text-[#d3a548]" aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#f1ede5]">
                  Nenhuma lead corresponde ao filtro
                </p>
                <p className="text-xs text-[#a9adae]">
                  Podes sincronizar os formulários da Meta Ads ou limpar os filtros atuais.
                </p>
              </div>
              <Button variant="primary" size="sm" onClick={handleSyncMeta} disabled={syncing}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sincronizar Meta Ads</span>
              </Button>
            </div>
          ) : (
            filteredLeads.map((lead) => {
              const isSelected = lead.id === selectedLead?.id;
              const serviceLabel =
                LEAD_SERVICE_LABELS[lead.serviceRequested] ?? lead.serviceRequested;
              const urgencyLabel = LEAD_URGENCY_LABELS[lead.urgencyWindow];
              const channelLabel = LEAD_CHANNEL_LABELS[lead.sourceChannel];
              const vehicleHeadline =
                lead.vehicleText ||
                [lead.vehicleMake, lead.vehicleModel, lead.vehicleYear].filter(Boolean).join(" ") ||
                "Viatura por identificar";

              return (
                <button
                  key={lead.id}
                  type="button"
                  onClick={() => selectLead(lead)}
                  className={`w-full text-left rounded-lg border p-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d3a548] ${
                    isSelected
                      ? "border-[#d3a548]/60 bg-[#171612]"
                      : "border-white/[0.08] bg-[#101314] hover:border-white/20"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={statusBadgeVariant(lead.status)} className="text-[11px]">
                        {LEAD_STATUS_LABELS[lead.status]}
                      </Badge>
                      <Badge variant="outline" className="text-[11px]">
                        {serviceLabel}
                      </Badge>
                      {lead.urgencyWindow !== "unknown" && (
                        <Badge
                          variant={urgencyBadgeVariant(lead.urgencyWindow)}
                          className="text-[11px]"
                        >
                          {urgencyLabel}
                        </Badge>
                      )}
                    </div>
                    <span className="text-[11px] tabular-nums text-[#8a9092] shrink-0">
                      {formatLisbonDate(lead.leadCreatedAt)}
                    </span>
                  </div>

                  {/* Viatura no centro */}
                  <div className="mt-2.5 flex items-center gap-2">
                    <Car className="h-4 w-4 text-[#d3a548] shrink-0" aria-hidden="true" />
                    <span className="font-semibold text-sm text-[#f1ede5] truncate">
                      {vehicleHeadline}
                    </span>
                  </div>

                  <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-[#a9adae]">
                    <span className="truncate">{lead.contactName}</span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#8a9092] shrink-0">
                      {lead.sourceChannel === "meta_lead_ad" ? (
                        <Megaphone className="h-3 w-3 text-[#d3a548]" aria-hidden="true" />
                      ) : (
                        <Globe className="h-3 w-3 text-[#d3a548]" aria-hidden="true" />
                      )}
                      {channelLabel}
                      {lead.platform === "fb" || lead.platform === "ig"
                        ? ` · ${lead.platform.toUpperCase()}`
                        : ""}
                    </span>
                  </div>

                  {lead.matchedCustomer && !lead.convertedCustomerId && (
                    <div className="mt-2 inline-flex items-center gap-1.5 rounded bg-[#1f1b14] px-2 py-0.5 text-[11px] text-[#f7d46d]">
                      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                      <span>Cliente existente: {lead.matchedCustomer.customerName}</span>
                    </div>
                  )}

                  {(lead.linkedQuotes?.length ?? 0) > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {lead.linkedQuotes!.slice(0, 2).map((q) => (
                        <span
                          key={q.id}
                          className="inline-flex items-center gap-1 rounded bg-[#142018] border border-[#68a46b]/30 px-2 py-0.5 text-[10px] font-medium text-[#9ed3a0]"
                        >
                          <FilePlus2 className="h-2.5 w-2.5" aria-hidden="true" />
                          {q.quoteNumber} · {QUOTE_STATUS_LABELS[q.status] ?? q.status}
                        </span>
                      ))}
                    </div>
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Painel de Detalhe */}
        {selectedLead ? (
          <div
            ref={detailPanelRef}
            className="flex flex-col gap-5 rounded-lg border border-white/[0.08] bg-[#101314] p-5 lg:max-h-[calc(100vh-12rem)] lg:overflow-y-auto"
          >
            {/* Cabeçalho da Lead */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-white/[0.06]">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-[#d3a548]">
                    {selectedLead.reference}
                  </span>
                  <Badge variant={statusBadgeVariant(selectedLead.status)}>
                    {LEAD_STATUS_LABELS[selectedLead.status]}
                  </Badge>
                  <Badge variant="outline">
                    {LEAD_SERVICE_LABELS[selectedLead.serviceRequested] ??
                      selectedLead.serviceRequested}
                  </Badge>
                  {selectedLead.urgencyWindow !== "unknown" && (
                    <Badge variant={urgencyBadgeVariant(selectedLead.urgencyWindow)}>
                      {LEAD_URGENCY_LABELS[selectedLead.urgencyWindow]}
                    </Badge>
                  )}
                </div>

                <h2 className="text-xl font-bold text-[#f1ede5]">
                  {selectedLead.vehicleText || "Viatura por identificar"}
                </h2>
                <p className="text-sm text-[#a9adae]">
                  {selectedLead.contactName} · Prioridade{" "}
                  <span className="font-semibold text-[#f7d46d] tabular-nums">
                    {selectedLead.priorityScore}/100
                  </span>
                </p>
              </div>

              <div className="flex flex-col sm:items-end gap-1.5">
                <label htmlFor="lead-status-select" className="text-[11px] text-[#8a9092]">
                  Estado comercial
                </label>
                <select
                  id="lead-status-select"
                  value={selectedLead.status}
                  onChange={(e) => handleStatusChange(e.target.value as LeadStatus)}
                  disabled={saving}
                  className="h-9 rounded-md bg-[#080a0b] border border-white/[0.12] px-3 text-xs font-medium text-[#f1ede5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d3a548]"
                >
                  {STATUS_TRANSITIONS.map((st) => (
                    <option key={st} value={st}>
                      {LEAD_STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Alerta de cliente duplicado no CRM */}
            {selectedLead.matchedCustomer && !selectedLead.convertedCustomerId && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#d3a548]/35 bg-[#1f1b14] px-4 py-3 text-xs text-[#f7d46d]">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    Correspondência no CRM ({selectedLead.matchedCustomer.matchedBy === "phone" ? "telemóvel" : "email"}):{" "}
                    <strong>{selectedLead.matchedCustomer.customerName}</strong>
                  </span>
                </div>
                <Link
                  href={`/customers/${selectedLead.matchedCustomer.customerId}`}
                  className="inline-flex items-center gap-1 underline hover:text-white"
                >
                  <span>Abrir cliente</span>
                  <ExternalLink className="h-3 w-3" />
                </Link>
              </div>
            )}

            {/* Respostas completas do Formulário */}
            {(answerEntries.length > 0 || selectedLead.message) && (
              <div className="rounded-md border border-[#d3a548]/25 bg-[#15191a] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[#f7d46d]">
                    Respostas do Formulário
                  </h3>
                  {selectedLead.formName && (
                    <span className="text-[11px] text-[#8a9092]">{selectedLead.formName}</span>
                  )}
                </div>

                {answerEntries.length > 0 && (
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    {answerEntries.map(([key, val]) => (
                      <div
                        key={key}
                        className="rounded border border-white/[0.06] bg-[#0d1011] px-3 py-2 space-y-0.5"
                      >
                        <dt className="text-[11px] text-[#8a9092]">
                          {formatAnswerKey(key)}
                        </dt>
                        <dd className="font-medium text-[#f1ede5] break-words">
                          {formatAnswerValue(key, val)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}

                {selectedLead.message && (
                  <p className="text-xs text-[#f1ede5] whitespace-pre-wrap leading-relaxed rounded border border-white/[0.06] bg-[#0d1011] px-3 py-2">
                    {selectedLead.message}
                  </p>
                )}
              </div>
            )}

            {/* Mensagem WhatsApp personalizável + Modelos rápidos */}
            {whatsappDigits && (
              <div className="rounded-md border border-white/[0.06] bg-[#15191a] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="lead-whatsapp-draft"
                      className="text-xs font-medium text-[#a9adae]"
                    >
                      Mensagem WhatsApp
                    </label>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-medium border ${
                        whatsappCloudStatus.configured
                          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                          : "border-white/[0.08] bg-[#0d1011] text-[#8a9092]"
                      }`}
                    >
                      {whatsappCloudStatus.configured
                        ? `Cloud API ativo (${whatsappCloudStatus.displayPhoneNumber ?? "WhatsApp"})`
                        : "Modo App (wa.me) · Cloud API por verificar"}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: "initial", label: "1.ª Abordagem" },
                        { id: "followup_photos", label: "Repescagem Fotos" },
                        { id: "followup_quote", label: "Follow-up Orçamento" },
                      ] as const
                    ).map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => {
                          setWhatsappTemplate(tpl.id);
                          setWhatsappDraft(
                            buildWhatsAppLeadReplyMessage({
                              contactName: selectedLead.contactName,
                              vehicleText: selectedLead.vehicleText,
                              serviceRequested: selectedLead.serviceRequested,
                              urgencyWindow: selectedLead.urgencyWindow,
                              qualificationAnswers: selectedLead.qualificationAnswers,
                              template: tpl.id,
                            })
                          );
                        }}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors border ${
                          whatsappTemplate === tpl.id
                            ? "border-[#d3a548]/60 bg-[#d3a548]/15 text-[#f3dfb0]"
                            : "border-white/[0.08] bg-[#0d1011] text-[#a9adae] hover:text-[#f1ede5]"
                        }`}
                      >
                        {tpl.label}
                      </button>
                    ))}
                  </div>
                </div>
                {whatsappMessages.length > 0 && (
                  <div className="max-h-44 overflow-y-auto space-y-1.5 rounded-md border border-white/[0.06] bg-[#080a0b] p-2.5">
                    {whatsappMessages.map((msg) => {
                      const isOutbound = msg.direction === "outbound";
                      const statusLabel =
                        msg.status === "read"
                          ? "Lida"
                          : msg.status === "delivered"
                          ? "Entregue"
                          : msg.status === "sent"
                          ? "Enviada"
                          : msg.status === "failed"
                          ? "Falhou"
                          : "Recebida";
                      return (
                        <div
                          key={msg.id}
                          className={`rounded-md px-2.5 py-1.5 text-xs ${
                            isOutbound
                              ? "ml-6 bg-[#211b10] border border-[#d3a548]/25 text-[#f1ede5]"
                              : "mr-6 bg-[#131718] border border-white/[0.08] text-[#d6d3cd]"
                          }`}
                        >
                          <p className="whitespace-pre-wrap">{msg.body}</p>
                          <div className="mt-1 flex items-center justify-between text-[10px] text-[#8a9092]">
                            <span>{isOutbound ? "X-Motion" : "Cliente"}</span>
                            <span>
                              {new Date(msg.messageTimestamp).toLocaleString("pt-PT", {
                                day: "2-digit",
                                month: "2-digit",
                                hour: "2-digit",
                                minute: "2-digit",
                              })}{" "}
                              · {statusLabel}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                <textarea
                  id="lead-whatsapp-draft"
                  rows={3}
                  value={whatsappDraft}
                  onChange={(e) => setWhatsappDraft(e.target.value)}
                  className="w-full rounded-md bg-[#080a0b] border border-white/[0.08] p-2.5 text-xs text-[#f1ede5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d3a548]"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              {whatsappDigits && whatsappCloudStatus.configured && (
                <Button
                  variant="primary"
                  size="sm"
                  disabled={sendingWhatsapp}
                  onClick={() => handleWhatsappCloudSend(selectedLead)}
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  <span>{sendingWhatsapp ? "A enviar..." : "Enviar pelo WhatsApp API"}</span>
                </Button>
              )}

              {whatsappDigits && (
                <Button
                  variant={whatsappCloudStatus.configured ? "secondary" : "primary"}
                  size="sm"
                  onClick={() => handleWhatsappClick(selectedLead)}
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {whatsappCloudStatus.configured ? "Abrir na App (wa.me)" : "Abrir WhatsApp"}
                  </span>
                </Button>
              )}

              {selectedLead.contactEmail && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowEmailPanel((prev) => !prev)}
                >
                  <Mail className="h-4 w-4 text-[#d3a548]" aria-hidden="true" />
                  <span>{showEmailPanel ? "Fechar Email" : "Preparar Email"}</span>
                </Button>
              )}

              {selectedLead.inboxThreadId && (
                <Link
                  href={`/inbox?thread=${selectedLead.inboxThreadId}`}
                  className="inline-flex h-9 items-center gap-2 rounded-md border border-[#d3a548]/40 bg-[#1f1b14] px-3.5 text-xs font-semibold text-[#f7d46d] hover:bg-[#2a2419] transition-colors"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  <span>Responder no /inbox</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              )}

              <Button
                variant="secondary"
                size="sm"
                onClick={() => setQuickQuoteOpen(true)}
              >
                <FileText className="h-4 w-4 text-[#d3a548]" aria-hidden="true" />
                <span>Gerar Orçamento PDF</span>
              </Button>

              {selectedLead.convertedCustomerId && selectedLead.convertedVehicleId ? (
                <>
                  <Link
                    href={`/quotes/new?customer=${selectedLead.convertedCustomerId}&vehicle=${selectedLead.convertedVehicleId}`}
                    className="inline-flex h-9 items-center gap-2 rounded-md border border-[#d3a548]/50 bg-[#1f1b14] px-3.5 text-xs font-semibold text-[#f7d46d] hover:bg-[#2a2419] transition-colors"
                  >
                    <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                    <span>Criar Orçamento</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                  <Link
                    href={`/vehicles/${selectedLead.convertedVehicleId}`}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#15191a] px-3 text-xs font-medium text-[#f1ede5] hover:border-white/20"
                  >
                    <Car className="h-3.5 w-3.5 text-[#d3a548]" aria-hidden="true" />
                    <span>Viatura</span>
                  </Link>
                  <Link
                    href={`/customers/${selectedLead.convertedCustomerId}`}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#15191a] px-3 text-xs font-medium text-[#f1ede5] hover:border-white/20"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#9ed3a0]" aria-hidden="true" />
                    <span>Cliente</span>
                  </Link>
                </>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => openConvertModal(selectedLead)}
                >
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  <span>Converter em Cliente e Orçamento</span>
                </Button>
              )}
            </div>

            {showEmailPanel && selectedLead.contactEmail && (
              <div className="rounded-md border border-[#d3a548]/30 bg-[#15191a] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-[#f7d46d]">
                    Email alternativo (sem resposta no WhatsApp)
                  </span>
                  <span className="text-[11px] text-[#8a9092]">{selectedLead.contactEmail}</span>
                </div>
                <div className="space-y-1">
                  <label htmlFor="lead-email-subject" className="text-[11px] text-[#8a9092]">
                    Assunto
                  </label>
                  <input
                    id="lead-email-subject"
                    type="text"
                    value={emailSubjectDraft}
                    onChange={(e) => setEmailSubjectDraft(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="lead-email-body" className="text-[11px] text-[#8a9092]">
                    Mensagem
                  </label>
                  <textarea
                    id="lead-email-body"
                    rows={6}
                    value={emailBodyDraft}
                    onChange={(e) => setEmailBodyDraft(e.target.value)}
                    className="w-full rounded-md bg-[#080a0b] border border-white/[0.08] p-2.5 text-xs text-[#f1ede5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d3a548]"
                  />
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button variant="secondary" size="sm" onClick={handleCopyEmail}>
                    Copiar email
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => handleEmailClick(selectedLead)}
                  >
                    <Mail className="h-4 w-4" aria-hidden="true" />
                    <span>Abrir no Email</span>
                  </Button>
                </div>
              </div>
            )}

            {/* Orçamentos Associados / Enviados */}
            {((selectedLead.linkedQuotes?.length ?? 0) > 0 || recentQuotes.length > 0) && (
              <div className="rounded-md border border-white/[0.06] bg-[#15191a] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[#8a9092]">
                    Orçamentos Enviados / Associados
                  </h3>
                  <span className="text-[11px] text-[#8a9092] tabular-nums">
                    {selectedLead.linkedQuotes?.length ?? 0} associado(s)
                  </span>
                </div>

                {(selectedLead.linkedQuotes?.length ?? 0) > 0 ? (
                  <div className="space-y-2">
                    {selectedLead.linkedQuotes!.map((q) => (
                      <div
                        key={q.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded border border-white/[0.06] bg-[#0d1011] px-3 py-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-semibold text-[#f7d46d]">
                            {q.quoteNumber}
                          </span>
                          <Badge
                            variant={
                              q.status === "approved" || q.status === "sent" || q.status === "viewed"
                                ? "success"
                                : "outline"
                            }
                            className="text-[10px]"
                          >
                            {QUOTE_STATUS_LABELS[q.status] ?? q.status}
                          </Badge>
                          <span className="text-[#a9adae]">{q.vehicleLabel}</span>
                          {q.totalWithVat != null && (
                            <span className="font-semibold text-[#f1ede5] tabular-nums">
                              {formatCurrency(q.totalWithVat)}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/quotes/${q.id}`}
                            className="inline-flex items-center gap-1 text-[#d3a548] hover:underline"
                          >
                            <span>Abrir</span>
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                          <Link
                            href={`/quotes/public/${q.publicToken}`}
                            target="_blank"
                            className="inline-flex items-center gap-1 text-[#9ed3a0] hover:underline"
                          >
                            <span>Link cliente</span>
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#8a9092]">
                    Ainda não existe orçamento associado a esta lead.
                  </p>
                )}

                {recentQuotes.length > 0 && (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                    <select
                      aria-label="Associar orçamento existente"
                      value={selectedQuoteToLink}
                      onChange={(e) => setSelectedQuoteToLink(e.target.value)}
                      className="h-9 flex-1 rounded-md bg-[#080a0b] border border-white/[0.08] px-3 text-xs text-[#f1ede5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d3a548]"
                    >
                      <option value="">Associar orçamento já criado/enviado...</option>
                      {recentQuotes.map((q) => (
                        <option key={q.id} value={q.id}>
                          {q.quoteNumber} · {q.customerName} · {q.vehicleLabel} (
                          {QUOTE_STATUS_LABELS[q.status] ?? q.status})
                        </option>
                      ))}
                    </select>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={!selectedQuoteToLink || saving}
                      onClick={handleLinkQuote}
                    >
                      Associar orçamento
                    </Button>
                  </div>
                )}
              </div>
            )}

            {/* Contactos & Origem Meta */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-md border border-white/[0.06] bg-[#15191a] p-4 space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[#8a9092]">
                  Dados de Contacto
                </h3>
                <div className="flex flex-col gap-2 text-xs text-[#f1ede5]">
                  <div className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5 text-[#d3a548]" aria-hidden="true" />
                    {selectedLead.contactPhone ? (
                      <a
                        href={`tel:${selectedLead.contactPhone}`}
                        className="hover:text-[#f7d46d] tabular-nums"
                      >
                        {selectedLead.contactPhone}
                      </a>
                    ) : (
                      <span className="text-[#8a9092]">Sem telefone</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Mail className="h-3.5 w-3.5 text-[#d3a548]" aria-hidden="true" />
                    {selectedLead.contactEmail ? (
                      <a
                        href={`mailto:${selectedLead.contactEmail}`}
                        className="hover:text-[#f7d46d] truncate"
                      >
                        {selectedLead.contactEmail}
                      </a>
                    ) : (
                      <span className="text-[#8a9092]">Sem email</span>
                    )}
                  </div>
                  {selectedLead.firstResponseAt && (
                    <div className="pt-1 text-[11px] text-[#9ed3a0]">
                      1.ª resposta registada em {formatLisbonDate(selectedLead.firstResponseAt)}
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded-md border border-white/[0.06] bg-[#15191a] p-4 space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[#8a9092]">
                  Origem & Campanha
                </h3>
                <div className="space-y-1 text-xs text-[#a9adae]">
                  <p>
                    <span className="text-[#8a9092]">Canal:</span>{" "}
                    <span className="text-[#f1ede5]">
                      {LEAD_CHANNEL_LABELS[selectedLead.sourceChannel]}
                      {selectedLead.platform ? ` (${selectedLead.platform.toUpperCase()})` : ""}
                    </span>
                  </p>
                  {selectedLead.adName && (
                    <p>
                      <span className="text-[#8a9092]">Anúncio:</span>{" "}
                      <span className="text-[#f1ede5] font-mono text-[11px]">
                        {selectedLead.adName}
                      </span>
                    </p>
                  )}
                  {selectedLead.formName && (
                    <p>
                      <span className="text-[#8a9092]">Formulário:</span>{" "}
                      <span className="text-[#f1ede5]">{selectedLead.formName}</span>
                    </p>
                  )}
                  {selectedLead.campaignName && (
                    <p>
                      <span className="text-[#8a9092]">Campanha:</span>{" "}
                      <span className="text-[#f1ede5]">{selectedLead.campaignName}</span>
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Notas e Motivo de Perda */}
            <div className="space-y-3 rounded-md border border-white/[0.06] bg-[#15191a] p-4">
              {selectedLead.status === "lost" && (
                <div className="space-y-1.5">
                  <label htmlFor="lead-lost-reason" className="text-xs font-medium text-[#a9adae]">
                    Motivo da perda
                  </label>
                  <input
                    id="lead-lost-reason"
                    type="text"
                    value={lostReasonDraft}
                    onChange={(e) => setLostReasonDraft(e.target.value)}
                    placeholder="Ex.: Preço acima do esperado, sem resposta, outro momento..."
                    className={inputCls}
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="lead-notes" className="text-xs font-medium text-[#a9adae]">
                  Notas internas
                </label>
                <textarea
                  id="lead-notes"
                  rows={3}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder="Apontamentos sobre cor pretendida, estado da pintura, disponibilidade..."
                  className="w-full rounded-md bg-[#080a0b] border border-white/[0.08] p-3 text-sm text-[#f1ede5] placeholder:text-[#8a9092] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d3a548]"
                />
              </div>

              <div className="flex justify-end">
                <Button variant="secondary" size="sm" onClick={handleSaveNotes} disabled={saving}>
                  <span>{saving ? "A guardar..." : "Guardar notas"}</span>
                </Button>
              </div>
            </div>

            {/* Histórico de Atividades */}
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[#8a9092]">
                Histórico de Atividades
              </h3>
              {loadingActivities ? (
                <p className="text-xs text-[#8a9092]">A carregar histórico...</p>
              ) : activities.length === 0 ? (
                <p className="text-xs text-[#8a9092]">Sem atividades registadas.</p>
              ) : (
                <ul className="space-y-2">
                  {activities.map((act) => (
                    <li
                      key={act.id}
                      className="flex items-center justify-between gap-3 rounded border border-white/[0.05] bg-[#15191a] px-3 py-2 text-xs"
                    >
                      <span className="text-[#f1ede5]">{act.summary}</span>
                      <span className="text-[11px] text-[#8a9092] shrink-0 tabular-nums">
                        {act.actorName ? `${act.actorName} · ` : ""}
                        {formatLisbonDate(act.createdAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-lg border border-white/[0.08] bg-[#101314] p-12 text-center">
            <Sparkles className="h-8 w-8 text-[#d3a548]" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium text-[#f1ede5]">
              Seleciona uma lead para ver os detalhes da viatura e contactar rapidamente.
            </p>
          </div>
        )}
      </div>

      {/* Modal: Converter em Cliente e Viatura */}
      {convertModalOpen && selectedLead && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={handleConfirmConvert}
            className="w-full max-w-lg rounded-lg border border-white/[0.12] bg-[#101314] p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#f1ede5]">
                Converter Lead em Cliente + Viatura
              </h2>
              <button
                type="button"
                onClick={() => setConvertModalOpen(false)}
                aria-label="Fechar modal"
                className="text-[#8a9092] hover:text-[#f1ede5]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {selectedLead.matchedCustomer && (
              <label className="flex items-start gap-2.5 rounded-md border border-[#d3a548]/35 bg-[#1f1b14] p-3 text-xs text-[#f7d46d] cursor-pointer">
                <input
                  type="checkbox"
                  checked={useExistingCustomer}
                  onChange={(e) => setUseExistingCustomer(e.target.checked)}
                  className="mt-0.5 accent-[#d3a548]"
                />
                <span>
                  Associar ao cliente já existente{" "}
                  <strong>{selectedLead.matchedCustomer.customerName}</strong> em vez de criar um novo.
                </span>
              </label>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="conv-make" className="text-xs text-[#a9adae]">
                  Marca *
                </label>
                <input
                  id="conv-make"
                  required
                  value={convertMake}
                  onChange={(e) => setConvertMake(e.target.value)}
                  placeholder="Ex.: Porsche"
                  className={inputCls}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="conv-model" className="text-xs text-[#a9adae]">
                  Modelo *
                </label>
                <input
                  id="conv-model"
                  required
                  value={convertModel}
                  onChange={(e) => setConvertModel(e.target.value)}
                  placeholder="Ex.: Macan"
                  className={inputCls}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="conv-year" className="text-xs text-[#a9adae]">
                  Ano
                </label>
                <input
                  id="conv-year"
                  type="number"
                  min={1950}
                  max={2100}
                  value={convertYear}
                  onChange={(e) => setConvertYear(e.target.value)}
                  placeholder="2024"
                  className={inputCls}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="conv-body" className="text-xs text-[#a9adae]">
                  Carroçaria
                </label>
                <select
                  id="conv-body"
                  value={convertBodyType}
                  onChange={(e) => setConvertBodyType(e.target.value as BodyType)}
                  className={inputCls}
                >
                  {BODY_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="conv-plate" className="text-xs text-[#a9adae]">
                Matrícula (opcional até ao check-in)
              </label>
              <input
                id="conv-plate"
                value={convertPlate}
                onChange={(e) => setConvertPlate(e.target.value)}
                placeholder="Ex.: AA-00-BB (podes deixar em branco)"
                className={inputCls}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setConvertModalOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" variant="primary" disabled={converting}>
                {converting ? "A converter..." : "Confirmar conversão"}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Nova Lead Manual */}
      {manualOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={handleCreateManualLead}
            className="w-full max-w-lg rounded-lg border border-white/[0.12] bg-[#101314] p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#f1ede5]">Registar Lead Manual</h2>
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                aria-label="Fechar modal"
                className="text-[#8a9092] hover:text-[#f1ede5]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1 sm:col-span-2">
                <label htmlFor="man-name" className="text-xs text-[#a9adae]">
                  Nome do contacto *
                </label>
                <input
                  id="man-name"
                  required
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="man-phone" className="text-xs text-[#a9adae]">
                  Telemóvel
                </label>
                <input
                  id="man-phone"
                  value={manualPhone}
                  onChange={(e) => setManualPhone(e.target.value)}
                  placeholder="+351 9..."
                  className={inputCls}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="man-email" className="text-xs text-[#a9adae]">
                  Email
                </label>
                <input
                  id="man-email"
                  type="email"
                  value={manualEmail}
                  onChange={(e) => setManualEmail(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label htmlFor="man-vehicle" className="text-xs text-[#a9adae]">
                  Viatura pretendida *
                </label>
                <input
                  id="man-vehicle"
                  required
                  value={manualVehicle}
                  onChange={(e) => setManualVehicle(e.target.value)}
                  placeholder="Ex.: Porsche 911 GT3 2024"
                  className={inputCls}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="man-service" className="text-xs text-[#a9adae]">
                  Serviço
                </label>
                <select
                  id="man-service"
                  value={manualService}
                  onChange={(e) => setManualService(e.target.value)}
                  className={inputCls}
                >
                  {Object.entries(LEAD_SERVICE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="man-urgency" className="text-xs text-[#a9adae]">
                  Prazo
                </label>
                <select
                  id="man-urgency"
                  value={manualUrgency}
                  onChange={(e) => setManualUrgency(e.target.value as LeadUrgencyWindow)}
                  className={inputCls}
                >
                  {Object.entries(LEAD_URGENCY_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label htmlFor="man-notes" className="text-xs text-[#a9adae]">
                  Notas iniciais
                </label>
                <textarea
                  id="man-notes"
                  rows={2}
                  value={manualNotes}
                  onChange={(e) => setManualNotes(e.target.value)}
                  className="w-full rounded-md bg-[#080a0b] border border-white/[0.08] p-2.5 text-sm text-[#f1ede5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d3a548]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setManualOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? "A guardar..." : "Registar lead"}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Formulários Meta Ads */}
      {sourcesOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg rounded-lg border border-white/[0.12] bg-[#101314] p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#f1ede5]">
                Formulários Meta Lead Ads
              </h2>
              <button
                type="button"
                onClick={() => setSourcesOpen(false)}
                aria-label="Fechar modal"
                className="text-[#8a9092] hover:text-[#f1ede5]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto">
              {sources.length === 0 ? (
                <p className="text-xs text-[#8a9092]">
                  Os formulários padrão (V1 e V2) serão registados automaticamente na primeira sincronização Meta Ads.
                </p>
              ) : (
                sources.map((src) => (
                  <div
                    key={src.id}
                    className="flex items-center justify-between gap-3 rounded border border-white/[0.06] bg-[#15191a] px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-medium text-[#f1ede5]">{src.displayName}</p>
                      <p className="font-mono text-[11px] text-[#8a9092]">
                        {src.externalSourceId}
                      </p>
                    </div>
                    <span className="text-[11px] text-[#a9adae] tabular-nums">
                      {src.lastSyncedAt ? formatLisbonDate(src.lastSyncedAt) : "Por sincronizar"}
                    </span>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleAddFormSource} className="space-y-2.5 pt-2 border-t border-white/[0.06]">
              <p className="text-xs font-medium text-[#a9adae]">
                Adicionar outro ID de formulário Meta
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  required
                  value={newFormId}
                  onChange={(e) => setNewFormId(e.target.value)}
                  placeholder="ID (ex.: 1820704309238306)"
                  className={inputCls}
                />
                <input
                  required
                  value={newFormName}
                  onChange={(e) => setNewFormName(e.target.value)}
                  placeholder="Nome (ex.: Form Color PPF)"
                  className={inputCls}
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" onClick={() => setSourcesOpen(false)}>
                  Fechar
                </Button>
                <Button type="submit" variant="primary">
                  Adicionar formulário
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {quickQuoteOpen && selectedLead && (
        <LeadQuickQuoteModal
          lead={selectedLead}
          onClose={() => setQuickQuoteOpen(false)}
          onQuoteLinked={(updatedLead, linkedQuote) => {
            setLeads((prev) =>
              prev.map((item) => {
                if (item.id !== updatedLead.id) return item;
                const prevQuotes = item.linkedQuotes ?? [];
                const merged = prevQuotes.some((q) => q.id === linkedQuote.id)
                  ? prevQuotes
                  : [linkedQuote, ...prevQuotes];
                return {
                  ...updatedLead,
                  linkedQuotes: merged,
                };
              })
            );
            setFeedback({
              type: "success",
              text: `Orçamento ${linkedQuote.quoteNumber} guardado e associado à lead.`,
            });
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
