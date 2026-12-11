"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useUrlState } from "@/lib/url-state";
import {
  Users,
  Building2,
  User,
  Search,
  UserPlus,
  Globe,
  Archive,
  Car,
  Mail,
  Phone,
  ArrowRight,
  CheckCircle2,
  Pencil,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CustomerCard } from "@/components/xflow/customers/CustomerCard";
import {
  CustomerFormModal,
  CustomerSaveResult,
} from "@/components/xflow/customers/CustomerFormModal";
import {
  createCustomerAction,
  convertWebsiteLeadAction,
  archiveCustomerAction,
  updateCustomerAction,
} from "@/app/actions/customers";
import { Customer, CustomerDraft } from "@/domains/crm/types";
import type { WebsiteLeadItem } from "@/server/website-leads";

const WEBSITE_SERVICE_LABELS: Record<string, string> = {
  advice: "Aconselhamento",
  ppf: "PPF (Paint Protection Film)",
  car_wrap: "Car Wrap",
  color_ppf: "Color PPF",
  details: "Detalhes & Óticas",
  motorcycle: "Mota",
  comunicacao_visual: "Comunicação Visual",
  decoracao_interiores: "Decoração de Interiores",
};

interface CustomersViewProps {
  initialCustomers: Customer[];
  initialWebsiteLeads?: WebsiteLeadItem[];
  showFinancials: boolean;
  canManage: boolean;
}

type CustomersTab =
  | "all"
  | "individual"
  | "business"
  | "lead"
  | "website_leads"
  | "archived";

export function CustomersView({
  initialCustomers,
  initialWebsiteLeads = [],
  showFinancials,
  canManage,
}: CustomersViewProps) {
  const router = useRouter();
  const [customers, setCustomers] = useState<Customer[]>(initialCustomers);
  const [lastSynced, setLastSynced] = useState(initialCustomers);
  const [websiteLeads, setWebsiteLeads] = useState<WebsiteLeadItem[]>(initialWebsiteLeads);
  const [lastSyncedLeads, setLastSyncedLeads] = useState(initialWebsiteLeads);
  const [convertingLeadId, setConvertingLeadId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useUrlState<CustomersTab>("tab", "all");
  const [searchQuery, setSearchQuery] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [confirmArchiveId, setConfirmArchiveId] = useState<string | null>(null);
  const [pendingActionId, setPendingActionId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; message: string } | null>(
    null
  );

  if (lastSynced !== initialCustomers) {
    setLastSynced(initialCustomers);
    setCustomers(initialCustomers);
  }

  if (lastSyncedLeads !== initialWebsiteLeads) {
    setLastSyncedLeads(initialWebsiteLeads);
    setWebsiteLeads(initialWebsiteLeads);
  }

  const filteredCustomers = customers.filter((customer) => {
    if (activeTab === "archived") {
      if (customer.status !== "archived") return false;
    } else {
      if (customer.status === "archived") return false;
      if (activeTab === "individual" && customer.type !== "individual") return false;
      if (activeTab === "business" && customer.type !== "business") return false;
      if (activeTab === "lead" && customer.status !== "lead") return false;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const matchName = customer.name.toLowerCase().includes(q);
      const matchLegal = customer.legalName?.toLowerCase().includes(q);
      const matchNif = customer.nif?.toLowerCase().includes(q);
      const matchEmail = customer.email.toLowerCase().includes(q);
      const matchPhone = customer.phoneNormalized.includes(q) || customer.phone.includes(q);

      return matchName || matchLegal || matchNif || matchEmail || matchPhone;
    }

    return true;
  });

  const filteredWebsiteLeads = websiteLeads.filter((lead) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      lead.name.toLowerCase().includes(q) ||
      lead.email.toLowerCase().includes(q) ||
      lead.phone.toLowerCase().includes(q) ||
      lead.reference.toLowerCase().includes(q) ||
      lead.vehicleText.toLowerCase().includes(q)
    );
  });

  const handleSaveCustomer = async (
    newCustomerData: CustomerDraft
  ): Promise<CustomerSaveResult> => {
    setFeedback(null);
    const result = await createCustomerAction(newCustomerData);
    if (!result.ok) {
      return { ok: false, error: result.error };
    }
    setCustomers((prev) => [result.customer, ...prev]);
    setFeedback({
      tone: "success",
      message: `Cliente ${result.customer.name} criado com sucesso.`,
    });
    router.refresh();
    return { ok: true };
  };

  const handleConvertLead = async (lead: WebsiteLeadItem) => {
    if (convertingLeadId) return;
    setFeedback(null);
    setConvertingLeadId(lead.id);
    try {
      const result = await convertWebsiteLeadAction(lead.id);
      if (!result.ok) {
        setFeedback({ tone: "error", message: result.error });
        return;
      }
      setCustomers((prev) => {
        const exists = prev.some((c) => c.id === result.customer.id);
        return exists ? prev : [result.customer, ...prev];
      });
      setWebsiteLeads((prev) =>
        prev.map((item) =>
          item.id === lead.id
            ? {
                ...item,
                status: "converted",
                convertedCustomerId: result.customer.id,
              }
            : item
        )
      );
      setFeedback({
        tone: "success",
        message: `Pedido ${lead.reference} convertido no cliente ${result.customer.name}.`,
      });
      router.refresh();
    } finally {
      setConvertingLeadId(null);
    }
  };

  const handleArchive = async (customer: Customer) => {
    if (pendingActionId) return;
    setPendingActionId(customer.id);
    setFeedback(null);
    try {
      const result = await archiveCustomerAction(customer.id);
      if (!result.ok) {
        setFeedback({
          tone: "error",
          message: result.error ?? "Não foi possível arquivar o cliente.",
        });
        return;
      }
      setConfirmArchiveId(null);
      setFeedback({ tone: "success", message: "Cliente arquivado." });
      router.refresh();
    } finally {
      setPendingActionId(null);
    }
  };

  const handleRestore = async (customer: Customer) => {
    if (pendingActionId) return;
    setPendingActionId(customer.id);
    setFeedback(null);
    try {
      const result = await updateCustomerAction(customer.id, { status: "active" });
      if (!result.ok) {
        setFeedback({
          tone: "error",
          message: result.error ?? "Não foi possível restaurar o cliente.",
        });
        return;
      }
      setFeedback({ tone: "success", message: "Cliente restaurado." });
      router.refresh();
    } finally {
      setPendingActionId(null);
    }
  };

  const activeCustomers = customers.filter((c) => c.status !== "archived");
  const individualCount = activeCustomers.filter((c) => c.type === "individual").length;
  const businessCount = activeCustomers.filter((c) => c.type === "business").length;
  const leadCount = activeCustomers.filter((c) => c.status === "lead").length;
  const archivedCount = customers.filter((c) => c.status === "archived").length;
  const newWebsiteLeadsCount = websiteLeads.filter((l) => l.status === "new").length;

  const renderCustomerActions = (customer: Customer) => {
    const isArchived = customer.status === "archived";
    const isPending = pendingActionId === customer.id;

    return (
      <>
        <Link
          href={`/customers/${customer.id}`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#a9adae] hover:text-[#f1ede5] transition-colors"
        >
          <Pencil className="h-3.5 w-3.5" />
          <span>Editar</span>
        </Link>

        {canManage && isArchived && (
          <Button
            variant="ghost"
            size="sm"
            disabled={isPending}
            onClick={() => handleRestore(customer)}
            className="h-7 px-2 text-xs text-[#d3a548] hover:text-[#f7d46d]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{isPending ? "A restaurar..." : "Restaurar"}</span>
          </Button>
        )}

        {canManage &&
          !isArchived &&
          (confirmArchiveId === customer.id ? (
            <span className="flex items-center gap-1.5">
              <span className="text-[11px] text-[#f8a19b]">Arquivar?</span>
              <Button
                variant="danger"
                size="sm"
                disabled={isPending}
                onClick={() => handleArchive(customer)}
                className="h-7 px-2 text-xs"
              >
                {isPending ? "A arquivar..." : "Confirmar"}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={isPending}
                onClick={() => setConfirmArchiveId(null)}
                className="h-7 px-2 text-xs"
              >
                Cancelar
              </Button>
            </span>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              disabled={isPending}
              onClick={() => setConfirmArchiveId(customer.id)}
              className="h-7 px-2 text-xs text-[#a9adae] hover:text-[#f05a50]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Arquivar</span>
            </Button>
          ))}
      </>
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/[0.04]">
        <div className="flex flex-col">
          <span className="text-xs font-medium text-[#a9adae]">CRM Automóvel</span>
          <h1 className="text-2xl font-bold tracking-tight text-[#f1ede5]">
            Clientes & Empresas
          </h1>
        </div>

        <Button
          variant="primary"
          onClick={() => setIsModalOpen(true)}
          className="self-start sm:self-auto"
        >
          <UserPlus className="h-4 w-4" />
          <span>Novo Cliente</span>
        </Button>
      </div>

      {feedback && (
        <div
          role={feedback.tone === "error" ? "alert" : "status"}
          className={`flex items-center justify-between gap-3 rounded-md border px-4 py-3 text-xs ${
            feedback.tone === "error"
              ? "border-[#f05a50]/30 bg-[#f05a50]/10 text-[#f8a19b]"
              : "border-[#68a46b]/30 bg-[#68a46b]/10 text-[#9ed3a0]"
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="cursor-pointer font-bold uppercase tracking-wide opacity-70 hover:opacity-100"
          >
            Fechar
          </button>
        </div>
      )}

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8a9092]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Pesquisar por nome, empresa, telefone, email ou NIF..."
            className="w-full h-10 pl-10 pr-4 rounded-md bg-[#101314] border border-white/[0.08] focus:border-[#d3a548] text-sm text-[#f1ede5] placeholder-[#8a9092] transition-colors"
          />
        </div>

        <div className="flex items-center gap-1.5 p-1 rounded-md bg-[#101314] border border-white/[0.06] overflow-x-auto select-none">
          <button
            onClick={() => setActiveTab("all")}
            aria-pressed={activeTab === "all"}
            className={`px-3 py-1.5 rounded-sm text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
              activeTab === "all"
                ? "bg-[#1f1b14] text-[#f7d46d] border border-[#d3a548]/40 shadow-sm"
                : "text-[#a9adae] hover:text-[#f1ede5]"
            }`}
          >
            Todos ({activeCustomers.length})
          </button>
          <button
            onClick={() => setActiveTab("individual")}
            aria-pressed={activeTab === "individual"}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
              activeTab === "individual"
                ? "bg-[#1f1b14] text-[#f7d46d] border border-[#d3a548]/40 shadow-sm"
                : "text-[#a9adae] hover:text-[#f1ede5]"
            }`}
          >
            <User className="h-3.5 w-3.5" />
            <span>Particulares ({individualCount})</span>
          </button>
          <button
            onClick={() => setActiveTab("business")}
            aria-pressed={activeTab === "business"}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
              activeTab === "business"
                ? "bg-[#1f1b14] text-[#f7d46d] border border-[#d3a548]/40 shadow-sm"
                : "text-[#a9adae] hover:text-[#f1ede5]"
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            <span>Empresas B2B ({businessCount})</span>
          </button>
          <button
            onClick={() => setActiveTab("lead")}
            aria-pressed={activeTab === "lead"}
            className={`px-3 py-1.5 rounded-sm text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
              activeTab === "lead"
                ? "bg-[#1f1b14] text-[#f7d46d] border border-[#d3a548]/40 shadow-sm"
                : "text-[#a9adae] hover:text-[#f1ede5]"
            }`}
          >
            Leads ({leadCount})
          </button>
          <button
            onClick={() => setActiveTab("website_leads")}
            aria-pressed={activeTab === "website_leads"}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
              activeTab === "website_leads"
                ? "bg-[#1f1b14] text-[#f7d46d] border border-[#d3a548]/40 shadow-sm"
                : "text-[#a9adae] hover:text-[#f1ede5]"
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            <span>Leads do Site</span>
            {newWebsiteLeadsCount > 0 && (
              <span className="ml-1 inline-flex items-center justify-center rounded-full bg-[#d3a548] px-1.5 py-0.5 text-[10px] font-bold text-[#0b0d0e]">
                {newWebsiteLeadsCount}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab("archived")}
            aria-pressed={activeTab === "archived"}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
              activeTab === "archived"
                ? "bg-[#1f1b14] text-[#f7d46d] border border-[#d3a548]/40 shadow-sm"
                : "text-[#a9adae] hover:text-[#f1ede5]"
            }`}
          >
            <Archive className="h-3.5 w-3.5" />
            <span>Arquivados ({archivedCount})</span>
          </button>
        </div>
      </div>

      {activeTab === "website_leads" ? (
        filteredWebsiteLeads.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredWebsiteLeads.map((lead) => {
              const isConverted = Boolean(lead.convertedCustomerId) || lead.status === "converted";
              const serviceLabel =
                WEBSITE_SERVICE_LABELS[lead.serviceRequested] ?? lead.serviceRequested;
              const dateLabel = new Date(lead.createdAt).toLocaleDateString("pt-PT", {
                day: "2-digit",
                month: "short",
                year: "numeric",
              });

              return (
                <div
                  key={lead.id}
                  className="flex flex-col justify-between gap-4 rounded-lg bg-[#101314] border border-white/[0.08] p-5 shadow-sm"
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-mono text-[#d3a548]">
                            {lead.reference}
                          </span>
                          <span className="text-[11px] text-[#8a9092]">· {dateLabel}</span>
                        </div>
                        <h3 className="text-base font-bold text-[#f1ede5] mt-0.5">{lead.name}</h3>
                      </div>
                      <Badge variant={isConverted ? "success" : "gold"} className="text-[10px]">
                        {isConverted ? "Convertida" : "Nova Lead"}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-[#a9adae]">
                      {lead.phone && (
                        <span className="inline-flex items-center gap-1.5">
                          <Phone className="h-3.5 w-3.5 text-[#d3a548]" />
                          {lead.phone}
                        </span>
                      )}
                      {lead.email && (
                        <span className="inline-flex items-center gap-1.5">
                          <Mail className="h-3.5 w-3.5 text-[#d3a548]" />
                          {lead.email}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col gap-1.5 rounded-md bg-[#15191a] border border-white/[0.05] p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#f1ede5]">
                          <Car className="h-3.5 w-3.5 text-[#d3a548]" />
                          {lead.vehicleText}
                        </span>
                        <span className="text-[11px] font-medium text-[#f7d46d]">
                          {serviceLabel}
                        </span>
                      </div>
                      {lead.message && (
                        <p className="text-[#a9adae] leading-relaxed mt-1">{lead.message}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/[0.06]">
                    {isConverted && lead.convertedCustomerId ? (
                      <Link
                        href={`/customers/${lead.convertedCustomerId}`}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9ed3a0] hover:text-[#f7d46d] transition-colors"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Ver Ficha do Cliente</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    ) : (
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={convertingLeadId === lead.id}
                        onClick={() => handleConvertLead(lead)}
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        <span>
                          {convertingLeadId === lead.id
                            ? "A converter..."
                            : "Converter em Cliente"}
                        </span>
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-16 px-4 rounded-lg bg-[#101314] border border-white/[0.06] text-center">
            <Globe className="h-10 w-10 text-[#8a9092] mb-3" />
            <h3 className="text-base font-semibold text-[#f1ede5]">
              Sem pedidos do site por tratar
            </h3>
            <p className="text-xs text-[#a9adae] mt-1 max-w-sm">
              Os pedidos submetidos através do formulário público do website aparecerão aqui para
              conversão rápida em cliente.
            </p>
          </div>
        )
      ) : customers.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 px-4 rounded-lg bg-[#101314] border border-white/[0.06] text-center">
          <Users className="h-10 w-10 text-[#8a9092] mb-3" />
          <h3 className="text-base font-semibold text-[#f1ede5]">Ainda não há clientes</h3>
          <p className="text-xs text-[#a9adae] mt-1 max-w-sm">
            Cria o primeiro cliente para começares a associar viaturas e histórico de serviço.
          </p>
          <Button variant="primary" size="sm" onClick={() => setIsModalOpen(true)} className="mt-4">
            <UserPlus className="h-4 w-4" />
            <span>Criar Cliente</span>
          </Button>
        </div>
      ) : filteredCustomers.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCustomers.map((customer) => (
            <CustomerCard
              key={customer.id}
              customer={customer}
              showFinancials={showFinancials}
              actions={renderCustomerActions(customer)}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-16 px-4 rounded-lg bg-[#101314] border border-white/[0.06] text-center">
          <Users className="h-10 w-10 text-[#8a9092] mb-3" />
          <h3 className="text-base font-semibold text-[#f1ede5]">Nenhum cliente encontrado</h3>
          <p className="text-xs text-[#a9adae] mt-1 max-w-sm">
            Não foram encontrados clientes correspondentes aos filtros selecionados. Tenta ajustar o
            termo de pesquisa.
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setSearchQuery("");
              setActiveTab("all");
            }}
            className="mt-4"
          >
            Limpar Filtros
          </Button>
        </div>
      )}

      <CustomerFormModal
        key={isModalOpen ? "customer-open" : "customer-closed"}
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSaveCustomer}
        existingCustomers={customers}
      />
    </div>
  );
}
