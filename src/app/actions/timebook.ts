"use server";

import { revalidatePath } from "next/cache";
import { requireAuth, type AuthContext } from "@/server/auth";
import { hasRole, SCHEDULING_ROLES } from "@/lib/roles";
import {
  addManualPanelTime,
  clockInWorkshop,
  clockOutWorkshop,
  deletePanelTimeEntry,
  deleteWorkshopClockEntry,
  getActiveRunningPanelTimer,
  getWeeklyForecastForTimeBook,
  getWorkOrderPanelBoard,
  getWorkshopClockSummary,
  setPanelCompleted,
  startPanelTimer,
  stopPanelTimer,
} from "@/server/timebook";
import type { WeeklyForecastSummary } from "@/domains/timebook/forecast";
import type {
  RunningPanelTimerInfo,
  WorkOrderPanelBoard,
  WorkshopClockSummary,
} from "@/domains/timebook/types";

type ActionResult = { ok: boolean; error?: string; board?: WorkOrderPanelBoard | null };

async function authorize(): Promise<AuthContext> {
  const auth = await requireAuth();
  if (!hasRole(auth.role, SCHEDULING_ROLES)) {
    throw new Error("Sem permissão para registar tempos.");
  }
  return auth;
}

async function finish(
  auth: AuthContext,
  jobId: string,
  result: { ok: boolean; workOrderId?: string; error?: string }
): Promise<ActionResult> {
  if (!result.ok) return result;
  revalidatePath("/time-book");
  revalidatePath("/production");
  const board = await getWorkOrderPanelBoard(
    auth.organizationId,
    result.workOrderId ?? jobId
  );
  return { ok: true, board };
}

function denied(e: unknown): ActionResult {
  return { ok: false, error: e instanceof Error ? e.message : "Sem permissão." };
}

export async function getPanelBoardAction(workOrderId: string): Promise<ActionResult> {
  try {
    const auth = await authorize();
    const board = await getWorkOrderPanelBoard(auth.organizationId, workOrderId);
    if (!board) return { ok: false, error: "Ordem de trabalho não encontrada." };
    return { ok: true, board };
  } catch (e) {
    return denied(e);
  }
}

export async function startPanelTimerAction(
  workOrderId: string,
  panelCode: string,
  phaseKey: string
): Promise<ActionResult> {
  let auth: AuthContext;
  try {
    auth = await authorize();
  } catch (e) {
    return denied(e);
  }
  const result = await startPanelTimer(
    auth.organizationId,
    workOrderId,
    panelCode,
    phaseKey,
    auth.name
  );
  return finish(auth, workOrderId, result);
}

export async function stopPanelTimerAction(
  workOrderId: string,
  entryId: string
): Promise<ActionResult & { discarded?: boolean }> {
  let auth: AuthContext;
  try {
    auth = await authorize();
  } catch (e) {
    return denied(e);
  }
  const result = await stopPanelTimer(auth.organizationId, workOrderId, entryId);
  const response = await finish(auth, workOrderId, result);
  return { ...response, discarded: result.discarded };
}

export async function addManualPanelTimeAction(
  workOrderId: string,
  panelCode: string,
  phaseKey: string,
  minutes: number,
  notes?: string
): Promise<ActionResult> {
  let auth: AuthContext;
  try {
    auth = await authorize();
  } catch (e) {
    return denied(e);
  }
  const result = await addManualPanelTime(
    auth.organizationId,
    workOrderId,
    panelCode,
    phaseKey,
    minutes,
    auth.name,
    notes
  );
  return finish(auth, workOrderId, result);
}

export async function deletePanelTimeEntryAction(
  workOrderId: string,
  entryId: string
): Promise<ActionResult> {
  let auth: AuthContext;
  try {
    auth = await authorize();
  } catch (e) {
    return denied(e);
  }
  const result = await deletePanelTimeEntry(auth.organizationId, workOrderId, entryId);
  return finish(auth, workOrderId, result);
}

export async function setPanelCompletedAction(
  workOrderId: string,
  panelCode: string,
  completed: boolean
): Promise<ActionResult> {
  let auth: AuthContext;
  try {
    auth = await authorize();
  } catch (e) {
    return denied(e);
  }
  const result = await setPanelCompleted(
    auth.organizationId,
    workOrderId,
    panelCode,
    completed,
    auth.name
  );
  return finish(auth, workOrderId, result);
}

export async function getWeeklyForecastAction(
  weekStartKey: string
): Promise<{ ok: boolean; forecast?: WeeklyForecastSummary; error?: string }> {
  try {
    const auth = await authorize();
    const forecast = await getWeeklyForecastForTimeBook(auth.organizationId, weekStartKey);
    return { ok: true, forecast };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Erro ao carregar a semana." };
  }
}

export async function getActiveTimerAction(): Promise<{
  ok: boolean;
  timer?: RunningPanelTimerInfo | null;
}> {
  try {
    const auth = await authorize();
    const timer = await getActiveRunningPanelTimer(auth.organizationId, auth.name);
    return { ok: true, timer };
  } catch {
    return { ok: false, timer: null };
  }
}

type ClockActionResult = { ok: boolean; clock?: WorkshopClockSummary; error?: string };

export async function clockInAction(notes?: string): Promise<ClockActionResult> {
  let auth: AuthContext;
  try {
    auth = await authorize();
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Sem permissão." };
  }
  const res = await clockInWorkshop(auth.organizationId, auth.profileId, auth.name, notes);
  if (!res.ok) return res;
  revalidatePath("/time-book");
  revalidatePath("/my-day");
  const clock = await getWorkshopClockSummary(auth.organizationId, auth.profileId);
  return { ok: true, clock };
}

export async function clockOutAction(notes?: string): Promise<ClockActionResult> {
  let auth: AuthContext;
  try {
    auth = await authorize();
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Sem permissão." };
  }
  const res = await clockOutWorkshop(auth.organizationId, auth.profileId, notes);
  if (!res.ok) return res;
  revalidatePath("/time-book");
  revalidatePath("/my-day");
  const clock = await getWorkshopClockSummary(auth.organizationId, auth.profileId);
  return { ok: true, clock };
}

export async function deleteClockEntryAction(entryId: string): Promise<ClockActionResult> {
  let auth: AuthContext;
  try {
    auth = await authorize();
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Sem permissão." };
  }
  const res = await deleteWorkshopClockEntry(auth.organizationId, auth.profileId, entryId);
  if (!res.ok) return res;
  revalidatePath("/time-book");
  revalidatePath("/my-day");
  const clock = await getWorkshopClockSummary(auth.organizationId, auth.profileId);
  return { ok: true, clock };
}
