import { RecurringView } from "./RecurringView";
import { requireRole } from "@/server/auth";
import { FINANCIAL_ROLES } from "@/lib/roles";
import {
  countPendingRecurring,
  ensureDefaultCategories,
  listBankAccounts,
  listCategories,
  listRecurringRules,
} from "@/server/treasury";

export const dynamic = "force-dynamic";

export default async function RecurringPage() {
  const auth = await requireRole(FINANCIAL_ROLES);
  const organizationId = auth.organizationId;
  await ensureDefaultCategories(organizationId);

  const [rules, categories, accounts, pending] = await Promise.all([
    listRecurringRules(organizationId),
    listCategories(organizationId),
    listBankAccounts(organizationId),
    countPendingRecurring(organizationId),
  ]);

  return (
    <RecurringView
      rules={rules}
      categories={categories}
      accounts={accounts}
      pending={pending}
    />
  );
}
