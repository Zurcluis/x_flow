import { FinanceView } from "./FinanceView";
import { requireRole } from "@/server/auth";
import { FINANCIAL_ROLES } from "@/lib/roles";
import { listInvoices } from "@/server/finance";
import {
  ensureDefaultCategories,
  getTreasuryAnalytics,
  getTreasurySummary,
  listBankAccounts,
  listRecurringRules,
  listTransactions,
} from "@/server/treasury";

export const dynamic = "force-dynamic";

export default async function FinancePage() {
  const auth = await requireRole(FINANCIAL_ROLES);
  const organizationId = auth.organizationId;
  await ensureDefaultCategories(organizationId);

  const [summary, analytics, accounts, transactions, recurring, invoices] = await Promise.all([
    getTreasurySummary(organizationId),
    getTreasuryAnalytics(organizationId),
    listBankAccounts(organizationId),
    listTransactions(organizationId, { limit: 8 }),
    listRecurringRules(organizationId),
    listInvoices(organizationId),
  ]);

  return (
    <FinanceView
      summary={summary}
      analytics={analytics}
      accounts={accounts}
      recentTransactions={transactions}
      recurring={recurring}
      invoices={invoices}
    />
  );
}
