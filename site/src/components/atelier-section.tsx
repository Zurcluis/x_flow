import { ArrowUpRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { defaultWebsiteCmsDocument, type WebsiteAtelierConfig } from "@/lib/cms";

type AtelierSectionProps = {
  config?: WebsiteAtelierConfig;
  showHeading?: boolean;
  teaser?: boolean;
  ctaHref?: string;
  ctaLabel?: string;
  imageSrc?: string;
  imageAlt?: string;
  imageLabel?: string;
};

export function AtelierSection({
  config = defaultWebsiteCmsDocument.atelier,
  showHeading = true,
  teaser = false,
  ctaHref = "#proposta",
  ctaLabel,
  imageSrc,
  imageAlt,
  imageLabel,
}: AtelierSectionProps = {}) {
  if (teaser && !config.enabled) return null;

  const resolvedSrc = imageSrc ?? config.mainImage.src;
  const resolvedAlt = imageAlt ?? config.mainImage.alt;
  const resolvedLabel = imageLabel ?? config.mainImage.label;
  const resolvedCta = ctaLabel ?? config.ctaLabel;

  return (
    <section id="sobre" className="atelier light-section section-pad">
      <div className="atelier-visual">
        <Image
          src={resolvedSrc}
          alt={resolvedAlt}
          width={config.mainImage.width || 1080}
          height={config.mainImage.height || 1202}
          quality={90}
          sizes="(max-width: 800px) 100vw, 50vw"
          style={{ objectFit: "cover" }}
        />
        <span className="photo-label">{resolvedLabel}</span>
      </div>
      <div className="atelier-copy">
        {showHeading ? (
          <>
            <span className="eyebrow">{config.eyebrow}</span>
            <h2>
              {config.titleLine1}
              <br />
              {config.titleLine2}
              <br />
              <em>{config.titleEmphasis}</em>
            </h2>
          </>
        ) : (
          <span className="eyebrow">O NOSSO ESPAÇO</span>
        )}
        <p>{config.paragraph1}</p>
        {teaser ? null : <p>{config.paragraph2}</p>}
        {ctaHref.startsWith("/") ? (
          <Link href={ctaHref} className="text-link">
            {resolvedCta}
            <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
        ) : (
          <a href={ctaHref} className="text-link">
            {resolvedCta}
            <ArrowUpRight size={18} aria-hidden="true" />
          </a>
        )}
      </div>
    </section>
  );
}
