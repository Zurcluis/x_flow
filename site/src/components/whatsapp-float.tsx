import { WhatsAppIcon } from "@/components/brand-icons";
import { defaultWebsiteCmsDocument } from "@/lib/cms";

type WhatsAppFloatProps = {
  whatsappUrl?: string;
};

export function WhatsAppFloat({
  whatsappUrl = defaultWebsiteCmsDocument.contact.whatsappUrl,
}: WhatsAppFloatProps) {
  return (
    <a
      href={whatsappUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="whatsapp-float"
      aria-label="Falar connosco no WhatsApp"
      title="Falar connosco no WhatsApp"
    >
      <WhatsAppIcon size={24} className="whatsapp-float-icon" />
      <span className="whatsapp-float-label">WhatsApp</span>
    </a>
  );
}
