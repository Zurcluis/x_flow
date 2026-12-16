"use client";

import React, { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useUrlState } from "@/lib/url-state";
import {
  FileText,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  TrendingUp,
  AlertTriangle,
  Calculator,
  Pencil,
  Trash2,
} from "lucide-react";
import { buttonStyles, Button } from "@/components/ui/button";
import { QuoteCard } from "@/components/xflow/quotes/QuoteCard";
import {
  LeadQuickQuoteModal,
  type QuoteQuickCustomerOption,
  type QuoteQuickVehicleOption,
} from "@/app/leads/LeadQuickQuoteModal";
import { deleteQuoteAction } from "@/app/actions/quotes";
import { Quote } from "@/domains/quotes/types";
import { formatCurrency } from "@/lib/formatting";

interface QuotesViewProps {
  initialQuotes: Quote[];
  waitingOverFourDays: number;
  canUseCalculator?: boolean;
  vehicles?: QuoteQuickVehicleOption[];
  customers?: QuoteQuickCustomerOption[];
}

const subscribeToOrigin = () => () => {};

export function QuotesView({
  initialQuotes,
  waitingOverFourDays,
  canUseCalculator = false,
  vehicles = [],
  customers = [],
}: QuotesViewProps) {
  const router = useRouter();
  const [quotes, setQuotes] = useState<Quote[]>(initialQuotes);
  const [lastSyncedQuotes, setLastSyncedQuotes] = useState<Quote[]>(initialQuotes);

  if (lastSyncedQuotes !== initialQuotes) {
    setLastSyncedQuotes(initialQuotes);
    setQuotes(initialQuotes);
  }
  const [activeTab, setActiveTab] = useUrlState<"all" | "pending" | "approved" | "draft">(
    "tab",
    "all",
    ["all", "pending", "approved", "draft"]
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [quickPdfModalOpen, setQuickPdfModalOpen] = useState(false);
  const [confirmDeleteQuoteId, setConfirmDeleteQuoteId] = useState<string | null>(null);
  const [deletingQuoteId, setDeletingQuoteId] = useState<string | null>(null);
  const [deleteFeedback, setDeleteFeedback] = useState<
    { type: "success" | "error"; message: string } | null
  >(null);
  const appOrigin = useSyncExternalStore(
    subscribeToOrigin,
    () => window.location.origin,
    () => ""
  );

  const handleCopyLink = (token: string) => {
    const url = `${window.location.origin}/quotes/public/${token}`;
    navigator.clipboard.writeText(url);
    setCopiedToken(token);
    setTimeout(() => setCopiedToken(null), 3000);
  };

  const handleDeleteQuote = async (quoteId: string) => {
    setDeletingQuoteId(quoteId);
    const result = await deleteQuoteAction(quoteId);
    setDeletingQuoteId(null);

    if (result.ok) {
      setQuotes((prev) => prev.filter((q) => q.id !== quoteId));
      setConfirmDeleteQuoteId(null);
      setDeleteFeedback({ type: "success", message: "Orçamento eliminado." });
      router.refresh();
      setTimeout(() => setDeleteFeedback(null), 4000);
    } else {
      setDeleteFeedback({
        type: "error",
        message: result.error ?? "Erro ao eliminar o orçamento.",
      });
    }
  };

  const filteredQuotes = quotes.filter((q) => {
    if (activeTab === "pending" && q.status !== "sent" && q.status !== "viewed") return false;
    if (activeTab === "approved" && q.status !== "approved") return false;
    if (activeTab === "draft" && q.status !== "draft") return false;

    if (searchQuery.trim()) {
      const term = searchQuery.toLowerCase().trim();
      return (
        q.quoteNumber.toLowerCase().includes(term) ||
        q.vehiclePlate.toLowerCase().includes(term) ||
        q.vehicleModel.toLowerCase().includes(term) ||
        q.customerName.toLowerCase().includes(term)
      );
    }

    return true;
  });

  const pendingQuotes = quotes.filter((q) => q.status === "sent" || q.status === "viewed");
  const approvedQuotes = quotes.filter((q) => q.status === "approved");
  const nonDraftQuotes = quotes.filter((q) => q.status !== "draft");

  const totalPendingAmount = pendingQuotes.reduce((acc, q) => {
    const mainOpt = q.options.find((o) => o.isRecommended) || q.options[0];
    return acc + (mainOpt ? mainOpt.totalWithVat : 0);
  }, 0);

  const totalApprovedAmount = approvedQuotes.reduce((acc, q) => {
    const opt = q.options.find((o) => o.id === q.selectedOptionId) || q.options[0];
    return acc + (opt ? opt.totalWithVat : 0);
  }, 0);

  const conversionRate =
    nonDraftQuotes.length > 0
      ? Math.round((approvedQuotes.length / nonDraftQuotes.length) * 100)
      : 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/[0.04]">
        <div className="flex flex-col">
          <span className="text-xs font-medium text-[#a9adae]">
            Motor Comercial e Propostas
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-[#f1ede5]">
            Orçamentos da Oficina
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {canUseCalculator && (
            <Link
              href="/quotes/calculator"
              className={buttonStyles({
                variant: "outline",
              })}
            >
              <Calculator className="h-4 w-4 text-[#d3a548]" />
              <span>Calculadora</span>
            </Link>
          )}
          <Button
            type="button"
            variant="outline"
            onClick={() => setQuickPdfModalOpen(true)}
          >
            <FileText className="h-4 w-4 text-[#d3a548]" />
            <span>Orçamento PDF Rápido</span>
          </Button>
          <Link
            href="/quotes/new"
            className={buttonStyles({
              variant: "primary",
            })}
          >
            <Plus className="h-4 w-4" />
            <span>Novo Orçamento</span>
          </Link>
        </div>
      </div>

      {copiedToken && (
        <div
          role="status"
          className="fixed top-6 right-6 z-50 flex items-center gap-2 p-3.5 rounded-md bg-[#1b2021] border border-[#d3a548] text-xs font-semibold text-[#f7d46d] shadow-2xl animate-fade-in"
        >
          <CheckCircle2 className="h-4 w-4 text-[#d3a548]" />
          <span>Link público seguro copiado para a área de transferência.</span>
        </div>
      )}

      {deleteFeedback && (
        <div
          role="status"
          className={`flex items-center gap-2 p-3.5 rounded-md border text-xs font-semibold ${
            deleteFeedback.type === "success"
              ? "bg-[#12211a] border-[#68a46b]/40 text-[#68a46b]"
              : "bg-[#211514] border-[#f05a50]/40 text-[#f05a50]"
          }`}
        >
          {deleteFeedback.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{deleteFeedback.message}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="flex flex-col gap-1.5 p-4 rounded-lg bg-[#101314] border border-white/[0.08]">
          <div className="flex items-center justify-between text-xs text-[#a9adae]">
            <span>Em Proposta Pendente</span>
            <Clock className="h-4 w-4 text-[#d3a548]" />
          </div>
          <span className="text-2xl font-black text-[#f1ede5] tabular-nums">
            {formatCurrency(totalPendingAmount)}
          </span>
          <span className="text-[12px] text-[#8a9092]">
            {pendingQuotes.length} orçamentos ativos
          </span>
        </div>

        <div className="flex flex-col gap-1.5 p-4 rounded-lg bg-[#101314] border border-white/[0.08]">
          <div className="flex items-center justify-between text-xs text-[#a9adae]">
            <span>Aprovado</span>
            <CheckCircle2 className="h-4 w-4 text-[#68a46b]" />
          </div>
          <span className="text-2xl font-black text-[#68a46b] tabular-nums">
            {formatCurrency(totalApprovedAmount)}
          </span>
          <span className="text-[12px] text-[#8a9092]">
            {approvedQuotes.length} propostas convertidas
          </span>
        </div>

        <div className="flex flex-col gap-1.5 p-4 rounded-lg bg-[#101314] border border-white/[0.08]">
          <div className="flex items-center justify-between text-xs text-[#a9adae]">
            <span>Taxa de Conversão</span>
            <TrendingUp className="h-4 w-4 text-[#f7d46d]" />
          </div>
          <span className="text-2xl font-black text-[#f7d46d] tabular-nums">
            {conversionRate}%
          </span>
          <span className="text-[12px] text-[#8a9092]">
            Aprovadas sobre propostas já enviadas
          </span>
        </div>

        <div className="flex flex-col gap-1.5 p-4 rounded-lg bg-[#1f1b14] border border-[#d3a548]/30">
          <div className="flex items-center justify-between text-xs text-[#d3a548]">
            <span>Pendentes há mais de 4 dias</span>
            <AlertTriangle className="h-4 w-4 text-[#d3a548]" />
          </div>
          <span className="text-2xl font-black text-[#f7d46d] tabular-nums">
            {waitingOverFourDays}
          </span>
          <span className="text-[12px] text-[#a9adae]">
            {waitingOverFourDays === 1 ? "orçamento requer" : "orçamentos requerem"} follow-up
          </span>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8a9092]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Pesquisar por número, matrícula, viatura ou cliente..."
            className="w-full h-10 pl-10 pr-4 rounded-md bg-[#101314] border border-white/[0.08] focus:border-[#d3a548] text-sm text-[#f1ede5] placeholder-[#8a9092] transition-colors"
          />
        </div>

        <div className="flex items-center gap-1.5 p-1 rounded-md bg-[#101314] border border-white/[0.06] overflow-x-auto select-none">
          <button
            type="button"
            onClick={() => setActiveTab("all")}
            aria-pressed={activeTab === "all"}
            className={`px-3 py-1.5 rounded-sm text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
              activeTab === "all"
                ? "bg-[#1f1b14] text-[#f7d46d] border border-[#d3a548]/40 shadow-sm"
                : "text-[#a9adae] hover:text-[#f1ede5]"
            }`}
          >
            Todos ({quotes.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("pending")}
            aria-pressed={activeTab === "pending"}
            className={`px-3 py-1.5 rounded-sm text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
              activeTab === "pending"
                ? "bg-[#1f1b14] text-[#f7d46d] border border-[#d3a548]/40 shadow-sm"
                : "text-[#a9adae] hover:text-[#f1ede5]"
            }`}
          >
            Pendentes ({pendingQuotes.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("approved")}
            aria-pressed={activeTab === "approved"}
            className={`px-3 py-1.5 rounded-sm text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
              activeTab === "approved"
                ? "bg-[#1f1b14] text-[#f7d46d] border border-[#d3a548]/40 shadow-sm"
                : "text-[#a9adae] hover:text-[#f1ede5]"
            }`}
          >
            Aprovados ({approvedQuotes.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("draft")}
            aria-pressed={activeTab === "draft"}
            className={`px-3 py-1.5 rounded-sm text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
              activeTab === "draft"
                ? "bg-[#1f1b14] text-[#f7d46d] border border-[#d3a548]/40 shadow-sm"
                : "text-[#a9adae] hover:text-[#f1ede5]"
            }`}
          >
            Rascunhos ({quotes.filter((q) => q.status === "draft").length})
          </button>
        </div>
      </div>

      {filteredQuotes.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredQuotes.map((quote) => (
            <div key={quote.id} className="flex flex-col gap-2">
              <QuoteCard
                quote={quote}
                onCopyLink={handleCopyLink}
                appOrigin={appOrigin}
              />

              {quote.status !== "approved" && (
                <div className="flex flex-col gap-2 px-1">
                  {confirmDeleteQuoteId === quote.id ? (
                    <div className="flex flex-col gap-2 p-3 rounded-md bg-[#1f1b14] border border-[#d3a548]/30">
                      <span className="text-xs font-medium text-[#f7d46d]">
                        Eliminar este orçamento?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteQuoteId(null)}
                          disabled={deletingQuoteId === quote.id}
                          className={buttonStyles({ variant: "ghost", size: "sm" })}
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteQuote(quote.id)}
                          disabled={deletingQuoteId === quote.id}
                          className={buttonStyles({ variant: "danger", size: "sm" })}
                        >
                          {deletingQuoteId === quote.id ? "A eliminar..." : "Confirmar"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <Link
                        href={
                          quote.status === "draft"
                            ? `/quotes/new?draft=${quote.id}`
                            : `/quotes/${quote.id}`
                        }
                        className={buttonStyles({ variant: "outline", size: "sm" })}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Editar</span>
                      </Link>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteQuoteId(quote.id)}
                        className={buttonStyles({ variant: "danger", size: "sm" })}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Eliminar</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-16 px-4 rounded-lg bg-[#101314] border border-white/[0.06] text-center">
          <FileText className="h-10 w-10 text-[#8a9092] mb-3" />
          <h3 className="text-base font-semibold text-[#f1ede5]">
            Nenhum orçamento encontrado
          </h3>
          <p className="text-xs text-[#a9adae] mt-1 max-w-sm">
            Tenta ajustar os filtros de pesquisa ou cria uma nova proposta comercial.
          </p>
        </div>
      )}

      {quickPdfModalOpen && (
        <LeadQuickQuoteModal
          vehicles={vehicles}
          customers={customers}
          onClose={() => setQuickPdfModalOpen(false)}
          onQuoteCreated={(newQuote) => {
            setQuotes((prev) => [newQuote, ...prev]);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
