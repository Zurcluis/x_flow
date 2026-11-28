import {
  WEBSITE_PROJECT_CATEGORIES,
  type WebsiteCmsDocument,
  type WebsiteImageRef,
  type WebsiteProjectCategory,
  type WebsiteProjectConfig,
} from "./types";

export class WebsiteCmsValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WebsiteCmsValidationError";
  }
}

export const MAX_WEBSITE_ASSET_BYTES = 4_500_000;
export const ALLOWED_ASSET_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export function isValidImageSrc(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 500) return false;
  if (trimmed.startsWith("/images/") || trimmed.startsWith("/logo/") || trimmed.startsWith("/api/site/assets/")) {
    return !trimmed.includes("..");
  }
  return /^https:\/\/[^\s]+$/i.test(trimmed);
}

export function sanitizeSlug(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function readText(val: unknown, fallback: string, maxLen = 500): string {
  if (typeof val !== "string") return fallback;
  const trimmed = val.trim();
  return trimmed.slice(0, maxLen);
}

function readNonEmpty(val: unknown, fallback: string, maxLen = 500): string {
  const s = readText(val, fallback, maxLen);
  return s.length > 0 ? s : fallback;
}

function readPositiveInt(val: unknown, fallback: number, min = 1, max = 6000): number {
  if (typeof val === "number" && Number.isFinite(val)) {
    return Math.min(max, Math.max(min, Math.round(val)));
  }
  return fallback;
}

function normalizeImageRef(input: unknown, fallback: WebsiteImageRef): WebsiteImageRef {
  if (!input || typeof input !== "object") return fallback;
  const rec = input as Record<string, unknown>;
  const src = isValidImageSrc(rec.src) ? rec.src.trim() : fallback.src;
  return {
    src,
    width: readPositiveInt(rec.width, fallback.width),
    height: readPositiveInt(rec.height, fallback.height),
    alt: readText(rec.alt, fallback.alt, 240),
  };
}

function normalizeCategories(input: unknown, fallback: WebsiteProjectCategory[]): WebsiteProjectCategory[] {
  if (!Array.isArray(input)) return fallback;
  const valid = input.filter((item): item is WebsiteProjectCategory =>
    typeof item === "string" && (WEBSITE_PROJECT_CATEGORIES as string[]).includes(item)
  );
  return valid.length > 0 ? Array.from(new Set(valid)) : fallback;
}

export function validateAndNormalizeCmsDocument(
  raw: unknown,
  defaults: WebsiteCmsDocument
): WebsiteCmsDocument {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new WebsiteCmsValidationError("Dados de configuração do site inválidos.");
  }

  const root = raw as Record<string, unknown>;
  const g = (root.general && typeof root.general === "object" ? root.general : {}) as Record<string, unknown>;
  const h = (root.hero && typeof root.hero === "object" ? root.hero : {}) as Record<string, unknown>;
  const sv = (root.services && typeof root.services === "object" ? root.services : {}) as Record<string, unknown>;
  const ps = (root.projectsSection && typeof root.projectsSection === "object"
    ? root.projectsSection
    : {}) as Record<string, unknown>;
  const at = (root.atelier && typeof root.atelier === "object" ? root.atelier : {}) as Record<string, unknown>;
  const pr = (root.process && typeof root.process === "object" ? root.process : {}) as Record<string, unknown>;
  const fq = (root.faq && typeof root.faq === "object" ? root.faq : {}) as Record<string, unknown>;
  const ct = (root.contact && typeof root.contact === "object" ? root.contact : {}) as Record<string, unknown>;
  const ft = (root.footer && typeof root.footer === "object" ? root.footer : {}) as Record<string, unknown>;

  const rawSlides = Array.isArray(h.slides) ? h.slides : defaults.hero.slides;
  const slides = rawSlides
    .map((item, idx) => {
      const rec = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
      const fb = defaults.hero.slides[idx] ?? defaults.hero.slides[0];
      const src = isValidImageSrc(rec.src) ? rec.src.trim() : fb.src;
      return {
        id: readNonEmpty(rec.id, fb?.id ?? `slide-${idx + 1}`, 60),
        src,
        width: readPositiveInt(rec.width, fb?.width ?? 2200),
        height: readPositiveInt(rec.height, fb?.height ?? 1467),
        alt: readText(rec.alt, fb?.alt ?? "", 240),
        title: readNonEmpty(rec.title, fb?.title ?? "Projeto X-Motion", 120),
        finish: readText(rec.finish, fb?.finish ?? "", 120),
        position: readNonEmpty(rec.position, fb?.position ?? "50% 50%", 40),
        visible: typeof rec.visible === "boolean" ? rec.visible : true,
      };
    })
    .slice(0, 12);

  if (slides.length === 0) {
    throw new WebsiteCmsValidationError("O Hero tem de ter pelo menos um slide.");
  }

  const rawServiceItems = Array.isArray(sv.items) ? sv.items : defaults.services.items;
  const serviceItems = defaults.services.items.map((defSvc) => {
    const match = rawServiceItems.find(
      (x) => x && typeof x === "object" && (x as Record<string, unknown>).id === defSvc.id
    ) as Record<string, unknown> | undefined;
    if (!match) return defSvc;
    const bullets = Array.isArray(match.bullets)
      ? match.bullets
          .filter((b): b is string => typeof b === "string" && b.trim().length > 0)
          .map((b) => b.trim().slice(0, 240))
          .slice(0, 10)
      : defSvc.bullets;
    return {
      ...defSvc,
      number: readNonEmpty(match.number, defSvc.number, 10),
      name: readNonEmpty(match.name, defSvc.name, 80),
      short: readNonEmpty(match.short, defSvc.short, 140),
      description: readNonEmpty(match.description, defSvc.description, 1000),
      bullets: bullets.length > 0 ? bullets : defSvc.bullets,
      image: normalizeImageRef(match.image, defSvc.image),
      seoDescription: readNonEmpty(match.seoDescription, defSvc.seoDescription, 320),
      visible: typeof match.visible === "boolean" ? match.visible : defSvc.visible,
    };
  });

  const rawProjects = Array.isArray(root.projects) ? root.projects : defaults.projects;
  const seenSlugs = new Set<string>();
  const projects: WebsiteProjectConfig[] = [];

  for (let i = 0; i < rawProjects.length; i++) {
    const item = rawProjects[i];
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const rawSlug = typeof rec.slug === "string" ? sanitizeSlug(rec.slug) : "";
    const rawTitle = readNonEmpty(rec.title, "", 120);
    const slug = rawSlug || sanitizeSlug(rawTitle) || `projeto-${i + 1}`;
    if (seenSlugs.has(slug)) {
      throw new WebsiteCmsValidationError(`Slug de projeto duplicado: "${slug}".`);
    }
    seenSlugs.add(slug);

    const coverSrc = isValidImageSrc(rec.image) ? rec.image.trim() : "";
    if (!coverSrc || !rawTitle) {
      throw new WebsiteCmsValidationError(`Projeto "${slug}" tem de ter título e imagem de capa válidos.`);
    }

    const defMatch = defaults.projects.find((p) => p.slug === slug);
    const galleryInput = Array.isArray(rec.gallery) ? rec.gallery : [];
    const gallery = galleryInput
      .map((img, gIdx) => {
        if (!img || typeof img !== "object") return null;
        const gRec = img as Record<string, unknown>;
        if (!isValidImageSrc(gRec.src)) return null;
        const fbImg = defMatch?.gallery[gIdx];
        return {
          src: gRec.src.trim(),
          width: readPositiveInt(gRec.width, fbImg?.width ?? 1600),
          height: readPositiveInt(gRec.height, fbImg?.height ?? 1680),
          alt: readText(gRec.alt, `${rawTitle} — fotografia ${gIdx + 1}`, 240),
        };
      })
      .filter((x): x is WebsiteImageRef => x !== null)
      .slice(0, 12);

    projects.push({
      slug,
      title: rawTitle,
      subtitle: readNonEmpty(rec.subtitle, defMatch?.subtitle ?? rawTitle, 140),
      tag: readNonEmpty(rec.tag, defMatch?.tag ?? "X-MOTION", 40),
      image: coverSrc,
      width: readPositiveInt(rec.width, defMatch?.width ?? 1600),
      height: readPositiveInt(rec.height, defMatch?.height ?? 1680),
      alt: readText(rec.alt, `${rawTitle} — X-Motion`, 240),
      categories: normalizeCategories(rec.categories, defMatch?.categories ?? ["PPF"]),
      description: readNonEmpty(rec.description, defMatch?.description ?? rawTitle, 1200),
      gallery:
        gallery.length > 0
          ? gallery
          : [
              {
                src: coverSrc,
                width: readPositiveInt(rec.width, 1600),
                height: readPositiveInt(rec.height, 1680),
                alt: readText(rec.alt, rawTitle, 240),
              },
            ],
      wide: Boolean(rec.wide),
      featured: typeof rec.featured === "boolean" ? rec.featured : Boolean(defMatch?.featured),
      visible: typeof rec.visible === "boolean" ? rec.visible : true,
    });
  }

  if (projects.length === 0) {
    throw new WebsiteCmsValidationError("O portfólio tem de conter pelo menos um projeto.");
  }

  const rawSteps = Array.isArray(pr.steps) ? pr.steps : defaults.process.steps;
  const steps = rawSteps
    .map((s, idx) => {
      const rec = (s && typeof s === "object" ? s : {}) as Record<string, unknown>;
      const fb = defaults.process.steps[idx] ?? defaults.process.steps[0];
      return {
        index: String(idx + 1).padStart(2, "0"),
        title: readNonEmpty(rec.title, fb.title, 80),
        description: readNonEmpty(rec.description, fb.description, 400),
      };
    })
    .slice(0, 8);

  const rawFaqItems = Array.isArray(fq.items) ? fq.items : defaults.faq.items;
  const faqItems = rawFaqItems
    .map((q, idx) => {
      const rec = (q && typeof q === "object" ? q : {}) as Record<string, unknown>;
      const question = readText(rec.question, "", 240);
      const answer = readText(rec.answer, "", 1600);
      if (!question || !answer) return null;
      return {
        id: readNonEmpty(rec.id, `faq-${idx + 1}`, 60),
        question,
        answer,
        visible: typeof rec.visible === "boolean" ? rec.visible : true,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .slice(0, 25);

  const rawPillars = Array.isArray(at.pillars) ? at.pillars : defaults.atelier.pillars;
  const pillars = rawPillars
    .map((p, idx) => {
      const rec = (p && typeof p === "object" ? p : {}) as Record<string, unknown>;
      const fb = defaults.atelier.pillars[idx] ?? defaults.atelier.pillars[0];
      return {
        index: String(idx + 1).padStart(2, "0"),
        title: readNonEmpty(rec.title, fb.title, 120),
        description: readNonEmpty(rec.description, fb.description, 500),
      };
    })
    .slice(0, 6);

  const rawSpacePhotos = Array.isArray(at.spacePhotos) ? at.spacePhotos : defaults.atelier.spacePhotos;
  const spacePhotos = rawSpacePhotos
    .map((sp, idx) => {
      const rec = (sp && typeof sp === "object" ? sp : {}) as Record<string, unknown>;
      const fb = defaults.atelier.spacePhotos[idx] ?? defaults.atelier.spacePhotos[0];
      if (!isValidImageSrc(rec.src)) return fb;
      return {
        src: rec.src.trim(),
        width: readPositiveInt(rec.width, fb?.width ?? 1600),
        height: readPositiveInt(rec.height, fb?.height ?? 1680),
        alt: readText(rec.alt, fb?.alt ?? "", 240),
        label: readNonEmpty(rec.label, fb?.label ?? "ESPAÇO X-MOTION", 80),
      };
    })
    .slice(0, 9);

  const mainAtImg = (at.mainImage && typeof at.mainImage === "object" ? at.mainImage : {}) as Record<string, unknown>;

  const rawHours = Array.isArray(ct.hours) ? ct.hours : defaults.contact.hours;
  const hours = rawHours
    .map((hr) => {
      const rec = (hr && typeof hr === "object" ? hr : {}) as Record<string, unknown>;
      const days = readText(rec.days, "", 80);
      const time = readText(rec.time, "", 80);
      return days && time ? { days, time } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .slice(0, 7);

  const rawAreas = Array.isArray(ct.serviceAreas) ? ct.serviceAreas : defaults.contact.serviceAreas;
  const serviceAreas = rawAreas
    .filter((a): a is string => typeof a === "string" && a.trim().length > 0)
    .map((a) => a.trim().slice(0, 60))
    .slice(0, 15);

  return {
    general: {
      siteName: readNonEmpty(g.siteName, defaults.general.siteName, 80),
      seoTitle: readNonEmpty(g.seoTitle, defaults.general.seoTitle, 140),
      seoDescription: readNonEmpty(g.seoDescription, defaults.general.seoDescription, 320),
    },
    hero: {
      enabled: typeof h.enabled === "boolean" ? h.enabled : defaults.hero.enabled,
      eyebrow: readNonEmpty(h.eyebrow, defaults.hero.eyebrow, 120),
      headlineLine1: readNonEmpty(h.headlineLine1, defaults.hero.headlineLine1, 60),
      headlineLine2: readNonEmpty(h.headlineLine2, defaults.hero.headlineLine2, 60),
      headlineEmphasis: readNonEmpty(h.headlineEmphasis, defaults.hero.headlineEmphasis, 60),
      subtitle: readNonEmpty(h.subtitle, defaults.hero.subtitle, 400),
      primaryCtaLabel: readNonEmpty(h.primaryCtaLabel, defaults.hero.primaryCtaLabel, 60),
      secondaryCtaLabel: readNonEmpty(h.secondaryCtaLabel, defaults.hero.secondaryCtaLabel, 60),
      sideNote: readNonEmpty(h.sideNote, defaults.hero.sideNote, 120),
      brandLineText: readNonEmpty(h.brandLineText, defaults.hero.brandLineText, 120),
      brandLineInstagramLabel: readNonEmpty(
        h.brandLineInstagramLabel,
        defaults.hero.brandLineInstagramLabel,
        120
      ),
      slides,
    },
    services: {
      enabled: typeof sv.enabled === "boolean" ? sv.enabled : defaults.services.enabled,
      eyebrow: readNonEmpty(sv.eyebrow, defaults.services.eyebrow, 100),
      titleLine1: readNonEmpty(sv.titleLine1, defaults.services.titleLine1, 80),
      titleLine2: readNonEmpty(sv.titleLine2, defaults.services.titleLine2, 80),
      descriptionLine1: readNonEmpty(sv.descriptionLine1, defaults.services.descriptionLine1, 140),
      descriptionLine2: readNonEmpty(sv.descriptionLine2, defaults.services.descriptionLine2, 140),
      ctaLabel: readNonEmpty(sv.ctaLabel, defaults.services.ctaLabel, 40),
      viewAllLabel: readNonEmpty(sv.viewAllLabel, defaults.services.viewAllLabel, 60),
      items: serviceItems,
    },
    projectsSection: {
      enabled: typeof ps.enabled === "boolean" ? ps.enabled : defaults.projectsSection.enabled,
      eyebrow: readNonEmpty(ps.eyebrow, defaults.projectsSection.eyebrow, 100),
      titleLine1: readNonEmpty(ps.titleLine1, defaults.projectsSection.titleLine1, 80),
      titleEmphasis: readNonEmpty(ps.titleEmphasis, defaults.projectsSection.titleEmphasis, 80),
      descriptionLine1: readNonEmpty(ps.descriptionLine1, defaults.projectsSection.descriptionLine1, 140),
      descriptionLine2: readNonEmpty(ps.descriptionLine2, defaults.projectsSection.descriptionLine2, 140),
      viewAllLabel: readNonEmpty(ps.viewAllLabel, defaults.projectsSection.viewAllLabel, 60),
      portfolioFooterNote: readNonEmpty(ps.portfolioFooterNote, defaults.projectsSection.portfolioFooterNote, 240),
    },
    projects,
    atelier: {
      enabled: typeof at.enabled === "boolean" ? at.enabled : defaults.atelier.enabled,
      eyebrow: readNonEmpty(at.eyebrow, defaults.atelier.eyebrow, 100),
      titleLine1: readNonEmpty(at.titleLine1, defaults.atelier.titleLine1, 80),
      titleLine2: readNonEmpty(at.titleLine2, defaults.atelier.titleLine2, 80),
      titleEmphasis: readNonEmpty(at.titleEmphasis, defaults.atelier.titleEmphasis, 80),
      paragraph1: readNonEmpty(at.paragraph1, defaults.atelier.paragraph1, 600),
      paragraph2: readNonEmpty(at.paragraph2, defaults.atelier.paragraph2, 600),
      ctaLabel: readNonEmpty(at.ctaLabel, defaults.atelier.ctaLabel, 80),
      mainImage: {
        ...normalizeImageRef(mainAtImg, defaults.atelier.mainImage),
        label: readNonEmpty(mainAtImg.label, defaults.atelier.mainImage.label, 80),
      },
      aboutEyebrow: readNonEmpty(at.aboutEyebrow, defaults.atelier.aboutEyebrow, 100),
      aboutDescription: readNonEmpty(at.aboutDescription, defaults.atelier.aboutDescription, 600),
      spaceEyebrow: readNonEmpty(at.spaceEyebrow, defaults.atelier.spaceEyebrow, 100),
      spaceHeadingLine1: readNonEmpty(at.spaceHeadingLine1, defaults.atelier.spaceHeadingLine1, 80),
      spaceHeadingEmphasis: readNonEmpty(at.spaceHeadingEmphasis, defaults.atelier.spaceHeadingEmphasis, 80),
      spaceDescription: readNonEmpty(at.spaceDescription, defaults.atelier.spaceDescription, 400),
      pillarsEyebrow: readNonEmpty(at.pillarsEyebrow, defaults.atelier.pillarsEyebrow, 100),
      pillarsHeadingLine1: readNonEmpty(at.pillarsHeadingLine1, defaults.atelier.pillarsHeadingLine1, 80),
      pillarsHeadingEmphasis: readNonEmpty(at.pillarsHeadingEmphasis, defaults.atelier.pillarsHeadingEmphasis, 80),
      pillars: pillars.length > 0 ? pillars : defaults.atelier.pillars,
      spacePhotos: spacePhotos.length > 0 ? spacePhotos : defaults.atelier.spacePhotos,
    },
    process: {
      enabled: typeof pr.enabled === "boolean" ? pr.enabled : defaults.process.enabled,
      eyebrow: readNonEmpty(pr.eyebrow, defaults.process.eyebrow, 100),
      titleLine1: readNonEmpty(pr.titleLine1, defaults.process.titleLine1, 80),
      titleEmphasis: readNonEmpty(pr.titleEmphasis, defaults.process.titleEmphasis, 80),
      descriptionLine1: readNonEmpty(pr.descriptionLine1, defaults.process.descriptionLine1, 140),
      descriptionLine2: readNonEmpty(pr.descriptionLine2, defaults.process.descriptionLine2, 140),
      steps: steps.length > 0 ? steps : defaults.process.steps,
    },
    faq: {
      enabled: typeof fq.enabled === "boolean" ? fq.enabled : defaults.faq.enabled,
      eyebrow: readNonEmpty(fq.eyebrow, defaults.faq.eyebrow, 100),
      titleLine1: readNonEmpty(fq.titleLine1, defaults.faq.titleLine1, 80),
      titleLine2: readNonEmpty(fq.titleLine2, defaults.faq.titleLine2, 80),
      descriptionLine1: readNonEmpty(fq.descriptionLine1, defaults.faq.descriptionLine1, 140),
      descriptionLine2: readNonEmpty(fq.descriptionLine2, defaults.faq.descriptionLine2, 140),
      homeLimit: readPositiveInt(fq.homeLimit, defaults.faq.homeLimit, 1, 12),
      items: faqItems.length > 0 ? faqItems : defaults.faq.items,
    },
    contact: {
      enabled: typeof ct.enabled === "boolean" ? ct.enabled : defaults.contact.enabled,
      eyebrow: readNonEmpty(ct.eyebrow, defaults.contact.eyebrow, 100),
      titleLine1: readNonEmpty(ct.titleLine1, defaults.contact.titleLine1, 60),
      titleLine2: readNonEmpty(ct.titleLine2, defaults.contact.titleLine2, 60),
      titleEmphasis: readNonEmpty(ct.titleEmphasis, defaults.contact.titleEmphasis, 60),
      descriptionLine1: readNonEmpty(ct.descriptionLine1, defaults.contact.descriptionLine1, 140),
      descriptionLine2: readNonEmpty(ct.descriptionLine2, defaults.contact.descriptionLine2, 140),
      primaryCtaLabel: readNonEmpty(ct.primaryCtaLabel, defaults.contact.primaryCtaLabel, 60),
      whatsappCtaLabel: readNonEmpty(ct.whatsappCtaLabel, defaults.contact.whatsappCtaLabel, 60),
      phone: readNonEmpty(ct.phone, defaults.contact.phone, 40),
      email: readNonEmpty(ct.email, defaults.contact.email, 160),
      whatsappUrl: readNonEmpty(ct.whatsappUrl, defaults.contact.whatsappUrl, 400),
      instagramUrl: readNonEmpty(ct.instagramUrl, defaults.contact.instagramUrl, 300),
      facebookUrl: readNonEmpty(ct.facebookUrl, defaults.contact.facebookUrl, 300),
      mapsUrl: readNonEmpty(ct.mapsUrl, defaults.contact.mapsUrl, 300),
      street: readNonEmpty(ct.street, defaults.contact.street, 180),
      postalCode: readNonEmpty(ct.postalCode, defaults.contact.postalCode, 20),
      locality: readNonEmpty(ct.locality, defaults.contact.locality, 120),
      city: readNonEmpty(ct.city, defaults.contact.city, 80),
      hours: hours.length > 0 ? hours : defaults.contact.hours,
      serviceAreas: serviceAreas.length > 0 ? serviceAreas : defaults.contact.serviceAreas,
    },
    footer: {
      tagline: readNonEmpty(ft.tagline, defaults.footer.tagline, 120),
      brandSub: readNonEmpty(ft.brandSub, defaults.footer.brandSub, 60),
      copyrightLocation: readNonEmpty(ft.copyrightLocation, defaults.footer.copyrightLocation, 80),
    },
  };
}
