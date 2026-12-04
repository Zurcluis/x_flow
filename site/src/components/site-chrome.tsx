"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { ChristmasSnowfall } from "@/components/christmas-theme";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { WhatsAppFloat } from "@/components/whatsapp-float";
import {
  defaultWebsiteCmsDocument,
  type WebsiteContactConfig,
  type WebsiteFooterConfig,
} from "@/lib/cms";

type SiteChromeProps = {
  children: ReactNode;
  contact?: WebsiteContactConfig;
  footer?: WebsiteFooterConfig;
};

export function SiteChrome({
  children,
  contact = defaultWebsiteCmsDocument.contact,
  footer = defaultWebsiteCmsDocument.footer,
}: SiteChromeProps) {
  const pathname = usePathname();
  const isFocusedInstagramRoute = pathname === "/ig" || pathname.startsWith("/ig/");

  if (isFocusedInstagramRoute) {
    return <>{children}</>;
  }

  return (
    <>
      <a className="skip-link" href="#conteudo">
        Saltar para o conteúdo
      </a>
      <ChristmasSnowfall />
      <SiteHeader contact={contact} footer={footer} />
      {children}
      <SiteFooter contact={contact} footer={footer} />
      <WhatsAppFloat whatsappUrl={contact.whatsappUrl} />
    </>
  );
}
