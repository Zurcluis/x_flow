"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Download,
  Pencil,
  Plus,
  Power,
  RotateCcw,
  Search,
  Settings2,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatCurrency } from "@/lib/formatting";
import {
  todayWorkshopDateKey,
  workshopIsoFromWallTime,
} from "@/domains/calendar/datetime";
import {
  buildTransactionsCsv,
  canEditMovementMetadata,
  formatInvoiceDate,
  includedVatFromGross,
  inferServiceCategoryFromTitle,
  invoiceMonthKey,
  movementReverseState,
} from "@/domains/finance/presentation";
import {
  createCategoryAction,
  createTransactionAction,
  loadMoreMovementsAction,
  reverseTransactionAction,
  setCategoryActiveAction,
  updateCategoryAction,
  updateTransactionAction,
} from "@/app/actions/finance";
import { FinanceSubNav } from "../FinanceView";
import { WORKSHOP_JOB_OPTIONS } from "@/domains/calendar/types";
import {
  MOVEMENTS_PAGE_SIZE,
  SERVICE_CATEGORY_OPTIONS,
  type BankAccount,
  type Transaction,
  type TransactionCategory,
  type TransactionSourceType,
  type TransactionType,
} from "@/domains/finance/types";

const SOURCE_LABELS: Record<TransactionSourceType, string> = {
  manual: "Manual",
  invoice_payment: "Cobrança",
  recurring: "Recorrente",
  import: "Importado",
  tax_payment: "Imposto",
};

const METHOD_OPTIONS = [
  { value: "bank_transfer", label: "Transferência (BCP)" },
  { value: "mbway", label: "MB WAY" },
  { value: "multibanco", label: "Multibanco" },
  { value: "cash", label: "Dinheiro" },
  { value: "credit_30_days", label: "Crédito 30 dias" },
];

const VAT_RATES = [0, 6, 13, 23];

const CATEGORY_KIND_LABELS: Record<TransactionCategory["kind"], string> = {
  operational: "Operacional",
  tax: "Impostos",
  payroll: "Salários",
  rent: "Renda",
  marketing: "Marketing",
  supplier: "Fornecedor",
  other: "Outro",
};

const CATEGORY_KIND_OPTIONS = (
  Object.keys(CATEGORY_KIND_LABELS) as TransactionCategory["kind"][]
).map((value) => ({ value, label: CATEGORY_KIND_LABELS[value] }));

export interface MovementCustomerOption {
  id: string;
  name: string;
}

export interface MovementVehicleOption {
  id: string;
  label: string;
  customerId: string | null;
}

export interface MovementAppointmentOption {
  id: string;
  date: string;
  serviceTitle: string;
  status: string;
  customerId: string;
  customerName: string;
  vehicleId: string;
  vehicleLabel: string;
}

export function MovementsView({
  initialTransactions,
  includeVoided,
  categories,
  accounts,
  customers = [],
  vehicles = [],
  appointments = [],
}: {
  initialTransactions: Transaction[];
  includeVoided: boolean;
  categories: TransactionCategory[];
  accounts: BankAccount[];
  customers?: MovementCustomerOption[];
  vehicles?: MovementVehicleOption[];
  appointments?: MovementAppointmentOption[];
}) {
  const router = useRouter();
  const [typeFilter, setTypeFilter] = useState<"all" | TransactionType>("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [monthFilter, setMonthFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [accountFilter, setAccountFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState<"all" | TransactionSourceType>("all");

  const [transactions, setTransactions] = useState<Transaction[]>(initialTransactions);
  const [hasMore, setHasMore] = useState(initialTransactions.length === MOVEMENTS_PAGE_SIZE);
  const [loadingMore, setLoadingMore] = useState(false);
  const [syncedInitial, setSyncedInitial] = useState(initialTransactions);

  if (initialTransactions !== syncedInitial) {
    setSyncedInitial(initialTransactions);
    setTransactions(initialTransactions);
    setHasMore(initialTransactions.length === MOVEMENTS_PAGE_SIZE);
  }

  const [notice, setNotice] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [reversingId, setReversingId] = useState<string | null>(null);
  const [confirmReverseId, setConfirmReverseId] = useState<string | null>(null);

  // Modal state
  const [formOpen, setFormOpen] = useState(false);
  const [type, setType] = useState<TransactionType>("expense");
  const [amount, setAmount] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [serviceCategory, setServiceCategory] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [vehicleId, setVehicleId] = useState("");
  const [appointmentId, setAppointmentId] = useState("");
  const [description, setDescription] = useState("");
  const [reference, setReference] = useState("");
  const [accountId, setAccountId] = useState("");
  const [transferToAccountId, setTransferToAccountId] = useState("");
  const [method, setMethod] = useState("bank_transfer");
  const [occurredAt, setOccurredAt] = useState(() => todayWorkshopDateKey());
  const [vatAmount, setVatAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Modal de edição
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [editDescription, setEditDescription] = useState("");
  const [editCategoryId, setEditCategoryId] = useState("");
  const [editReference, setEditReference] = useState("");
  const [editCustomerId, setEditCustomerId] = useState("");
  const [editVehicleId, setEditVehicleId] = useState("");
  const [editAppointmentId, setEditAppointmentId] = useState("");
  const [editServiceCategory, setEditServiceCategory] = useState("");
  const [editJobTitle, setEditJobTitle] = useState("");
  const [editMethod, setEditMethod] = useState("bank_transfer");
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Modal de categorias
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [categoryName, setCategoryName] = useState("");
  const [categoryKind, setCategoryKind] = useState<TransactionCategory["kind"]>("operational");
  const [categoryRecurring, setCategoryRecurring] = useState(false);
  const [categoryVat, setCategoryVat] = useState("");
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [categorySaving, setCategorySaving] = useState(false);

  const filteredVehicles = useMemo(
    () => (customerId ? vehicles.filter((v) => v.customerId === customerId) : vehicles),
    [vehicles, customerId]
  );

  const filteredAppointments = useMemo(() => {
    return appointments.filter((a) => {
      if (customerId && a.customerId !== customerId) return false;
      if (vehicleId && a.vehicleId !== vehicleId) return false;
      return true;
    });
  }, [appointments, customerId, vehicleId]);

  const monthOptions = useMemo(() => {
    const set = new Set<string>();
    for (const t of transactions) {
      const m = invoiceMonthKey(t.occurredAt);
      if (m) set.add(m);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [transactions]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return transactions.filter((t) => {
      if (typeFilter !== "all" && t.type !== typeFilter) return false;
      if (monthFilter !== "all" && invoiceMonthKey(t.occurredAt) !== monthFilter) return false;
      if (categoryFilter !== "all" && t.categoryId !== categoryFilter) return false;
      if (
        accountFilter !== "all" &&
        t.bankAccountId !== accountFilter &&
        t.transferToAccountId !== accountFilter
      ) {
        return false;
      }
      if (sourceFilter !== "all" && t.sourceType !== sourceFilter) return false;
      if (q) {
        const hay = [
          t.description,
          t.reference,
          t.categoryName,
          t.serviceCategory,
          t.jobTitle,
          t.customerName,
          t.vehicleLabel,
          t.bankAccountName,
          t.transferToAccountName,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    transactions,
    typeFilter,
    monthFilter,
    categoryFilter,
    accountFilter,
    sourceFilter,
    searchTerm,
  ]);

  const totals = useMemo(() => {
    const income = filtered.filter((t) => t.type === "income").reduce((a, t) => a + t.amount, 0);
    const expense = filtered.filter((t) => t.type === "expense").reduce((a, t) => a + t.amount, 0);
    const vatDeductible = filtered
      .filter((t) => t.type === "expense")
      .reduce((a, t) => a + t.vatAmount, 0);
    return { income, expense, vatDeductible };
  }, [filtered]);

  const openForm = () => {
    setType("expense");
    setAmount("");
    setCategoryId("");
    setServiceCategory("");
    setJobTitle("");
    setCustomerId("");
    setVehicleId("");
    setAppointmentId("");
    setDescription("");
    setReference("");
    setAccountId(accounts[0]?.id ?? "");
    setTransferToAccountId(accounts[1]?.id ?? "");
    setMethod("bank_transfer");
    setOccurredAt(todayWorkshopDateKey());
    setVatAmount("");
    setError(null);
    setFormOpen(true);
  };

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    if (nextType === "income") {
      const workshopIncomeCat = categories.find((c) => c.name === "Serviços oficina");
      if (workshopIncomeCat) setCategoryId(workshopIncomeCat.id);
    }
  };

  const handleSelectAppointment = (nextAppointmentId: string) => {
    setAppointmentId(nextAppointmentId);
    const appt = appointments.find((a) => a.id === nextAppointmentId);
    if (!appt) return;
    setCustomerId(appt.customerId);
    setVehicleId(appt.vehicleId);
    setOccurredAt(appt.date);
    setJobTitle(appt.serviceTitle);
    const inferred = inferServiceCategoryFromTitle(appt.serviceTitle);
    if (inferred) setServiceCategory(inferred);
    if (!description.trim()) {
      setDescription(`${appt.serviceTitle} — ${appt.vehicleLabel}`);
    }
  };

  const handleSelectCustomer = (nextCustomerId: string) => {
    setCustomerId(nextCustomerId);
    if (vehicleId) {
      const stillMatches = vehicles.some(
        (v) => v.id === vehicleId && (!nextCustomerId || v.customerId === nextCustomerId)
      );
      if (!stillMatches) setVehicleId("");
    }
    if (appointmentId) {
      const stillMatches = appointments.some(
        (a) => a.id === appointmentId && (!nextCustomerId || a.customerId === nextCustomerId)
      );
      if (!stillMatches) setAppointmentId("");
    }
  };

  const handleSelectVehicle = (nextVehicleId: string) => {
    setVehicleId(nextVehicleId);
    const veh = vehicles.find((v) => v.id === nextVehicleId);
    if (veh?.customerId && !customerId) {
      setCustomerId(veh.customerId);
    }
  };

  const applyVatRate = (rate: number) => {
    const val = Number(amount.replace(",", "."));
    if (!Number.isFinite(val) || val <= 0) return;
    setVatAmount(includedVatFromGross(val, rate).toFixed(2));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = Number(amount.replace(",", "."));
    if (!Number.isFinite(value) || value <= 0) {
      setError("Introduz um valor superior a zero.");
      return;
    }
    const vatValue = type === "transfer" ? 0 : Number(vatAmount.replace(",", ".")) || 0;
    if (!Number.isFinite(vatValue) || vatValue < 0) {
      setError("O IVA tem de ser um número igual ou superior a zero.");
      return;
    }
    if (vatValue > value) {
      setError("O IVA não pode ser superior ao valor do movimento.");
      return;
    }
    if (type === "transfer") {
      if (!accountId || !transferToAccountId) {
        setError("Seleciona a conta de origem e a conta de destino.");
        return;
      }
      if (accountId === transferToAccountId) {
        setError("A conta de origem e destino têm de ser diferentes.");
        return;
      }
    }
    const occurredAtIso = workshopIsoFromWallTime(occurredAt, "12:00");
    if (!occurredAtIso) {
      setError("A data do movimento é inválida.");
      return;
    }
    setSubmitting(true);
    setError(null);
    const res = await createTransactionAction({
      type,
      occurredAt: occurredAtIso,
      amount: value,
      categoryId: type === "transfer" ? undefined : categoryId || undefined,
      bankAccountId: accountId || undefined,
      transferToAccountId: type === "transfer" ? transferToAccountId : undefined,
      customerId: type === "transfer" ? undefined : customerId || undefined,
      vehicleId: type === "transfer" ? undefined : vehicleId || undefined,
      appointmentId: type === "transfer" ? undefined : appointmentId || undefined,
      serviceCategory: type === "transfer" ? undefined : serviceCategory || undefined,
      jobTitle: type === "transfer" ? undefined : jobTitle || undefined,
      description: description || undefined,
      reference: reference || undefined,
      paymentMethod: method,
      vatAmount: vatValue,
    });
    setSubmitting(false);
    if (res.ok) {
      setFormOpen(false);
      setNotice("Movimento registado.");
      router.refresh();
    } else {
      setError(res.error ?? "Erro ao registar o movimento.");
    }
  };

  const handleReverse = async (id: string) => {
    setReversingId(id);
    setListError(null);
    setNotice(null);
    const res = await reverseTransactionAction(id);
    setReversingId(null);
    setConfirmReverseId(null);
    if (res.ok) {
      setNotice("Movimento eliminado (anulado).");
      router.refresh();
    } else {
      setListError(res.error ?? "Erro ao estornar o movimento.");
    }
  };

  const openEdit = (t: Transaction) => {
    setEditing(t);
    setEditDescription(t.description ?? "");
    setEditCategoryId(t.categoryId ?? "");
    setEditReference(t.reference ?? "");
    setEditCustomerId(t.customerId ?? "");
    setEditVehicleId(t.vehicleId ?? "");
    setEditAppointmentId(t.appointmentId ?? "");
    setEditServiceCategory(t.serviceCategory ?? "");
    setEditJobTitle(t.jobTitle ?? "");
    setEditMethod(t.paymentMethod ?? "bank_transfer");
    setEditError(null);
  };

  const submitEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSavingEdit(true);
    setEditError(null);
    const res = await updateTransactionAction(editing.id, {
      description: editDescription || null,
      categoryId: editCategoryId || null,
      reference: editReference || null,
      customerId: editCustomerId || null,
      vehicleId: editVehicleId || null,
      appointmentId: editAppointmentId || null,
      serviceCategory: editServiceCategory || null,
      jobTitle: editJobTitle || null,
      paymentMethod: editMethod,
    });
    setSavingEdit(false);
    if (res.ok) {
      setEditing(null);
      setNotice("Movimento atualizado.");
      router.refresh();
    } else {
      setEditError(res.error ?? "Erro ao atualizar o movimento.");
    }
  };

  const resetCategoryForm = () => {
    setEditingCategoryId(null);
    setCategoryName("");
    setCategoryKind("operational");
    setCategoryRecurring(false);
    setCategoryVat("");
    setCategoryError(null);
  };

  const openCategories = () => {
    resetCategoryForm();
    setCategoriesOpen(true);
  };

  const startEditCategory = (category: TransactionCategory) => {
    setEditingCategoryId(category.id);
    setCategoryName(category.name);
    setCategoryKind(category.kind);
    setCategoryRecurring(category.isRecurring);
    setCategoryVat(category.vatDefaultRate ? String(category.vatDefaultRate) : "");
    setCategoryError(null);
  };

  const submitCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = categoryName.trim();
    if (!name) {
      setCategoryError("Indica um nome para a categoria.");
      return;
    }
    const vat = Number(categoryVat.replace(",", "."));
    if (categoryVat.trim() && (!Number.isFinite(vat) || vat < 0)) {
      setCategoryError("O IVA tem de ser um número igual ou superior a zero.");
      return;
    }
    setCategorySaving(true);
    setCategoryError(null);
    const input = {
      name,
      kind: categoryKind,
      isRecurring: categoryRecurring,
      vatDefaultRate: categoryVat.trim() ? vat : undefined,
    };
    const res = editingCategoryId
      ? await updateCategoryAction(editingCategoryId, input)
      : await createCategoryAction(input);
    setCategorySaving(false);
    if (res.ok) {
      setNotice(editingCategoryId ? "Categoria atualizada." : "Categoria criada.");
      setListError(null);
      resetCategoryForm();
      router.refresh();
    } else {
      setCategoryError(res.error ?? "Erro ao guardar a categoria.");
    }
  };

  const toggleCategoryActive = async (category: TransactionCategory) => {
    setCategoryError(null);
    const res = await setCategoryActiveAction(
      category.id,
      category.active === false ? true : false
    );
    if (res.ok) {
      router.refresh();
    } else {
      setCategoryError(res.error ?? "Erro ao atualizar a categoria.");
    }
  };

  const loadMore = async () => {
    setLoadingMore(true);
    setListError(null);
    const res = await loadMoreMovementsAction(transactions.length);
    setLoadingMore(false);
    if (!res.ok || !res.transactions) {
      setListError(res.error ?? "Erro ao carregar movimentos.");
      return;
    }
    const incoming = res.transactions;
    setTransactions((prev) => {
      const seen = new Set(prev.map((t) => t.id));
      return [...prev, ...incoming.filter((t) => !seen.has(t.id))];
    });
    setHasMore(Boolean(res.hasMore));
  };

  const exportCsv = () => {
    const csv = buildTransactionsCsv(filtered);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `movimentos-xflow-${todayWorkshopDateKey()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/[0.04]">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight text-[#f1ede5]">Movimentos</h1>
          <p className="text-xs text-[#a9adae]">
            Livro de caixa — entradas, saídas, transferências entre contas e IVA dedutível.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <FinanceSubNav active="movements" />
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={openCategories}
              title="Gerir categorias contabilísticas"
            >
              <Settings2 className="h-3.5 w-3.5 mr-1" />
              <span>Gerir categorias</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={exportCsv}
              disabled={filtered.length === 0}
              title="Exportar movimentos carregados e filtrados para CSV"
            >
              <Download className="h-3.5 w-3.5 mr-1" />
              <span>CSV</span>
            </Button>
            <Button variant="primary" size="sm" onClick={openForm}>
              <Plus className="h-4 w-4 mr-1" />
              <span>Registar Movimento</span>
            </Button>
            <Link
              href={includeVoided ? "/finance/movements" : "/finance/movements?anulados=1"}
              aria-pressed={includeVoided}
              className="h-9 inline-flex items-center rounded-md border border-white/[0.08] px-3 text-xs font-semibold text-[#a9adae] hover:text-[#f7d46d] hover:border-[#d3a548]/40 transition-colors"
            >
              {includeVoided ? "Ocultar anulados" : "Mostrar anulados"}
            </Link>
          </div>
        </div>
      </div>

      {/* Feedback */}
      <div aria-live="polite">
        {notice && (
          <div
            role="status"
            className="rounded-md bg-[#142618] border border-[#68a46b]/30 px-4 py-2.5 text-xs text-[#68a46b]"
          >
            {notice}
          </div>
        )}
        {listError && (
          <div
            role="alert"
            className="rounded-md bg-[#2b1616] border border-[#c96a6a]/40 px-4 py-2.5 text-xs text-[#c96a6a]"
          >
            {listError}
          </div>
        )}
      </div>

      {/* Filtros + totais */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0c0f10] border border-white/[0.06] self-start overflow-x-auto">
            {(["all", "income", "expense", "transfer"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTypeFilter(t)}
                aria-pressed={typeFilter === t}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all whitespace-nowrap ${
                  typeFilter === t
                    ? "bg-[#1f1b14] text-[#f7d46d]"
                    : "text-[#8a9092] hover:text-[#f1ede5]"
                }`}
              >
                {t === "all"
                  ? "Todos"
                  : t === "income"
                    ? "Entradas"
                    : t === "expense"
                      ? "Saídas"
                      : "Transferências"}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <span className="text-[#68a46b]">
              Entradas: <span className="font-mono font-bold">{formatCurrency(totals.income)}</span>
            </span>
            <span className="text-[#c96a6a]">
              Saídas: <span className="font-mono font-bold">{formatCurrency(totals.expense)}</span>
            </span>
            <span className="text-[#a9adae]">
              IVA dedutível:{" "}
              <span className="font-mono font-bold text-[#f7d46d]">
                {formatCurrency(totals.vatDeductible)}
              </span>
            </span>
          </div>
        </div>

        {/* Barra de pesquisa e filtros avançados */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
          <div className="relative lg:col-span-2">
            <Search className="h-3.5 w-3.5 text-[#8a9092] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Pesquisar descrição, referência ou categoria…"
              className="h-9 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] placeholder-[#8a9092] outline-none pl-8 pr-3"
            />
          </div>

          <select
            aria-label="Filtrar por mês"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="h-9 rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-2.5"
          >
            <option value="all">Todos os meses</option>
            {monthOptions.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por categoria"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-9 rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-2.5"
          >
            <option value="all">Todas as categorias</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-2">
            <select
              aria-label="Filtrar por conta"
              value={accountFilter}
              onChange={(e) => setAccountFilter(e.target.value)}
              className="h-9 rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-2"
            >
              <option value="all">Todas as contas</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por origem"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as "all" | TransactionSourceType)}
              className="h-9 rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-2"
            >
              <option value="all">Todas origens</option>
              {Object.entries(SOURCE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Lista */}
      <div className="flex flex-col gap-2">
        {filtered.length === 0 && (
          <Card className="p-8 text-center text-xs text-[#8a9092]">
            Sem movimentos para este filtro. Regista a primeira entrada, despesa ou transferência.
          </Card>
        )}
        {filtered.map((t) => {
          const reverseState = movementReverseState(t);
          return (
          <Card
            key={t.id}
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-[#101314] border border-white/[0.06]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-sm ${
                  t.type === "income"
                    ? "bg-[#142618] text-[#68a46b]"
                    : t.type === "transfer"
                      ? "bg-[#1f1b14] text-[#f7d46d]"
                      : "bg-[#2b1616] text-[#c96a6a]"
                }`}
              >
                {t.type === "income" ? (
                  <ArrowDownLeft className="h-4 w-4" />
                ) : t.type === "transfer" ? (
                  <ArrowLeftRight className="h-4 w-4" />
                ) : (
                  <ArrowUpRight className="h-4 w-4" />
                )}
              </div>
              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-semibold text-[#f1ede5] truncate">
                    {t.description ??
                      t.jobTitle ??
                      t.categoryName ??
                      (t.type === "transfer" ? "Transferência entre contas" : "Movimento")}
                  </span>
                  {t.serviceCategory && (
                    <Badge variant="outline" className="text-[10px]">
                      {t.serviceCategory}
                    </Badge>
                  )}
                  {t.appointmentId && (
                    <Badge variant="gold" className="text-[10px]">
                      Calendário
                    </Badge>
                  )}
                  {reverseState === "reversal" && (
                    <Badge variant="outline" className="text-[10px]">
                      Estorno
                    </Badge>
                  )}
                  {reverseState === "reversed" && (
                    <Badge variant="outline" className="text-[10px]">
                      Estornado
                    </Badge>
                  )}
                </div>
                <span className="text-[10px] text-[#8a9092]">
                  {formatInvoiceDate(t.occurredAt)} ·{" "}
                  {t.type === "transfer" ? (
                    "Transferência"
                  ) : t.sourceType === "invoice_payment" && t.sourceId ? (
                    <Link
                      href={`/invoices/${t.sourceId}`}
                      className="text-[#d3a548] hover:text-[#f7d46d] hover:underline"
                    >
                      {SOURCE_LABELS[t.sourceType]}
                      {t.sourceLabel ? ` ${t.sourceLabel}` : ""}
                    </Link>
                  ) : (
                    SOURCE_LABELS[t.sourceType]
                  )}
                  {t.bankAccountName ? ` · ${t.bankAccountName}` : ""}
                  {t.transferToAccountName ? ` → ${t.transferToAccountName}` : ""}
                  {t.categoryName ? ` · ${t.categoryName}` : ""}
                  {t.customerName ? ` · ${t.customerName}` : ""}
                  {t.vehicleLabel ? ` · ${t.vehicleLabel}` : ""}
                  {t.reference ? ` · Ref: ${t.reference}` : ""}
                </span>
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 shrink-0">
              {t.vatAmount > 0 && t.type === "expense" && (
                <Badge variant="outline" className="text-[10px]">
                  IVA {formatCurrency(t.vatAmount)}
                </Badge>
              )}
              <span
                className={
                  "font-mono font-bold text-sm " +
                  (t.type === "income"
                    ? "text-[#68a46b]"
                    : t.type === "transfer"
                      ? "text-[#f7d46d]"
                      : "text-[#c96a6a]")
                }
              >
                {t.type === "income" ? "+" : t.type === "transfer" ? "⇄ " : "−"}
                {formatCurrency(t.amount)}
              </span>

              {canEditMovementMetadata(t) && (
                <button
                  type="button"
                  onClick={() => openEdit(t)}
                  className="p-1.5 rounded-md border border-white/[0.08] text-[#8a9092] hover:text-[#f7d46d] hover:border-[#d3a548]/40 transition-colors"
                  title="Editar metadados do movimento"
                  aria-label="Editar movimento"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              )}

              {reverseState === "reversible" && (confirmReverseId === t.id ? (
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleReverse(t.id)}
                    disabled={reversingId === t.id}
                  >
                    <span>{reversingId === t.id ? "…" : "Confirmar eliminação"}</span>
                  </Button>
                  <button
                    type="button"
                    onClick={() => setConfirmReverseId(null)}
                    className="p-1.5 rounded-md text-[#8a9092] hover:text-[#f1ede5]"
                    aria-label="Cancelar eliminação"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReverseId(t.id)}
                  className="p-1.5 rounded-md border border-white/[0.08] text-[#8a9092] hover:text-[#f7d46d] hover:border-[#d3a548]/40 transition-colors"
                  title="Eliminar movimento (anula com registo inverso)"
                  aria-label="Eliminar movimento"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              ))}
            </div>
          </Card>
          );
        })}
        {hasMore && (
          <div className="flex justify-center pt-2">
            <Button variant="outline" size="sm" onClick={loadMore} disabled={loadingMore}>
              <span>{loadingMore ? "A carregar…" : "Carregar mais"}</span>
            </Button>
          </div>
        )}
      </div>

      {/* Modal de registo */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Registar movimento"
            className="w-full max-w-md rounded-[16px] bg-[#101314] border border-white/[0.1] shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between p-5 border-b border-white/[0.08]">
              <span className="text-sm font-bold text-[#f1ede5]">Registar Movimento</span>
              <button
                onClick={() => setFormOpen(false)}
                className="p-1.5 rounded-md text-[#8a9092] hover:text-[#f1ede5] hover:bg-white/[0.06]"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={submit} className="flex flex-col gap-4 p-5">
              <div className="grid grid-cols-3 gap-2">
                {(["expense", "income", "transfer"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => handleTypeChange(t)}
                    className={`rounded-md border px-2.5 py-2.5 text-xs font-semibold transition-all ${
                      type === t
                        ? t === "expense"
                          ? "border-[#c96a6a]/50 bg-[#2b1616] text-[#c96a6a]"
                          : t === "income"
                            ? "border-[#68a46b]/50 bg-[#142618] text-[#68a46b]"
                            : "border-[#d3a548]/50 bg-[#1f1b14] text-[#f7d46d]"
                        : "border-white/[0.08] bg-[#0c0f10] text-[#8a9092]"
                    }`}
                  >
                    {t === "expense" ? "Saída" : t === "income" ? "Entrada" : "Transferência"}
                  </button>
                ))}
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="mv-amount"
                  className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                >
                  Valor total do movimento (€)
                </label>
                <input
                  id="mv-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0,00"
                  className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] placeholder-[#8a9092] outline-none px-3 font-mono"
                />
              </div>

              {type !== "transfer" && (
                <>
                  {appointments.length > 0 && (
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="mv-appt"
                        className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                      >
                        Trabalho do Calendário (opcional)
                      </label>
                      <select
                        id="mv-appt"
                        value={appointmentId}
                        onChange={(e) => handleSelectAppointment(e.target.value)}
                        className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-3"
                      >
                        <option value="">— Sem marcação associada —</option>
                        {filteredAppointments.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.date} · {a.serviceTitle} · {a.customerName} ({a.vehicleLabel})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="mv-service-cat"
                        className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                      >
                        Categoria do Serviço
                      </label>
                      <select
                        id="mv-service-cat"
                        value={serviceCategory}
                        onChange={(e) => setServiceCategory(e.target.value)}
                        className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-3"
                      >
                        <option value="">— Opcional —</option>
                        {SERVICE_CATEGORY_OPTIONS.map((sc) => (
                          <option key={sc} value={sc}>
                            {sc}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="mv-job"
                        className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                      >
                        Trabalho realizado
                      </label>
                      <input
                        id="mv-job"
                        list="mv-job-options"
                        type="text"
                        value={jobTitle}
                        onChange={(e) => {
                          setJobTitle(e.target.value);
                          if (!serviceCategory) {
                            const inferred = inferServiceCategoryFromTitle(e.target.value);
                            if (inferred) setServiceCategory(inferred);
                          }
                        }}
                        placeholder="Ex.: Full PPF"
                        className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] placeholder-[#8a9092] outline-none px-3"
                      />
                      <datalist id="mv-job-options">
                        {WORKSHOP_JOB_OPTIONS.map((job) => (
                          <option key={job} value={job} />
                        ))}
                      </datalist>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="mv-customer"
                        className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                      >
                        Cliente
                      </label>
                      <select
                        id="mv-customer"
                        value={customerId}
                        onChange={(e) => handleSelectCustomer(e.target.value)}
                        className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-3"
                      >
                        <option value="">— Sem cliente —</option>
                        {customers.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="mv-vehicle"
                        className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                      >
                        Viatura
                      </label>
                      <select
                        id="mv-vehicle"
                        value={vehicleId}
                        onChange={(e) => handleSelectVehicle(e.target.value)}
                        className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-3"
                      >
                        <option value="">— Sem viatura —</option>
                        {filteredVehicles.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="mv-cat"
                      className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                    >
                      Categoria contabilística
                    </label>
                    <select
                      id="mv-cat"
                      value={categoryId}
                      onChange={(e) => setCategoryId(e.target.value)}
                      className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-3"
                    >
                      <option value="">— Sem categoria —</option>
                      {categories.filter((c) => c.active !== false).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="mv-desc"
                    className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                  >
                    Descrição
                  </label>
                  <input
                    id="mv-desc"
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={
                      type === "transfer" ? "Ex.: Reforço de caixa" : "Ex.: Combustível frotas"
                    }
                    className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] placeholder-[#8a9092] outline-none px-3"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="mv-ref"
                    className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                  >
                    Referência (opcional)
                  </label>
                  <input
                    id="mv-ref"
                    type="text"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="Nº fatura / doc"
                    className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] placeholder-[#8a9092] outline-none px-3 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="mv-date"
                    className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                  >
                    Data
                  </label>
                  <input
                    id="mv-date"
                    type="date"
                    value={occurredAt}
                    onChange={(e) => setOccurredAt(e.target.value)}
                    className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-3 font-mono"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="mv-method"
                    className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                  >
                    Método
                  </label>
                  <select
                    id="mv-method"
                    value={method}
                    onChange={(e) => setMethod(e.target.value)}
                    className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-3"
                  >
                    {METHOD_OPTIONS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="mv-account"
                    className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                  >
                    {type === "transfer" ? "Conta de origem" : "Conta"}
                  </label>
                  <select
                    id="mv-account"
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-3"
                  >
                    {type !== "transfer" && <option value="">— Sem conta —</option>}
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>

                {type === "transfer" ? (
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="mv-account-to"
                      className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                    >
                      Conta de destino
                    </label>
                    <select
                      id="mv-account-to"
                      value={transferToAccountId}
                      onChange={(e) => setTransferToAccountId(e.target.value)}
                      className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-3"
                    >
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="mv-vat"
                        className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                      >
                        IVA (€)
                      </label>
                      <div className="flex items-center gap-1">
                        {VAT_RATES.map((rate) => (
                          <button
                            key={rate}
                            type="button"
                            onClick={() => applyVatRate(rate)}
                            className="px-1.5 py-0.5 rounded bg-white/[0.06] hover:bg-[#1f1b14] text-[10px] text-[#a9adae] hover:text-[#f7d46d] transition-colors"
                          >
                            {rate}%
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      id="mv-vat"
                      type="number"
                      step="0.01"
                      min="0"
                      value={vatAmount}
                      onChange={(e) => setVatAmount(e.target.value)}
                      placeholder="0,00"
                      className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] placeholder-[#8a9092] outline-none px-3 font-mono"
                    />
                  </div>
                )}
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-md bg-[#2b1616] border border-[#c96a6a]/40 px-3 py-2 text-xs text-[#c96a6a]"
                >
                  {error}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setFormOpen(false)}>
                  <span>Cancelar</span>
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={submitting}>
                  <span>{submitting ? "A registar…" : "Registar"}</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de edição */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Editar movimento"
            className="w-full max-w-md rounded-[16px] bg-[#101314] border border-white/[0.1] shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between p-5 border-b border-white/[0.08]">
              <span className="text-sm font-bold text-[#f1ede5]">Editar movimento</span>
              <button
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-md text-[#8a9092] hover:text-[#f1ede5] hover:bg-white/[0.06]"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={submitEdit} className="flex flex-col gap-4 p-5">
              <p className="text-[11px] text-[#8a9092]">
                Valor, data, tipo e conta não são editáveis. Para os alterar, elimina e regista de
                novo.
              </p>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="edit-desc"
                  className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                >
                  Descrição
                </label>
                <input
                  id="edit-desc"
                  type="text"
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  placeholder="Ex.: Combustível frotas"
                  className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] placeholder-[#8a9092] outline-none px-3"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="edit-cat"
                  className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                >
                  Categoria contabilística
                </label>
                <select
                  id="edit-cat"
                  value={editCategoryId}
                  onChange={(e) => setEditCategoryId(e.target.value)}
                  className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-3"
                >
                  <option value="">— Sem categoria —</option>
                  {categories.filter((c) => c.active !== false).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="edit-ref"
                  className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                >
                  Referência (opcional)
                </label>
                <input
                  id="edit-ref"
                  type="text"
                  value={editReference}
                  onChange={(e) => setEditReference(e.target.value)}
                  placeholder="Nº fatura / doc"
                  className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] placeholder-[#8a9092] outline-none px-3 font-mono"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="edit-method"
                  className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                >
                  Método
                </label>
                <select
                  id="edit-method"
                  value={editMethod}
                  onChange={(e) => setEditMethod(e.target.value)}
                  className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-3"
                >
                  {METHOD_OPTIONS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              {editing.type !== "transfer" && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="edit-customer"
                        className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                      >
                        Cliente
                      </label>
                      <select
                        id="edit-customer"
                        value={editCustomerId}
                        onChange={(e) => setEditCustomerId(e.target.value)}
                        className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-3"
                      >
                        <option value="">— Sem cliente —</option>
                        {customers.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="edit-vehicle"
                        className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                      >
                        Viatura
                      </label>
                      <select
                        id="edit-vehicle"
                        value={editVehicleId}
                        onChange={(e) => setEditVehicleId(e.target.value)}
                        className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-3"
                      >
                        <option value="">— Sem viatura —</option>
                        {vehicles
                          .filter((v) => !editCustomerId || v.customerId === editCustomerId)
                          .map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.label}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="edit-appt"
                      className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                    >
                      Marcação
                    </label>
                    <select
                      id="edit-appt"
                      value={editAppointmentId}
                      onChange={(e) => setEditAppointmentId(e.target.value)}
                      className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-3"
                    >
                      <option value="">— Sem marcação —</option>
                      {appointments
                        .filter((a) => {
                          if (editCustomerId && a.customerId !== editCustomerId) return false;
                          if (editVehicleId && a.vehicleId !== editVehicleId) return false;
                          return true;
                        })
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.date} · {a.serviceTitle} · {a.customerName} ({a.vehicleLabel})
                          </option>
                        ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="edit-service-cat"
                        className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                      >
                        Categoria do Serviço
                      </label>
                      <select
                        id="edit-service-cat"
                        value={editServiceCategory}
                        onChange={(e) => setEditServiceCategory(e.target.value)}
                        className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-3"
                      >
                        <option value="">— Opcional —</option>
                        {SERVICE_CATEGORY_OPTIONS.map((sc) => (
                          <option key={sc} value={sc}>
                            {sc}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="edit-job"
                        className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                      >
                        Trabalho realizado
                      </label>
                      <input
                        id="edit-job"
                        list="edit-job-options"
                        type="text"
                        value={editJobTitle}
                        onChange={(e) => setEditJobTitle(e.target.value)}
                        placeholder="Ex.: Full PPF"
                        className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] placeholder-[#8a9092] outline-none px-3"
                      />
                      <datalist id="edit-job-options">
                        {WORKSHOP_JOB_OPTIONS.map((job) => (
                          <option key={job} value={job} />
                        ))}
                      </datalist>
                    </div>
                  </div>
                </>
              )}

              {editError && (
                <div
                  role="alert"
                  className="rounded-md bg-[#2b1616] border border-[#c96a6a]/40 px-3 py-2 text-xs text-[#c96a6a]"
                >
                  {editError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setEditing(null)}>
                  <span>Cancelar</span>
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={savingEdit}>
                  <span>{savingEdit ? "A guardar…" : "Guardar"}</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de categorias */}
      {categoriesOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Gerir categorias"
            className="w-full max-w-lg rounded-[16px] bg-[#101314] border border-white/[0.1] shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between p-5 border-b border-white/[0.08]">
              <span className="text-sm font-bold text-[#f1ede5]">Gerir categorias</span>
              <button
                onClick={() => setCategoriesOpen(false)}
                className="p-1.5 rounded-md text-[#8a9092] hover:text-[#f1ede5] hover:bg-white/[0.06]"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={submitCategory}
              className="flex flex-col gap-3 p-5 border-b border-white/[0.08]"
            >
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="cat-name"
                  className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                >
                  Nome
                </label>
                <input
                  id="cat-name"
                  type="text"
                  value={categoryName}
                  onChange={(e) => setCategoryName(e.target.value)}
                  placeholder="Ex.: Combustível frotas"
                  className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] placeholder-[#8a9092] outline-none px-3"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="cat-kind"
                    className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                  >
                    Tipo
                  </label>
                  <select
                    id="cat-kind"
                    value={categoryKind}
                    onChange={(e) =>
                      setCategoryKind(e.target.value as TransactionCategory["kind"])
                    }
                    className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-3"
                  >
                    {CATEGORY_KIND_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="cat-vat"
                    className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                  >
                    IVA % (opcional)
                  </label>
                  <input
                    id="cat-vat"
                    type="number"
                    step="0.01"
                    min="0"
                    value={categoryVat}
                    onChange={(e) => setCategoryVat(e.target.value)}
                    placeholder="23"
                    className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] placeholder-[#8a9092] outline-none px-3 font-mono"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-[#a9adae]">
                <input
                  type="checkbox"
                  checked={categoryRecurring}
                  onChange={(e) => setCategoryRecurring(e.target.checked)}
                  className="h-4 w-4 rounded border-white/[0.12] bg-[#0c0f10] accent-[#d3a548]"
                />
                <span>Recorrente</span>
              </label>

              {categoryError && (
                <div
                  role="alert"
                  className="rounded-md bg-[#2b1616] border border-[#c96a6a]/40 px-3 py-2 text-xs text-[#c96a6a]"
                >
                  {categoryError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                {editingCategoryId && (
                  <Button type="button" variant="outline" size="sm" onClick={resetCategoryForm}>
                    <span>Cancelar edição</span>
                  </Button>
                )}
                <Button type="submit" variant="primary" size="sm" disabled={categorySaving}>
                  <span>
                    {categorySaving
                      ? "A guardar…"
                      : editingCategoryId
                        ? "Guardar alterações"
                        : "Criar categoria"}
                  </span>
                </Button>
              </div>
            </form>

            <div className="flex flex-col gap-2 p-5">
              {categories.length === 0 && (
                <p className="text-xs text-[#8a9092]">Ainda não existem categorias.</p>
              )}
              {categories.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-3 rounded-md border border-white/[0.06] bg-[#0c0f10] px-3 py-2"
                >
                  <div className="flex flex-col min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-[#f1ede5] truncate">{c.name}</span>
                      {c.active === false && (
                        <Badge variant="outline" className="text-[10px]">
                          Inativa
                        </Badge>
                      )}
                    </div>
                    <span className="text-[10px] text-[#8a9092]">
                      {CATEGORY_KIND_LABELS[c.kind]}
                      {c.isRecurring ? " · Recorrente" : ""}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditCategory(c)}
                      className="p-1.5 rounded-md border border-white/[0.08] text-[#8a9092] hover:text-[#f7d46d] hover:border-[#d3a548]/40 transition-colors"
                      title="Editar categoria"
                      aria-label="Editar categoria"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleCategoryActive(c)}
                      className="p-1.5 rounded-md border border-white/[0.08] text-[#8a9092] hover:text-[#f7d46d] hover:border-[#d3a548]/40 transition-colors"
                      title={c.active === false ? "Reativar categoria" : "Desativar categoria"}
                      aria-label={c.active === false ? "Reativar categoria" : "Desativar categoria"}
                    >
                      {c.active === false ? (
                        <RotateCcw className="h-3.5 w-3.5" />
                      ) : (
                        <Power className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
