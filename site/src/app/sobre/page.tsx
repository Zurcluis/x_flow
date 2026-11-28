import { ArrowUpRight } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { AtelierSection } from "@/components/atelier-section";
import { ContactSection } from "@/components/contact-section";
import { FAQSection } from "@/components/faq-section";
import { PageIntro } from "@/components/page-intro";
import { ProcessSection } from "@/components/process-section";
import { getWebsiteCms } from "@/lib/cms";
import { siteConfig } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "Sobre nós",
  description:
    "Conheça a X-Motion em Barcelos: o nosso espaço, método de preparação, critérios de acabamento em PPF e Car Wrap e acompanhamento até à entrega.",
  alternates: {
    canonical: "/sobre",
  },
  openGraph: {
    url: "/sobre",
    title: "Sobre nós | X-Motion",
    description:
      "Conheça a X-Motion em Barcelos: o nosso espaço, método técnico e acompanhamento para proteção e personalização automóvel.",
  },
};

const structuredData = {
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [
    {
      "@type": "ListItem",
      position: 1,
      name: "Início",
      item: siteConfig.url,
    },
    {
      "@type": "ListItem",
      position: 2,
      name: "Sobre nós",
      item: `${siteConfig.url}/sobre`,
    },
  ],
};

export default async function SobrePage() {
  const cms = await getWebsiteCms();
  const { atelier } = cms;

  return (
    <main id="conteudo">
      <PageIntro
        eyebrow={atelier.aboutEyebrow}
        title={
          <>
            {atelier.titleLine1}
            <br />
            {atelier.titleLine2}
            <br />
            <em>{atelier.titleEmphasis}</em>
          </>
        }
        description={atelier.aboutDescription}
      >
        <div className="page-intro-actions">
          <a href="#proposta" className="button gold">
            Pedir orçamento
            <ArrowUpRight size={18} aria-hidden="true" />
          </a>
          <Link href="/projetos" className="text-link">
            Ver trabalhos realizados
            <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
        </div>
      </PageIntro>

      <AtelierSection
        config={atelier}
        showHeading={false}
        ctaHref="/servicos"
        ctaLabel="Explorar serviços"
      />

      <section className="about-space section-pad" aria-labelledby="space-gallery-heading">
        <div className="section-heading">
          <div>
            <span className="eyebrow">{atelier.spaceEyebrow}</span>
            <h2 id="space-gallery-heading">
              {atelier.spaceHeadingLine1}
              <br />
              <em>{atelier.spaceHeadingEmphasis}</em>
            </h2>
          </div>
          <p>{atelier.spaceDescription}</p>
        </div>
        <div className="about-space-grid">
          {atelier.spacePhotos.map((photo) => (
            <figure key={`${photo.src}-${photo.label}`} className="about-space-card">
              <Image
                src={photo.src}
                alt={photo.alt}
                width={photo.width || 1600}
                height={photo.height || 1680}
                quality={90}
                sizes="(max-width: 800px) 100vw, 33vw"
              />
              <figcaption className="photo-label">{photo.label}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section className="about-pillars section-pad" aria-labelledby="pillars-heading">
        <div className="section-heading">
          <div>
            <span className="eyebrow">{atelier.pillarsEyebrow}</span>
            <h2 id="pillars-heading">
              {atelier.pillarsHeadingLine1}
              <br />
              <em>{atelier.pillarsHeadingEmphasis}</em>
            </h2>
          </div>
          <p>
            Cada carro entra no nosso espaço com um plano definido — do estado inicial da pintura
            à revisão no momento da entrega.
          </p>
        </div>
        <div className="about-pillars-grid">
          {atelier.pillars.map((item) => (
            <article key={item.index} className="about-pillar">
              <span className="process-index">{item.index}</span>
              <h3>{item.title}</h3>
              <p>{item.description}</p>
            </article>
          ))}
        </div>
      </section>

      <ProcessSection config={cms.process} eyebrow="DO PRIMEIRO CONTACTO À ENTREGA" />
      <FAQSection config={cms.faq} limit={cms.faq.homeLimit} eyebrow="DÚVIDAS FREQUENTES" />
      <ContactSection contact={cms.contact} eyebrow="O SEU PRÓXIMO PROJETO" />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replace(/</g, "\\u003c"),
        }}
      />
    </main>
  );
}

