"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/server/auth";
import {
  listMuseEmailLogs,
  runMuseEmailSync,
  updateMuseEmailConfig,
  type MuseEmailConfig,
  type MuseEmailLogEntry,
  type MuseSyncReport,
} from "@/server/muse/bridge";
import { MUSE_CADENCE_OPTIONS } from "@/domains/muse/rules";

const ALLOWED_CADENCES = new Set<number>(MUSE_CADENCE_OPTIONS.map((c) => c.minutes));

export async function updateMuseConfigAction(input: {
  enabled: boolean;
  labelName: string;
  targetEmail: string;
  cadenceMinutes: number;
  sendBriefing: boolean;
  replyToRequests: boolean;
  workshopHoursOnly: boolean;
}): Promise<{ ok: true; config: MuseEmailConfig } | { ok: false; error: string }> {
  const auth = await requireRole(["admin"]);

  if (!ALLOWED_CADENCES.has(input.cadenceMinutes)) {
    return { ok: false, error: "Cadência inválida." };
  }

  const email = input.targetEmail.trim();
  if (!email.includes("@") || email.length > 254) {
    return { ok: false, error: "Indica um endereço de email válido." };
  }

  try {
    const config = await updateMuseEmailConfig(auth.organizationId, input);
    revalidatePath("/settings");
    return { ok: true, config };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Erro ao guardar configuração Muse.",
    };
  }
}

export async function runMuseSyncNowAction(options: {
  forceBriefing: boolean;
}): Promise<
  | { ok: true; report: MuseSyncReport; logs: MuseEmailLogEntry[] }
  | { ok: false; error: string }
> {
  const auth = await requireRole(["admin"]);

  try {
    const report = await runMuseEmailSync(auth.organizationId, {
      trigger: "manual",
      forceBriefing: options.forceBriefing,
    });
    const logs = await listMuseEmailLogs(auth.organizationId, 15).catch(() => []);
    revalidatePath("/settings");
    return { ok: true, report, logs };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Erro ao sincronizar ponte Muse.",
    };
  }
}
