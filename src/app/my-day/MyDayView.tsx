"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Calendar,
  CalendarPlus,
  Camera,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  ExternalLink,
  FileText,
  Inbox,
  Layers,
  Package,
  Pin,
  Plus,
  Receipt,
  StickyNote,
  Truck,
  Wallet,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import type { MyDayData } from "@/server/myday";
import type { NoteItem } from "@/domains/notes/types";
import type { WorkshopClockSummary } from "@/domains/timebook/types";
import { TimeClockWidget } from "@/components/xflow/timebook/TimeClockWidget";
import {
  countChecklistProgress,
  extractChecklistItems,
  extractNotePreview,
  toggleChecklistLine,
} from "@/domains/notes/helpers";
import { workshopIsoFromWallTime } from "@/domains/calendar/datetime";
import { createNoteAction, updateNoteAction } from "@/app/actions/notes";
import { saveExternalCalendarEventAction } from "@/app/actions/calendar";

interface MyDayViewProps {
  data: MyDayData;
  initialClock?: WorkshopClockSummary | null;
}

const MORNING_ROUTINE_STEPS = [
  { id: "quotes", label: "Responder a orçamentos pendentes", href: "/quotes" },
  { id: "inbox", label: "Ver pedidos do site e mensagens", href: "/inbox" },
  { id: "invoices", label: "Conferir faturas e cobranças", href: "/invoices" },
  { id: "stock", label: "Verificar stock mínimo de material", href: "/stock" },
  { id: "calendar", label: "Rever agenda da oficina do dia", href: "/calendar" },
] as const;

export function MyDayView({ data, initialClock = null }: MyDayViewProps) {
  const task = data.activeTask;
  const [notes, setNotes] = useState<NoteItem[]>(data.notes);
  const [calendarEvents, setCalendarEvents] = useState(data.calendarEvents);
  const [hasMorningBlock, setHasMorningBlock] = useState(
    data.adminSummary.hasMorningRoutineBlock
  );
  const [reservingMorning, setReservingMorning] = useState(false);
  const [morningMsg, setMorningMsg] = useState<string | null>(null);
  const [quickNoteTitle, setQuickNoteTitle] = useState("");
  const [creatingNote, setCreatingNote] = useState(false);
  const [doneRoutineIds, setDoneRoutineIds] = useState<string[]>([]);

  const toggleRoutineStep = (id: string) => {
    setDoneRoutineIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleReserveMorningHour = async () => {
    if (reservingMorning) return;
    setReservingMorning(true);
    setMorningMsg(null);
    const startIso = workshopIsoFromWallTime(data.todayKey, "08:30") ?? `${data.todayKey}T08:30:00Z`;
    const endIso = workshopIsoFromWallTime(data.todayKey, "09:30") ?? `${data.todayKey}T09:30:00Z`;
    const res = await saveExternalCalendarEventAction({
      title: "Rotina Manhã: Responder a Orçamentos & Administração",
      description:
        "Primeira hora do dia reservada para responder a orçamentos, pedidos pendentes e gestão administrativa da X-Motion.",
      location: "X-Motion",
      startIso,
      endIso,
      allDay: false,
      transparency: "opaque",
      visibility: "default",
    });
    setReservingMorning(false);
    if (res.ok) {
      setCalendarEvents((prev) => [res.event, ...prev]);
      setHasMorningBlock(true);
      setMorningMsg(
        res.synced
          ? "Bloco 08:30–09:30 reservado e sincronizado com o Google Calendar."
          : "Bloco 08:30–09:30 reservado no calendário X-Flow."
      );
    } else {
      setMorningMsg(res.error);
    }
  };

  const handleToggleChecklist = async (note: NoteItem, lineIndex: number) => {
    const nextBody = toggleChecklistLine(note.body, lineIndex);
    setNotes((prev) =>
      prev.map((item) => (item.id === note.id ? { ...item, body: nextBody } : item))
    );
    const res = await updateNoteAction(note.id, { body: nextBody });
    if (res.ok) {
      setNotes((prev) =>
        prev.map((item) => (item.id === note.id ? res.note : item))
      );
    }
  };

  const handleQuickCreateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickNoteTitle.trim();
    if (!trimmed || creatingNote) return;
    setCreatingNote(true);
    const res = await createNoteAction({
      title: trimmed,
      body: "- [ ] ",
      pinned: false,
    });
    setCreatingNote(false);
    if (res.ok) {
      setNotes((prev) => [res.note, ...prev].slice(0, 8));
      setQuickNoteTitle("");
    }
  };

  const totalAgendaCount = data.upcoming.length + calendarEvents.length;

  return (
    <div className="flex flex-col gap-5 sm:gap-6 p-3 sm:p-6 max-w-5xl mx-auto w-full pb-24 selection:bg-[#d3a548]/30">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-full bg-[#d3a548]/20 border border-[#d3a548]/40 flex items-center justify-center text-sm font-bold text-[#f7d46d] shrink-0">
            {data.technicianName
              .split(" ")
              .map((n) => n[0])
              .slice(0, 2)
              .join("")}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#f1ede5]">
                O Meu Dia · {data.technicianName}
              </h1>
              {data.todayHolidayName && (
                <Badge
                  variant="outline"
                  className="bg-[#f05a50]/15 text-[#f78e85] border-[#f05a50]/35 text-[11px]"
                >
                  Feriado: {data.todayHolidayName}
                </Badge>
              )}
              {!data.todayHolidayName && data.todayIsSunday && (
                <Badge
                  variant="outline"
                  className="bg-white/[0.06] text-[#a9adae] border-white/15 text-[11px]"
                >
                  Domingo · Encerrado
                </Badge>
              )}
            </div>
            <span className="text-xs text-[#a9adae]">
              Rotina da manhã, calendário e bloco de notas num só sítio
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/notes"
            className={buttonStyles({
              variant: "outline",
              size: "sm",
              className: "bg-[#15191a] border-white/[0.08] hover:border-[#d3a548] text-[#f1ede5]",
            })}
          >
            <StickyNote className="h-4 w-4 text-[#f7d46d]" />
            <span>Notas</span>
          </Link>
          <Link
            href="/calendar"
            className={buttonStyles({
              variant: "outline",
              size: "sm",
              className: "bg-[#15191a] border-white/[0.08] hover:border-[#d3a548] text-[#f1ede5]",
            })}
          >
            <Calendar className="h-4 w-4 text-[#6e93b5]" />
            <span>Calendário</span>
          </Link>
          <Badge
            variant="outline"
            className={
              task
                ? "bg-[#68a46b]/15 text-[#68a46b] border-[#68a46b]/30 text-xs px-3 py-1 font-mono"
                : "bg-[#15191a] text-[#a9adae] border-white/10 text-xs px-3 py-1 font-mono"
            }
          >
            {task ? "Oficina ativa" : `${totalAgendaCount} hoje`}
          </Badge>
        </div>
      </div>

      {/* Ponto na Oficina (Entrada / Saída) */}
      {initialClock && <TimeClockWidget initialClock={initialClock} />}

      {/* Atalhos Rápidos (muito prático no telemóvel) */}
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        <Link
          href="/quotes/calculator"
          className="flex flex-col items-center justify-center gap-1 rounded-xl border border-white/[0.08] bg-[#101314] p-2.5 text-center hover:border-[#d3a548]/50 transition-colors"
        >
          <ClipboardList className="h-4 w-4 text-[#f7d46d]" />
          <span className="text-[11px] font-semibold text-[#f1ede5]">Calculadora</span>
        </Link>
        <Link
          href="/quotes/new"
          className="flex flex-col items-center justify-center gap-1 rounded-xl border border-white/[0.08] bg-[#101314] p-2.5 text-center hover:border-[#d3a548]/50 transition-colors"
        >
          <FileText className="h-4 w-4 text-[#d3a548]" />
          <span className="text-[11px] font-semibold text-[#f1ede5]">+ Orçamento</span>
        </Link>
        <Link
          href="/calendar"
          className="flex flex-col items-center justify-center gap-1 rounded-xl border border-white/[0.08] bg-[#101314] p-2.5 text-center hover:border-[#d3a548]/50 transition-colors"
        >
          <CalendarPlus className="h-4 w-4 text-[#6e93b5]" />
          <span className="text-[11px] font-semibold text-[#f1ede5]">+ Marcação</span>
        </Link>
        <Link
          href="/checkins/new"
          className="flex flex-col items-center justify-center gap-1 rounded-xl border border-white/[0.08] bg-[#101314] p-2.5 text-center hover:border-[#d3a548]/50 transition-colors"
        >
          <Camera className="h-4 w-4 text-[#8cc78f]" />
          <span className="text-[11px] font-semibold text-[#f1ede5]">+ Check-in</span>
        </Link>
        <Link
          href="/deliveries/new"
          className="flex flex-col items-center justify-center gap-1 rounded-xl border border-white/[0.08] bg-[#101314] p-2.5 text-center hover:border-[#d3a548]/50 transition-colors"
        >
          <Truck className="h-4 w-4 text-[#a9adae]" />
          <span className="text-[11px] font-semibold text-[#f1ede5]">+ Entrega</span>
        </Link>
        <Link
          href="/finance"
          className="flex flex-col items-center justify-center gap-1 rounded-xl border border-white/[0.08] bg-[#101314] p-2.5 text-center hover:border-[#d3a548]/50 transition-colors"
        >
          <Wallet className="h-4 w-4 text-[#8cc78f]" />
          <span className="text-[11px] font-semibold text-[#f1ede5]">Financeiro</span>
        </Link>
      </div>

      {/* Rotina da Manhã: 1ª hora (Orçamentos & Administração) */}
      <Card className="p-4 sm:p-5 rounded-[18px] bg-gradient-to-br from-[#191610] via-[#101314] to-[#0b0d0e] border border-[#d3a548]/35 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-[#d3a548]/15 border border-[#d3a548]/30 flex items-center justify-center text-[#f7d46d] shrink-0">
              <Clock className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-[#f1ede5]">
                  Primeira Hora do Dia · 08:30–09:30
                </h2>
                {hasMorningBlock && (
                  <Badge
                    variant="outline"
                    className="bg-[#68a46b]/15 text-[#8cc78f] border-[#68a46b]/30 text-[11px]"
                  >
                    <CheckCircle2 className="h-3 w-3 mr-1" />
                    Reservado no Calendário
                  </Badge>
                )}
              </div>
              <p className="text-xs text-[#a9adae] mt-0.5">
                Bloco diário para responder a orçamentos, pedidos e gestão administrativa.
              </p>
            </div>
          </div>

          {!hasMorningBlock && (
            <Button
              type="button"
              size="sm"
              onClick={handleReserveMorningHour}
              disabled={reservingMorning}
              className="shrink-0"
            >
              <CalendarPlus className="h-4 w-4" />
              <span>{reservingMorning ? "A reservar…" : "Reservar 08:30–09:30"}</span>
            </Button>
          )}
        </div>

        {morningMsg && (
          <p className="text-xs text-[#8cc78f] bg-[#68a46b]/10 border border-[#68a46b]/25 rounded-md px-3 py-2">
            {morningMsg}
          </p>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <Link
            href="/quotes"
            className="rounded-xl border border-white/[0.08] bg-[#101314]/80 p-3 hover:border-[#d3a548]/50 transition-colors flex items-center justify-between gap-2"
          >
            <div>
              <span className="text-[11px] uppercase tracking-wider text-[#8a9092] block">
                Orçamentos
              </span>
              <span className="text-xl font-bold font-mono text-[#f7d46d]">
                {data.adminSummary.draftQuotesCount}
              </span>
              <span className="text-[11px] text-[#a9adae] block">
                rascunho · {data.adminSummary.sentQuotesCount} enviados
              </span>
            </div>
            <FileText className="h-5 w-5 text-[#d3a548] shrink-0" />
          </Link>

          <Link
            href="/inbox"
            className="rounded-xl border border-white/[0.08] bg-[#101314]/80 p-3 hover:border-[#d3a548]/50 transition-colors flex items-center justify-between gap-2"
          >
            <div>
              <span className="text-[11px] uppercase tracking-wider text-[#8a9092] block">
                Pedidos Site
              </span>
              <span className="text-xl font-bold font-mono text-[#f1ede5]">
                {data.adminSummary.newLeadsCount}
              </span>
              <span className="text-[11px] text-[#a9adae] block">por responder</span>
            </div>
            <Inbox className="h-5 w-5 text-[#6e93b5] shrink-0" />
          </Link>

          <Link
            href="/invoices"
            className="rounded-xl border border-white/[0.08] bg-[#101314]/80 p-3 hover:border-[#d3a548]/50 transition-colors flex items-center justify-between gap-2"
          >
            <div>
              <span className="text-[11px] uppercase tracking-wider text-[#8a9092] block">
                Faturas
              </span>
              <span className="text-xl font-bold font-mono text-[#f1ede5]">
                {data.adminSummary.pendingInvoicesCount}
              </span>
              <span className="text-[11px] text-[#a9adae] block">pendentes</span>
            </div>
            <Receipt className="h-5 w-5 text-[#8cc78f] shrink-0" />
          </Link>

          <Link
            href="/stock"
            className="rounded-xl border border-white/[0.08] bg-[#101314]/80 p-3 hover:border-[#d3a548]/50 transition-colors flex items-center justify-between gap-2"
          >
            <div>
              <span className="text-[11px] uppercase tracking-wider text-[#8a9092] block">
                Stock Alerta
              </span>
              <span
                className={`text-xl font-bold font-mono ${
                  data.adminSummary.criticalStockCount > 0 ? "text-[#f78e85]" : "text-[#8cc78f]"
                }`}
              >
                {data.adminSummary.criticalStockCount}
              </span>
              <span className="text-[11px] text-[#a9adae] block">abaixo do mínimo</span>
            </div>
            {data.adminSummary.criticalStockCount > 0 ? (
              <AlertTriangle className="h-5 w-5 text-[#f78e85] shrink-0" />
            ) : (
              <Package className="h-5 w-5 text-[#8cc78f] shrink-0" />
            )}
          </Link>
        </div>

        {/* Checklist rápida da rotina de administração */}
        <div className="rounded-xl border border-white/[0.06] bg-[#0b0d0e]/80 p-3 flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-[11px] text-[#8a9092] mb-0.5">
            <span className="uppercase font-bold tracking-wider">Checklist da Manhã</span>
            <span className="font-mono">
              {doneRoutineIds.length}/{MORNING_ROUTINE_STEPS.length}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {MORNING_ROUTINE_STEPS.map((step) => {
              const checked = doneRoutineIds.includes(step.id);
              return (
                <div
                  key={step.id}
                  className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 hover:bg-white/[0.03]"
                >
                  <button
                    type="button"
                    onClick={() => toggleRoutineStep(step.id)}
                    className="flex items-center gap-2 text-left text-xs min-w-0 cursor-pointer"
                  >
                    <span
                      className={`h-4 w-4 rounded-full border flex items-center justify-center shrink-0 ${
                        checked
                          ? "border-[#d3a548] bg-[#d3a548] text-[#050606]"
                          : "border-white/25"
                      }`}
                    >
                      {checked && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                    </span>
                    <span
                      className={
                        checked
                          ? "line-through text-[#6b7072] truncate"
                          : "text-[#d5d8d9] truncate"
                      }
                    >
                      {step.label}
                    </span>
                  </button>
                  <Link
                    href={step.href}
                    className="text-[11px] text-[#f7d46d] hover:underline shrink-0"
                  >
                    Abrir
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      </Card>

      {/* Grid principal: Calendário de Hoje + Bloco de Notas */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Coluna 1: Calendário de Hoje & Próximos Dias */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase font-bold tracking-wider text-[#8a9092]">
              Calendário de Hoje
            </span>
            <Link
              href="/calendar"
              className="text-xs font-semibold text-[#f7d46d] hover:underline inline-flex items-center gap-1"
            >
              <span>Abrir Calendário</span>
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>

          {totalAgendaCount === 0 ? (
            <Card className="p-4 bg-[#101314] border-white/[0.08]">
              <span className="text-xs text-[#8a9092]">
                Sem marcações nem eventos no calendário para hoje.
              </span>
            </Card>
          ) : (
            <div className="flex flex-col gap-2.5">
              {calendarEvents.map((ev) => (
                <Card
                  key={`ext-${ev.id}`}
                  className="p-3.5 bg-[#101314] border-white/[0.08] border-l-2 border-l-[#6e93b5] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-[#6e93b5]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#9ec0df]">
                        Google / Bloco
                      </span>
                      <span className="text-sm font-bold text-[#f1ede5] truncate">
                        {ev.title}
                      </span>
                    </div>
                    {ev.location && (
                      <span className="text-xs text-[#8a9092] block truncate mt-0.5">
                        {ev.location}
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-mono text-[#a9adae] shrink-0">
                    {ev.allDay
                      ? "Todo o dia"
                      : `${new Date(ev.startIso).toLocaleTimeString("pt-PT", {
                          hour: "2-digit",
                          minute: "2-digit",
                          timeZone: "Europe/Lisbon",
                        })}–${new Date(ev.endIso).toLocaleTimeString("pt-PT", {
                          hour: "2-digit",
                          minute: "2-digit",
                          timeZone: "Europe/Lisbon",
                        })}`}
                  </span>
                </Card>
              ))}

              {data.upcoming.map((appointment) => (
                <Card
                  key={appointment.id}
                  className="p-3.5 bg-[#101314] border-white/[0.08] flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-9 w-9 rounded-sm bg-[#15191a] flex items-center justify-center text-[#d3a548] shrink-0">
                      <Layers className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-sm font-bold text-[#f1ede5] block truncate">
                        {appointment.plate
                          ? `${appointment.vehicleModel} (${appointment.plate})`
                          : appointment.serviceTitle}
                      </span>
                      <span className="text-xs text-[#a9adae] block truncate">
                        {appointment.customerName ? `${appointment.customerName} · ` : ""}
                        {appointment.bayName} · {appointment.status}
                      </span>
                    </div>
                  </div>
                  <span className="text-xs font-mono text-[#a9adae] shrink-0">
                    {appointment.time} ({appointment.estimatedHours} h)
                  </span>
                </Card>
              ))}
            </div>
          )}

          {data.nextDays.length > 0 && (
            <div className="mt-2 flex flex-col gap-2">
              <span className="text-[11px] uppercase font-bold tracking-wider text-[#8a9092]">
                Próximos Dias
              </span>
              <div className="flex flex-col gap-1.5">
                {data.nextDays.map((item) => (
                  <Link
                    key={item.id}
                    href="/calendar"
                    className="rounded-lg border border-white/[0.06] bg-[#101314] px-3 py-2 flex items-center justify-between gap-3 hover:border-[#d3a548]/40 transition-colors"
                  >
                    <div className="min-w-0">
                      <span className="text-xs font-semibold text-[#f1ede5] block truncate">
                        {item.title}
                      </span>
                      <span className="text-[11px] text-[#8a9092] block truncate">
                        {item.customerName ? `${item.customerName} · ` : ""}
                        {item.bayName}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-[#d3a548] shrink-0">
                      {item.dateKey.slice(5).split("-").reverse().join("/")} · {item.time}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Coluna 2: Bloco de Notas conectado */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase font-bold tracking-wider text-[#8a9092]">
              Bloco de Notas & Apontamentos
            </span>
            <Link
              href="/notes"
              className="text-xs font-semibold text-[#f7d46d] hover:underline inline-flex items-center gap-1"
            >
              <span>Abrir Bloco de Notas</span>
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>

          <form onSubmit={handleQuickCreateNote} className="flex items-center gap-2">
            <input
              type="text"
              value={quickNoteTitle}
              onChange={(e) => setQuickNoteTitle(e.target.value)}
              placeholder="Adicionar apontamento rápido..."
              className="flex-1 rounded-lg border border-white/[0.1] bg-[#101314] px-3 py-2 text-xs text-[#f1ede5] placeholder:text-[#6b7072] focus:border-[#d3a548] focus:outline-none"
            />
            <Button
              type="submit"
              size="sm"
              disabled={creatingNote || !quickNoteTitle.trim()}
            >
              <Plus className="h-4 w-4" />
              <span>Guardar</span>
            </Button>
          </form>

          {notes.length === 0 ? (
            <Card className="p-4 bg-[#101314] border-white/[0.08]">
              <span className="text-xs text-[#8a9092]">
                Sem notas ainda. Cria um apontamento rápido acima ou abre o Bloco de Notas.
              </span>
            </Card>
          ) : (
            <div className="flex flex-col gap-2.5">
              {notes.slice(0, 4).map((note) => {
                const checklist = extractChecklistItems(note.body);
                const progress = countChecklistProgress(note.body);
                const { displayTitle, snippet } = extractNotePreview(note);
                return (
                  <Card
                    key={note.id}
                    className="p-3.5 bg-[#101314] border-white/[0.08] flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {note.pinned && (
                          <Pin className="h-3.5 w-3.5 text-[#f7d46d] shrink-0" />
                        )}
                        <Link
                          href="/notes"
                          className="text-sm font-bold text-[#f1ede5] hover:text-[#f7d46d] truncate"
                        >
                          {displayTitle}
                        </Link>
                      </div>
                      {progress.total > 0 && (
                        <span className="text-[11px] font-mono text-[#8a9092] shrink-0">
                          {progress.done}/{progress.total}
                        </span>
                      )}
                    </div>

                    {checklist.length > 0 ? (
                      <div className="flex flex-col gap-1">
                        {checklist.slice(0, 5).map((item) => (
                          <button
                            key={item.lineIndex}
                            type="button"
                            onClick={() => handleToggleChecklist(note, item.lineIndex)}
                            className="flex items-center gap-2 text-left text-xs py-0.5 rounded hover:bg-white/[0.04] px-1 -mx-1 cursor-pointer"
                          >
                            <span
                              className={`h-4 w-4 rounded-full border flex items-center justify-center shrink-0 ${
                                item.checked
                                  ? "border-[#d3a548] bg-[#d3a548] text-[#050606]"
                                  : "border-white/25"
                              }`}
                            >
                              {item.checked && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                            </span>
                            <span
                              className={
                                item.checked
                                  ? "line-through text-[#6b7072] truncate"
                                  : "text-[#d5d8d9] truncate"
                              }
                            >
                              {item.text || "Tarefa"}
                            </span>
                          </button>
                        ))}
                        {checklist.length > 5 && (
                          <Link
                            href="/notes"
                            className="text-[11px] text-[#f7d46d] hover:underline mt-0.5"
                          >
                            +{checklist.length - 5} itens no Bloco de Notas
                          </Link>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-[#8a9092] line-clamp-2">{snippet}</p>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Trabalho em Curso na Oficina */}
      {task ? (
        <div className="p-6 rounded-[20px] bg-gradient-to-br from-[#1b2021] via-[#101314] to-[#080a0b] border-2 border-[#d3a548]/40 shadow-2xl flex flex-col gap-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <Badge
                  variant="outline"
                  className="bg-[#d3a548]/20 text-[#f7d46d] border-[#d3a548]/40 text-xs font-bold"
                >
                  Trabalho em curso na oficina
                </Badge>
                {task.bayName && (
                  <span className="text-xs text-[#8a9092]">{task.bayName}</span>
                )}
              </div>
              <h2 className="text-2xl font-bold text-[#f1ede5]">{task.vehicleModel}</h2>
              <span className="font-mono text-xs font-bold text-[#d3a548]">
                {task.plate} · Ordem {task.workOrderNumber}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {task.checkinToken && (
                <Link
                  href={`/checkins/report/${task.checkinToken}`}
                  className={buttonStyles({
                    variant: "outline",
                    size: "sm",
                    className:
                      "bg-[#15191a] border-white/[0.08] hover:border-[#d3a548] text-[#f1ede5]",
                  })}
                >
                  <Camera className="h-4 w-4 text-[#d3a548]" />
                  <span>Ver danos do check-in</span>
                </Link>
              )}
              <Link
                href={`/production/${task.workOrderId}`}
                className={buttonStyles({ variant: "primary", size: "sm" })}
              >
                <ExternalLink className="h-4 w-4" />
                <span>Abrir produção</span>
              </Link>
            </div>
          </div>

          <div className="p-4 rounded-md bg-[#101314] border border-white/[0.06] flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="text-[12px] text-[#8a9092] uppercase font-bold tracking-wider block mb-1">
                  Fase {task.currentPhaseIndex || 1}/{task.totalPhases}
                  {task.currentPhaseName ? ` · ${task.currentPhaseName}` : ""}
                </span>
                <span className="text-sm font-bold text-[#f1ede5] block">
                  {task.serviceTitle}
                </span>
                {task.materialName && (
                  <span className="text-xs text-[#a9adae] mt-0.5 block">
                    Material: {task.materialName}
                    {task.batchNumber ? ` (Lote: ${task.batchNumber})` : ""}
                  </span>
                )}
              </div>

              <div className="flex flex-col items-start sm:items-end">
                <span className="text-[11px] text-[#8a9092] uppercase font-bold">
                  Tempo registado
                </span>
                <span className="font-mono text-2xl font-bold text-[#f7d46d] tracking-wider">
                  {task.actualHours.toFixed(1)} h
                </span>
                <span className="text-[11px] text-[#68a46b]">
                  Estimado: {task.estimatedHours.toFixed(1)} h
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-[11px] text-[#8a9092]">
                <span>Progresso da ordem</span>
                <span className="font-mono">{task.progress}%</span>
              </div>
              <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#d3a548] to-[#f7d46d]"
                  style={{ width: `${task.progress}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="p-6 rounded-[20px] bg-[#101314] border border-white/[0.08] text-center">
          <p className="text-sm text-[#a9adae]">
            Sem ordens de trabalho em curso neste momento.
          </p>
        </div>
      )}
    </div>
  );
}
