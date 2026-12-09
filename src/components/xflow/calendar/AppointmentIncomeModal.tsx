"use client";

import React, { useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Appointment } from "@/domains/calendar/types";
import {
  todayWorkshopDateKey,
  workshopIsoFromWallTime,
} from "@/domains/calendar/datetime";
import { createTransactionAction } from "@/app/actions/finance";
import {
  includedVatFromGross,
  inferServiceCategoryFromTitle,
} from "@/domains/finance/presentation";
import {
  SERVICE_CATEGORY_OPTIONS,
  type BankAccount,
  type TransactionCategory,
} from "@/domains/finance/types";

export function AppointmentIncomeModal({
  appointment,
  accounts,
  categories,
  onClose,
  onSaved,
}: {
  appointment: Appointment;
  accounts: BankAccount[];
  categories: TransactionCategory[];
  onClose: () => void;
  onSaved: (amount: number) => void;
}) {
  const defaultCat =
    categories.find((c) => c.name === "Serviços oficina")?.id ??
    categories.find((c) => c.name === "Receitas avulsas")?.id ??
    "";
  const [amount, setAmount] = useState("");
  const [vatAmount, setVatAmount] = useState("");
  const [serviceCategory, setServiceCategory] = useState(() =>
    inferServiceCategoryFromTitle(appointment.serviceTitle)
  );
  const [jobTitle, setJobTitle] = useState(appointment.serviceTitle);
  const [categoryId, setCategoryId] = useState(defaultCat);
  const [bankAccountId, setBankAccountId] = useState(accounts[0]?.id ?? "");
  const [paymentMethod, setPaymentMethod] = useState("bank_transfer");
  const [occurredAt, setOccurredAt] = useState(appointment.date || todayWorkshopDateKey());
  const [reference, setReference] = useState(appointment.quoteNumber ?? "");
  const [description, setDescription] = useState(
    appointment.vehiclePlate
      ? `${appointment.serviceTitle} — ${appointment.vehicleModel} (${appointment.vehiclePlate})`
      : `${appointment.serviceTitle} — ${appointment.customerName}`
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const applyVatRate = (rate: number) => {
    const val = Number(amount.replace(",", "."));
    if (!Number.isFinite(val) || val <= 0) return;
    setVatAmount(includedVatFromGross(val, rate).toFixed(2));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(amount.replace(",", "."));
    if (!Number.isFinite(val) || val <= 0) {
      setError("Introduz o valor pelo qual o serviço foi feito.");
      return;
    }
    const vatVal = Number(vatAmount.replace(",", ".")) || 0;
    if (!Number.isFinite(vatVal) || vatVal < 0 || vatVal > val) {
      setError("O IVA tem de estar entre 0 e o valor total.");
      return;
    }
    const occurredAtIso = workshopIsoFromWallTime(occurredAt, "12:00");
    if (!occurredAtIso) {
      setError("Data inválida.");
      return;
    }
    setSaving(true);
    setError(null);
    const res = await createTransactionAction({
      type: "income",
      occurredAt: occurredAtIso,
      amount: val,
      vatAmount: vatVal,
      categoryId: categoryId || undefined,
      bankAccountId: bankAccountId || undefined,
      customerId: appointment.customerId,
      vehicleId: appointment.vehicleId || undefined,
      appointmentId: appointment.id,
      serviceCategory: serviceCategory || undefined,
      jobTitle: jobTitle.trim() || undefined,
      description: description.trim() || undefined,
      paymentMethod,
      reference: reference.trim() || undefined,
    });
    setSaving(false);
    if (res.ok) {
      onSaved(val);
    } else {
      setError(res.error ?? "Erro ao registar entrada.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Registar entrada do serviço"
    >
      <div className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-[16px] border border-white/[0.1] bg-[#101314] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/[0.08] p-5">
          <div>
            <h2 className="text-sm font-bold text-[#f1ede5]">Registar Entrada (€)</h2>
            <p className="text-[11px] text-[#8a9092]">
              {appointment.customerName} ·{" "}
              {appointment.vehiclePlate
                ? `${appointment.vehicleModel} (${appointment.vehiclePlate})`
                : appointment.serviceTitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-[#8a9092] hover:bg-white/[0.06] hover:text-[#f1ede5]"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="min-h-0 flex-1 max-h-[calc(90vh-88px)] flex flex-col gap-3.5 overflow-y-auto overscroll-contain p-5">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label
                htmlFor="cal-inc-amount"
                className="text-[11px] font-bold uppercase tracking-wider text-[#d3a548]"
              >
                Valor recebido (€)
              </label>
              <input
                id="cal-inc-amount"
                type="number"
                step="0.01"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0,00"
                className="h-10 rounded-md border border-white/[0.08] bg-[#0c0f10] px-3 font-mono text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]"
              />
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="cal-inc-vat"
                  className="text-[11px] font-bold uppercase tracking-wider text-[#d3a548]"
                >
                  IVA (€)
                </label>
                <div className="flex items-center gap-1">
                  {[0, 23].map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => applyVatRate(rate)}
                      className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-[#a9adae] hover:bg-[#1f1b14] hover:text-[#f7d46d]"
                    >
                      {rate}%
                    </button>
                  ))}
                </div>
              </div>
              <input
                id="cal-inc-vat"
                type="number"
                step="0.01"
                min="0"
                value={vatAmount}
                onChange={(e) => setVatAmount(e.target.value)}
                placeholder="0,00"
                className="h-10 rounded-md border border-white/[0.08] bg-[#0c0f10] px-3 font-mono text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label
                htmlFor="cal-inc-service"
                className="text-[11px] font-bold uppercase tracking-wider text-[#d3a548]"
              >
                Categoria do Serviço
              </label>
              <select
                id="cal-inc-service"
                value={serviceCategory}
                onChange={(e) => setServiceCategory(e.target.value)}
                className="h-10 rounded-md border border-white/[0.08] bg-[#0c0f10] px-2.5 text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]"
              >
                <option value="">— Opcional —</option>
                {SERVICE_CATEGORY_OPTIONS.map((sc) => (
                  <option key={sc} value={sc}>
                    {sc}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label
                htmlFor="cal-inc-job"
                className="text-[11px] font-bold uppercase tracking-wider text-[#d3a548]"
              >
                Trabalho
              </label>
              <input
                id="cal-inc-job"
                type="text"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                className="h-10 rounded-md border border-white/[0.08] bg-[#0c0f10] px-3 text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label
                htmlFor="cal-inc-account"
                className="text-[11px] font-bold uppercase tracking-wider text-[#d3a548]"
              >
                Conta
              </label>
              <select
                id="cal-inc-account"
                value={bankAccountId}
                onChange={(e) => setBankAccountId(e.target.value)}
                className="h-10 rounded-md border border-white/[0.08] bg-[#0c0f10] px-2.5 text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]"
              >
                <option value="">— Sem conta —</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label
                htmlFor="cal-inc-method"
                className="text-[11px] font-bold uppercase tracking-wider text-[#d3a548]"
              >
                Método
              </label>
              <select
                id="cal-inc-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="h-10 rounded-md border border-white/[0.08] bg-[#0c0f10] px-2.5 text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]"
              >
                <option value="bank_transfer">Transferência (BCP)</option>
                <option value="mbway">MB WAY</option>
                <option value="multibanco">Multibanco</option>
                <option value="cash">Dinheiro</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label
                htmlFor="cal-inc-date"
                className="text-[11px] font-bold uppercase tracking-wider text-[#d3a548]"
              >
                Data
              </label>
              <input
                id="cal-inc-date"
                type="date"
                value={occurredAt}
                onChange={(e) => setOccurredAt(e.target.value)}
                className="h-10 rounded-md border border-white/[0.08] bg-[#0c0f10] px-3 font-mono text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label
                htmlFor="cal-inc-ref"
                className="text-[11px] font-bold uppercase tracking-wider text-[#d3a548]"
              >
                Referência / Fatura
              </label>
              <input
                id="cal-inc-ref"
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Ex.: FT2026/..."
                className="h-10 rounded-md border border-white/[0.08] bg-[#0c0f10] px-3 font-mono text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="cal-inc-cat"
              className="text-[11px] font-bold uppercase tracking-wider text-[#d3a548]"
            >
              Categoria contabilística
            </label>
            <select
              id="cal-inc-cat"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="h-10 rounded-md border border-white/[0.08] bg-[#0c0f10] px-2.5 text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]"
            >
              <option value="">— Sem categoria —</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="cal-inc-desc"
              className="text-[11px] font-bold uppercase tracking-wider text-[#d3a548]"
            >
              Descrição
            </label>
            <input
              id="cal-inc-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="h-10 rounded-md border border-white/[0.08] bg-[#0c0f10] px-3 text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-md border border-[#c96a6a]/40 bg-[#2b1616] px-3 py-2 text-xs text-[#c96a6a]"
            >
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              <span>Cancelar</span>
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={saving}>
              <span>{saving ? "A registar…" : "Registar Entrada"}</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

