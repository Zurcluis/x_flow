"use client";

import React, { useState, useTransition } from "react";
import { Mail, RefreshCw, Send, Clock, CheckCircle2, AlertCircle, Save } from "lucide-react";
import { Card } from "@/components/ui/card";
import { buttonStyles } from "@/components/ui/button";
import { MUSE_CADENCE_OPTIONS } from "@/domains/muse/rules";
import { updateMuseConfigAction } from "@/app/actions/muse";
import type { MuseEmailConfig, MuseEmailLogEntry } from "@/server/muse/bridge";

export function MuseSettingsTab({
  initialConfig,
  initialLogs,
}: {
  initialConfig: MuseEmailConfig | null;
  initialLogs: MuseEmailLogEntry[];
}) {
  const [config, setConfig] = useState<MuseEmailConfig | null>(initialConfig);
  const [logs, setLogs] = useState<MuseEmailLogEntry[]>(initialLogs);
  const [enabled, setEnabled] = useState(initialConfig?.enabled ?? true);
  const [labelName, setLabelName] = useState(initialConfig?.labelName ?? "xflow");
  const [targetEmail, setTargetEmail] = useState(
    initialConfig?.targetEmail ?? "xmotionwrap@gmail.com"
  );
  const [cadenceMinutes, setCadenceMinutes] = useState<number>(
    initialConfig?.cadenceMinutes ?? 60
  );
  const [sendBriefing, setSendBriefing] = useState(initialConfig?.sendBriefing ?? true);
  const [replyToRequests, setReplyToRequests] = useState(
    initialConfig?.replyToRequests ?? true
  );
  const [workshopHoursOnly, setWorkshopHoursOnly] = useState(
    initialConfig?.workshopHoursOnly ?? true
  );

  const [isSaving, startSaving] = useTransition();
  const [isSyncing, setIsSyncing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  const handleSave = () => {
    setFeedback(null);
    startSaving(async () => {
      const res = await updateMuseConfigAction({
        enabled,
        labelName,
        targetEmail,
        cadenceMinutes,
        sendBriefing,
        replyToRequests,
        workshopHoursOnly,
      });
      if (res.ok) {
        setConfig(res.config);
        setFeedback({ type: "success", text: "Configuração da ponte Muse guardada!" });
      } else {
        setFeedback({ type: "error", text: res.error });
      }
    });
  };

  const handleRunSync = async (forceBriefing: boolean) => {
    setFeedback(null);
    setIsSyncing(true);
    try {
      const response = await fetch("/api/muse/sync", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ forceBriefing }),
      });
      const res = (await response.json()) as
        | { ok: true; report: { ok: boolean; summary: string; errors: string[] }; logs: MuseEmailLogEntry[] }
        | { ok: false; error: string };
      if (response.ok && res.ok) {
        setLogs(res.logs);
        setFeedback({
          type: res.report.ok ? "success" : "error",
          text: res.report.ok
            ? `Sincronização concluída: ${res.report.summary}`
            : `Sincronização com avisos: ${res.report.errors.join("; ")}`,
        });
      } else {
        setFeedback({
          type: "error",
          text: !res.ok ? res.error : "Erro ao sincronizar ponte Muse.",
        });
      }
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Erro de rede ao sincronizar.",
      });
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {feedback && (
        <div
          className={`flex items-center gap-2 px-4 py-3 rounded-md text-xs font-semibold ${
            feedback.type === "success"
              ? "bg-[#68a46b]/15 text-[#68a46b] border border-[#68a46b]/30"
              : "bg-red-500/15 text-red-400 border border-red-500/30"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6 flex flex-col gap-5 bg-[#121618] border border-white/[0.06]">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-[#d3a548]/10 text-[#d3a548]">
                <Mail className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-bold text-sm text-[#f1ede5]">Ponte Muse ↔ X-Flow</h2>
                <p className="text-[11px] text-[#a9adae]">
                  Comunicação bidirecional automática na etiqueta Gmail.
                </p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-white/10 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#d3a548]" />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-[#c8cdce]">Email de destino</label>
              <input
                type="email"
                value={targetEmail}
                onChange={(e) => setTargetEmail(e.target.value)}
                className="bg-[#0c0f10] border border-white/[0.08] rounded-md px-3 py-2 text-xs text-[#f1ede5] focus:outline-none focus:border-[#d3a548]"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-[#c8cdce]">Etiqueta Gmail</label>
              <input
                type="text"
                value={labelName}
                onChange={(e) => setLabelName(e.target.value)}
                className="bg-[#0c0f10] border border-white/[0.08] rounded-md px-3 py-2 text-xs text-[#f1ede5] focus:outline-none focus:border-[#d3a548]"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium text-[#c8cdce] flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-[#d3a548]" />
              Cadência do resumo automático
            </label>
            <select
              value={cadenceMinutes}
              onChange={(e) => setCadenceMinutes(Number(e.target.value))}
              className="bg-[#0c0f10] border border-white/[0.08] rounded-md px-3 py-2 text-xs text-[#f1ede5] focus:outline-none focus:border-[#d3a548]"
            >
              {MUSE_CADENCE_OPTIONS.map((opt) => (
                <option key={opt.minutes} value={opt.minutes}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-2.5 pt-1">
            <label className="flex items-center gap-2.5 text-xs text-[#c8cdce] cursor-pointer">
              <input
                type="checkbox"
                checked={sendBriefing}
                onChange={(e) => setSendBriefing(e.target.checked)}
                className="rounded border-white/20 bg-[#0c0f10] accent-[#d3a548]"
              />
              <span>Enviar resumo de estado do X-Flow (X-Flow → Muse)</span>
            </label>
            <label className="flex items-center gap-2.5 text-xs text-[#c8cdce] cursor-pointer">
              <input
                type="checkbox"
                checked={replyToRequests}
                onChange={(e) => setReplyToRequests(e.target.checked)}
                className="rounded border-white/20 bg-[#0c0f10] accent-[#d3a548]"
              />
              <span>Responder automaticamente a pedidos do Muse (Muse → X-Flow)</span>
            </label>
            <label className="flex items-center gap-2.5 text-xs text-[#c8cdce] cursor-pointer">
              <input
                type="checkbox"
                checked={workshopHoursOnly}
                onChange={(e) => setWorkshopHoursOnly(e.target.checked)}
                className="rounded border-white/20 bg-[#0c0f10] accent-[#d3a548]"
              />
              <span>Apenas no horário da oficina (Seg–Sex 08:30–17:30 · Sáb 09:00–13:00)</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.06]">
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className={buttonStyles({
                variant: "primary",
                size: "sm",
                className: "flex items-center gap-1.5 bg-[#d3a548] text-black hover:bg-[#e0b459] font-bold cursor-pointer",
              })}
            >
              <Save className="h-3.5 w-3.5" />
              <span>{isSaving ? "A guardar..." : "Guardar Cadência"}</span>
            </button>
            <button
              type="button"
              onClick={() => handleRunSync(false)}
              disabled={isSyncing}
              className={buttonStyles({
                variant: "secondary",
                size: "sm",
                className: "flex items-center gap-1.5 cursor-pointer",
              })}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? "animate-spin" : ""}`} />
              <span>{isSyncing ? "A sincronizar..." : "Verificar Pedidos Agora"}</span>
            </button>
            <button
              type="button"
              onClick={() => handleRunSync(true)}
              disabled={isSyncing}
              className={buttonStyles({
                variant: "secondary",
                size: "sm",
                className: "flex items-center gap-1.5 cursor-pointer",
              })}
            >
              <Send className="h-3.5 w-3.5" />
              <span>Enviar Resumo Agora</span>
            </button>
          </div>
        </Card>

        <Card className="p-6 flex flex-col gap-4 bg-[#121618] border border-white/[0.06]">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-bold text-sm text-[#f1ede5]">Estado e Registo</h2>
              <p className="text-[11px] text-[#a9adae]">
                Endpoint automático: <code className="text-[#d3a548]">/api/cron/muse-sync</code>
              </p>
            </div>
            {config?.lastStatus && (
              <span
                className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                  config.lastStatus === "ok"
                    ? "bg-[#68a46b]/20 text-[#68a46b]"
                    : config.lastStatus === "skipped"
                      ? "bg-white/10 text-[#a9adae]"
                      : "bg-red-500/20 text-red-400"
                }`}
              >
                {config.lastStatus}
              </span>
            )}
          </div>

          {config?.lastSummary && (
            <div className="p-3 rounded-lg bg-[#0c0f10] border border-white/[0.05] text-xs text-[#c8cdce]">
              <div className="text-[10px] text-[#8a9092] mb-1">
                Última execução:{" "}
                {config.lastSyncAt
                  ? new Date(config.lastSyncAt).toLocaleString("pt-PT", {
                      timeZone: "Europe/Lisbon",
                    })
                  : "—"}
              </div>
              <div>{config.lastSummary}</div>
            </div>
          )}

          <div className="flex flex-col gap-2 max-h-[280px] overflow-y-auto pr-1">
            {logs.length === 0 ? (
              <p className="text-xs text-[#8a9092] py-4 text-center">
                Ainda sem trocas registadas nesta organização.
              </p>
            ) : (
              logs.map((log) => (
                <div
                  key={log.id}
                  className="p-2.5 rounded-md bg-[#0c0f10] border border-white/[0.04] flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-[#f1ede5]">
                      {log.direction === "outbound_briefing"
                        ? "Resumo → Muse"
                        : "Resposta ← Muse"}
                    </span>
                    <span className="text-[10px] text-[#8a9092]">
                      {new Date(log.createdAt).toLocaleString("pt-PT", {
                        timeZone: "Europe/Lisbon",
                      })}
                    </span>
                  </div>
                  {log.subject && (
                    <div className="text-[11px] text-[#d3a548] truncate">{log.subject}</div>
                  )}
                  {log.summary && (
                    <div className="text-[11px] text-[#a9adae] line-clamp-2">{log.summary}</div>
                  )}
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
