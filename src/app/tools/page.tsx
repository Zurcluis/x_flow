import { ToolsView } from "./ToolsView";
import { listTools } from "@/server/team";
import { requireRole } from "@/server/auth";
import { hasRole, SCHEDULING_ROLES, MANAGEMENT_ROLES } from "@/lib/roles";

export const dynamic = "force-dynamic";

export default async function ToolsPage() {
  const auth = await requireRole(SCHEDULING_ROLES);
  const tools = await listTools(auth.organizationId);
  const canManageTools = hasRole(auth.role, MANAGEMENT_ROLES);

  return <ToolsView initialTools={tools} canManageTools={canManageTools} />;
}
