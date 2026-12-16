import { QuotesView } from "./QuotesView";
import { countQuotesWaitingOverFourDays, listQuotes } from "@/server/quotes";
import { listVehicles } from "@/server/vehicles";
import { listCustomers } from "@/server/customers";
import { requireRole } from "@/server/auth";
import { canSeeFinancials, FINANCIAL_ROLES } from "@/lib/roles";

export const dynamic = "force-dynamic";

export default async function QuotesPage() {
  const auth = await requireRole(FINANCIAL_ROLES);
  const [quotes, vehicles, customers] = await Promise.all([
    listQuotes(auth.organizationId),
    listVehicles(auth.organizationId),
    listCustomers(auth.organizationId),
  ]);
  const waitingOverFourDays = countQuotesWaitingOverFourDays(quotes);

  const quickVehicles = vehicles.map((v) => ({
    id: v.id,
    customerId: v.currentOwner?.customerId ?? "",
    customerName: v.currentOwner?.customerName ?? "",
    make: v.make,
    model: v.model,
    year: v.generationYear,
    plate: v.plateDisplay,
    color: v.originalColorName,
  }));

  const quickCustomers = customers.map((c) => ({
    id: c.id,
    name: c.name,
    phone: c.phone,
    email: c.email,
  }));

  return (
    <QuotesView
      initialQuotes={quotes}
      waitingOverFourDays={waitingOverFourDays}
      canUseCalculator={canSeeFinancials(auth.role)}
      vehicles={quickVehicles}
      customers={quickCustomers}
    />
  );
}
