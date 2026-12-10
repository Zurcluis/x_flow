"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Car,
  CheckCircle2,
  ClipboardList,
  FlaskConical,
  Hourglass,
  Package,
  Wrench,
} from "lucide-react";
import type { ShopFloorData } from "@/server/shopfloor";

const DATE_FORMATTER = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  day: "numeric",
  month: "long",
  year: "numeric",
});

const TIME_FORMATTER = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

const STATUS_COLOR: Record<string, string> = {
  Agendada: "text-[#9fc0dd]",
  Confirmada: "text-[#9fc0dd]",
  "Por iniciar": "text-[#9fc0dd]",
  "Em curso": "text-[#68a46b]",
  "A aguardar peças": "text-[#f7d46d]",
  "Controlo de qualidade": "text-[#c8b5ef]",
  Concluída: "text-[#68a46b]",
  "Não compareceu": "text-[#8a9092]",
  Cancelada: "text-[#f05a50]",
};

function Clock({ now }: { now: Date | null }) {
  if (!now) {
    return <span className="text-4xl sm:text-5xl font-black font-mono text-[#f7d46d]">--:--</span>;
  }
  return (
    <span className="text-4xl sm:text-5xl font-black font-mono text-[#f7d46d] tabular-nums">
      {TIME_FORMATTER.format(now)}
    </span>
  );
}

export function ShopFloorView({ data }: { data: ShopFloorData }) {
  const router = useRouter();
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const clock = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(clock);
  }, []);

  useEffect(() => {
    const refresh = setInterval(() => router.refresh(), 60000);
    return () => clearInterval(refresh);
  }, [router]);

  const dateLabel = now ? DATE_FORMATTER.format(now) : "A carregar data...";

  const kpis = [
    { icon: Car, label: "Agenda hoje", value: data.appointmentsToday, color: "text-[#9fc0dd]" },
    { icon: Wrench, label: "Ordens abertas", value: data.workOrders.length, color: "text-[#68a46b]" },
    { icon: FlaskConical, label: "QC pendente", value: data.qcPending, color: "text-[#c8b5ef]" },
    { icon: CheckCircle2, label: "Concluídas hoje", value: data.completedToday, color: "text-[#f7d46d]" },
    { icon: Hourglass, label: "Propostas em espera", value: data.quotesAwaiting, color: "text-[#d3a548]" },
    {
      icon: data.criticalStock > 0 ? AlertTriangle : Package,
      label: "Stock em alerta",
      value: data.criticalStock,
      color: data.criticalStock > 0 ? "text-[#f05a50]" : "text-[#68a46b]",
    },
  ];

  const totalAgendaItems = data.appointments.length + data.calendarEvents.length;

  return (
    <div className="min-h-screen bg-[#050606] text-[#f1ede5] p-5 sm:p-8 flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-white/[0.08]">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-bold uppercase tracking-[0.3em] text-[#d3a548]">
              X-Flow · Painel da Oficina
            </span>
            {data.todayHolidayName && (
              <span className="rounded bg-[#f05a50]/15 border border-[#f05a50]/35 px-2 py-0.5 text-xs font-semibold text-[#f78e85]">
                Feriado: {data.todayHolidayName}
              </span>
            )}
            {!data.todayHolidayName && data.todayIsSunday && (
              <span className="rounded bg-white/[0.06] border border-white/15 px-2 py-0.5 text-xs font-semibold text-[#a9adae]">
                Domingo · Encerrado
              </span>
            )}
          </div>
          <span className="text-lg sm:text-xl text-[#a9adae] font-medium capitalize">
            {dateLabel}
          </span>
          <div className="flex items-center gap-3 mt-1 text-xs">
            <Link
              href="/"
              className="inline-flex items-center gap-1 text-[#8a9092] hover:text-[#f1ede5]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Voltar</span>
            </Link>
            <Link
              href="/calendar"
              className="inline-flex items-center gap-1 text-[#d3a548] hover:underline"
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>Calendário</span>
            </Link>
            <Link
              href="/production"
              className="inline-flex items-center gap-1 text-[#8cc78f] hover:underline"
            >
              <ClipboardList className="h-3.5 w-3.5" />
              <span>Produção</span>
            </Link>
          </div>
        </div>
        <Clock now={now} />
      </header>

      <div
        aria-live="polite"
        className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-4"
      >
        {kpis.map((k) => (
          <div
            key={k.label}
            className="p-4 sm:p-5 rounded-[18px] bg-[#101314] border border-white/[0.08] flex items-center gap-3 sm:gap-4"
          >
            <k.icon className={`h-8 w-8 sm:h-9 sm:w-9 shrink-0 ${k.color}`} />
            <div className="flex flex-col min-w-0">
              <span className="text-3xl sm:text-4xl font-black font-mono tabular-nums text-[#f1ede5]">
                {k.value}
              </span>
              <span className="text-[12px] sm:text-[13px] text-[#8a9092] font-semibold truncate">
                {k.label}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 flex-1">
        <section className="p-6 rounded-[18px] bg-[#101314] border border-white/[0.08] flex flex-col gap-3">
          <h2 className="text-sm font-black uppercase tracking-[0.2em] text-[#d3a548] flex items-center gap-2">
            <Calendar className="h-4 w-4" />
            Agenda de Hoje
          </h2>
          {totalAgendaItems === 0 ? (
            <p className="text-lg text-[#5a6062] py-10 text-center">
              Sem marcações para hoje
            </p>
          ) : (
            <div className="flex flex-col divide-y divide-white/[0.05]">
              {data.calendarEvents.map((ev) => (
                <div key={`ext-${ev.id}`} className="flex items-center gap-5 py-3">
                  <span className="text-xl sm:text-2xl font-black font-mono text-[#9ec0df] tabular-nums w-24 shrink-0">
                    {ev.allDay
                      ? "Dia todo"
                      : new Date(ev.startIso).toLocaleTimeString("pt-PT", {
                          hour: "2-digit",
                          minute: "2-digit",
                          timeZone: "Europe/Lisbon",
                        })}
                  </span>
                  <div className="flex-1 min-w-0">
                    <span className="text-lg sm:text-xl font-bold text-[#f1ede5] block truncate">
                      {ev.title}
                    </span>
                    <span className="text-sm text-[#8a9092] block truncate">
                      Google Calendar{ev.location ? ` · ${ev.location}` : ""}
                    </span>
                  </div>
                  <span className="text-xs font-bold uppercase tracking-wider text-[#9ec0df] shrink-0">
                    Bloco
                  </span>
                </div>
              ))}

              {data.appointments.map((a) => (
                <div key={a.id} className="flex items-center gap-5 py-3">
                  <span className="text-xl sm:text-2xl font-black font-mono text-[#f7d46d] tabular-nums w-24 shrink-0">
                    {a.time}
                  </span>
                  <div className="flex-1 min-w-0">
                    <span className="text-lg sm:text-xl font-bold text-[#f1ede5] block truncate">
                      {a.plate ? `${a.plate} · ${a.vehicle}` : a.serviceTitle}
                    </span>
                    <span className="text-sm text-[#8a9092] block truncate">
                      {a.customer} · {a.bay} · {a.technician}
                    </span>
                  </div>
                  <span
                    className={`text-sm font-bold shrink-0 ${STATUS_COLOR[a.status] ?? "text-[#a9adae]"}`}
                  >
                    {a.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="p-6 rounded-[18px] bg-[#101314] border border-white/[0.08] flex flex-col gap-3">
          <h2 className="text-sm font-black uppercase tracking-[0.2em] text-[#68a46b] flex items-center gap-2">
            <ClipboardList className="h-4 w-4" />
            Ordens de Trabalho em Curso
          </h2>
          {data.workOrders.length === 0 ? (
            <p className="text-lg text-[#5a6062] py-10 text-center">
              Sem ordens abertas
            </p>
          ) : (
            <div className="flex flex-col divide-y divide-white/[0.05]">
              {data.workOrders.map((wo) => (
                <Link
                  key={wo.id}
                  href={`/production/${wo.id}`}
                  className="flex items-center gap-5 py-3 hover:bg-white/[0.02] rounded-md px-2 -mx-2 transition-colors"
                >
                  <span className="text-sm font-black font-mono text-[#d3a548] w-24 shrink-0">
                    {wo.number}
                  </span>
                  <div className="flex-1 min-w-0">
                    <span className="text-lg sm:text-xl font-bold text-[#f1ede5] block truncate">
                      {wo.plate ? `${wo.plate} · ${wo.vehicle}` : wo.service}
                    </span>
                    <span className="text-sm text-[#8a9092] block truncate">
                      {wo.service} · {wo.technician}
                    </span>
                    <div className="mt-1.5 h-1.5 w-full max-w-xs rounded-full bg-white/[0.08] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#d3a548] to-[#f7d46d]"
                        style={{ width: `${wo.progress}%` }}
                      />
                    </div>
                  </div>
                  <div className="flex flex-col items-end shrink-0">
                    <span className="text-xl font-black font-mono text-[#f1ede5] tabular-nums">
                      {wo.progress}%
                    </span>
                    <span
                      className={`text-xs font-bold ${STATUS_COLOR[wo.status] ?? "text-[#a9adae]"}`}
                    >
                      {wo.status}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
