import { ArrowUpRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { defaultWebsiteCmsDocument, type WebsiteServicesSectionConfig } from "@/lib/cms";

type HomeServicesProps = {
  config?: WebsiteServicesSectionConfig;
};

export function HomeServices({ config = defaultWebsiteCmsDocument.services }: HomeServicesProps) {
  if (!config.enabled) return null;

  const visibleServices = config.items.filter((service) => service.visible);

  return (
    <section id="servicos" className="home-services light-section section-pad">
      <div className="section-heading">
        <div>
          <span className="eyebrow">{config.eyebrow}</span>
          <h2>
            {config.titleLine1}
            <br />
            <span>{config.titleLine2}</span>
          </h2>
        </div>
        <p>
          {config.descriptionLine1}
          <br />
          {config.descriptionLine2}
        </p>
      </div>
      <div className="home-services-grid">
        {visibleServices.map((service) => (
          <Link key={service.id} href={`/servicos/${service.id}`} className="home-service-card">
            <div className="home-service-image">
              <Image
                src={service.image.src}
                alt={service.image.alt}
                fill
                quality={90}
                sizes="(max-width: 560px) 100vw, (max-width: 800px) 50vw, 25vw"
                style={{ objectFit: "cover" }}
              />
            </div>
            <div className="home-service-copy">
              <span className="micro">
                {service.number} — {service.name}
              </span>
              <h3>{service.short}</h3>
              <p>{service.description}</p>
              <span className="home-service-link">
                {config.ctaLabel}
                <ArrowUpRight size={17} aria-hidden="true" />
              </span>
            </div>
          </Link>
        ))}
      </div>
      <Link href="/servicos" className="button outline load-more">
        {config.viewAllLabel}
        <ArrowUpRight size={17} aria-hidden="true" />
      </Link>
    </section>
  );
}
