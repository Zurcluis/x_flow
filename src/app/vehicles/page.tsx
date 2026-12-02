import { VehiclesView } from "./VehiclesView";
import { listVehicles, listVehicleFrontCovers } from "@/server/vehicles";
import { listCustomers } from "@/server/customers";
import { requireRole } from "@/server/auth";
import { hasRole, MANAGEMENT_ROLES, SCHEDULING_ROLES } from "@/lib/roles";

export const dynamic = "force-dynamic";

export default async function VehiclesPage({
  searchParams,
}: {
  searchParams: Promise<{ arquivadas?: string }>;
}) {
  const auth = await requireRole(SCHEDULING_ROLES);
  const params = await searchParams;
  const includeArchived = params.arquivadas === "1";
  const [vehicles, customers, coverPhotos] = await Promise.all([
    listVehicles(auth.organizationId, { includeArchived }),
    listCustomers(auth.organizationId),
    listVehicleFrontCovers(auth.organizationId),
  ]);
  const canManageVehicles = hasRole(auth.role, MANAGEMENT_ROLES);

  return (
    <VehiclesView
      initialVehicles={vehicles}
      customers={customers}
      coverPhotos={coverPhotos}
      includeArchived={includeArchived}
      canManageVehicles={canManageVehicles}
    />
  );
}
