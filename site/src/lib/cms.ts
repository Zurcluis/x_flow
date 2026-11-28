import { projects, type Project, type ProjectCategory } from "@/lib/projects";
import { services, type ServiceDetail, type ServiceId } from "@/lib/services";
import { siteConfig } from "@/lib/site-config";

export type WebsiteImageRef = {
  src: string;
  width: number;
  height: number;
  alt: string;
};

export type WebsiteHeroSlide = WebsiteImageRef & {
  id: string;
  title: string;
  finish: string;
  position: string;
  visible: boolean;
};

export type WebsiteHeroConfig = {
  enabled: boolean;
  eyebrow: string;
  headlineLine1: string;
  headlineLine2: string;
  headlineEmphasis: string;
  subtitle: string;
  primaryCtaLabel: string;
  secondaryCtaLabel: string;
  sideNote: string;
  brandLineText: string;
  brandLineInstagramLabel: string;
  slides: WebsiteHeroSlide[];
};

export type WebsiteServiceConfig = ServiceDetail & {
  visible: boolean;
};

export type WebsiteServicesSectionConfig = {
  enabled: boolean;
  eyebrow: string;
  titleLine1: string;
  titleLine2: string;
  descriptionLine1: string;
  descriptionLine2: string;
  ctaLabel: string;
  viewAllLabel: string;
  items: WebsiteServiceConfig[];
};

export type WebsiteProjectConfig = Project & {
  featured?: boolean;
  visible: boolean;
};

export type WebsiteProjectsSectionConfig = {
  enabled: boolean;
  eyebrow: string;
  titleLine1: string;
  titleEmphasis: string;
  descriptionLine1: string;
  descriptionLine2: string;
  viewAllLabel: string;
  portfolioFooterNote: string;
};

export type WebsiteSpacePhoto = WebsiteImageRef & {
  label: string;
};

export type WebsitePillar = {
  index: string;
  title: string;
  description: string;
};

export type WebsiteAtelierConfig = {
  enabled: boolean;
  eyebrow: string;
  titleLine1: string;
  titleLine2: string;
  titleEmphasis: string;
  paragraph1: string;
  paragraph2: string;
  ctaLabel: string;
  mainImage: WebsiteImageRef & { label: string };
  aboutEyebrow: string;
  aboutDescription: string;
  spaceEyebrow: string;
  spaceHeadingLine1: string;
  spaceHeadingEmphasis: string;
  spaceDescription: string;
  pillarsEyebrow: string;
  pillarsHeadingLine1: string;
  pillarsHeadingEmphasis: string;
  pillars: WebsitePillar[];
  spacePhotos: WebsiteSpacePhoto[];
};

export type WebsiteProcessStep = {
  index: string;
  title: string;
  description: string;
};

export type WebsiteProcessConfig = {
  enabled: boolean;
  eyebrow: string;
  titleLine1: string;
  titleEmphasis: string;
  descriptionLine1: string;
  descriptionLine2: string;
  steps: WebsiteProcessStep[];
};

export type WebsiteFaqItem = {
  id: string;
  question: string;
  answer: string;
  visible: boolean;
};

export type WebsiteFaqConfig = {
  enabled: boolean;
  eyebrow: string;
  titleLine1: string;
  titleLine2: string;
  descriptionLine1: string;
  descriptionLine2: string;
  homeLimit: number;
  items: WebsiteFaqItem[];
};

export type WebsiteBusinessHour = {
  days: string;
  time: string;
};

export type WebsiteContactConfig = {
  enabled: boolean;
  eyebrow: string;
  titleLine1: string;
  titleLine2: string;
  titleEmphasis: string;
  descriptionLine1: string;
  descriptionLine2: string;
  primaryCtaLabel: string;
  whatsappCtaLabel: string;
  phone: string;
  email: string;
  whatsappUrl: string;
  instagramUrl: string;
  facebookUrl: string;
  mapsUrl: string;
  street: string;
  postalCode: string;
  locality: string;
  city: string;
  hours: WebsiteBusinessHour[];
  serviceAreas: string[];
};

export type WebsiteFooterConfig = {
  tagline: string;
  brandSub: string;
  copyrightLocation: string;
};

export type WebsiteGeneralConfig = {
  siteName: string;
  seoTitle: string;
  seoDescription: string;
};

export type WebsiteCmsDocument = {
  general: WebsiteGeneralConfig;
  hero: WebsiteHeroConfig;
  services: WebsiteServicesSectionConfig;
  projectsSection: WebsiteProjectsSectionConfig;
  projects: WebsiteProjectConfig[];
  atelier: WebsiteAtelierConfig;
  process: WebsiteProcessConfig;
  faq: WebsiteFaqConfig;
  contact: WebsiteContactConfig;
  footer: WebsiteFooterConfig;
};

const DEFAULT_FEATURED_SLUGS = new Set([
  "corvette-z06",
  "ferrari-458-speciale",
  "porsche-911-gt3",
  "ppf-opticas-mercedes",
  "bmw-m3",
  "barco-ppf",
]);

export const defaultWebsiteCmsDocument: WebsiteCmsDocument = {
  general: {
    siteName: siteConfig.name,
    seoTitle: siteConfig.title,
    seoDescription: siteConfig.description,
  },
  hero: {
    enabled: true,
    eyebrow: "BARCELOS, PORTUGAL · PPF & CAR WRAP",
    headlineLine1: "O seu carro.",
    headlineLine2: "Uma nova",
    headlineEmphasis: "expressão.",
    subtitle:
      "Aplicação especializada de PPF, Car Wrap, Color PPF e Chrome Delete em Barcelos, para clientes de Braga, Porto e todo o Norte.",
    primaryCtaLabel: "Pedir orçamento",
    secondaryCtaLabel: "Explorar trabalhos",
    sideNote: "TRABALHOS REAIS. IDENTIDADE X-MOTION.",
    brandLineText: "Proteção, cor e detalhe no espaço X-Motion.",
    brandLineInstagramLabel: "Ver Instagram @xmotion.pt",
    slides: [
      {
        id: "lambo",
        src: "/images/hero/lambo.webp",
        width: 2200,
        height: 1467,
        title: "Lamborghini Huracán",
        finish: "Preto profundo",
        alt: "Lamborghini Huracán em preto profundo, no espaço X-Motion",
        position: "50% 50%",
        visible: true,
      },
      {
        id: "ferrari",
        src: "/images/hero/ferrari.webp",
        width: 2200,
        height: 1467,
        title: "Ferrari 458 Speciale",
        finish: "Proteção PPF",
        alt: "Ferrari 458 Speciale com proteção PPF, no espaço X-Motion",
        position: "50% 50%",
        visible: true,
      },
      {
        id: "m3",
        src: "/images/hero/m3.webp",
        width: 2200,
        height: 1467,
        title: "BMW M3",
        finish: "Azul-violeta",
        alt: "BMW M3 em tom azul-violeta, trabalho X-Motion",
        position: "55% 50%",
        visible: true,
      },
      {
        id: "m4",
        src: "/images/hero/m4.webp",
        width: 2200,
        height: 1467,
        title: "BMW M4",
        finish: "Areia clara",
        alt: "BMW M4 em tom areia clara, no espaço X-Motion",
        position: "50% 50%",
        visible: true,
      },
    ],
  },
  services: {
    enabled: true,
    eyebrow: "01 / O QUE PRETENDE FAZER?",
    titleLine1: "Preservar a pintura.",
    titleLine2: "Mudar a presença.",
    descriptionLine1: "Começamos pelo que procura.",
    descriptionLine2: "Encontramos a solução para o seu carro.",
    ctaLabel: "Ver serviço",
    viewAllLabel: "Ver todos os serviços",
    items: services.map((service) => ({
      ...service,
      visible: true,
    })),
  },
  projectsSection: {
    enabled: true,
    eyebrow: "02 / SELEÇÃO X-MOTION",
    titleLine1: "O trabalho",
    titleEmphasis: "fala por si.",
    descriptionLine1: "Cada projeto tem a sua expressão.",
    descriptionLine2: "Estas são algumas das nossas.",
    viewAllLabel: "Ver todos os projetos",
    portfolioFooterNote: "Fotografias de trabalhos realizados no nosso espaço em Barcelos.",
  },
  projects: projects.map((project) => ({
    ...project,
    featured: DEFAULT_FEATURED_SLUGS.has(project.slug),
    visible: true,
  })),
  atelier: {
    enabled: true,
    eyebrow: "04 / SOBRE NÓS",
    titleLine1: "A diferença",
    titleLine2: "está no",
    titleEmphasis: "cuidado.",
    paragraph1:
      "Um bom resultado começa antes da aplicação: na escolha do material, na preparação limpa da pintura e na atenção que damos a cada contorno.",
    paragraph2:
      "No nosso espaço em Barcelos, cada projeto começa por avaliar a viatura consigo e definir a cobertura, o acabamento e o prazo adequados ao uso real do carro.",
    ctaLabel: "Sobre nós e o nosso espaço",
    mainImage: {
      src: "/images/space/boxes-instalacao.webp",
      width: 1080,
      height: 1202,
      alt: "Boxes de instalação com elevador e iluminação LED dedicada na X-Motion em Barcelos",
      label: "BOXES DE INSTALAÇÃO · BARCELOS",
    },
    aboutEyebrow: "SOBRE NÓS · BARCELOS",
    aboutDescription:
      "Proteção e personalização automóvel em Barcelos, com espaço dedicado, critério técnico na escolha dos materiais e transparência em cada etapa.",
    spaceEyebrow: "DENTRO DO ESPAÇO",
    spaceHeadingLine1: "Ambiente preparado.",
    spaceHeadingEmphasis: "Para cada detalhe.",
    spaceDescription:
      "Iluminação técnica, zona limpa de preparação e ferramentas próprias para trabalhar pintura, PPF e vinil com precisão.",
    pillarsEyebrow: "O QUE NOS DISTINGUE",
    pillarsHeadingLine1: "Critério técnico.",
    pillarsHeadingEmphasis: "Sem atalhos.",
    pillars: [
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
    ],
    spacePhotos: [
      {
        src: "/images/space/espaco-barcelos.webp",
        width: 1600,
        height: 1680,
        alt: "Lamborghini Huracán no interior do espaço da X-Motion em Barcelos sob o néon da marca",
        label: "ESTÚDIO DE ENTREGA · BARCELOS",
      },
      {
        src: "/images/space/estudio-gts.webp",
        width: 1600,
        height: 1680,
        alt: "Mercedes-AMG GT S nas instalações da X-Motion em Barcelos com iluminação dedicada",
        label: "BOXES DE INSTALAÇÃO · ILUMINAÇÃO DEDICADA",
      },
      {
        src: "/images/space/aplicacao-detalhe.webp",
        width: 1600,
        height: 1680,
        alt: "Equipa da X-Motion na preparação técnica de Porsche 911 GT3 antes da proteção",
        label: "PREPARAÇÃO TÉCNICA · EQUIPA",
      },
    ],
  },
  process: {
    enabled: true,
    eyebrow: "05 / DO PRIMEIRO CONTACTO À ENTREGA",
    titleLine1: "Um projeto.",
    titleEmphasis: "Cada etapa conta.",
    descriptionLine1: "Saiba o que esperar",
    descriptionLine2: "ao entregar-nos o seu carro.",
    steps: [
      {
        index: "01",
        title: "Conversar",
        description:
          "O carro, o uso e a sua ideia. Percebemos o que procura e avaliamos as opções.",
      },
      {
        index: "02",
        title: "Definir",
        description:
          "Material, cobertura, preparação, valor e prazo. Um orçamento com as condições do projeto.",
      },
      {
        index: "03",
        title: "Aplicar",
        description:
          "Preparação e aplicação com atenção aos contornos, às zonas de acabamento e aos detalhes.",
      },
      {
        index: "04",
        title: "Entregar",
        description: "Inspeção final e explicação dos cuidados para manter o resultado.",
      },
    ],
  },
  faq: {
    enabled: true,
    eyebrow: "06 / ANTES DE DECIDIR",
    titleLine1: "Boas perguntas.",
    titleLine2: "Respostas claras.",
    descriptionLine1: "Se ainda tem dúvidas, fale connosco.",
    descriptionLine2: "Ajudamos a escolher com confiança.",
    homeLimit: 4,
    items: [
      {
        id: "faq-diff",
        question: "Qual é a diferença entre PPF, Car Wrap e Color PPF?",
        answer:
          "O PPF (Paint Protection Film) é uma película transparente e autorreparável orientada para proteger a pintura original contra gravilha e pequenos riscos. O Car Wrap é uma película em vinil pensada para mudar a cor ou textura do carro. O Color PPF combina mudança estética de cor com proteção física mais espessa numa única aplicação.",
        visible: true,
      },
      {
        id: "faq-damage",
        question: "O PPF ou o Car Wrap danificam a pintura original ao remover?",
        answer:
          "Não, desde que a pintura original esteja em bom estado e a remoção seja feita com técnica adequada. Tanto o PPF como o vinil de Car Wrap são soluções reversíveis que ajudam a preservar o verniz de origem durante o uso diário.",
        visible: true,
      },
      {
        id: "faq-price-time",
        question: "Quanto custa e quanto tempo demora um projeto na X-Motion?",
        answer:
          "O valor e o prazo dependem do modelo da viatura, material, zonas a cobrir (como Pack Frontal vs. Cobertura Integral) e preparação necessária. Trabalhos parciais ou Chrome Delete são concluídos em 1 a 2 dias; aplicações integrais são planeadas em vários dias úteis, com prazo e orçamento fechados antes da marcação.",
        visible: true,
      },
      {
        id: "faq-partial",
        question: "Posso aplicar PPF apenas na frente do carro ou em partes interiores?",
        answer:
          "Sim. Pode optar por um Pack Frontal (para-choques, capô, guarda-lamas, espelhos e óticas), Cobertura Integral ou aplicação específica em consolas e molduras interiores sensíveis, além de Chrome Delete e escurecimento de óticas.",
        visible: true,
      },
      {
        id: "faq-wash",
        question: "Como lavar e manter um carro com PPF ou Car Wrap?",
        answer:
          "Recomenda-se lavagem manual com champô neutro e panos de microfibra macios, evitando rolos automáticos abrasivos e jatos de alta pressão encostados diretamente às bordas da película. Na entrega explicamos todos os cuidados específicos do material escolhido.",
        visible: true,
      },
      {
        id: "faq-location",
        question: "Onde fica a X-Motion e atendem viaturas fora de Barcelos?",
        answer:
          "O nosso espaço fica em Barcelos (R. Odete Hermenegildo 1286, Pavilhão 4 D, 4750-841). Recebemos regularmente viaturas de Braga, Vila Nova de Famalicão, Guimarães, Viana do Castelo, Porto e de todo o Norte de Portugal mediante marcação.",
        visible: true,
      },
    ],
  },
  contact: {
    enabled: true,
    eyebrow: "O SEU PRÓXIMO PROJETO",
    titleLine1: "Começa",
    titleLine2: "com o",
    titleEmphasis: "seu carro.",
    descriptionLine1: "Diga-nos o que tem em mente.",
    descriptionLine2: "Nós ajudamos a dar-lhe forma.",
    primaryCtaLabel: "Pedir orçamento",
    whatsappCtaLabel: "Falar no WhatsApp",
    phone: siteConfig.phone,
    email: siteConfig.email,
    whatsappUrl: siteConfig.whatsapp,
    instagramUrl: siteConfig.instagram,
    facebookUrl: siteConfig.facebook,
    mapsUrl: siteConfig.maps,
    street: siteConfig.address.street,
    postalCode: siteConfig.address.postalCode,
    locality: siteConfig.address.locality,
    city: siteConfig.address.city,
    hours: [...siteConfig.hours],
    serviceAreas: [...siteConfig.serviceAreas],
  },
  footer: {
    tagline: "Proteção. Personalização. Precisão.",
    brandSub: "PPF & car wrap",
    copyrightLocation: "X-Motion · Barcelos",
  },
};

export function resolveXflowCmsEndpoint(): string | null {
  const direct = process.env.XFLOW_CMS_URL?.trim();
  const orgId = process.env.XFLOW_CMS_ORG_ID?.trim();
  let endpoint: string | null = null;

  if (direct) {
    try {
      const parsed = new URL(direct);
      endpoint = parsed.pathname.endsWith("/api/site/content")
        ? parsed.toString()
        : `${parsed.origin}/api/site/content`;
    } catch {
      endpoint = null;
    }
  } else {
    const proposalsUrl = process.env.XFLOW_PROPOSALS_URL?.trim();
    if (proposalsUrl) {
      try {
        const parsed = new URL(proposalsUrl);
        endpoint = `${parsed.origin}/api/site/content`;
      } catch {
        endpoint = null;
      }
    }
  }

  if (!endpoint) return null;
  if (orgId) {
    const withOrg = new URL(endpoint);
    withOrg.searchParams.set("orgId", orgId);
    return withOrg.toString();
  }
  return endpoint;
}

function asObj(val: unknown): Record<string, unknown> {
  return val && typeof val === "object" && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

function str(val: unknown, fallback: string): string {
  return typeof val === "string" && val.trim().length > 0 ? val : fallback;
}

function bool(val: unknown, fallback: boolean): boolean {
  return typeof val === "boolean" ? val : fallback;
}

function num(val: unknown, fallback: number): number {
  return typeof val === "number" && Number.isFinite(val) && val > 0 ? val : fallback;
}

function resolveAssetSrc(src: string, cmsOrigin: string | null): string {
  if (cmsOrigin && src.startsWith("/api/site/assets/")) {
    return `${cmsOrigin}${src}`;
  }
  return src;
}

function resolveDocumentOrigins(
  doc: WebsiteCmsDocument,
  cmsOrigin: string | null,
): WebsiteCmsDocument {
  if (!cmsOrigin) return doc;
  return {
    ...doc,
    hero: {
      ...doc.hero,
      slides: doc.hero.slides.map((s) => ({ ...s, src: resolveAssetSrc(s.src, cmsOrigin) })),
    },
    services: {
      ...doc.services,
      items: doc.services.items.map((item) => ({
        ...item,
        image: { ...item.image, src: resolveAssetSrc(item.image.src, cmsOrigin) },
      })),
    },
    projects: doc.projects.map((p) => ({
      ...p,
      image: resolveAssetSrc(p.image, cmsOrigin),
      gallery: p.gallery.map((g) => ({ ...g, src: resolveAssetSrc(g.src, cmsOrigin) })),
    })),
    atelier: {
      ...doc.atelier,
      mainImage: {
        ...doc.atelier.mainImage,
        src: resolveAssetSrc(doc.atelier.mainImage.src, cmsOrigin),
      },
      spacePhotos: doc.atelier.spacePhotos.map((sp) => ({
        ...sp,
        src: resolveAssetSrc(sp.src, cmsOrigin),
      })),
    },
  };
}

export function mergeCmsDocument(raw: unknown, cmsOrigin: string | null = null): WebsiteCmsDocument {
  const root = asObj(raw);
  const d = defaultWebsiteCmsDocument;

  const generalObj = asObj(root.general);
  const heroObj = asObj(root.hero);
  const servicesObj = asObj(root.services);
  const projectsSectionObj = asObj(root.projectsSection);
  const atelierObj = asObj(root.atelier);
  const mainImgObj = asObj(atelierObj.mainImage);
  const processObj = asObj(root.process);
  const faqObj = asObj(root.faq);
  const contactObj = asObj(root.contact);
  const footerObj = asObj(root.footer);

  const rawSlides = Array.isArray(heroObj.slides) ? heroObj.slides : null;
  const slides: WebsiteHeroSlide[] =
    rawSlides && rawSlides.length > 0
      ? rawSlides
          .map((item, idx) => {
            const s = asObj(item);
            return {
              id: str(s.id, `slide-${idx + 1}`),
              src: str(s.src, d.hero.slides[0].src),
              width: num(s.width, 2200),
              height: num(s.height, 1467),
              title: str(s.title, ""),
              finish: str(s.finish, ""),
              alt: str(s.alt, str(s.title, "Trabalho X-Motion")),
              position: str(s.position, "50% 50%"),
              visible: bool(s.visible, true),
            };
          })
          .filter((s) => s.title.length > 0 && s.src.length > 0)
      : d.hero.slides;

  const rawServices = Array.isArray(servicesObj.items) ? servicesObj.items : null;
  const serviceMap = new Map<ServiceId, WebsiteServiceConfig>();
  for (const def of d.services.items) {
    serviceMap.set(def.id, def);
  }
  if (rawServices) {
    for (const item of rawServices) {
      const s = asObj(item);
      const id = s.id as ServiceId;
      const base = serviceMap.get(id);
      if (!base) continue;
      const img = asObj(s.image);
      const bullets = Array.isArray(s.bullets)
        ? s.bullets.filter((b): b is string => typeof b === "string" && b.trim().length > 0)
        : base.bullets;
      const relatedCategories = Array.isArray(s.relatedCategories)
        ? (s.relatedCategories.filter((c): c is ProjectCategory => typeof c === "string") as ProjectCategory[])
        : base.relatedCategories;
      serviceMap.set(id, {
        ...base,
        number: str(s.number, base.number),
        name: str(s.name, base.name),
        short: str(s.short, base.short),
        description: str(s.description, base.description),
        bullets: bullets.length > 0 ? bullets : base.bullets,
        image: {
          src: str(img.src, base.image.src),
          width: num(img.width, base.image.width),
          height: num(img.height, base.image.height),
          alt: str(img.alt, base.image.alt),
        },
        relatedCategories: relatedCategories.length > 0 ? relatedCategories : base.relatedCategories,
        seoDescription: str(s.seoDescription, base.seoDescription),
        visible: bool(s.visible, true),
      });
    }
  }

  const rawProjects = Array.isArray(root.projects) ? root.projects : null;
  const parsedProjects: WebsiteProjectConfig[] =
    rawProjects && rawProjects.length > 0
      ? rawProjects
          .map((item) => {
            const p = asObj(item);
            const slug = str(p.slug, "");
            const title = str(p.title, "");
            const image = str(p.image, "");
            if (!slug || !title || !image) return null;
            const categories = Array.isArray(p.categories)
              ? (p.categories.filter((c): c is ProjectCategory => typeof c === "string") as ProjectCategory[])
              : (["PPF"] as ProjectCategory[]);
            const galleryRaw = Array.isArray(p.gallery) ? p.gallery : [];
            const gallery = galleryRaw
              .map((gItem) => {
                const g = asObj(gItem);
                const gSrc = str(g.src, "");
                if (!gSrc) return null;
                return {
                  src: gSrc,
                  width: num(g.width, 1600),
                  height: num(g.height, 1680),
                  alt: str(g.alt, title),
                };
              })
              .filter((g): g is WebsiteImageRef => g !== null);

            return {
              slug,
              title,
              subtitle: str(p.subtitle, ""),
              tag: str(p.tag, categories[0] ?? "Projeto"),
              image,
              width: num(p.width, 1600),
              height: num(p.height, 1680),
              alt: str(p.alt, title),
              categories: categories.length > 0 ? categories : (["PPF"] as ProjectCategory[]),
              description: str(p.description, ""),
              gallery: gallery.length > 0 ? gallery : [{ src: image, width: 1600, height: 1680, alt: title }],
              wide: bool(p.wide, false),
              featured: bool(p.featured, false),
              visible: bool(p.visible, true),
            } as WebsiteProjectConfig;
          })
          .filter((p): p is WebsiteProjectConfig => p !== null)
      : d.projects;

  const rawPillars = Array.isArray(atelierObj.pillars) ? atelierObj.pillars : null;
  const pillars: WebsitePillar[] =
    rawPillars && rawPillars.length > 0
      ? rawPillars.map((item, idx) => {
          const p = asObj(item);
          const def = d.atelier.pillars[idx] ?? d.atelier.pillars[0];
          return {
            index: str(p.index, String(idx + 1).padStart(2, "0")),
            title: str(p.title, def.title),
            description: str(p.description, def.description),
          };
        })
      : d.atelier.pillars;

  const rawSpacePhotos = Array.isArray(atelierObj.spacePhotos) ? atelierObj.spacePhotos : null;
  const spacePhotos: WebsiteSpacePhoto[] =
    rawSpacePhotos && rawSpacePhotos.length > 0
      ? rawSpacePhotos.map((item, idx) => {
          const s = asObj(item);
          const def = d.atelier.spacePhotos[idx] ?? d.atelier.spacePhotos[0];
          return {
            src: str(s.src, def.src),
            width: num(s.width, def.width),
            height: num(s.height, def.height),
            alt: str(s.alt, def.alt),
            label: str(s.label, def.label),
          };
        })
      : d.atelier.spacePhotos;

  const rawSteps = Array.isArray(processObj.steps) ? processObj.steps : null;
  const steps: WebsiteProcessStep[] =
    rawSteps && rawSteps.length > 0
      ? rawSteps.map((item, idx) => {
          const s = asObj(item);
          const def = d.process.steps[idx] ?? d.process.steps[0];
          return {
            index: str(s.index, String(idx + 1).padStart(2, "0")),
            title: str(s.title, def.title),
            description: str(s.description, def.description),
          };
        })
      : d.process.steps;

  const rawFaqItems = Array.isArray(faqObj.items) ? faqObj.items : null;
  const faqItems: WebsiteFaqItem[] =
    rawFaqItems && rawFaqItems.length > 0
      ? rawFaqItems
          .map((item, idx) => {
            const f = asObj(item);
            const question = str(f.question, "");
            const answer = str(f.answer, "");
            if (!question || !answer) return null;
            return {
              id: str(f.id, `faq-${idx + 1}`),
              question,
              answer,
              visible: bool(f.visible, true),
            };
          })
          .filter((f): f is WebsiteFaqItem => f !== null)
      : d.faq.items;

  const rawHours = Array.isArray(contactObj.hours) ? contactObj.hours : null;
  const hours: WebsiteBusinessHour[] =
    rawHours && rawHours.length > 0
      ? rawHours
          .map((item) => {
            const h = asObj(item);
            const days = str(h.days, "");
            const time = str(h.time, "");
            return days && time ? { days, time } : null;
          })
          .filter((h): h is WebsiteBusinessHour => h !== null)
      : d.contact.hours;

  const rawAreas = Array.isArray(contactObj.serviceAreas) ? contactObj.serviceAreas : null;
  const serviceAreas =
    rawAreas && rawAreas.length > 0
      ? rawAreas.filter((a): a is string => typeof a === "string" && a.trim().length > 0)
      : d.contact.serviceAreas;

  const merged: WebsiteCmsDocument = {
    general: {
      siteName: str(generalObj.siteName, d.general.siteName),
      seoTitle: str(generalObj.seoTitle, d.general.seoTitle),
      seoDescription: str(generalObj.seoDescription, d.general.seoDescription),
    },
    hero: {
      enabled: bool(heroObj.enabled, d.hero.enabled),
      eyebrow: str(heroObj.eyebrow, d.hero.eyebrow),
      headlineLine1: str(heroObj.headlineLine1, d.hero.headlineLine1),
      headlineLine2: str(heroObj.headlineLine2, d.hero.headlineLine2),
      headlineEmphasis: str(heroObj.headlineEmphasis, d.hero.headlineEmphasis),
      subtitle: str(heroObj.subtitle, d.hero.subtitle),
      primaryCtaLabel: str(heroObj.primaryCtaLabel, d.hero.primaryCtaLabel),
      secondaryCtaLabel: str(heroObj.secondaryCtaLabel, d.hero.secondaryCtaLabel),
      sideNote: str(heroObj.sideNote, d.hero.sideNote),
      brandLineText: str(heroObj.brandLineText, d.hero.brandLineText),
      brandLineInstagramLabel: str(heroObj.brandLineInstagramLabel, d.hero.brandLineInstagramLabel),
      slides,
    },
    services: {
      enabled: bool(servicesObj.enabled, d.services.enabled),
      eyebrow: str(servicesObj.eyebrow, d.services.eyebrow),
      titleLine1: str(servicesObj.titleLine1, d.services.titleLine1),
      titleLine2: str(servicesObj.titleLine2, d.services.titleLine2),
      descriptionLine1: str(servicesObj.descriptionLine1, d.services.descriptionLine1),
      descriptionLine2: str(servicesObj.descriptionLine2, d.services.descriptionLine2),
      ctaLabel: str(servicesObj.ctaLabel, d.services.ctaLabel),
      viewAllLabel: str(servicesObj.viewAllLabel, d.services.viewAllLabel),
      items: Array.from(serviceMap.values()),
    },
    projectsSection: {
      enabled: bool(projectsSectionObj.enabled, d.projectsSection.enabled),
      eyebrow: str(projectsSectionObj.eyebrow, d.projectsSection.eyebrow),
      titleLine1: str(projectsSectionObj.titleLine1, d.projectsSection.titleLine1),
      titleEmphasis: str(projectsSectionObj.titleEmphasis, d.projectsSection.titleEmphasis),
      descriptionLine1: str(projectsSectionObj.descriptionLine1, d.projectsSection.descriptionLine1),
      descriptionLine2: str(projectsSectionObj.descriptionLine2, d.projectsSection.descriptionLine2),
      viewAllLabel: str(projectsSectionObj.viewAllLabel, d.projectsSection.viewAllLabel),
      portfolioFooterNote: str(
        projectsSectionObj.portfolioFooterNote,
        d.projectsSection.portfolioFooterNote,
      ),
    },
    projects: parsedProjects,
    atelier: {
      enabled: bool(atelierObj.enabled, d.atelier.enabled),
      eyebrow: str(atelierObj.eyebrow, d.atelier.eyebrow),
      titleLine1: str(atelierObj.titleLine1, d.atelier.titleLine1),
      titleLine2: str(atelierObj.titleLine2, d.atelier.titleLine2),
      titleEmphasis: str(atelierObj.titleEmphasis, d.atelier.titleEmphasis),
      paragraph1: str(atelierObj.paragraph1, d.atelier.paragraph1),
      paragraph2: str(atelierObj.paragraph2, d.atelier.paragraph2),
      ctaLabel: str(atelierObj.ctaLabel, d.atelier.ctaLabel),
      mainImage: {
        src: str(mainImgObj.src, d.atelier.mainImage.src),
        width: num(mainImgObj.width, d.atelier.mainImage.width),
        height: num(mainImgObj.height, d.atelier.mainImage.height),
        alt: str(mainImgObj.alt, d.atelier.mainImage.alt),
        label: str(mainImgObj.label, d.atelier.mainImage.label),
      },
      aboutEyebrow: str(atelierObj.aboutEyebrow, d.atelier.aboutEyebrow),
      aboutDescription: str(atelierObj.aboutDescription, d.atelier.aboutDescription),
      spaceEyebrow: str(atelierObj.spaceEyebrow, d.atelier.spaceEyebrow),
      spaceHeadingLine1: str(atelierObj.spaceHeadingLine1, d.atelier.spaceHeadingLine1),
      spaceHeadingEmphasis: str(atelierObj.spaceHeadingEmphasis, d.atelier.spaceHeadingEmphasis),
      spaceDescription: str(atelierObj.spaceDescription, d.atelier.spaceDescription),
      pillarsEyebrow: str(atelierObj.pillarsEyebrow, d.atelier.pillarsEyebrow),
      pillarsHeadingLine1: str(atelierObj.pillarsHeadingLine1, d.atelier.pillarsHeadingLine1),
      pillarsHeadingEmphasis: str(atelierObj.pillarsHeadingEmphasis, d.atelier.pillarsHeadingEmphasis),
      pillars,
      spacePhotos,
    },
    process: {
      enabled: bool(processObj.enabled, d.process.enabled),
      eyebrow: str(processObj.eyebrow, d.process.eyebrow),
      titleLine1: str(processObj.titleLine1, d.process.titleLine1),
      titleEmphasis: str(processObj.titleEmphasis, d.process.titleEmphasis),
      descriptionLine1: str(processObj.descriptionLine1, d.process.descriptionLine1),
      descriptionLine2: str(processObj.descriptionLine2, d.process.descriptionLine2),
      steps,
    },
    faq: {
      enabled: bool(faqObj.enabled, d.faq.enabled),
      eyebrow: str(faqObj.eyebrow, d.faq.eyebrow),
      titleLine1: str(faqObj.titleLine1, d.faq.titleLine1),
      titleLine2: str(faqObj.titleLine2, d.faq.titleLine2),
      descriptionLine1: str(faqObj.descriptionLine1, d.faq.descriptionLine1),
      descriptionLine2: str(faqObj.descriptionLine2, d.faq.descriptionLine2),
      homeLimit: Math.min(20, Math.max(1, num(faqObj.homeLimit, d.faq.homeLimit))),
      items: faqItems,
    },
    contact: {
      enabled: bool(contactObj.enabled, d.contact.enabled),
      eyebrow: str(contactObj.eyebrow, d.contact.eyebrow),
      titleLine1: str(contactObj.titleLine1, d.contact.titleLine1),
      titleLine2: str(contactObj.titleLine2, d.contact.titleLine2),
      titleEmphasis: str(contactObj.titleEmphasis, d.contact.titleEmphasis),
      descriptionLine1: str(contactObj.descriptionLine1, d.contact.descriptionLine1),
      descriptionLine2: str(contactObj.descriptionLine2, d.contact.descriptionLine2),
      primaryCtaLabel: str(contactObj.primaryCtaLabel, d.contact.primaryCtaLabel),
      whatsappCtaLabel: str(contactObj.whatsappCtaLabel, d.contact.whatsappCtaLabel),
      phone: str(contactObj.phone, d.contact.phone),
      email: str(contactObj.email, d.contact.email),
      whatsappUrl: str(contactObj.whatsappUrl, d.contact.whatsappUrl),
      instagramUrl: str(contactObj.instagramUrl, d.contact.instagramUrl),
      facebookUrl: str(contactObj.facebookUrl, d.contact.facebookUrl),
      mapsUrl: str(contactObj.mapsUrl, d.contact.mapsUrl),
      street: str(contactObj.street, d.contact.street),
      postalCode: str(contactObj.postalCode, d.contact.postalCode),
      locality: str(contactObj.locality, d.contact.locality),
      city: str(contactObj.city, d.contact.city),
      hours,
      serviceAreas,
    },
    footer: {
      tagline: str(footerObj.tagline, d.footer.tagline),
      brandSub: str(footerObj.brandSub, d.footer.brandSub),
      copyrightLocation: str(footerObj.copyrightLocation, d.footer.copyrightLocation),
    },
  };

  return resolveDocumentOrigins(merged, cmsOrigin);
}

export async function getWebsiteCms(): Promise<WebsiteCmsDocument> {
  const endpoint = resolveXflowCmsEndpoint();
  if (!endpoint) {
    return defaultWebsiteCmsDocument;
  }

  let origin: string | null = null;
  try {
    origin = new URL(endpoint).origin;
  } catch {
    origin = null;
  }

  try {
    const response = await fetch(endpoint, {
      next: { revalidate: 30, tags: ["website-cms"] },
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(2500),
    });

    if (!response.ok) {
      return defaultWebsiteCmsDocument;
    }

    const payload = (await response.json()) as { document?: unknown };
    return mergeCmsDocument(payload?.document ?? payload, origin);
  } catch {
    return defaultWebsiteCmsDocument;
  }
}
