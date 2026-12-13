import { getDb } from "@/lib/db";
import {
  addCivilDays,
  civilDateFromKey,
  civilDateKey,
  todayWorkshopDateKey,
} from "@/domains/calendar/datetime";
import {
  formatMuseDigestEmail,
  isBriefingDue,
  isMuseActionableEmail,
  MUSE_AUTO_MARKER,
  type MuseCadenceMinutes,
} from "@/domains/muse/rules";
import { answerWithGemini, isGeminiConfigured } from "@/server/ai/gemini";
import { getAssistantBriefing, type AssistantViewer } from "@/server/assistant";
import { ComposioInboxProvider } from "@/server/inbox/providers/composio";
import { listLeadsOverview } from "@/server/leads/repository";
import { getMyDayData } from "@/server/myday";
import {
  getWeeklyForecastForTimeBook,
  listTrackableWorkOrders,
} from "@/server/timebook";
import {
  fetchRecentDirectGmailByLabel,
  isDirectGmailConfigured,
  sendDirectGmailMessage,
} from "./direct-gmail";

export interface MuseEmailConfig {
  organizationId: string;
  enabled: boolean;
  labelName: string;
  targetEmail: string;
  cadenceMinutes: MuseCadenceMinutes;
  sendBriefing: boolean;
  replyToRequests: boolean;
  workshopHoursOnly: boolean;
  lastBriefingAt: string | null;
  lastSyncAt: string | null;
  lastStatus: "ok" | "skipped" | "error" | null;
  lastSummary: string | null;
}

export interface MuseEmailLogEntry {
  id: string;
  direction: "outbound_briefing" | "inbound_reply";
  gmailMessageId: string;
  gmailThreadId: string | null;
  subject: string | null;
  summary: string | null;
  status: "sent" | "skipped" | "error";
  createdAt: string;
}

export interface MuseSyncReport {
  ok: boolean;
  skippedReason?: string;
  repliedCount: number;
  briefingSent: boolean;
  errors: string[];
  summary: string;
}

interface ConfigRow {
  organization_id: string;
  enabled: boolean;
  label_name: string;
  target_email: string;
  cadence_minutes: number;
  send_briefing: boolean;
  reply_to_requests: boolean;
  workshop_hours_only: boolean;
  last_briefing_at: Date | null;
  last_sync_at: Date | null;
  last_status: "ok" | "skipped" | "error" | null;
  last_summary: string | null;
}

interface LogRow {
  id: string;
  direction: "outbound_briefing" | "inbound_reply";
  gmail_message_id: string;
  gmail_thread_id: string | null;
  subject: string | null;
  summary: string | null;
  status: "sent" | "skipped" | "error";
  created_at: Date;
}

function mapConfigRow(row: ConfigRow): MuseEmailConfig {
  return {
    organizationId: row.organization_id,
    enabled: row.enabled,
    labelName: row.label_name,
    targetEmail: row.target_email,
    cadenceMinutes: row.cadence_minutes as MuseCadenceMinutes,
    sendBriefing: row.send_briefing,
    replyToRequests: row.reply_to_requests,
    workshopHoursOnly: row.workshop_hours_only,
    lastBriefingAt: row.last_briefing_at ? row.last_briefing_at.toISOString() : null,
    lastSyncAt: row.last_sync_at ? row.last_sync_at.toISOString() : null,
    lastStatus: row.last_status,
    lastSummary: row.last_summary,
  };
}

export async function getMuseEmailConfig(organizationId: string): Promise<MuseEmailConfig> {
  const db = getDb();
  const { rows } = await db.query<ConfigRow>(
    `INSERT INTO muse_email_configs (organization_id)
     VALUES ($1)
     ON CONFLICT (organization_id) DO UPDATE SET organization_id = EXCLUDED.organization_id
     RETURNING *`,
    [organizationId]
  );
  return mapConfigRow(rows[0]);
}

export async function updateMuseEmailConfig(
  organizationId: string,
  input: {
    enabled: boolean;
    labelName: string;
    targetEmail: string;
    cadenceMinutes: number;
    sendBriefing: boolean;
    replyToRequests: boolean;
    workshopHoursOnly: boolean;
  }
): Promise<MuseEmailConfig> {
  const db = getDb();
  const { rows } = await db.query<ConfigRow>(
    `INSERT INTO muse_email_configs (
       organization_id, enabled, label_name, target_email,
       cadence_minutes, send_briefing, reply_to_requests, workshop_hours_only, updated_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
     ON CONFLICT (organization_id) DO UPDATE SET
       enabled = EXCLUDED.enabled,
       label_name = EXCLUDED.label_name,
       target_email = EXCLUDED.target_email,
       cadence_minutes = EXCLUDED.cadence_minutes,
       send_briefing = EXCLUDED.send_briefing,
       reply_to_requests = EXCLUDED.reply_to_requests,
       workshop_hours_only = EXCLUDED.workshop_hours_only,
       updated_at = NOW()
     RETURNING *`,
    [
      organizationId,
      input.enabled,
      input.labelName.trim() || "xflow",
      input.targetEmail.trim() || "xmotionwrap@gmail.com",
      input.cadenceMinutes,
      input.sendBriefing,
      input.replyToRequests,
      input.workshopHoursOnly,
    ]
  );
  return mapConfigRow(rows[0]);
}

export async function listMuseEmailLogs(
  organizationId: string,
  limit = 15
): Promise<MuseEmailLogEntry[]> {
  const { rows } = await getDb().query<LogRow>(
    `SELECT id, direction, gmail_message_id, gmail_thread_id, subject, summary, status, created_at
     FROM muse_email_logs
     WHERE organization_id = $1
     ORDER BY created_at DESC
     LIMIT $2`,
    [organizationId, limit]
  );
  return rows.map((r) => ({
    id: r.id,
    direction: r.direction,
    gmailMessageId: r.gmail_message_id,
    gmailThreadId: r.gmail_thread_id,
    subject: r.subject,
    summary: r.summary,
    status: r.status,
    createdAt: r.created_at.toISOString(),
  }));
}

async function resolveDefaultViewer(organizationId: string): Promise<AssistantViewer> {
  const { rows } = await getDb().query<{
    id: string;
    name: string | null;
    role: string | null;
  }>(
    `SELECT p.id, p.name, m.role
     FROM organization_memberships m
     JOIN profiles p ON p.id = m.profile_id
     WHERE m.organization_id = $1 AND m.status = 'active'
     ORDER BY CASE m.role WHEN 'admin' THEN 1 WHEN 'workshop_manager' THEN 2 ELSE 3 END, p.created_at
     LIMIT 1`,
    [organizationId]
  );

  const row = rows[0];
  return {
    organizationId,
    profileId: row?.id ?? organizationId,
    name: row?.name?.trim() || "Equipa X-Motion",
    role: row?.role === "workshop_manager" ? "workshop_manager" : "admin",
  };
}

async function hasProcessedMessage(
  organizationId: string,
  gmailMessageId: string,
  direction: "outbound_briefing" | "inbound_reply"
): Promise<boolean> {
  const { rows } = await getDb().query<{ exists: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM muse_email_logs
       WHERE organization_id = $1 AND gmail_message_id = $2 AND direction = $3
     ) AS exists`,
    [organizationId, gmailMessageId, direction]
  );
  return Boolean(rows[0]?.exists);
}

async function recordLog(
  organizationId: string,
  entry: {
    direction: "outbound_briefing" | "inbound_reply";
    gmailMessageId: string;
    gmailThreadId?: string | null;
    subject?: string | null;
    summary?: string | null;
    status: "sent" | "skipped" | "error";
  }
): Promise<void> {
  await getDb().query(
    `INSERT INTO muse_email_logs (
       organization_id, direction, gmail_message_id, gmail_thread_id, subject, summary, status
     ) VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (organization_id, gmail_message_id, direction) DO NOTHING`,
    [
      organizationId,
      entry.direction,
      entry.gmailMessageId,
      entry.gmailThreadId ?? null,
      entry.subject ?? null,
      entry.summary ? entry.summary.slice(0, 500) : null,
      entry.status,
    ]
  );
}

async function updateSyncStatus(
  organizationId: string,
  params: {
    status: "ok" | "skipped" | "error";
    summary: string;
    briefingSent?: boolean;
  }
): Promise<void> {
  await getDb().query(
    `UPDATE muse_email_configs
     SET last_sync_at = NOW(),
         last_status = $2,
         last_summary = $3,
         last_briefing_at = CASE WHEN $4 THEN NOW() ELSE last_briefing_at END,
         updated_at = NOW()
     WHERE organization_id = $1`,
    [organizationId, params.status, params.summary.slice(0, 500), Boolean(params.briefingSent)]
  );
}

async function loadActualHoursByWorkOrder(
  organizationId: string
): Promise<Record<string, number>> {
  const { rows } = await getDb().query<{
    work_order_id: string;
    actual_hours: string | number;
  }>(
    `SELECT work_order_id, ROUND((COALESCE(SUM(minutes), 0) / 60.0)::numeric, 1) AS actual_hours
     FROM work_order_panel_time_entries
     WHERE organization_id = $1 AND minutes IS NOT NULL
     GROUP BY work_order_id`,
    [organizationId]
  );
  const map: Record<string, number> = {};
  for (const row of rows) {
    map[row.work_order_id] = Number(row.actual_hours ?? 0);
  }
  return map;
}

export async function runMuseEmailSync(
  organizationId: string,
  options: { trigger: "cron" | "manual"; forceBriefing?: boolean }
): Promise<MuseSyncReport> {
  const now = new Date();
  const useDirect = isDirectGmailConfigured();
  const provider = useDirect ? null : new ComposioInboxProvider();
  const errors: string[] = [];
  let repliedCount = 0;
  let briefingSent = false;

  try {
    const config = await getMuseEmailConfig(organizationId);

    if (options.trigger === "cron" && !config.enabled) {
      const summary = "Ponte Muse desativada.";
      await updateSyncStatus(organizationId, { status: "skipped", summary });
      return {
        ok: true,
        skippedReason: "disabled",
        repliedCount: 0,
        briefingSent: false,
        errors: [],
        summary,
      };
    }

    const viewer = await resolveDefaultViewer(organizationId);

    interface NormalizedMuseMsg {
      messageId: string;
      threadId: string;
      subject: string | null;
      sender: string | null;
      messageText: string;
      inReplyTo?: string | null;
    }

    let briefing: Awaited<ReturnType<typeof getAssistantBriefing>>;
    let myDay: Awaited<ReturnType<typeof getMyDayData>>;
    let leadsOverview: Awaited<ReturnType<typeof listLeadsOverview>>;
    let timeBookForecast: Awaited<ReturnType<typeof getWeeklyForecastForTimeBook>>;
    let nextWeekForecast: Awaited<ReturnType<typeof getWeeklyForecastForTimeBook>>;
    let timeBookOrders: Awaited<ReturnType<typeof listTrackableWorkOrders>>;
    let actualHoursByOrderId: Record<string, number>;
    let unreadMessages: NormalizedMuseMsg[] = [];
    let gmailAccountId: string | null = null;
    let targetLabelId: string | null = null;

    const nextWeekKey = civilDateKey(
      addCivilDays(civilDateFromKey(todayWorkshopDateKey(now)), 7)
    );

    if (useDirect) {
      const [
        loadedBriefing,
        loadedMyDay,
        loadedLeads,
        loadedForecast,
        loadedNextForecast,
        loadedOrders,
        loadedActualHours,
        directMsgs,
      ] = await Promise.all([
        getAssistantBriefing(viewer, now),
        getMyDayData(organizationId, viewer.profileId, viewer.name),
        listLeadsOverview(organizationId, { limit: 50 }),
        getWeeklyForecastForTimeBook(organizationId),
        getWeeklyForecastForTimeBook(organizationId, nextWeekKey),
        listTrackableWorkOrders(organizationId),
        loadActualHoursByWorkOrder(organizationId),
        config.replyToRequests
          ? fetchRecentDirectGmailByLabel(config.labelName, 15)
          : Promise.resolve([]),
      ]);
      briefing = loadedBriefing;
      myDay = loadedMyDay;
      leadsOverview = loadedLeads;
      timeBookForecast = loadedForecast;
      nextWeekForecast = loadedNextForecast;
      timeBookOrders = loadedOrders;
      actualHoursByOrderId = loadedActualHours;
      unreadMessages = directMsgs;
    } else if (provider) {
      const gmailAccount = await provider.discoverActiveAccount("gmail");
      if (!gmailAccount) {
        throw new Error(
          "Nenhuma conta Gmail ativa (configura GMAIL_APP_PASSWORD para ligação direta ou liga no Composio)."
        );
      }
      gmailAccountId = gmailAccount.externalAccountId;

      const [
        labels,
        loadedBriefing,
        loadedMyDay,
        loadedLeads,
        loadedForecast,
        loadedNextForecast,
        loadedOrders,
        loadedActualHours,
        batch,
      ] = await Promise.all([
        provider.listGmailLabels(gmailAccountId),
        getAssistantBriefing(viewer, now),
        getMyDayData(organizationId, viewer.profileId, viewer.name),
        listLeadsOverview(organizationId, { limit: 50 }),
        getWeeklyForecastForTimeBook(organizationId),
        getWeeklyForecastForTimeBook(organizationId, nextWeekKey),
        listTrackableWorkOrders(organizationId),
        loadActualHoursByWorkOrder(organizationId),
        config.replyToRequests
          ? provider.fetchGmailBatch({
              accountId: gmailAccountId,
              maxResults: 15,
              query: `label:${config.labelName}`,
            })
          : Promise.resolve({ messages: [], nextPageToken: null }),
      ]);
      briefing = loadedBriefing;
      myDay = loadedMyDay;
      leadsOverview = loadedLeads;
      timeBookForecast = loadedForecast;
      nextWeekForecast = loadedNextForecast;
      timeBookOrders = loadedOrders;
      actualHoursByOrderId = loadedActualHours;
      targetLabelId =
        labels.find((l) => l.name.toLowerCase() === config.labelName.toLowerCase())?.id ?? null;
      unreadMessages = batch.messages.map((m) => ({
        messageId: m.messageId,
        threadId: m.threadId,
        subject: m.subject ?? null,
        sender: m.sender ?? null,
        messageText: m.messageText || m.preview?.body || "",
      }));
    } else {
      throw new Error("Sem fornecedor Gmail configurado.");
    }

    const digest = formatMuseDigestEmail({
      now,
      myDay,
      leadsSummary: leadsOverview.summary,
      leads: leadsOverview.leads,
      timeBookForecast,
      nextWeekForecast,
      timeBookOrders,
      actualHoursByOrderId,
    });

    // 1) Entrada: ler pedidos do Muse na etiqueta configurada
    if (config.replyToRequests) {
      for (const msg of unreadMessages) {
        if (!isMuseActionableEmail(msg)) continue;
        const alreadyProcessed = await hasProcessedMessage(
          organizationId,
          msg.messageId,
          "inbound_reply"
        );
        if (alreadyProcessed) continue;

        const promptText = [msg.subject, msg.messageText]
          .filter(Boolean)
          .join("\n")
          .trim()
          .slice(0, 450);

        if (!promptText) continue;

        let replyText: string;
        try {
          if (isGeminiConfigured()) {
            const ai = await answerWithGemini({
              briefing,
              question: promptText,
              history: [],
              contextOverride: digest.body,
            });
            replyText = ai.answer.text;
          } else {
            replyText = digest.body;
          }
        } catch {
          replyText = digest.body;
        }

        const fullReply = `${replyText}\n\n---\n${MUSE_AUTO_MARKER}`;
        try {
          if (useDirect) {
            await sendDirectGmailMessage({
              to: config.targetEmail,
              subject: msg.subject?.startsWith("Re:")
                ? msg.subject
                : `Re: ${msg.subject || "xflow"}`,
              body: fullReply,
              inReplyTo: msg.inReplyTo ?? msg.messageId,
            });
          } else if (provider && gmailAccountId) {
            const sent = await provider.sendGmailReply({
              accountId: gmailAccountId,
              threadId: msg.threadId,
              recipientEmail: config.targetEmail,
              messageBody: fullReply,
            });
            if (targetLabelId) {
              await provider
                .addLabelToGmailMessage({
                  accountId: gmailAccountId,
                  messageId: sent.externalMessageId,
                  labelId: targetLabelId,
                })
                .catch(() => undefined);
            }
          }
          await recordLog(organizationId, {
            direction: "inbound_reply",
            gmailMessageId: msg.messageId,
            gmailThreadId: msg.threadId,
            subject: msg.subject ?? null,
            summary: replyText,
            status: "sent",
          });
          repliedCount += 1;
        } catch (err) {
          const errMsg = err instanceof Error ? err.message : "Erro ao responder email Muse.";
          errors.push(errMsg);
          await recordLog(organizationId, {
            direction: "inbound_reply",
            gmailMessageId: msg.messageId,
            gmailThreadId: msg.threadId,
            subject: msg.subject ?? null,
            summary: errMsg,
            status: "error",
          });
        }
      }
    }

    // 2) Saída: enviar briefing periódico se devido (ou forçado manualmente)
    const due =
      Boolean(options.forceBriefing) ||
      isBriefingDue({
        enabled: config.enabled,
        sendBriefing: config.sendBriefing,
        cadenceMinutes: config.cadenceMinutes,
        lastBriefingAt: config.lastBriefingAt,
        now,
        workshopHoursOnly: config.workshopHoursOnly,
      });

    if (due) {
      const { subject, body, shortSummary } = digest;
      let sentId: string;
      if (useDirect) {
        const sent = await sendDirectGmailMessage({
          to: config.targetEmail,
          subject,
          body,
        });
        sentId = sent.messageId;
      } else if (provider && gmailAccountId) {
        const sent = await provider.sendNewGmailMessage({
          accountId: gmailAccountId,
          recipientEmail: config.targetEmail,
          subject,
          body,
        });
        sentId = sent.externalMessageId;
        if (targetLabelId) {
          await provider
            .addLabelToGmailMessage({
              accountId: gmailAccountId,
              messageId: sentId,
              labelId: targetLabelId,
            })
            .catch(() => undefined);
        }
      } else {
        throw new Error("Sem fornecedor Gmail configurado.");
      }

      await recordLog(organizationId, {
        direction: "outbound_briefing",
        gmailMessageId: sentId,
        subject,
        summary: shortSummary,
        status: "sent",
      });
      briefingSent = true;
    }

    const summary = [
      useDirect ? "Gmail Direto" : "Composio",
      repliedCount > 0 ? `${repliedCount} resposta(s) enviada(s)` : "Sem novos pedidos",
      briefingSent ? "resumo enviado" : "resumo não devido",
    ].join(" · ");

    await updateSyncStatus(organizationId, {
      status: errors.length > 0 ? "error" : "ok",
      summary,
      briefingSent,
    });

    return {
      ok: errors.length === 0,
      repliedCount,
      briefingSent,
      errors,
      summary,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado na ponte Muse.";
    errors.push(message);
    await updateSyncStatus(organizationId, {
      status: "error",
      summary: message,
    }).catch(() => undefined);

    return {
      ok: false,
      repliedCount,
      briefingSent,
      errors,
      summary: message,
    };
  }
}
