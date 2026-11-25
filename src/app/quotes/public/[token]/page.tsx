import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicQuoteView } from "./PublicQuoteView";
import { getPublicQuoteForOrganization } from "@/server/quotes";
import { requirePublicToken } from "@/server/auth";

export const dynamic = "force-dynamic";

function isQuoteExpired(expiresAt?: string): boolean {
  if (!expiresAt) return false;
  const timestamp = new Date(expiresAt).getTime();
  return Number.isFinite(timestamp) && timestamp < Date.now();
}

export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true },
};

export default async function PublicQuotePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const { organizationId } = await requirePublicToken("quote", token);
  const quote = await getPublicQuoteForOrganization(organizationId, token);

  if (!quote) {
    notFound();
  }

  return <PublicQuoteView quote={quote} token={token} expired={isQuoteExpired(quote.expiresAt)} />;
}
