"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Play, Plus, Power, Repeat, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatCurrency } from "@/lib/formatting";
import { monthlyAmountFor } from "@/domains/finance/presentation";
import {
  createRecurringRuleAction,
  deleteRecurringRuleAction,
  generateRecurringAction,
  toggleRecurringRuleAction,
  updateRecurringRuleAction,
} from "@/app/actions/finance";
import { FinanceSubNav } from "../FinanceView";
import type {
  BankAccount,
  RecurringRule,
  RecurringRuleCreateInput,
  TransactionCategory,
} from "@/domains/finance/types";

const FREQUENCY_LABELS: Record<RecurringRule["frequency"], string> = {
  monthly: "Mensal",
  quarterly: "Trimestral",
  yearly: "Anual",
};

export function RecurringView({
  rules,
  categories,
  accounts,
  pending,
}: {
  rules: RecurringRule[];
  categories: TransactionCategory[];
  accounts: BankAccount[];
  pending: { count: number; total: number };
}) {
  const router = useRouter();
  const [formOpen, setFormOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<RecurringRule | null>(null);
  const [name, setName] = useState("");
  const [type, setType] = useState<"income" | "expense">("expense");
  const [amount, setAmount] = useState("");
  const [vatRate, setVatRate] = useState("0");
  const [categoryId, setCategoryId] = useState("");
  const [bankAccountId, setBankAccountId] = useState("");
  const [frequency, setFrequency] = useState<RecurringRuleCreateInput["frequency"]>("monthly");
  const [dayOfMonth, setDayOfMonth] = useState("1");
  const [endsAt, setEndsAt] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const totals = useMemo(() => {
    const monthlyExpense = rules
      .filter((r) => r.active && r.type === "expense")
      .reduce((acc, r) => acc + monthlyAmountFor(r.amount, r.frequency), 0);
    const activeCount = rules.filter((r) => r.active).length;
    return { monthlyExpense, activeCount };
  }, [rules]);

  const openCreate = () => {
    setEditingRule(null);
    setName("");
    setType("expense");
    setAmount("");
    setVatRate("0");
    setCategoryId("");
    setBankAccountId(accounts[0]?.id ?? "");
    setFrequency("monthly");
    setDayOfMonth("1");
    setEndsAt("");
    setNotes("");
    setError(null);
    setFormOpen(true);
  };

  const openEdit = (rule: RecurringRule) => {
    setEditingRule(rule);
    setName(rule.name);
    setType(rule.type);
    setAmount(rule.amount.toFixed(2));
    setVatRate(String(rule.vatRate));
    setCategoryId(rule.categoryId ?? "");
    setBankAccountId(rule.bankAccountId ?? "");
    setFrequency(rule.frequency);
    setDayOfMonth(String(rule.dayOfMonth));
    setEndsAt(rule.endsAt ?? "");
    setNotes(rule.notes ?? "");
    setError(null);
    setFormOpen(true);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = Number(amount.replace(",", "."));
    const vat = Number(vatRate.replace(",", ".")) || 0;
    if (!name.trim()) {
      setError("O nome da rubrica é obrigatório.");
      return;
    }
    if (!Number.isFinite(value) || value <= 0) {
      setError("Introduz um valor superior a zero.");
      return;
    }
    if (!Number.isFinite(vat) || vat < 0 || vat > 100) {
      setError("A taxa de IVA tem de estar entre 0 e 100.");
      return;
    }
    const day = Number(dayOfMonth);
    if (!Number.isInteger(day) || day < 1 || day > 31) {
      setError("O dia do mês tem de estar entre 1 e 31.");
      return;
    }
    setSubmitting(true);
    setError(null);
    setNotice(null);

    const res = editingRule
      ? await updateRecurringRuleAction(editingRule.id, {
          name: name.trim(),
          type,
          amount: value,
          vatRate: vat,
          categoryId: categoryId || null,
          bankAccountId: bankAccountId || null,
          frequency,
          dayOfMonth: day,
          endsAt: endsAt || null,
          notes: notes.trim() || null,
        })
      : await createRecurringRuleAction({
          name: name.trim(),
          type,
          amount: value,
          vatRate: vat,
          categoryId: categoryId || undefined,
          bankAccountId: bankAccountId || undefined,
          frequency,
          dayOfMonth: day,
          endsAt: endsAt || undefined,
          notes: notes.trim() || undefined,
        });

    setSubmitting(false);
    if (res.ok) {
      setFormOpen(false);
      setNotice(editingRule ? "Rubrica atualizada." : "Rubrica criada.");
      router.refresh();
    } else {
      setError(res.error ?? "Erro ao guardar a rubrica.");
    }
  };

  const toggle = async (rule: RecurringRule) => {
    setNotice(null);
    setError(null);
    const res = await toggleRecurringRuleAction(rule.id, !rule.active);
    if (res.ok) {
      setNotice(rule.active ? "Rubrica desativada." : "Rubrica ativada.");
      router.refresh();
    } else {
      setError(res.error ?? "Erro ao atualizar a rubrica.");
    }
  };

  const handleDelete = async (ruleId: string) => {
    setNotice(null);
    setError(null);
    const res = await deleteRecurringRuleAction(ruleId);
    setConfirmDeleteId(null);
    if (res.ok) {
      setNotice("Rubrica eliminada.");
      router.refresh();
    } else {
      setError(res.error ?? "Erro ao eliminar a rubrica.");
    }
  };

  const handleGenerate = async () => {
    setGenerating(true);
    setNotice(null);
    setError(null);
    const res = await generateRecurringAction();
    setGenerating(false);
    if (res.ok) {
      setNotice(
        res.generated && res.generated > 0
          ? `${res.generated} movimento(s) recorrente(s) lançado(s).`
          : "Não existem rubricas vencidas por lançar."
      );
      router.refresh();
    } else {
      setError(res.error ?? "Erro ao lançar rubricas vencidas.");
    }
  };

  return (
    <div className="flex flex-col gap-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/[0.04]">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight text-[#f1ede5]">
            Rubricas Recorrentes
          </h1>
          <p className="text-xs text-[#a9adae]">
            Renda, contabilidade, seguros, marketing e outros custos fixos — lançamento controlado.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <FinanceSubNav active="recurring" />
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleGenerate}
              disabled={generating || pending.count === 0}
              title={
                pending.count > 0
                  ? `Lançar ${pending.count} rubrica(s) vencida(s)`
                  : "Sem rubricas vencidas por lançar"
              }
            >
              <Play className="h-3.5 w-3.5 mr-1" />
              <span>
                {generating
                  ? "A lançar…"
                  : pending.count > 0
                    ? `Lançar vencidas (${pending.count})`
                    : "Em dia"}
              </span>
            </Button>
            <Button variant="primary" size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4 mr-1" />
              <span>Nova Rubrica</span>
            </Button>
          </div>
        </div>
      </div>

      <div aria-live="polite">
        {notice && (
          <div
            role="status"
            className="rounded-md bg-[#142618] border border-[#68a46b]/30 px-4 py-2.5 text-xs text-[#68a46b]"
          >
            {notice}
          </div>
        )}
        {error && !formOpen && (
          <div
            role="alert"
            className="rounded-md bg-[#2b1616] border border-[#c96a6a]/40 px-4 py-2.5 text-xs text-[#c96a6a]"
          >
            {error}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 max-w-2xl">
        <Card className="p-4">
          <span className="text-xs font-semibold text-[#a9adae]">Custo fixo mensal</span>
          <span className="block mt-2 text-xl font-bold font-mono text-[#c96a6a]">
            {formatCurrency(totals.monthlyExpense)}
          </span>
        </Card>
        <Card className="p-4">
          <span className="text-xs font-semibold text-[#a9adae]">Rubricas ativas</span>
          <span className="block mt-2 text-xl font-bold font-mono text-[#f1ede5]">
            {totals.activeCount}
          </span>
        </Card>
        <Card className="p-4 col-span-2 sm:col-span-1">
          <span className="text-xs font-semibold text-[#a9adae]">Vencidas por lançar</span>
          <span className="block mt-2 text-xl font-bold font-mono text-[#f7d46d]">
            {pending.count} ({formatCurrency(pending.total)})
          </span>
        </Card>
      </div>

      <div className="flex flex-col gap-2">
        {rules.length === 0 && (
          <Card className="p-8 text-center text-xs text-[#8a9092]">
            Sem rubricas recorrentes.
          </Card>
        )}
        {rules.map((r) => (
          <Card
            key={r.id}
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-[#101314] border border-white/[0.06]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-sm ${
                  r.type === "income"
                    ? "bg-[#142618] text-[#68a46b]"
                    : "bg-[#1f1b14] text-[#f7d46d]"
                }`}
              >
                <Repeat className="h-4 w-4" />
              </div>
              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-[#f1ede5] truncate">{r.name}</span>
                  {r.active ? (
                    <Badge variant="outline" className="text-[10px]">
                      Ativa
                    </Badge>
                  ) : (
                    <Badge variant="default" className="text-[10px]">
                      Inativa
                    </Badge>
                  )}
                </div>
                <span className="text-[10px] text-[#8a9092]">
                  {FREQUENCY_LABELS[r.frequency]} · dia {r.dayOfMonth}
                  {r.categoryName ? ` · ${r.categoryName}` : ""}
                  {r.bankAccountName ? ` · ${r.bankAccountName}` : ""}
                  {r.vatRate > 0 ? ` · IVA ${r.vatRate}%` : ""}
                  {r.endsAt ? ` · até ${r.endsAt}` : ""}
                  {r.notes ? ` · ${r.notes}` : ""}
                </span>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 shrink-0">
              <span
                className={
                  "font-mono font-bold text-sm mr-1 " +
                  (r.type === "income" ? "text-[#68a46b]" : "text-[#c96a6a]")
                }
              >
                {r.type === "income" ? "+" : "−"}
                {formatCurrency(r.amount)}
              </span>
              <button
                onClick={() => openEdit(r)}
                className="p-2 rounded-md border border-white/[0.1] text-[#8a9092] hover:text-[#f7d46d] hover:border-[#d3a548]/40 transition-colors"
                title="Editar rubrica"
                aria-label="Editar rubrica"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => toggle(r)}
                className={`p-2 rounded-md border transition-colors ${
                  r.active
                    ? "border-[#68a46b]/40 text-[#68a46b] hover:bg-[#142618]"
                    : "border-white/[0.1] text-[#8a9092] hover:bg-white/[0.04]"
                }`}
                title={r.active ? "Desativar" : "Ativar"}
                aria-label={r.active ? "Desativar rubrica" : "Ativar rubrica"}
              >
                <Power className="h-3.5 w-3.5" />
              </button>
              {confirmDeleteId === r.id ? (
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleDelete(r.id)}
                  >
                    <span>Confirmar</span>
                  </Button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="p-1.5 rounded-md text-[#8a9092] hover:text-[#f1ede5]"
                    aria-label="Cancelar"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setConfirmDeleteId(r.id)}
                  className="p-2 rounded-md border border-white/[0.1] text-[#8a9092] hover:text-[#c96a6a] hover:border-[#c96a6a]/40 transition-colors"
                  title="Eliminar rubrica"
                  aria-label="Eliminar rubrica"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </Card>
        ))}
      </div>

      {/* Modal Criar / Editar */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingRule ? "Editar rubrica recorrente" : "Nova rubrica recorrente"}
            className="w-full max-w-md rounded-[16px] bg-[#101314] border border-white/[0.1] shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between p-5 border-b border-white/[0.08]">
              <span className="text-sm font-bold text-[#f1ede5]">
                {editingRule ? "Editar Rubrica Recorrente" : "Nova Rubrica Recorrente"}
              </span>
              <button
                onClick={() => setFormOpen(false)}
                className="p-1.5 rounded-md text-[#8a9092] hover:text-[#f1ede5] hover:bg-white/[0.06]"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={submit} className="flex flex-col gap-4 p-5">
              <div className="grid grid-cols-2 gap-2">
                {(["expense", "income"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setType(t)}
                    className={`rounded-md border px-3 py-2.5 text-xs font-semibold transition-all ${
                      type === t
                        ? t === "expense"
                          ? "border-[#c96a6a]/50 bg-[#2b1616] text-[#c96a6a]"
                          : "border-[#68a46b]/50 bg-[#142618] text-[#68a46b]"
                        : "border-white/[0.08] bg-[#0c0f10] text-[#8a9092]"
                    }`}
                  >
                    {t === "expense" ? "Custo fixo" : "Receita fixa"}
                  </button>
                ))}
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="rec-name"
                  className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                >
                  Nome
                </label>
                <input
                  id="rec-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex.: Renda do pavilhão"
                  className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] placeholder-[#8a9092] outline-none px-3"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="rec-amount"
                    className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                  >
                    Valor (€)
                  </label>
                  <input
                    id="rec-amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0,00"
                    className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] placeholder-[#8a9092] outline-none px-3 font-mono"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="rec-vat"
                    className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                  >
                    IVA incluído (%)
                  </label>
                  <input
                    id="rec-vat"
                    type="number"
                    step="0.5"
                    min="0"
                    max="100"
                    value={vatRate}
                    onChange={(e) => setVatRate(e.target.value)}
                    className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-3 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="rec-cat"
                    className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                  >
                    Categoria
                  </label>
                  <select
                    id="rec-cat"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-3"
                  >
                    <option value="">— Sem categoria —</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="rec-acc"
                    className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                  >
                    Conta associada
                  </label>
                  <select
                    id="rec-acc"
                    value={bankAccountId}
                    onChange={(e) => setBankAccountId(e.target.value)}
                    className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-3"
                  >
                    <option value="">— Sem conta —</option>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="rec-freq"
                    className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                  >
                    Frequência
                  </label>
                  <select
                    id="rec-freq"
                    value={frequency}
                    onChange={(e) =>
                      setFrequency(e.target.value as RecurringRuleCreateInput["frequency"])
                    }
                    className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-2.5"
                  >
                    <option value="monthly">Mensal</option>
                    <option value="quarterly">Trimestral</option>
                    <option value="yearly">Anual</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="rec-day"
                    className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                  >
                    Dia do mês
                  </label>
                  <input
                    id="rec-day"
                    type="number"
                    min="1"
                    max="31"
                    value={dayOfMonth}
                    onChange={(e) => setDayOfMonth(e.target.value)}
                    className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-3 font-mono"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="rec-ends"
                    className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                  >
                    Fim (opcional)
                  </label>
                  <input
                    id="rec-ends"
                    type="date"
                    value={endsAt}
                    onChange={(e) => setEndsAt(e.target.value)}
                    className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-2 font-mono"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="rec-notes"
                  className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]"
                >
                  Notas (opcional)
                </label>
                <input
                  id="rec-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex.: Acordo de transição 24 meses"
                  className="h-10 w-full rounded-md bg-[#0c0f10] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] placeholder-[#8a9092] outline-none px-3"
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

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setFormOpen(false)}>
                  <span>Cancelar</span>
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={submitting}>
                  <span>{submitting ? "A guardar…" : editingRule ? "Guardar" : "Criar"}</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
