"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Globe,
  MapPin,
  Palette,
  Plus,
  Radio,
  RefreshCw,
  Repeat,
  Settings,
  Trash2,
  Users,
  Video,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  CalendarReminder,
  CalendarRemindersConfig,
  CalendarSyncStatusSummary,
  CalendarTransparency,
  CalendarVisibility,
  ExternalCalendarEvent,
  GoogleCalendarOption,
  WORKSHOP_JOB_OPTIONS,
} from "@/domains/calendar/types";
import {
  GOOGLE_EVENT_COLORS,
  RECURRENCE_OPTIONS,
  RecurrenceEndType,
  RecurrenceFreq,
  RecurrencePreset,
  RecurrenceWeekday,
  WEEKDAY_ORDER,
  buildCustomRrule,
  buildRruleFromPreset,
  describeRrulePt,
  normalizeAttendeeEmails,
  parseCustomRrule,
  parseRruleToPreset,
} from "@/domains/calendar/google-sync";
import {
  addCivilDays,
  civilDateFromKey,
  civilDateKey,
  parseDateKey,
  parseTime,
  todayWorkshopDateKey,
  workshopDateKey,
  workshopIsoFromWallTime,
} from "@/domains/calendar/datetime";
import {
  deleteExternalCalendarEventAction,
  listSelectableGoogleCalendarsAction,
  saveExternalCalendarEventAction,
  selectTargetGoogleCalendarAction,
} from "@/app/actions/calendar";

function formatShortDate(dateKey: string): string {
  const [year, month, day] = dateKey.split("-");
  if (!year || !month || !day) return dateKey;
  return `${day}/${month}/${year}`;
}

function formatLastSynced(iso?: string): string {
  if (!iso) return "Nunca sincronizado";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Sincronizado";
  return new Intl.DateTimeFormat("pt-PT", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "Europe/Lisbon",
  }).format(date);
}

export interface GoogleEventRichFields {
  location: string;
  colorId: string;
  recurrenceRule: string;
  attendees: string[];
  reminders: CalendarRemindersConfig | null;
  transparency: CalendarTransparency;
  visibility: CalendarVisibility;
  createMeetRoom: boolean;
}

type ReminderUnit = "minutes" | "hours" | "days" | "weeks";

function decomposeMinutes(totalMinutes: number): { value: number; unit: ReminderUnit } {
  if (totalMinutes >= 10080 && totalMinutes % 10080 === 0) {
    return { value: totalMinutes / 10080, unit: "weeks" };
  }
  if (totalMinutes >= 1440 && totalMinutes % 1440 === 0) {
    return { value: totalMinutes / 1440, unit: "days" };
  }
  if (totalMinutes >= 60 && totalMinutes % 60 === 0) {
    return { value: totalMinutes / 60, unit: "hours" };
  }
  return { value: Math.max(0, totalMinutes), unit: "minutes" };
}

function composeMinutes(value: number, unit: ReminderUnit): number {
  const safe = Math.max(1, Math.min(999, Math.floor(value || 1)));
  switch (unit) {
    case "weeks":
      return Math.min(40320, safe * 10080);
    case "days":
      return Math.min(40320, safe * 1440);
    case "hours":
      return Math.min(40320, safe * 60);
    default:
      return Math.min(40320, safe);
  }
}

function getEffectiveReminders(config?: CalendarRemindersConfig | null): CalendarReminder[] {
  if (!config || config.useDefault) {
    return [{ method: "popup", minutes: 30 }];
  }
  return config.overrides ?? [];
}

export function GoogleEventOptionsPanel({
  value,
  onChange,
  meetLink,
  calendarName,
  defaultExpanded = true,
  collapsible = false,
}: {
  value: GoogleEventRichFields;
  onChange: (next: GoogleEventRichFields) => void;
  meetLink?: string;
  calendarName?: string;
  defaultExpanded?: boolean;
  collapsible?: boolean;
}) {
  const [expanded, setExpanded] = useState(collapsible ? defaultExpanded : true);
  const [guestDraft, setGuestDraft] = useState("");
  const [copiedMeet, setCopiedMeet] = useState(false);
  const [guestsCanModify, setGuestsCanModify] = useState(false);
  const [guestsCanInviteOthers, setGuestsCanInviteOthers] = useState(true);
  const [guestsCanSeeOtherGuests, setGuestsCanSeeOtherGuests] = useState(true);

  const parsedRecurrence = parseRruleToPreset(value.recurrenceRule);
  const customConfig = parseCustomRrule(value.recurrenceRule);
  const recurrenceSummary = describeRrulePt(value.recurrenceRule);
  const remindersList = getEffectiveReminders(value.reminders);

  const addGuests = (raw: string) => {
    const parsed = normalizeAttendeeEmails(raw);
    if (parsed.length === 0) return;
    const merged = normalizeAttendeeEmails([...value.attendees, ...parsed]);
    onChange({ ...value, attendees: merged });
    setGuestDraft("");
  };

  const updateReminders = (nextList: CalendarReminder[]) => {
    onChange({
      ...value,
      reminders: {
        useDefault: false,
        overrides: nextList.slice(0, 5),
      },
    });
  };

  const handleAddReminder = () => {
    if (remindersList.length >= 5) return;
    updateReminders([...remindersList, { method: "popup", minutes: 10 }]);
  };

  const handleCopyMeet = () => {
    if (!meetLink || typeof navigator === "undefined" || !navigator.clipboard) return;
    navigator.clipboard.writeText(meetLink).then(() => {
      setCopiedMeet(true);
      setTimeout(() => setCopiedMeet(false), 1800);
    }).catch(() => undefined);
  };

  const toggleWeekday = (day: RecurrenceWeekday) => {
    const exists = customConfig.byDay.includes(day);
    const nextDays = exists
      ? customConfig.byDay.filter((d) => d !== day)
      : [...customConfig.byDay, day];
    onChange({
      ...value,
      recurrenceRule: buildCustomRrule({
        ...customConfig,
        freq: "WEEKLY",
        byDay: nextDays.length > 0 ? nextDays : [day],
      }),
    });
  };

  const activeTagsCount =
    (value.colorId ? 1 : 0) +
    (value.recurrenceRule ? 1 : 0) +
    (value.attendees.length > 0 ? 1 : 0) +
    (value.createMeetRoom || meetLink ? 1 : 0) +
    (value.location ? 1 : 0);

  const showBody = !collapsible || expanded;

  return (
    <div className="rounded-md border border-white/[0.08] bg-[#141819]">
      {collapsible && (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-left text-xs font-semibold text-[#f1ede5] hover:bg-white/[0.03]"
        >
          <span className="flex items-center gap-2">
            <Palette className="h-3.5 w-3.5 text-[#d3a548]" />
            <span>Opções Google Calendar (cor, repetição, convidados, lembretes, Meet)</span>
            {activeTagsCount > 0 && (
              <span className="rounded-full bg-[#d3a548]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#f7d46d]">
                {activeTagsCount}
              </span>
            )}
          </span>
          {expanded ? (
            <ChevronUp className="h-4 w-4 text-[#8a9092]" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[#8a9092]" />
          )}
        </button>
      )}

      {showBody && (
        <div
          className={`flex flex-col gap-3.5 p-3.5 text-xs ${
            collapsible ? "border-t border-white/[0.06]" : ""
          }`}
        >
          {/* Google Meet */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-white/[0.06] bg-[#101314] px-3 py-2">
            <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-[#f1ede5]">
              <input
                type="checkbox"
                checked={value.createMeetRoom}
                onChange={(e) => onChange({ ...value, createMeetRoom: e.target.checked })}
                className="h-4 w-4 accent-[#d3a548]"
              />
              <Video className="h-4 w-4 text-[#68a46b]" />
              <span>Adicionar videoconferência do Google Meet</span>
            </label>

            {meetLink && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyMeet}
                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-white/[0.1] bg-[#15191a] px-2 py-1 text-[11px] text-[#a9adae] hover:text-[#f1ede5]"
                  title="Copiar link Google Meet"
                >
                  {copiedMeet ? <Check className="h-3 w-3 text-[#68a46b]" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedMeet ? "Copiado" : "Copiar link"}</span>
                </button>
                <a
                  href={meetLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded border border-[#68a46b]/40 bg-[#68a46b]/15 px-2.5 py-1 text-[11px] font-semibold text-[#8cc78f] hover:brightness-110"
                >
                  <Video className="h-3 w-3" />
                  <span>Abrir Meet</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}
          </div>

          {/* Localização */}
          <label className="flex flex-col gap-1 font-semibold text-[#a9adae]">
            <span className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5" />
              Adicionar localização
            </span>
            <input
              type="text"
              value={value.location}
              onChange={(e) => onChange({ ...value, location: e.target.value })}
              placeholder="Ex: X-Motion Barcelos"
              className="h-9 w-full rounded-sm border border-white/[0.08] bg-[#101314] px-3 text-xs text-[#f1ede5] focus:border-[#d3a548]"
            />
          </label>

          {/* Repetição (com opção Personalizar estilo Google Calendar) */}
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <label className="flex flex-col gap-1 font-semibold text-[#a9adae] sm:col-span-2">
                <span className="flex items-center gap-1.5">
                  <Repeat className="h-3.5 w-3.5" />
                  Repetição
                </span>
                <select
                  value={parsedRecurrence.preset}
                  onChange={(e) => {
                    const preset = e.target.value as RecurrencePreset;
                    if (preset === "custom") {
                      onChange({
                        ...value,
                        recurrenceRule: buildCustomRrule(customConfig),
                      });
                    } else {
                      const nextRule =
                        buildRruleFromPreset(preset, parsedRecurrence.count) ?? "";
                      onChange({ ...value, recurrenceRule: nextRule });
                    }
                  }}
                  className="h-9 w-full cursor-pointer rounded-sm border border-white/[0.08] bg-[#101314] px-2.5 text-xs text-[#f1ede5] focus:border-[#d3a548]"
                >
                  {RECURRENCE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              {parsedRecurrence.preset !== "none" && parsedRecurrence.preset !== "custom" && (
                <label className="flex flex-col gap-1 font-semibold text-[#a9adae]">
                  Ocorrências (opc.)
                  <input
                    type="number"
                    min={1}
                    max={365}
                    placeholder="Contínuo"
                    value={parsedRecurrence.count ?? ""}
                    onChange={(e) => {
                      const num = e.target.value ? Number(e.target.value) : null;
                      const nextRule =
                        buildRruleFromPreset(
                          parsedRecurrence.preset,
                          num && Number.isInteger(num) ? num : null
                        ) ?? "";
                      onChange({ ...value, recurrenceRule: nextRule });
                    }}
                    className="h-9 w-full rounded-sm border border-white/[0.08] bg-[#101314] px-2.5 text-xs text-[#f1ede5] focus:border-[#d3a548]"
                  />
                </label>
              )}
            </div>

            {parsedRecurrence.preset === "custom" && (
              <div className="flex flex-col gap-2.5 rounded-md border border-[#d3a548]/30 bg-[#101314] p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold text-[#a9adae]">
                    Repetir a cada
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    aria-label="Intervalo de repetição"
                    value={customConfig.interval}
                    onChange={(e) =>
                      onChange({
                        ...value,
                        recurrenceRule: buildCustomRrule({
                          ...customConfig,
                          interval: Math.max(1, Number(e.target.value) || 1),
                        }),
                      })
                    }
                    className="h-8 w-16 rounded-sm border border-white/[0.08] bg-[#15191a] px-2 text-center text-xs text-[#f1ede5] focus:border-[#d3a548]"
                  />
                  <select
                    aria-label="Frequência de repetição"
                    value={customConfig.freq}
                    onChange={(e) =>
                      onChange({
                        ...value,
                        recurrenceRule: buildCustomRrule({
                          ...customConfig,
                          freq: e.target.value as RecurrenceFreq,
                        }),
                      })
                    }
                    className="h-8 cursor-pointer rounded-sm border border-white/[0.08] bg-[#15191a] px-2 text-xs text-[#f1ede5] focus:border-[#d3a548]"
                  >
                    <option value="DAILY">dia(s)</option>
                    <option value="WEEKLY">semana(s)</option>
                    <option value="MONTHLY">mês(es)</option>
                    <option value="YEARLY">ano(s)</option>
                  </select>
                </div>

                {customConfig.freq === "WEEKLY" && (
                  <div className="flex flex-col gap-1">
                    <span className="text-[11px] font-semibold text-[#a9adae]">
                      Repetir em
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {WEEKDAY_ORDER.map((day) => {
                        const active = customConfig.byDay.includes(day.code);
                        return (
                          <button
                            key={day.code}
                            type="button"
                            title={day.label}
                            aria-label={day.label}
                            aria-pressed={active}
                            onClick={() => toggleWeekday(day.code)}
                            className={`h-7 w-7 cursor-pointer rounded-full text-[11px] font-bold transition-colors ${
                              active
                                ? "bg-[#d3a548] text-[#050606]"
                                : "border border-white/[0.12] bg-[#15191a] text-[#a9adae] hover:text-[#f1ede5]"
                            }`}
                          >
                            {day.short}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold text-[#a9adae]">Termina:</span>
                  <select
                    aria-label="Término da repetição"
                    value={customConfig.endType}
                    onChange={(e) => {
                      const endType = e.target.value as RecurrenceEndType;
                      onChange({
                        ...value,
                        recurrenceRule: buildCustomRrule({
                          ...customConfig,
                          endType,
                          count: endType === "after" ? customConfig.count ?? 10 : undefined,
                          untilDate:
                            endType === "on"
                              ? customConfig.untilDate ?? todayWorkshopDateKey()
                              : undefined,
                        }),
                      });
                    }}
                    className="h-8 cursor-pointer rounded-sm border border-white/[0.08] bg-[#15191a] px-2 text-xs text-[#f1ede5] focus:border-[#d3a548]"
                  >
                    <option value="never">Nunca</option>
                    <option value="on">Em data</option>
                    <option value="after">Após ocorrências</option>
                  </select>

                  {customConfig.endType === "on" && (
                    <input
                      type="date"
                      aria-label="Data de término da repetição"
                      value={customConfig.untilDate ?? todayWorkshopDateKey()}
                      onChange={(e) =>
                        onChange({
                          ...value,
                          recurrenceRule: buildCustomRrule({
                            ...customConfig,
                            endType: "on",
                            untilDate: e.target.value,
                          }),
                        })
                      }
                      className="h-8 rounded-sm border border-white/[0.08] bg-[#15191a] px-2 text-xs text-[#f1ede5] focus:border-[#d3a548]"
                    />
                  )}

                  {customConfig.endType === "after" && (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={1}
                        max={365}
                        aria-label="Número de ocorrências"
                        value={customConfig.count ?? 10}
                        onChange={(e) =>
                          onChange({
                            ...value,
                            recurrenceRule: buildCustomRrule({
                              ...customConfig,
                              endType: "after",
                              count: Math.max(1, Number(e.target.value) || 1),
                            }),
                          })
                        }
                        className="h-8 w-16 rounded-sm border border-white/[0.08] bg-[#15191a] px-2 text-center text-xs text-[#f1ede5] focus:border-[#d3a548]"
                      />
                      <span className="text-[11px] text-[#8a9092]">ocorrências</span>
                    </div>
                  )}
                </div>

                {recurrenceSummary && (
                  <p className="text-[11px] text-[#f7d46d]">{recurrenceSummary}</p>
                )}
              </div>
            )}
          </div>

          {/* Convidados + Permissões */}
          <div className="flex flex-col gap-1.5">
            <span className="flex items-center gap-1.5 font-semibold text-[#a9adae]">
              <Users className="h-3.5 w-3.5" />
              Adicionar convidados (envia convite Google Calendar)
            </span>
            <div className="flex gap-2">
              <input
                type="email"
                value={guestDraft}
                onChange={(e) => setGuestDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") {
                    e.preventDefault();
                    addGuests(guestDraft);
                  }
                }}
                placeholder="cliente@exemplo.pt"
                className="h-9 flex-1 rounded-sm border border-white/[0.08] bg-[#101314] px-3 text-xs text-[#f1ede5] focus:border-[#d3a548]"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => addGuests(guestDraft)}
              >
                Adicionar
              </Button>
            </div>
            {value.attendees.length > 0 && (
              <>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {value.attendees.map((email) => (
                    <span
                      key={email}
                      className="inline-flex items-center gap-1 rounded-full border border-[#6e93b5]/40 bg-[#6e93b5]/15 px-2.5 py-0.5 text-[11px] text-[#b7d3eb]"
                    >
                      {email}
                      <button
                        type="button"
                        onClick={() =>
                          onChange({
                            ...value,
                            attendees: value.attendees.filter((item) => item !== email),
                          })
                        }
                        aria-label={`Remover ${email}`}
                        className="cursor-pointer opacity-75 hover:opacity-100"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-[#a9adae]">
                  <span className="font-semibold text-[#8a9092]">Permissões:</span>
                  <label className="flex cursor-pointer items-center gap-1">
                    <input
                      type="checkbox"
                      checked={guestsCanModify}
                      onChange={(e) => setGuestsCanModify(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#d3a548]"
                    />
                    <span>Modificar evento</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-1">
                    <input
                      type="checkbox"
                      checked={guestsCanInviteOthers}
                      onChange={(e) => setGuestsCanInviteOthers(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#d3a548]"
                    />
                    <span>Convidar outras pessoas</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-1">
                    <input
                      type="checkbox"
                      checked={guestsCanSeeOtherGuests}
                      onChange={(e) => setGuestsCanSeeOtherGuests(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#d3a548]"
                    />
                    <span>Ver lista de convidados</span>
                  </label>
                </div>
              </>
            )}
          </div>

          {/* Notificações múltiplas (até 5, igual ao Google Calendar) */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-semibold text-[#a9adae]">
                <Bell className="h-3.5 w-3.5" />
                Notificações / Lembretes
              </span>
              {remindersList.length < 5 && (
                <button
                  type="button"
                  onClick={handleAddReminder}
                  className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#d3a548] hover:underline"
                >
                  <Plus className="h-3 w-3" />
                  <span>Adicionar notificação</span>
                </button>
              )}
            </div>

            {remindersList.length === 0 ? (
              <p className="text-[11px] text-[#8a9092]">
                Sem notificações definidas.
              </p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {remindersList.map((rem, idx) => {
                  const decomposed = decomposeMinutes(rem.minutes);
                  return (
                    <div key={`${idx}-${rem.method}`} className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label={`Método da notificação ${idx + 1}`}
                        value={rem.method}
                        onChange={(e) => {
                          const next = [...remindersList];
                          next[idx] = {
                            ...rem,
                            method: e.target.value as "popup" | "email",
                          };
                          updateReminders(next);
                        }}
                        className="h-8 cursor-pointer rounded-sm border border-white/[0.08] bg-[#101314] px-2 text-xs text-[#f1ede5] focus:border-[#d3a548]"
                      >
                        <option value="popup">Notificação</option>
                        <option value="email">E-mail</option>
                      </select>
                      <input
                        type="number"
                        min={1}
                        max={999}
                        aria-label={`Valor da notificação ${idx + 1}`}
                        value={decomposed.value}
                        onChange={(e) => {
                          const val = Math.max(1, Number(e.target.value) || 1);
                          const next = [...remindersList];
                          next[idx] = {
                            ...rem,
                            minutes: composeMinutes(val, decomposed.unit),
                          };
                          updateReminders(next);
                        }}
                        className="h-8 w-16 rounded-sm border border-white/[0.08] bg-[#101314] px-2 text-center text-xs text-[#f1ede5] focus:border-[#d3a548]"
                      />
                      <select
                        aria-label={`Unidade da notificação ${idx + 1}`}
                        value={decomposed.unit}
                        onChange={(e) => {
                          const unit = e.target.value as ReminderUnit;
                          const next = [...remindersList];
                          next[idx] = {
                            ...rem,
                            minutes: composeMinutes(decomposed.value, unit),
                          };
                          updateReminders(next);
                        }}
                        className="h-8 cursor-pointer rounded-sm border border-white/[0.08] bg-[#101314] px-2 text-xs text-[#f1ede5] focus:border-[#d3a548]"
                      >
                        <option value="minutes">minutos antes</option>
                        <option value="hours">horas antes</option>
                        <option value="days">dias antes</option>
                        <option value="weeks">semanas antes</option>
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          updateReminders(remindersList.filter((_, itemIdx) => itemIdx !== idx))
                        }
                        aria-label={`Remover notificação ${idx + 1}`}
                        className="cursor-pointer rounded p-1 text-[#8a9092] hover:bg-white/[0.06] hover:text-[#f05a50]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Cor do evento (11 cores oficiais do Google Calendar) */}
          <div className="flex flex-col gap-1.5">
            <span className="flex items-center gap-1.5 font-semibold text-[#a9adae]">
              <Palette className="h-3.5 w-3.5" />
              Cor no Google Calendar
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onChange({ ...value, colorId: "" })}
                className={`cursor-pointer rounded border px-2 py-1 text-[11px] ${
                  !value.colorId
                    ? "border-[#d3a548] bg-[#1f1b14] text-[#f7d46d]"
                    : "border-white/[0.1] text-[#8a9092] hover:text-[#f1ede5]"
                }`}
              >
                Padrão
              </button>
              {GOOGLE_EVENT_COLORS.map((preset) => {
                const selected = value.colorId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.label}
                    aria-label={`Cor ${preset.label}`}
                    onClick={() => onChange({ ...value, colorId: preset.id })}
                    className={`h-6 w-6 cursor-pointer rounded-full border-2 transition-transform ${
                      selected
                        ? "scale-110 border-[#f1ede5] ring-2 ring-[#d3a548]"
                        : "border-transparent hover:scale-105"
                    }`}
                    style={{ backgroundColor: preset.hex }}
                  />
                );
              })}
            </div>
          </div>

          {/* Calendário, Disponibilidade & Visibilidade */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="flex flex-col gap-1 font-semibold text-[#a9adae]">
              <span className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" />
                Calendário
              </span>
              <span className="flex h-9 items-center truncate rounded-sm border border-white/[0.06] bg-[#101314] px-2.5 text-xs font-normal text-[#f1ede5]">
                {calendarName || "Google Principal"}
              </span>
            </div>

            <label className="flex flex-col gap-1 font-semibold text-[#a9adae]">
              Mostrar como
              <select
                value={value.transparency}
                onChange={(e) =>
                  onChange({
                    ...value,
                    transparency: e.target.value as CalendarTransparency,
                  })
                }
                className="h-9 w-full cursor-pointer rounded-sm border border-white/[0.08] bg-[#101314] px-2.5 text-xs text-[#f1ede5] focus:border-[#d3a548]"
              >
                <option value="opaque">Ocupado</option>
                <option value="transparent">Livre</option>
              </select>
            </label>

            <label className="flex flex-col gap-1 font-semibold text-[#a9adae]">
              Visibilidade
              <select
                value={value.visibility}
                onChange={(e) =>
                  onChange({
                    ...value,
                    visibility: e.target.value as CalendarVisibility,
                  })
                }
                className="h-9 w-full cursor-pointer rounded-sm border border-white/[0.08] bg-[#101314] px-2.5 text-xs text-[#f1ede5] focus:border-[#d3a548]"
              >
                <option value="default">Visibilidade predefinida</option>
                <option value="public">Público</option>
                <option value="private">Privado</option>
              </select>
            </label>
          </div>
        </div>
      )}
    </div>
  );
}

export function GoogleSyncStrip({
  status,
  syncing,
  canManageSettings,
  onSyncNow,
  onOpenSettings,
  onOpenQuickEvent,
}: {
  status: CalendarSyncStatusSummary;
  syncing: boolean;
  canManageSettings: boolean;
  onSyncNow: () => void;
  onOpenSettings: () => void;
  onOpenQuickEvent: () => void;
}) {
  const dotColor = !status.configured
    ? "bg-[#747a7c]"
    : status.status === "active"
      ? "bg-[#68a46b]"
      : status.status === "needs_reauth"
        ? "bg-[#f05a50]"
        : "bg-[#d3a548]";

  const statusText = !status.configured
    ? "Google Calendar desativado (COMPOSIO_API_KEY em falta)"
    : status.connected
      ? `Google Calendar · ${status.accountEmail ?? "Ligado"}`
      : status.status === "needs_reauth"
        ? "Google Calendar precisa de nova autenticação no Composio"
        : "Google Calendar não ligado";

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-white/[0.08] bg-[#101314] px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className={`h-2 w-2 shrink-0 rounded-full ${dotColor}`} aria-hidden="true" />
        <span className="font-semibold text-[#f1ede5]">{statusText}</span>
        {status.connected && status.selectedCalendarName && (
          <span className="rounded border border-white/[0.08] bg-[#15191a] px-2 py-0.5 text-[11px] text-[#a9adae]">
            {status.selectedCalendarName}
          </span>
        )}
        {status.connected && (
          <span className="inline-flex items-center gap-1 rounded border border-[#68a46b]/30 bg-[#68a46b]/10 px-2 py-0.5 text-[10px] font-semibold text-[#8cc78f]">
            <Radio className="h-3 w-3" />
            {status.watchActive ? "Tempo real (Push + Live)" : "Tempo real (Live 20s)"}
          </span>
        )}
        {status.connected && (
          <span className="text-[11px] text-[#8a9092]">
            Última sync: {formatLastSynced(status.lastSyncedAt)}
          </span>
        )}
        {status.conflictCount > 0 && (
          <span className="rounded border border-[#f05a50]/40 bg-[#f05a50]/10 px-2 py-0.5 text-[11px] font-semibold text-[#f78e85]">
            {status.conflictCount} conflito{status.conflictCount > 1 ? "s" : ""}
          </span>
        )}
        {status.errorCount > 0 && (
          <span className="rounded border border-[#d3a548]/40 bg-[#d3a548]/10 px-2 py-0.5 text-[11px] font-semibold text-[#f7d46d]">
            {status.errorCount} erro{status.errorCount > 1 ? "s" : ""} de sync
          </span>
        )}
        {status.pendingCount > 0 && (
          <span className="rounded border border-[#6e93b5]/40 bg-[#6e93b5]/10 px-2 py-0.5 text-[11px] font-semibold text-[#9fc0dd]">
            {status.pendingCount} pendente{status.pendingCount > 1 ? "s" : ""}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onOpenQuickEvent}
          className="bg-[#15191a]"
        >
          <Calendar className="h-3.5 w-3.5 text-[#6e93b5]" />
          <span>Evento / Bloqueio</span>
        </Button>

        {canManageSettings && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenSettings}
            className="bg-[#15191a]"
            aria-label="Configurar calendário Google"
          >
            <Settings className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Calendário Google</span>
          </Button>
        )}

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onSyncNow}
          disabled={syncing || !status.configured}
          className="border-[#d3a548]/40 bg-[#1f1b14] text-[#f7d46d] hover:bg-[#d3a548]/15"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
          <span>{syncing ? "A sincronizar…" : "Sincronizar"}</span>
        </Button>
      </div>
    </div>
  );
}

export function GoogleCalendarSettingsModal({
  status,
  onClose,
  onSelected,
  onFullResync,
}: {
  status: CalendarSyncStatusSummary;
  onClose: () => void;
  onSelected: () => void;
  onFullResync: () => void;
}) {
  const [calendars, setCalendars] = useState<GoogleCalendarOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState(status.selectedCalendarId || "primary");
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    listSelectableGoogleCalendarsAction()
      .then((res) => {
        if (!active) return;
        if (!res.ok) {
          setError(res.error ?? "Não foi possível listar os calendários Google.");
        } else {
          setCalendars(res.calendars);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Erro ao consultar calendários.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    const chosen = calendars.find((c) => c.id === selectedId);
    const res = await selectTargetGoogleCalendarAction(
      selectedId,
      chosen?.summary ?? selectedId
    );
    setSaving(false);
    if (!res.ok) {
      setError(res.error ?? "Não foi possível guardar o calendário.");
      return;
    }
    onSelected();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050606]/85 p-3 sm:p-4 backdrop-blur-sm">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="gcal-settings-title"
        className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-[18px] border border-white/[0.12] bg-[#101314] text-[#f1ede5] shadow-[0_24px_60px_rgba(0,0,0,0.6)]"
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-white/[0.08] px-6 py-4">
          <div className="flex flex-col gap-1">
            <h2 id="gcal-settings-title" className="text-lg font-bold">
              Sincronização Google Calendar
            </h2>
            <span className="text-[11px] text-[#8a9092]">
              Conta Composio: {status.accountEmail ?? "Não ligada"}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1.5 hover:bg-white/[0.06]"
            aria-label="Fechar"
          >
            <X className="h-5 w-5 text-[#a9adae]" />
          </button>
        </div>

        <div className="min-h-0 flex-1 max-h-[calc(90vh-140px)] overflow-y-auto overscroll-contain px-6 py-4">
          <div className="flex flex-col gap-4">
          <p className="text-xs text-[#a9adae]">
            Escolhe o calendário Google que sincroniza nos dois sentidos com a Agenda do X-Flow.
            Novas marcações da oficina vão para este calendário e eventos criados lá aparecem aqui em tempo real.
          </p>

          {loading ? (
            <div className="rounded-md border border-white/[0.08] bg-[#15191a] p-4 text-xs text-[#a9adae]">
              A carregar calendários Google…
            </div>
          ) : error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-[#f05a50]/40 bg-[#f05a50]/10 p-3 text-xs text-[#f78e85]"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : (
            <div className="flex max-h-64 flex-col gap-2 overflow-y-auto">
              {calendars.map((cal) => {
                const isSelected = selectedId === cal.id || (selectedId === "primary" && cal.primary);
                return (
                  <label
                    key={cal.id}
                    className={`flex items-center justify-between gap-3 rounded-md border p-3 text-xs transition-colors ${
                      cal.writable
                        ? "cursor-pointer hover:border-[#d3a548]/40"
                        : "cursor-not-allowed opacity-50"
                    } ${
                      isSelected
                        ? "border-[#d3a548]/60 bg-[#1f1b14]"
                        : "border-white/[0.08] bg-[#15191a]"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <input
                        type="radio"
                        name="gcal-target"
                        value={cal.id}
                        checked={isSelected}
                        disabled={!cal.writable}
                        onChange={() => setSelectedId(cal.id)}
                        className="accent-[#d3a548]"
                      />
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate font-semibold text-[#f1ede5]">
                          {cal.summary}
                        </span>
                        <span className="truncate font-mono text-[10px] text-[#8a9092]">
                          {cal.id}
                        </span>
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      {cal.primary && (
                        <span className="rounded bg-[#d3a548]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#f7d46d]">
                          Principal
                        </span>
                      )}
                      {!cal.writable && (
                        <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-[#8a9092]">
                          Só leitura
                        </span>
                      )}
                    </span>
                  </label>
                );
              })}
            </div>
          )}

          {status.lastError && (
            <p className="rounded border border-[#d3a548]/30 bg-[#1f1b14] p-2.5 text-[11px] text-[#f7d46d]">
              Último aviso: {status.lastError}
            </p>
          )}
        </div>

        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] bg-[#101314] px-6 py-4">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              onClose();
              onFullResync();
            }}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Ressincronização completa</span>
          </Button>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              <span>Fechar</span>
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleSave}
              disabled={saving || loading || calendars.length === 0}
            >
              <span>{saving ? "A guardar…" : "Aplicar calendário"}</span>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ExternalEventModal({
  mode,
  event,
  defaultDate,
  defaultTime,
  calendarName,
  customers = [],
  vehicles = [],
  onClose,
  onSaved,
  onConvertToAppointment,
  onSwitchToAppointment,
}: {
  mode: "create" | "edit";
  event?: ExternalCalendarEvent;
  defaultDate?: string;
  defaultTime?: string;
  calendarName?: string;
  customers?: { id: string; name: string }[];
  vehicles?: { id: string; label: string; customerId: string | null }[];
  onClose: () => void;
  onSaved: (message: string) => void;
  onConvertToAppointment?: (event: ExternalCalendarEvent) => void;
  onSwitchToAppointment?: () => void;
}) {
  const initDate = event?.date ?? defaultDate ?? todayWorkshopDateKey();
  const initEndDate = event
    ? event.allDay
      ? civilDateKey(
          addCivilDays(civilDateFromKey(workshopDateKey(new Date(new Date(event.endIso).getTime() - 1))), 0)
        )
      : workshopDateKey(new Date(event.endIso))
    : initDate;
  const initStart = event ? event.startTime : defaultTime ?? "10:00";
  const initEnd = event
    ? event.endTime === "00:00" && !event.allDay
      ? "23:30"
      : event.endTime
    : "11:00";

  const [title, setTitle] = useState(event?.title ?? "");
  const [selectedJob, setSelectedJob] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [selectedVehicleId, setSelectedVehicleId] = useState("");
  const [date, setDate] = useState(initDate);
  const [endDate, setEndDate] = useState(initEndDate < initDate ? initDate : initEndDate);
  const [startTime, setStartTime] = useState(initStart);
  const [endTime, setEndTime] = useState(initEnd);
  const [allDay, setAllDay] = useState(event?.allDay ?? false);
  const [description, setDescription] = useState(event?.description ?? "");

  const filteredVehicles = selectedCustomerId
    ? vehicles.filter((v) => v.customerId === selectedCustomerId)
    : vehicles;

  const suggestTitleIfEmpty = (job: string, custId: string, vehId: string) => {
    if (title.trim()) return;
    const veh = vehicles.find((v) => v.id === vehId);
    const cust = customers.find((c) => c.id === custId);
    const parts = [job, veh?.label, cust?.name].filter(Boolean);
    if (parts.length > 0) setTitle(parts.join(" — "));
  };
  const [richFields, setRichFields] = useState<GoogleEventRichFields>({
    location: event?.location ?? "",
    colorId: event?.colorId ?? "",
    recurrenceRule: event?.recurrenceRule ?? "",
    attendees: event?.attendees ?? [],
    reminders: event?.reminders ?? null,
    transparency: event?.transparency ?? "opaque",
    visibility: event?.visibility ?? "default",
    createMeetRoom: event?.createMeetRoom ?? false,
  });
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  const handleSave = async () => {
    if (saving) return;
    if (!title.trim()) {
      setError("O título é obrigatório.");
      return;
    }
    if (!parseDateKey(date) || !parseDateKey(endDate)) {
      setError("Data inválida.");
      return;
    }

    let startIso: string | null = null;
    let endIso: string | null = null;

    if (allDay) {
      startIso = workshopIsoFromWallTime(date, "00:00");
      const inclusiveEnd = endDate >= date ? endDate : date;
      const exclusiveEndKey = civilDateKey(addCivilDays(civilDateFromKey(inclusiveEnd), 1));
      endIso = workshopIsoFromWallTime(exclusiveEndKey, "00:00");
    } else {
      if (!parseTime(startTime) || !parseTime(endTime)) {
        setError("Hora de início ou fim inválida.");
        return;
      }
      startIso = workshopIsoFromWallTime(date, startTime);
      endIso = workshopIsoFromWallTime(endDate >= date ? endDate : date, endTime);
    }

    if (!startIso || !endIso) {
      setError("Não foi possível converter a data/hora.");
      return;
    }
    if (new Date(endIso).getTime() <= new Date(startIso).getTime()) {
      setError("A data/hora de fim tem de ser depois do início.");
      return;
    }

    const contextLines: string[] = [];
    if (selectedJob) contextLines.push(`Trabalho: ${selectedJob}`);
    const chosenVehicle = vehicles.find((v) => v.id === selectedVehicleId);
    const chosenCustomer = customers.find((c) => c.id === selectedCustomerId);
    if (chosenVehicle) contextLines.push(`Viatura: ${chosenVehicle.label}`);
    if (chosenCustomer) contextLines.push(`Cliente: ${chosenCustomer.name}`);
    const combinedDescription = [...contextLines, description.trim()]
      .filter(Boolean)
      .join("\n");

    setSaving(true);
    setError(null);
    const res = await saveExternalCalendarEventAction(
      {
        title: title.trim(),
        description: combinedDescription || undefined,
        location: richFields.location.trim() || undefined,
        startIso,
        endIso,
        allDay,
        allDayStartDate: allDay ? date : undefined,
        colorId: richFields.colorId || null,
        recurrenceRule: richFields.recurrenceRule || null,
        attendees: richFields.attendees,
        reminders: richFields.reminders,
        transparency: richFields.transparency,
        visibility: richFields.visibility,
        createMeetRoom: richFields.createMeetRoom,
      },
      event?.id
    );
    setSaving(false);

    if (!res.ok) {
      setError(res.error);
      return;
    }

    if (res.synced) {
      onSaved(
        mode === "edit"
          ? "Evento atualizado e sincronizado no Google Calendar."
          : "Evento criado nos dois calendários (X-Flow e Google)."
      );
    } else {
      onSaved(
        `Evento guardado no X-Flow (${res.syncError ?? "sincronização Google pendente"}).`
      );
    }
  };

  const handleDelete = async () => {
    if (!event || saving) return;
    setSaving(true);
    setError(null);
    const res = await deleteExternalCalendarEventAction(event.id);
    setSaving(false);
    if (!res.ok) {
      setError(res.error ?? "Erro ao apagar evento.");
      return;
    }
    onSaved(
      res.synced
        ? "Evento removido do X-Flow e do Google Calendar."
        : `Evento removido localmente (${res.error ?? "Google pendente"}).`
    );
  };

  const inputClass =
    "h-10 w-full rounded-sm border border-white/[0.08] bg-[#15191a] px-3 text-sm text-[#f1ede5] transition-colors focus:border-[#d3a548]";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050606]/85 p-3 sm:p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ext-event-modal-title"
        className="relative flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-[18px] border border-white/[0.12] bg-[#101314] text-[#f1ede5] shadow-[0_24px_60px_rgba(0,0,0,0.6)]"
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-white/[0.08] px-6 py-4">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <h2 id="ext-event-modal-title" className="text-lg font-bold">
                {mode === "edit" ? "Evento Google Calendar" : "Novo evento / bloqueio"}
              </h2>
              <span className="rounded border border-[#6e93b5]/50 bg-[#6e93b5]/15 px-2 py-0.5 text-[10px] font-semibold text-[#9fc0dd]">
                Google Calendar
              </span>
            </div>
            <span className="text-[11px] text-[#8a9092]">
              {formatShortDate(date)} · hora de Lisboa · sincroniza nos dois calendários
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="cursor-pointer rounded-lg p-1.5 hover:bg-white/[0.06]"
            aria-label="Fechar"
          >
            <X className="h-5 w-5 text-[#a9adae]" />
          </button>
        </div>

        <div className="min-h-0 flex-1 max-h-[calc(90vh-140px)] overflow-y-auto overscroll-contain px-6 py-4">

        {mode === "edit" && event && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#d3a548]/30 bg-[#1f1b14]/70 p-3">
            <div className="flex items-center gap-2 text-xs text-[#f1ede5]">
              {event.syncStatus === "synced" ? (
                <CheckCircle2 className="h-4 w-4 text-[#68a46b]" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-[#d3a548]" />
              )}
              <span>
                {event.syncStatus === "synced"
                  ? "Evento sincronizado com o Google Calendar"
                  : event.lastError || "Sincronização pendente"}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {event.htmlLink && (
                <a
                  href={event.htmlLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded border border-white/[0.12] px-2.5 py-1 text-[11px] text-[#a9adae] hover:text-[#f1ede5]"
                >
                  <span>Abrir no Google</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
              {onConvertToAppointment && (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => onConvertToAppointment(event)}
                >
                  <ArrowRightLeft className="h-3.5 w-3.5" />
                  <span>Converter em marcação</span>
                </Button>
              )}
            </div>
          </div>
        )}

        <div className="mt-4 flex flex-col gap-3.5">
          {mode === "create" && onSwitchToAppointment && (
            <div className="flex items-center gap-1 rounded-md border border-white/[0.08] bg-[#15191a] p-1">
              <button
                type="button"
                onClick={onSwitchToAppointment}
                className="flex-1 cursor-pointer rounded-sm px-3 py-1.5 text-xs font-medium text-[#a9adae] transition-colors hover:text-[#f1ede5]"
              >
                Marcação Oficina (Viatura &amp; Baia)
              </button>
              <button
                type="button"
                className="flex-1 rounded-sm border border-[#d3a548]/40 bg-[#1f1b14] px-3 py-1.5 text-xs font-semibold text-[#f7d46d]"
              >
                Evento Google / Bloqueio
              </button>
            </div>
          )}

          <label className="flex flex-col gap-1 text-xs font-semibold text-[#a9adae]">
            Título do evento
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Adicionar título (ex: Reunião cliente BMW M3)"
              className="h-11 w-full rounded-sm border-b-2 border-[#d3a548]/60 bg-[#15191a] px-3 text-base font-semibold text-[#f1ede5] placeholder-[#747a7c] transition-colors focus:border-[#d3a548]"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-[#f1ede5]">
              <input
                type="checkbox"
                checked={allDay}
                onChange={(e) => setAllDay(e.target.checked)}
                className="h-4 w-4 accent-[#d3a548]"
              />
              <span>Todo o dia</span>
            </label>
            <span className="inline-flex items-center gap-1 text-[11px] text-[#8a9092]">
              <Globe className="h-3.5 w-3.5" />
              Fuso horário: Lisboa (Europe/Lisbon)
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <label className="flex flex-col gap-1 text-xs font-semibold text-[#a9adae]">
              Data de início
              <input
                type="date"
                value={date}
                onChange={(e) => {
                  const nextStart = e.target.value;
                  setDate(nextStart);
                  if (endDate < nextStart) setEndDate(nextStart);
                }}
                className={inputClass}
              />
            </label>
            {!allDay && (
              <>
                <label className="flex flex-col gap-1 text-xs font-semibold text-[#a9adae]">
                  Hora de início
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className={inputClass}
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs font-semibold text-[#a9adae]">
                  Hora de fim
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className={inputClass}
                  />
                </label>
              </>
            )}
            <label className="flex flex-col gap-1 text-xs font-semibold text-[#a9adae]">
              Data de fim
              <input
                type="date"
                value={endDate}
                min={date}
                onChange={(e) => setEndDate(e.target.value)}
                className={inputClass}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <label className="flex flex-col gap-1 text-xs font-semibold text-[#a9adae]">
              Trabalho (opc.)
              <select
                value={selectedJob}
                onChange={(e) => {
                  const job = e.target.value;
                  setSelectedJob(job);
                  suggestTitleIfEmpty(job, selectedCustomerId, selectedVehicleId);
                }}
                className={`${inputClass} cursor-pointer`}
              >
                <option value="">Selecionar trabalho…</option>
                {WORKSHOP_JOB_OPTIONS.map((job) => (
                  <option key={job} value={job}>
                    {job}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold text-[#a9adae]">
              Cliente (opc.)
              <select
                value={selectedCustomerId}
                onChange={(e) => {
                  const custId = e.target.value;
                  setSelectedCustomerId(custId);
                  const currentVeh = vehicles.find((v) => v.id === selectedVehicleId);
                  const nextVehId =
                    custId && currentVeh && currentVeh.customerId !== custId
                      ? vehicles.find((v) => v.customerId === custId)?.id ?? ""
                      : selectedVehicleId;
                  setSelectedVehicleId(nextVehId);
                  suggestTitleIfEmpty(selectedJob, custId, nextVehId);
                }}
                className={`${inputClass} cursor-pointer`}
              >
                <option value="">Selecionar cliente…</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold text-[#a9adae]">
              Viatura (opc.)
              <select
                value={selectedVehicleId}
                onChange={(e) => {
                  const vehId = e.target.value;
                  setSelectedVehicleId(vehId);
                  const veh = vehicles.find((v) => v.id === vehId);
                  const nextCustId = veh?.customerId ?? selectedCustomerId;
                  if (veh?.customerId) setSelectedCustomerId(veh.customerId);
                  suggestTitleIfEmpty(selectedJob, nextCustId, vehId);
                }}
                className={`${inputClass} cursor-pointer`}
              >
                <option value="">Selecionar viatura…</option>
                {filteredVehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="flex flex-col gap-1 text-xs font-semibold text-[#a9adae]">
            Adicionar descrição
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              className="w-full resize-none rounded-sm border border-white/[0.08] bg-[#15191a] px-3 py-2 text-sm text-[#f1ede5] transition-colors focus:border-[#d3a548]"
              placeholder="Notas do evento..."
            />
          </label>

          <GoogleEventOptionsPanel
            value={richFields}
            onChange={setRichFields}
            meetLink={event?.meetLink}
            calendarName={calendarName}
            collapsible={false}
          />

          {error && (
            <p role="alert" className="text-xs font-semibold text-[#f05a50]">
              {error}
            </p>
          )}
        </div>

        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] bg-[#101314] px-6 py-4">
          {mode === "edit" && event ? (
            <div className="flex items-center gap-2">
              {confirmDelete ? (
                <>
                  <span className="text-[11px] font-semibold text-[#f78e85]">
                    Apagar dos 2 calendários?
                  </span>
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={handleDelete}
                    disabled={saving}
                  >
                    <span>Confirmar</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setConfirmDelete(false)}
                    disabled={saving}
                  >
                    <span>Voltar</span>
                  </Button>
                </>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirmDelete(true)}
                  disabled={saving}
                  className="border-[#f05a50]/40 text-[#f05a50] hover:bg-[#f05a50]/10"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Apagar evento</span>
                </Button>
              )}
            </div>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={saving}>
              <span>Fechar</span>
            </Button>
            <Button type="button" variant="primary" size="sm" onClick={handleSave} disabled={saving}>
              <span>
                {saving
                  ? "A guardar…"
                  : mode === "edit"
                    ? "Guardar alterações"
                    : "Criar evento"}
              </span>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
