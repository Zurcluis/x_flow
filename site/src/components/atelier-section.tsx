import { ArrowUpRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

type AtelierSectionProps = {
  showHeading?: boolean;
  teaser?: boolean;
  ctaHref?: string;
  ctaLabel?: string;
  imageSrc?: string;
  imageAlt?: string;
  imageLabel?: string;
};

export function AtelierSection({
  showHeading = true,
  teaser = false,
  ctaHref = "#proposta",
  ctaLabel = "Vamos conhecer o seu carro",
  imageSrc = "/images/space/boxes-instalacao.webp",
  imageAlt = "Boxes de instalação com elevador e iluminação LED dedicada na X-Motion em Barcelos",
  imageLabel = "BOXES DE INSTALAÇÃO · BARCELOS",
}: AtelierSectionProps = {}) {
  return (
    <section id="sobre" className="atelier light-section section-pad">
      <div className="atelier-visual">
        <Image
          src={imageSrc}
          alt={imageAlt}
          width={1080}
          height={1202}
          quality={90}
          sizes="(max-width: 800px) 100vw, 50vw"
          style={{ objectFit: "cover" }}
        />
        <span className="photo-label">{imageLabel}</span>
      </div>
      <div className="atelier-copy">
        {showHeading ? (
          <>
            <span className="eyebrow">04 / SOBRE NÓS</span>
            <h2>
              A diferença
              <br />
              está no
              <br />
              <em>cuidado.</em>
            </h2>
          </>
        ) : (
          <span className="eyebrow">O NOSSO ESPAÇO</span>
        )}
        <p>
          Um bom resultado começa antes da aplicação: na escolha do material, na preparação limpa da
          pintura e na atenção que damos a cada contorno.
        </p>
        {teaser ? null : (
          <p>
            No nosso espaço em Barcelos, cada projeto começa por avaliar a viatura consigo e definir
            a cobertura, o acabamento e o prazo adequados ao uso real do carro.
          </p>
        )}
        {ctaHref.startsWith("/") ? (
          <Link href={ctaHref} className="text-link">
            {ctaLabel}
            <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
        ) : (
          <a href={ctaHref} className="text-link">
            {ctaLabel}
            <ArrowUpRight size={18} aria-hidden="true" />
          </a>
        )}
      </div>
    </section>
  );
}
