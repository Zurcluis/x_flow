import { ArrowUpRight } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { AtelierSection } from "@/components/atelier-section";
import { ContactSection } from "@/components/contact-section";
import { FAQSection } from "@/components/faq-section";
import { PageIntro } from "@/components/page-intro";
import { ProcessSection } from "@/components/process-section";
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

const pillars = [
  {
    index: "01",
    title: "Preparação antes da película",
    description:
      "Lavagem técnica, descontaminação e inspeção cuidada da pintura sob iluminação dedicada antes de aplicar qualquer filme ou vinil.",
  },
  {
    index: "02",
    title: "Contornos e desmontagem controlada",
    description:
      "Quando tecnicamente indicado, desmontamos apenas o necessário para ocultar bordas e preservar borrachas, clips e encaixes de origem.",
  },
  {
    index: "03",
    title: "Recomendação transparente",
    description:
      "Explicamos claramente quando compensa PPF transparente de 200 microns, Color PPF ou Car Wrap em função do uso real e do seu objetivo.",
  },
  {
    index: "04",
    title: "Entrega e manutenção explicada",
    description:
      "Inspeção final em conjunto junto à viatura e orientações práticas de lavagem e cuidados para prolongar o acabamento.",
  },
];

const spacePhotos = [
  {
    src: "/images/space/espaco-barcelos.webp",
    alt: "Lamborghini Huracán no interior do espaço da X-Motion em Barcelos sob o néon da marca",
    label: "ESTÚDIO DE ENTREGA · BARCELOS",
  },
  {
    src: "/images/space/estudio-gts.webp",
    alt: "Mercedes-AMG GT S nas instalações da X-Motion em Barcelos com iluminação dedicada",
    label: "BOXES DE INSTALAÇÃO · ILUMINAÇÃO DEDICADA",
  },
  {
    src: "/images/space/aplicacao-detalhe.webp",
    alt: "Equipa da X-Motion na preparação técnica de Porsche 911 GT3 antes da proteção",
    label: "PREPARAÇÃO TÉCNICA · EQUIPA",
  },
];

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

export default function SobrePage() {
  return (
    <main id="conteudo">
      <PageIntro
        eyebrow="SOBRE NÓS · BARCELOS"
        title={
          <>
            A diferença
            <br />
            está no
            <br />
            <em>cuidado.</em>
          </>
        }
        description="Proteção e personalização automóvel em Barcelos, com espaço dedicado, critério técnico na escolha dos materiais e transparência em cada etapa."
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
        showHeading={false}
        ctaHref="/servicos"
        ctaLabel="Explorar serviços"
        imageSrc="/images/space/boxes-instalacao.webp"
        imageAlt="Boxes de instalação com elevador e iluminação LED dedicada na X-Motion em Barcelos"
        imageLabel="BOXES DE INSTALAÇÃO · BARCELOS"
      />

      <section className="about-space section-pad" aria-labelledby="space-gallery-heading">
        <div className="section-heading">
          <div>
            <span className="eyebrow">DENTRO DO ESPAÇO</span>
            <h2 id="space-gallery-heading">
              Ambiente preparado.
              <br />
              <em>Para cada detalhe.</em>
            </h2>
          </div>
          <p>
            Iluminação técnica, zona limpa de preparação e ferramentas próprias para trabalhar
            pintura, PPF e vinil com precisão.
          </p>
        </div>
        <div className="about-space-grid">
          {spacePhotos.map((photo) => (
            <figure key={photo.src} className="about-space-card">
              <Image
                src={photo.src}
                alt={photo.alt}
                width={1200}
                height={1500}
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
            <span className="eyebrow">O QUE NOS DISTINGUE</span>
            <h2 id="pillars-heading">
              Critério técnico.
              <br />
              <em>Sem atalhos.</em>
            </h2>
          </div>
          <p>
            Cada carro entra no nosso espaço com um plano definido — do estado inicial da pintura
            à revisão no momento da entrega.
          </p>
        </div>
        <div className="about-pillars-grid">
          {pillars.map((item) => (
            <article key={item.index} className="about-pillar">
              <span className="process-index">{item.index}</span>
              <h3>{item.title}</h3>
              <p>{item.description}</p>
            </article>
          ))}
        </div>
      </section>

      <ProcessSection eyebrow="DO PRIMEIRO CONTACTO À ENTREGA" />
      <FAQSection limit={4} eyebrow="DÚVIDAS FREQUENTES" />
      <ContactSection eyebrow="O SEU PRÓXIMO PROJETO" />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replace(/</g, "\\u003c"),
        }}
      />
    </main>
  );
}

