import { ArrowUpRight, Clock, MapPin, Phone } from "lucide-react";
import Link from "next/link";
import { FacebookIcon, InstagramIcon, WhatsAppIcon } from "@/components/brand-icons";
import { defaultWebsiteCmsDocument, type WebsiteContactConfig } from "@/lib/cms";

type HomeContactCtaProps = {
  contact?: WebsiteContactConfig;
};

export function HomeContactCta({
  contact = defaultWebsiteCmsDocument.contact,
}: HomeContactCtaProps) {
  if (!contact.enabled) return null;

  const phoneHref = `tel:${contact.phone.replace(/[^\d+]/g, "")}`;

  return (
    <section id="contacto" className="home-contact section-pad">
      <div className="home-contact-copy">
        <span className="eyebrow">{contact.eyebrow}</span>
        <h2>
          {contact.titleLine1}
          <br />
          {contact.titleLine2}
          <br />
          <em>{contact.titleEmphasis}</em>
        </h2>
        <p>
          {contact.descriptionLine1}
          <br />
          {contact.descriptionLine2}
        </p>
        <div className="home-contact-actions">
          <Link href="/orcamento" className="button gold">
            {contact.primaryCtaLabel}
            <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
          <a
            href={contact.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="button outline whatsapp-button"
          >
            <WhatsAppIcon size={18} />
            {contact.whatsappCtaLabel}
          </a>
        </div>
      </div>
      <div className="home-contact-details">
        <span className="eyebrow">CONTACTOS</span>
        <a className="text-link" href={phoneHref}>
          <Phone size={16} aria-hidden="true" />
          {contact.phone}
        </a>
        <a
          className="text-link"
          href={contact.mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          <MapPin size={16} aria-hidden="true" />
          {contact.street}, {contact.postalCode} {contact.city}
        </a>
        <div className="home-contact-hours">
          <Clock size={16} aria-hidden="true" />
          <span>
            {contact.hours.map((item) => `${item.days}, ${item.time}`).join(" · ")}
          </span>
        </div>
        <div className="contact-direct" style={{ marginTop: 12 }}>
          <a
            className="text-link"
            href={contact.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            <WhatsAppIcon size={16} /> WhatsApp
            <ArrowUpRight size={15} aria-hidden="true" />
          </a>
          <a
            className="text-link"
            href={contact.instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            <InstagramIcon size={16} /> Instagram
            <ArrowUpRight size={15} aria-hidden="true" />
          </a>
          <a
            className="text-link"
            href={contact.facebookUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            <FacebookIcon size={16} /> Facebook
            <ArrowUpRight size={15} aria-hidden="true" />
          </a>
        </div>
        <Link className="text-link" href="/contactos" style={{ marginTop: 14 }}>
          Todos os contactos
          <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
