import { MANAGEMENT_ROLES } from "@/lib/roles";
import { publicSiteUrl } from "@/lib/site-link";
import { requireRole } from "@/server/auth";
import { getWebsiteCms, listWebsiteCmsAssets } from "@/server/website-cms/repository";
import { WebsiteAdminView } from "./WebsiteAdminView";

export const dynamic = "force-dynamic";

export default async function WebsiteAdminPage() {
  const auth = await requireRole(MANAGEMENT_ROLES);
  const [envelope, assets] = await Promise.all([
    getWebsiteCms(auth.organizationId),
    listWebsiteCmsAssets(auth.organizationId),
  ]);

  return (
    <WebsiteAdminView
      initialEnvelope={envelope}
      initialAssets={assets}
      siteBaseUrl={publicSiteUrl}
    />
  );
}
