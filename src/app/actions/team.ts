"use server";

import { revalidatePath } from "next/cache";
import { TeamMember, WorkshopTool } from "@/lib/demo-data/tools-team-data";
import { assertManagementAccess, requireAuth, requireRole } from "@/server/auth";
import { SCHEDULING_ROLES } from "@/lib/roles";
import {
  createTeamMember,
  createTool,
  deleteTeamMember,
  deleteTool,
  listTeam,
  setTeamMemberStatus,
  setToolStatus,
  TeamMemberCreateInput,
  ToolInput,
  updateTeamMember,
  updateTool,
} from "@/server/team";
import {
  TeamValidationError,
  parseTeamMemberInput,
  parseTeamMemberStatus,
  parseToolStatus,
} from "@/domains/identity/team";

export type TeamActionResult =
  | { ok: true; member: TeamMember }
  | { ok: false; error: string };

function actionError(error: unknown, fallback: string): string {
  return error instanceof TeamValidationError ? error.message : fallback;
}

export async function createTeamMemberAction(
  input: TeamMemberCreateInput
): Promise<TeamActionResult> {
  const auth = await requireAuth();
  try {
    assertManagementAccess(auth);
    const parsed = parseTeamMemberInput(input);
    const member = await createTeamMember(auth.organizationId, {
      name: parsed.name,
      role: parsed.role,
      specialty: parsed.specialty,
      level: parsed.level,
      status: parsed.status,
      email: parsed.email,
      phone: parsed.phone,
      certifications: parsed.certifications,
    });
    revalidatePath("/team");
    return { ok: true, member };
  } catch (error) {
    return {
      ok: false,
      error: actionError(error, "Não foi possível criar o colaborador."),
    };
  }
}

export async function updateTeamMemberAction(
  employeeId: string,
  input: TeamMemberCreateInput
): Promise<TeamActionResult> {
  const auth = await requireAuth();
  try {
    assertManagementAccess(auth);
    const parsed = parseTeamMemberInput(input);
    const member = await updateTeamMember(auth.organizationId, employeeId, {
      name: parsed.name,
      role: parsed.role,
      specialty: parsed.specialty,
      level: parsed.level,
      status: parsed.status,
      email: parsed.email,
      phone: parsed.phone,
      certifications: parsed.certifications,
    });
    revalidatePath("/team");
    return { ok: true, member };
  } catch (error) {
    return {
      ok: false,
      error: actionError(error, "Não foi possível atualizar o colaborador."),
    };
  }
}

export async function setTeamMemberStatusAction(
  memberId: string,
  status: TeamMember["status"]
): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireAuth();
  try {
    assertManagementAccess(auth);
    parseTeamMemberStatus(status);
    await setTeamMemberStatus(auth.organizationId, memberId, status);
    revalidatePath("/team");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: actionError(error, "Não foi possível atualizar o estado."),
    };
  }
}

export async function setToolStatusAction(
  toolId: string,
  status: WorkshopTool["status"]
): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireAuth();
  try {
    assertManagementAccess(auth);
    parseToolStatus(status);
    await setToolStatus(auth.organizationId, toolId, status);
    revalidatePath("/tools");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: actionError(error, "Não foi possível atualizar a ferramenta."),
    };
  }
}

export type ToolActionResult =
  | { ok: true; tool: WorkshopTool }
  | { ok: false; error: string };

export async function createToolAction(input: ToolInput): Promise<ToolActionResult> {
  const auth = await requireAuth();
  try {
    assertManagementAccess(auth);
    const tool = await createTool(auth.organizationId, input);
    revalidatePath("/tools");
    return { ok: true, tool };
  } catch (error) {
    return { ok: false, error: actionError(error, "Não foi possível criar a ferramenta.") };
  }
}

export async function updateToolAction(
  toolId: string,
  input: ToolInput
): Promise<ToolActionResult> {
  const auth = await requireAuth();
  try {
    assertManagementAccess(auth);
    const tool = await updateTool(auth.organizationId, toolId, input);
    revalidatePath("/tools");
    return { ok: true, tool };
  } catch (error) {
    return { ok: false, error: actionError(error, "Não foi possível atualizar a ferramenta.") };
  }
}

export async function deleteToolAction(
  toolId: string
): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireAuth();
  try {
    assertManagementAccess(auth);
    await deleteTool(auth.organizationId, toolId);
    revalidatePath("/tools");
    return { ok: true };
  } catch (error) {
    return { ok: false, error: actionError(error, "Não foi possível eliminar a ferramenta.") };
  }
}

export async function deleteTeamMemberAction(
  memberId: string
): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireAuth();
  try {
    assertManagementAccess(auth);
    await deleteTeamMember(auth.organizationId, memberId);
    revalidatePath("/team");
    return { ok: true };
  } catch (error) {
    return { ok: false, error: actionError(error, "Não foi possível eliminar o colaborador.") };
  }
}

export async function getTeamAction(): Promise<TeamMember[]> {
  const auth = await requireRole(SCHEDULING_ROLES);
  return listTeam(auth.organizationId);
}
