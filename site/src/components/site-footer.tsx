import { MapPin, Phone } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { FacebookIcon, InstagramIcon, WhatsAppIcon } from "@/components/brand-icons";
import { SantaHat } from "@/components/christmas-theme";
import { CookiePreferencesButton } from "@/components/meta-pixel";
import {
  defaultWebsiteCmsDocument,
  type WebsiteContactConfig,
  type WebsiteFooterConfig,
} from "@/lib/cms";
import { navItems } from "@/lib/site-config";

type SiteFooterProps = {
  contact?: WebsiteContactConfig;
  footer?: WebsiteFooterConfig;
};

export function SiteFooter({
  contact = defaultWebsiteCmsDocument.contact,
  footer = defaultWebsiteCmsDocument.footer,
}: SiteFooterProps) {
  const phoneHref = `tel:${contact.phone.replace(/[^\d+]/g, "")}`;

  return (
    <footer className="site-footer">
      <div className="footer-top">
        <Link className="brand" href="/" aria-label="X-Motion, início">
          <span className="brand-logo-wrap">
            <SantaHat />
            <Image
              src="/logo/logo.webp"
              alt="X-Motion"
              width={2044}
              height={362}
              className="brand-logo"
            />
          </span>
          <span className="brand-sub">{footer.brandSub}</span>
        </Link>
        <span>{footer.tagline}</span>
        <div className="footer-social">
          <a
            href={contact.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="WhatsApp da X-Motion"
          >
            <WhatsAppIcon size={20} />
          </a>
          <a
            href={contact.instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Instagram da X-Motion"
          >
            <InstagramIcon size={20} />
          </a>
          <a
            href={contact.facebookUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Facebook da X-Motion"
          >
            <FacebookIcon size={20} />
          </a>
        </div>
      </div>
      <div className="footer-contact">
        <a href={contact.mapsUrl} target="_blank" rel="noopener noreferrer">
          <MapPin size={16} aria-hidden="true" />
          {contact.street}, {contact.postalCode} {contact.city}
        </a>
        <a href={phoneHref}>
          <Phone size={16} aria-hidden="true" />
          {contact.phone}
        </a>
      </div>
      <nav className="footer-nav" aria-label="Navegação do rodapé">
        {navItems.map((item) => (
          <Link key={item.href} href={item.href}>
            {item.label}
          </Link>
        ))}
        <Link href="/privacidade">Privacidade</Link>
        <CookiePreferencesButton />
      </nav>
      <div className="footer-bottom">
        <span>
          © {new Date().getFullYear()} {footer.copyrightLocation}
        </span>
        <div>
          <Link href="/">Voltar ao início ↑</Link>
        </div>
      </div>
    </footer>
  );
}
