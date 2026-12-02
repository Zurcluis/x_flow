"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  Repeat,
  AlertTriangle,
  ArrowRight,
  Receipt,
  Clock,
  Landmark,
  Banknote,
  Smartphone,
  Pencil,
  Plus,
  Trash2,
  X,
  BarChart3,
  Scale,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatCurrency } from "@/lib/formatting";
import {
  buildCashPosition,
  buildInvoiceReceivables,
  formatInvoiceDate,
  isInvoiceOpenOverdue,
} from "@/domains/finance/presentation";
import { todayWorkshopDateKey } from "@/domains/calendar/datetime";
import {
  createBankAccountAction,
  deleteBankAccountAction,
  generateRecurringAction,
  updateBankAccountAction,
  updateBankAccountBalanceAction,
} from "@/app/actions/finance";
import type {
  BankAccount,
  Invoice,
  RecurringRule,
  Transaction,
  TreasuryAnalytics,
  TreasurySummary,
} from "@/domains/finance/types";

const SOURCE_LABELS: Record<Transaction["sourceType"], string> = {
  manual: "Manual",
  invoice_payment: "Cobrança",
  recurring: "Recorrente",
  import: "Importado",
  tax_payment: "Imposto",
};

const ACCOUNT_KIND_LABELS: Record<BankAccount["kind"], string> = {
  bank: "Banco",
  cash: "Caixa",
  mbway: "MB WAY",
};

export function FinanceSubNav({
  active,
}: {
  active: "dashboard" | "invoices" | "movements" | "recurring";
}) {
  const items: Array<{ id: string; label: string; href: string }> = [
    { id: "dashboard", label: "Dashboard", href: "/finance" },
    { id: "invoices", label: "Faturação", href: "/invoices" },
    { id: "movements", label: "Movimentos", href: "/finance/movements" },
    { id: "recurring", label: "Recorrentes", href: "/finance/recurring" },
  ];
  return (
    <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0c0f10] border border-white/[0.06] self-start overflow-x-auto">
      {items.map((i) => (
        <Link
          key={i.id}
          href={i.href}
          aria-current={active === i.id ? "page" : undefined}
          className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all whitespace-nowrap ${
            active === i.id
              ? "bg-[#1f1b14] text-[#f7d46d]"
              : "text-[#8a9092] hover:text-[#f1ede5]"
          }`}
        >
          {i.label}
        </Link>
      ))}
    </div>
  );
}

function AccountIcon({ kind }: { kind: BankAccount["kind"] }) {
  if (kind === "cash") return <Banknote className="h-4 w-4 text-[#68a46b]" />;
  if (kind === "mbway") return <Smartphone className="h-4 w-4 text-[#f7d46d]" />;
  return <Landmark className="h-4 w-4 text-[#d3a548]" />;
}

export function FinanceView({
  summary,
  analytics,
  accounts,
  recentTransactions,
  recurring,
  invoices,
}: {
  summary: TreasurySummary;
  analytics: TreasuryAnalytics;
  accounts: BankAccount[];
  recentTransactions: Transaction[];
  recurring: RecurringRule[];
  invoices: Invoice[];
}) {
  const router = useRouter();
  const [generating, setGenerating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Edit initial balance modal
  const [editingBalanceAccount, setEditingBalanceAccount] = useState<BankAccount | null>(null);
  const [balanceInput, setBalanceInput] = useState("");
  const [savingBalance, setSavingBalance] = useState(false);

  // Edit account data modal
  const [editingAccount, setEditingAccount] = useState<BankAccount | null>(null);
  const [accountName, setAccountName] = useState("");
  const [accountKind, setAccountKind] = useState<BankAccount["kind"]>("bank");
  const [accountIban, setAccountIban] = useState("");
  const [accountBic, setAccountBic] = useState("");
  const [accountError, setAccountError] = useState<string | null>(null);
  const [savingAccount, setSavingAccount] = useState(false);

  // Delete account confirmation
  const [confirmDeleteAccountId, setConfirmDeleteAccountId] = useState<string | null>(null);
  const [deletingAccountId, setDeletingAccountId] = useState<string | null>(null);

  // New account modal
  const [newAccOpen, setNewAccOpen] = useState(false);
  const [newAccName, setNewAccName] = useState("");
  const [newAccKind, setNewAccKind] = useState<BankAccount["kind"]>("bank");
  const [newAccIban, setNewAccIban] = useState("");
  const [newAccBalance, setNewAccBalance] = useState("0");
  const [savingNewAcc, setSavingNewAcc] = useState(false);

  const today = todayWorkshopDateKey();

  const receivables = buildInvoiceReceivables(invoices, today);
  const cashPosition = buildCashPosition({
    cashNow: summary.currentBalance,
    receivableTotal: receivables.receivable.total,
    remainingFixedCosts: analytics.remainingFixedCostsThisMonth,
  });
  const fixedCosts = summary.recurringMonthlyExpenseNet;
  const marginAfterFixedCosts = summary.monthBilledNet - fixedCosts;
  const overdue = invoices.filter((i) => isInvoiceOpenOverdue(i, today));

  const maxMonthlyBar = Math.max(
    ...analytics.monthlySeries.flatMap((m) => [m.income, m.expense]),
    1
  );
  const maxCategoryBar = Math.max(
    ...analytics.expenseByCategory.map((c) => c.total),
    1
  );

  const handleGeneratePending = async () => {
    setGenerating(true);
    setError(null);
    setNotice(null);
    const res = await generateRecurringAction();
    setGenerating(false);
    if (res.ok) {
      setNotice(
        res.generated && res.generated > 0
          ? `${res.generated} movimento(s) recorrente(s) lançado(s).`
          : "Não havia movimentos recorrentes pendentes."
      );
      router.refresh();
    } else {
      setError(res.error ?? "Erro ao lançar rubricas recorrentes.");
    }
  };

  const openEditBalance = (acc: BankAccount) => {
    setEditingBalanceAccount(acc);
    setBalanceInput(acc.initialBalance.toFixed(2));
    setError(null);
  };

  const submitEditBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBalanceAccount) return;
    const val = Number(balanceInput.replace(",", "."));
    if (!Number.isFinite(val) || val < 0) {
      setError("O saldo inicial tem de ser igual ou superior a zero.");
      return;
    }
    setSavingBalance(true);
    setError(null);
    const res = await updateBankAccountBalanceAction(editingBalanceAccount.id, val);
    setSavingBalance(false);
    if (res.ok) {
      setEditingBalanceAccount(null);
      setNotice(`Saldo inicial de "${editingBalanceAccount.name}" atualizado.`);
      router.refresh();
    } else {
      setError(res.error ?? "Erro ao atualizar saldo.");
    }
  };

  const openEditAccount = (acc: BankAccount) => {
    setEditingAccount(acc);
    setAccountName(acc.name);
    setAccountKind(acc.kind);
    setAccountIban(acc.iban ?? "");
    setAccountBic(acc.bic ?? "");
    setAccountError(null);
    setError(null);
  };

  const submitEditAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAccount) return;
    setSavingAccount(true);
    setAccountError(null);
    const res = await updateBankAccountAction(editingAccount.id, {
      name: accountName.trim(),
      kind: accountKind,
      iban: accountIban.trim() || null,
      bic: accountBic.trim() || null,
    });
    setSavingAccount(false);
    if (res.ok) {
      setEditingAccount(null);
      setNotice("Conta atualizada.");
      router.refresh();
    } else {
      setAccountError(res.error ?? "Erro ao atualizar conta.");
    }
  };

  const handleDeleteAccount = async (acc: BankAccount) => {
    setDeletingAccountId(acc.id);
    setError(null);
    setNotice(null);
    const res = await deleteBankAccountAction(acc.id);
    setDeletingAccountId(null);
    setConfirmDeleteAccountId(null);
    if (res.ok) {
      setNotice("Conta eliminada.");
      router.refresh();
    } else {
      setError(res.error ?? "Erro ao eliminar conta.");
    }
  };

  const submitNewAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAccName.trim()) {
      setError("O nome da conta é obrigatório.");
      return;
    }
    const val = Number(newAccBalance.replace(",", ".")) || 0;
    if (!Number.isFinite(val) || val < 0) {
      setError("O saldo inicial tem de ser igual ou superior a zero.");
      return;
    }
    setSavingNewAcc(true);
    setError(null);
    const res = await createBankAccountAction({
      name: newAccName.trim(),
      kind: newAccKind,
      iban: newAccIban.trim() || undefined,
      initialBalance: val,
    });
    setSavingNewAcc(false);
    if (res.ok) {
      setNewAccOpen(false);
      setNewAccName("");
      setNewAccIban("");
      setNewAccBalance("0");
      setNotice("Conta adicionada com sucesso.");
      router.refresh();
    } else {
      setError(res.error ?? "Erro ao criar conta.");
    }
  };

  return (
    <div className="flex flex-col gap-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/[0.04]">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight text-[#f1ede5]">Finanças</h1>
          <p className="text-xs text-[#a9adae]">
            Gestão financeira da empresa — tesouraria, contas, faturação, despesas e apuramento de IVA.
          </p>
        </div>
        <FinanceSubNav active="dashboard" />
      </div>

      {/* Feedback */}
      <div aria-live="polite" className="flex flex-col gap-2">
        {notice && (
          <div
            role="status"
            className="rounded-md bg-[#142618] border border-[#68a46b]/30 px-4 py-2.5 text-xs text-[#68a46b]"
          >
            {notice}
          </div>
        )}
        {error && !editingBalanceAccount && !editingAccount && !newAccOpen && (
          <div
            role="alert"
            className="rounded-md bg-[#2b1616] border border-[#c96a6a]/40 px-4 py-2.5 text-xs text-[#c96a6a]"
          >
            {error}
          </div>
        )}
      </div>

      {/* Aviso explícito de recorrentes pendentes (substitui geração silenciosa) */}
      {analytics.pendingRecurringCount > 0 && (
        <div
          role="status"
          className="rounded-lg bg-[#1f1b14] border border-[#d3a548]/30 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 text-xs text-[#f7d46d]">
            <Repeat className="h-4 w-4 shrink-0" />
            <span>
              Existem <strong>{analytics.pendingRecurringCount}</strong> rubrica(s) recorrente(s) vencida(s) por lançar (
              <span className="font-mono">{formatCurrency(analytics.pendingRecurringTotal)}</span>).
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/finance/recurring"
              className="text-[11px] font-semibold text-[#a9adae] hover:text-[#f1ede5] px-2 py-1"
            >
              Rever regras
            </Link>
            <Button
              variant="primary"
              size="sm"
              onClick={handleGeneratePending}
              disabled={generating}
            >
              <span>{generating ? "A lançar…" : "Lançar vencidas agora"}</span>
            </Button>
          </div>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card
          className="p-4 flex flex-col justify-between"
          title="Saldo atual + recebíveis (pendentes e vencidos, com IVA) − custos fixos restantes deste mês (com IVA). Só conta ocorrências deste mês; pode não refletir rubricas pagas manualmente. Exclui custos variáveis e o IVA a entregar ao Estado."
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#a9adae]">Saldo Estimado</span>
            <Wallet className="h-4 w-4 text-[#d3a548]" />
          </div>
          <div className="mt-2">
            <span className="text-2xl font-bold font-mono text-[#f1ede5]">
              {formatCurrency(summary.currentBalance)}
            </span>
            <span className="block text-[11px] text-[#a9adae] mt-0.5">
              com recebíveis:{" "}
              <span className="font-mono text-[#f1ede5]">
                {formatCurrency(cashPosition.withReceivables)}
              </span>
            </span>
            <span
              className={
                "block text-[11px] mt-0.5 " +
                (cashPosition.afterFixedCosts >= 0
                  ? "text-[#f1ede5]"
                  : "text-[#c96a6a] font-semibold")
              }
            >
              após custos fixos:{" "}
              <span className="font-mono">{formatCurrency(cashPosition.afterFixedCosts)}</span>
            </span>
          </div>
        </Card>

        <Card className="p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#a9adae]">Entradas (Mês)</span>
            <TrendingUp className="h-4 w-4 text-[#68a46b]" />
          </div>
          <div className="mt-2">
            <span className="text-2xl font-bold font-mono text-[#68a46b]">
              {formatCurrency(summary.monthIncome)}
            </span>
            <span className="block text-[11px] text-[#a9adae] mt-0.5">
              faturado líquido (s/IVA): {formatCurrency(summary.monthBilledNet)}
            </span>
          </div>
        </Card>

        <Card className="p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#a9adae]">Saídas (Mês)</span>
            <TrendingDown className="h-4 w-4 text-[#c96a6a]" />
          </div>
          <div className="mt-2">
            <span className="text-2xl font-bold font-mono text-[#c96a6a]">
              {formatCurrency(summary.monthExpense)}
            </span>
            <span className="block text-[11px] text-[#a9adae] mt-0.5">
              saldo do mês: {formatCurrency(summary.monthNet)}
            </span>
          </div>
        </Card>

        <Card
          className="p-4 flex flex-col justify-between"
          title="Média mensal líquida de IVA das rubricas ativas. A margem é antes de custos variáveis (materiais, subcontratados, combustível)."
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#a9adae]">Custos Fixos Médios</span>
            <Repeat className="h-4 w-4 text-[#f7d46d]" />
          </div>
          <div className="mt-2">
            <span className="text-2xl font-bold font-mono text-[#f7d46d]">
              {formatCurrency(fixedCosts)}
            </span>
            <span
              className={
                "block text-[11px] mt-0.5 " +
                (marginAfterFixedCosts >= 0 ? "text-[#68a46b]" : "text-[#c96a6a] font-semibold")
              }
            >
              {marginAfterFixedCosts >= 0 ? "+" : ""}
              {formatCurrency(marginAfterFixedCosts)} de margem s/ custos fixos
            </span>
          </div>
        </Card>
      </div>

      {/* Contas Bancárias & Caixa */}
      <Card className="p-5 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="text-sm font-bold text-[#f1ede5]">Contas & Tesouraria</span>
            <p className="text-[11px] text-[#8a9092]">
              Define o saldo inicial de cada conta para acompanhar o saldo real por banco/caixa.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setError(null);
              setNewAccOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5 mr-1" />
            <span>Nova Conta</span>
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {accounts.map((acc) => (
            <div
              key={acc.id}
              className="rounded-md bg-[#0c0f10] border border-white/[0.06] p-3.5 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <AccountIcon kind={acc.kind} />
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-semibold text-[#f1ede5] truncate">
                      {acc.name}
                    </span>
                    <span className="text-[10px] text-[#8a9092] truncate">
                      {ACCOUNT_KIND_LABELS[acc.kind]}
                      {acc.iban ? ` · ${acc.iban}` : ""}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    onClick={() => openEditBalance(acc)}
                    className="p-1.5 rounded-md text-[#8a9092] hover:text-[#f7d46d] hover:bg-white/[0.05] transition-colors"
                    title="Ajustar saldo inicial"
                    aria-label={`Ajustar saldo inicial de ${acc.name}`}
                  >
                    <Wallet className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => openEditAccount(acc)}
                    className="p-1.5 rounded-md text-[#8a9092] hover:text-[#f7d46d] hover:bg-white/[0.05] transition-colors"
                    title="Editar dados da conta"
                    aria-label={`Editar dados de ${acc.name}`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => {
                      setConfirmDeleteAccountId(acc.id);
                      setError(null);
                    }}
                    className="p-1.5 rounded-md text-[#8a9092] hover:text-[#c96a6a] hover:bg-[#c96a6a]/10 transition-colors"
                    title="Eliminar conta"
                    aria-label={`Eliminar conta ${acc.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-[10px] text-[#8a9092]">
                  Inicial: {formatCurrency(acc.initialBalance)}
                </span>
                <span className="font-mono text-base font-bold text-[#f1ede5]">
                  {formatCurrency(acc.currentBalance ?? acc.initialBalance)}
                </span>
              </div>
              {confirmDeleteAccountId === acc.id && (
                <div className="rounded-md bg-[#2b1616]/60 border border-[#c96a6a]/30 p-2.5 flex flex-col gap-2">
                  <span className="text-[11px] text-[#c96a6a]">
                    Eliminar &quot;{acc.name}&quot;? Esta ação não pode ser anulada.
                  </span>
                  <div className="flex items-center justify-end gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setConfirmDeleteAccountId(null)}
                      disabled={deletingAccountId === acc.id}
                    >
                      <span>Cancelar</span>
                    </Button>
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      onClick={() => handleDeleteAccount(acc)}
                      disabled={deletingAccountId === acc.id}
                    >
                      <span>{deletingAccountId === acc.id ? "A eliminar…" : "Eliminar"}</span>
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>

      {/* Evolução Mensal + IVA & Categorias */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-[#d3a548]" />
              <span className="text-sm font-bold text-[#f1ede5]">
                Evolução de Caixa (6 meses)
              </span>
            </div>
            <div className="flex items-center gap-3 text-[10px] text-[#8a9092]">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#68a46b]" /> Entradas
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#c96a6a]" /> Saídas
              </span>
            </div>
          </div>

          <div className="grid grid-cols-6 gap-2 items-end h-36 pt-2">
            {analytics.monthlySeries.map((m) => {
              const incH = Math.round((m.income / maxMonthlyBar) * 100);
              const expH = Math.round((m.expense / maxMonthlyBar) * 100);
              return (
                <div
                  key={m.monthKey}
                  className="flex flex-col items-center gap-1.5 h-full justify-end"
                  title={`${m.label}: +${formatCurrency(m.income)} / -${formatCurrency(m.expense)}`}
                >
                  <div className="flex items-end gap-1 w-full justify-center flex-1">
                    <div
                      className="w-3 rounded-t bg-[#68a46b]/80 transition-all"
                      style={{ height: `${Math.max(incH, m.income > 0 ? 6 : 2)}%` }}
                    />
                    <div
                      className="w-3 rounded-t bg-[#c96a6a]/80 transition-all"
                      style={{ height: `${Math.max(expH, m.expense > 0 ? 6 : 2)}%` }}
                    />
                  </div>
                  <span className="text-[10px] uppercase text-[#8a9092]">{m.label}</span>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Scale className="h-4 w-4 text-[#d3a548]" />
              <span className="text-sm font-bold text-[#f1ede5]">
                Apuramento de IVA ({analytics.quarterVat.quarterLabel})
              </span>
            </div>
            <Badge variant="outline" className="text-[10px]">
              Estimativa gerencial
            </Badge>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-md bg-[#0c0f10] border border-white/[0.06] p-3">
              <span className="text-[10px] text-[#8a9092] block">IVA Liquidado (Faturas)</span>
              <span className="font-mono text-sm font-bold text-[#f1ede5] mt-1 block">
                {formatCurrency(analytics.quarterVat.outputVat)}
              </span>
            </div>
            <div className="rounded-md bg-[#0c0f10] border border-white/[0.06] p-3">
              <span className="text-[10px] text-[#8a9092] block">IVA Dedutível (Despesas)</span>
              <span className="font-mono text-sm font-bold text-[#68a46b] mt-1 block">
                {formatCurrency(analytics.quarterVat.deductibleVat)}
              </span>
            </div>
            <div className="rounded-md bg-[#0c0f10] border border-white/[0.06] p-3">
              <span className="text-[10px] text-[#8a9092] block">
                {analytics.quarterVat.netVat >= 0 ? "A entregar" : "A recuperar"}
              </span>
              <span
                className={
                  "font-mono text-sm font-bold mt-1 block " +
                  (analytics.quarterVat.netVat >= 0 ? "text-[#f7d46d]" : "text-[#68a46b]")
                }
              >
                {formatCurrency(Math.abs(analytics.quarterVat.netVat))}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <span className="text-[11px] font-semibold text-[#a9adae]">
              Despesas por categoria (mês atual)
            </span>
            {analytics.expenseByCategory.length === 0 ? (
              <span className="text-xs text-[#8a9092]">
                Sem despesas registadas este mês.
              </span>
            ) : (
              analytics.expenseByCategory.map((cat) => (
                <div key={cat.categoryName} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#f1ede5] truncate">{cat.categoryName}</span>
                    <span className="font-mono text-[#c96a6a]">{formatCurrency(cat.total)}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#c96a6a]/70"
                      style={{ width: `${Math.round((cat.total / maxCategoryBar) * 100)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* Pendências + Últimos movimentos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-[#f1ede5]">Cobranças por receber</span>
            <Link
              href="/invoices"
              className="text-[11px] font-semibold text-[#d3a548] hover:text-[#f7d46d] inline-flex items-center gap-1"
            >
              Ver faturação <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="flex items-center justify-between rounded-md bg-[#0c0f10] border border-white/[0.06] px-4 py-3">
            <div className="flex items-center gap-2 text-xs text-[#a9adae]">
              <Clock className="h-4 w-4 text-[#f7d46d]" />
              <span>Pendente (a vencer)</span>
            </div>
            <span className="font-mono font-bold text-sm text-[#f7d46d]">
              {formatCurrency(receivables.pendingToCome.total)} ({receivables.pendingToCome.count})
            </span>
          </div>
          <div className="flex items-center justify-between rounded-md bg-[#0c0f10] border border-white/[0.06] px-4 py-3">
            <div className="flex items-center gap-2 text-xs text-[#a9adae]">
              <AlertTriangle className="h-4 w-4 text-[#c96a6a]" />
              <span>Vencido</span>
            </div>
            <span className="font-mono font-bold text-sm text-[#c96a6a]">
              {formatCurrency(receivables.overdue.total)} ({receivables.overdue.count})
            </span>
          </div>
          {overdue.length > 0 && (
            <div className="flex flex-col gap-1.5 pt-1">
              {overdue.slice(0, 3).map((inv) => (
                <Link
                  key={inv.id}
                  href={`/invoices/${inv.id}`}
                  className="flex items-center justify-between rounded-md px-3 py-2 bg-[#2b1616]/60 border border-[#c96a6a]/20 hover:border-[#c96a6a]/40 transition-colors"
                >
                  <span className="font-mono text-xs text-[#f1ede5]">{inv.invoiceNumber}</span>
                  <span className="text-[11px] text-[#a9adae]">{inv.customerName}</span>
                  <span className="font-mono text-xs text-[#c96a6a]">
                    {formatCurrency(inv.totalAmount)}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-[#f1ede5]">Últimos movimentos</span>
            <Link
              href="/finance/movements"
              className="text-[11px] font-semibold text-[#d3a548] hover:text-[#f7d46d] inline-flex items-center gap-1"
            >
              Ver todos <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          {recentTransactions.length === 0 && (
            <div className="rounded-md bg-[#0c0f10] border border-white/[0.06] px-4 py-6 text-center text-xs text-[#8a9092]">
              Ainda não há movimentos registados. Regista a primeira entrada, despesa ou transferência em Movimentos.
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            {recentTransactions.map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between rounded-md px-3 py-2 bg-[#0c0f10] border border-white/[0.05]"
              >
                <div className="flex flex-col min-w-0">
                  <span className="text-xs text-[#f1ede5] truncate">
                    {t.description ?? t.categoryName ?? "Movimento"}
                  </span>
                  <span className="text-[10px] text-[#8a9092]">
                    {formatInvoiceDate(t.occurredAt)} ·{" "}
                    {t.type === "transfer" ? "Transferência" : SOURCE_LABELS[t.sourceType]}
                    {t.bankAccountName ? ` · ${t.bankAccountName}` : ""}
                    {t.transferToAccountName ? ` → ${t.transferToAccountName}` : ""}
                    {t.categoryName ? ` · ${t.categoryName}` : ""}
                  </span>
                </div>
                <span
                  className={
                    "font-mono text-xs font-bold shrink-0 " +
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
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Recorrentes resumo */}
      <Card className="p-5 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-bold text-[#f1ede5]">Rubricas recorrentes ativas</span>
          <Link
            href="/finance/recurring"
            className="text-[11px] font-semibold text-[#d3a548] hover:text-[#f7d46d] inline-flex items-center gap-1"
          >
            Gerir <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {recurring
            .filter((r) => r.active)
            .slice(0, 6)
            .map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between rounded-md bg-[#0c0f10] border border-white/[0.05] px-3 py-2"
              >
                <span className="text-xs text-[#a9adae] truncate pr-2">{r.name}</span>
                <span
                  className={
                    "font-mono text-xs shrink-0 " +
                    (r.type === "income" ? "text-[#68a46b]" : "text-[#c96a6a]")
                  }
                >
                  {r.type === "income" ? "+" : "−"}
                  {formatCurrency(r.amount)}
                </span>
              </div>
            ))}
        </div>
      </Card>

      {/* Nota fiscal */}
      <div className="rounded-md bg-[#101314] border border-white/[0.06] px-4 py-3 flex items-start gap-2.5 text-[11px] text-[#8a9092]">
        <Receipt className="h-3.5 w-3.5 mt-0.5 text-[#d3a548] shrink-0" />
        <span>
          O X-Flow é um sistema de controlo gerencial: não emite faturas fiscais nem submete declarações à AT.
          As faturas oficiais são emitidas no weoInvoice (Certificado AT nº 1137/AT) e registadas aqui como espelho.
        </span>
      </div>

      {/* Modal ajustar saldo inicial */}
      {editingBalanceAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Ajustar saldo inicial"
            className="w-full max-w-sm rounded-[16px] bg-[#101314] border border-white/[0.1] shadow-2xl"
          >
            <div className="flex items-center justify-between p-5 border-b border-white/[0.08]">
              <span className="text-sm font-bold text-[#f1ede5]">
                Saldo inicial — {editingBalanceAccount.name}
              </span>
              <button
                onClick={() => setEditingBalanceAccount(null)}
                className="p-1.5 rounded-md text-[#8a9092] hover:text-[#f1ede5] hover:bg-white/[0.06]"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={submitEditBalance} className="flex flex-col gap-4 p-5">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="acc-init-balance"
                  className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                >
                  Saldo inicial (€)
                </label>
                <input
                  id="acc-init-balance"
                  type="number"
                  step="0.01"
                  min="0"
                  value={balanceInput}
                  onChange={(e) => setBalanceInput(e.target.value)}
                  className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-3 font-mono"
                />
              </div>
              {error && (
                <div
                  role="alert"
                  className="rounded-md bg-[#2b1616] border border-[#c96a6a]/40 px-3 py-2 text-xs text-[#c96a6a]"
                >
                  {error}
                </div>
              )}
              <div className="flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEditingBalanceAccount(null)}
                >
                  <span>Cancelar</span>
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={savingBalance}>
                  <span>{savingBalance ? "A guardar…" : "Guardar"}</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal editar dados da conta */}
      {editingAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Editar dados da conta"
            className="w-full max-w-md rounded-[16px] bg-[#101314] border border-white/[0.1] shadow-2xl"
          >
            <div className="flex items-center justify-between p-5 border-b border-white/[0.08]">
              <span className="text-sm font-bold text-[#f1ede5]">
                Editar conta — {editingAccount.name}
              </span>
              <button
                onClick={() => setEditingAccount(null)}
                className="p-1.5 rounded-md text-[#8a9092] hover:text-[#f1ede5] hover:bg-white/[0.06]"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={submitEditAccount} className="flex flex-col gap-4 p-5">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="edit-acc-name"
                  className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                >
                  Nome da conta
                </label>
                <input
                  id="edit-acc-name"
                  type="text"
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                  placeholder="Ex.: MB WAY Empresa"
                  className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] placeholder-[#8a9092] outline-none px-3"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="edit-acc-kind"
                  className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                >
                  Tipo
                </label>
                <select
                  id="edit-acc-kind"
                  value={accountKind}
                  onChange={(e) => setAccountKind(e.target.value as BankAccount["kind"])}
                  className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-3"
                >
                  <option value="bank">Banco</option>
                  <option value="cash">Caixa</option>
                  <option value="mbway">MB WAY</option>
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="edit-acc-iban"
                  className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                >
                  IBAN (opcional)
                </label>
                <input
                  id="edit-acc-iban"
                  type="text"
                  value={accountIban}
                  onChange={(e) => setAccountIban(e.target.value)}
                  placeholder="PT50..."
                  className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] placeholder-[#8a9092] outline-none px-3 font-mono"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="edit-acc-bic"
                  className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                >
                  BIC (opcional)
                </label>
                <input
                  id="edit-acc-bic"
                  type="text"
                  value={accountBic}
                  onChange={(e) => setAccountBic(e.target.value)}
                  placeholder="Ex.: BCOMPTPL"
                  className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] placeholder-[#8a9092] outline-none px-3 font-mono"
                />
              </div>
              {accountError && (
                <div
                  role="alert"
                  className="rounded-md bg-[#2b1616] border border-[#c96a6a]/40 px-3 py-2 text-xs text-[#c96a6a]"
                >
                  {accountError}
                </div>
              )}
              <div className="flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEditingAccount(null)}
                >
                  <span>Cancelar</span>
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={savingAccount}>
                  <span>{savingAccount ? "A guardar…" : "Guardar"}</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal nova conta */}
      {newAccOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Nova conta"
            className="w-full max-w-md rounded-[16px] bg-[#101314] border border-white/[0.1] shadow-2xl"
          >
            <div className="flex items-center justify-between p-5 border-b border-white/[0.08]">
              <span className="text-sm font-bold text-[#f1ede5]">Nova Conta de Tesouraria</span>
              <button
                onClick={() => setNewAccOpen(false)}
                className="p-1.5 rounded-md text-[#8a9092] hover:text-[#f1ede5] hover:bg-white/[0.06]"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={submitNewAccount} className="flex flex-col gap-4 p-5">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="new-acc-name"
                  className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                >
                  Nome da conta
                </label>
                <input
                  id="new-acc-name"
                  type="text"
                  value={newAccName}
                  onChange={(e) => setNewAccName(e.target.value)}
                  placeholder="Ex.: MB WAY Empresa"
                  className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] placeholder-[#8a9092] outline-none px-3"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="new-acc-kind"
                    className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                  >
                    Tipo
                  </label>
                  <select
                    id="new-acc-kind"
                    value={newAccKind}
                    onChange={(e) => setNewAccKind(e.target.value as BankAccount["kind"])}
                    className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-3"
                  >
                    <option value="bank">Banco</option>
                    <option value="cash">Caixa</option>
                    <option value="mbway">MB WAY</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="new-acc-bal"
                    className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                  >
                    Saldo inicial (€)
                  </label>
                  <input
                    id="new-acc-bal"
                    type="number"
                    step="0.01"
                    min="0"
                    value={newAccBalance}
                    onChange={(e) => setNewAccBalance(e.target.value)}
                    className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-3 font-mono"
                  />
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="new-acc-iban"
                  className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                >
                  IBAN (opcional)
                </label>
                <input
                  id="new-acc-iban"
                  type="text"
                  value={newAccIban}
                  onChange={(e) => setNewAccIban(e.target.value)}
                  placeholder="PT50..."
                  className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] placeholder-[#8a9092] outline-none px-3 font-mono"
                />
              </div>
              {error && (
                <div
                  role="alert"
                  className="rounded-md bg-[#2b1616] border border-[#c96a6a]/40 px-3 py-2 text-xs text-[#c96a6a]"
                >
                  {error}
                </div>
              )}
              <div className="flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setNewAccOpen(false)}
                >
                  <span>Cancelar</span>
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={savingNewAcc}>
                  <span>{savingNewAcc ? "A criar…" : "Criar conta"}</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
