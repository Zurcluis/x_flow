import { StockView } from "./StockView";
import {
  listMaterialRemnants,
  listMaterials,
  listPurchaseOrders,
} from "@/server/materials";
import { requireRole } from "@/server/auth";
import { canSeeFinancials, SCHEDULING_ROLES } from "@/lib/roles";

export const dynamic = "force-dynamic";

export default async function StockPage() {
  const auth = await requireRole(SCHEDULING_ROLES);
  const showFinancials = canSeeFinancials(auth.role);
  const [materials, remnants, purchaseOrders] = await Promise.all([
    listMaterials(auth.organizationId),
    listMaterialRemnants(auth.organizationId),
    showFinancials ? listPurchaseOrders(auth.organizationId) : Promise.resolve([]),
  ]);

  const safeMaterials = showFinancials
    ? materials
    : materials.map((m) => ({
        ...m,
        costPerMeter: 0,
        pricePerMeter: 0,
      }));

  return (
    <StockView
      initialMaterials={safeMaterials}
      initialRemnants={remnants}
      initialPurchaseOrders={purchaseOrders}
    />
  );
}
