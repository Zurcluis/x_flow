import { notFound } from "next/navigation";
import { QuoteDetailView } from "./QuoteDetailView";
import { getQuoteById } from "@/server/quotes";
import { requireRole } from "@/server/auth";
import { FINANCIAL_ROLES } from "@/lib/roles";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function QuoteDetailPage({
  params,
}: {
  params: Promise<{ quoteId: string }>;
}) {
  const auth = await requireRole(FINANCIAL_ROLES);
  const { quoteId } = await params;
  const quote = await getQuoteById(auth.organizationId, quoteId);

  if (!quote) {
    notFound();
  }

  let linkedLead: { id: string; reference: string; contactName: string } | null = null;
  try {
    const db = getDb();
    const { rows } = await db.query<{
      id: string;
      reference: string;
      contact_name: string;
    }>(
      `SELECT l.id, l.reference, l.contact_name
       FROM leads l
       LEFT JOIN lead_quote_links lql
         ON lql.lead_id = l.id AND lql.organization_id = l.organization_id
       WHERE l.organization_id = $1
         AND (l.converted_quote_id = $2 OR lql.quote_id = $2)
       ORDER BY l.updated_at DESC
       LIMIT 1`,
      [auth.organizationId, quote.id]
    );
    if (rows[0]) {
      linkedLead = {
        id: String(rows[0].id),
        reference: String(rows[0].reference),
        contactName: String(rows[0].contact_name),
      };
    }
  } catch {
    // Tabela opcional se ainda não existir em ambientes antigos
  }

  return <QuoteDetailView quote={quote} linkedLead={linkedLead} />;
}
