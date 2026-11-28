export type WebsiteProjectCategory =
  | "PPF"
  | "Color PPF"
  | "Car Wrap"
  | "Personalização"
  | "Mota"
  | "Especiais";

export const WEBSITE_PROJECT_CATEGORIES: WebsiteProjectCategory[] = [
  "PPF",
  "Color PPF",
  "Car Wrap",
  "Personalização",
  "Mota",
  "Especiais",
];

export type WebsiteServiceId = "ppf" | "car-wrap" | "color-ppf" | "detalhes";

export type WebsiteProposalService =
  | "Preciso de aconselhamento"
  | "PPF"
  | "Car Wrap"
  | "Color PPF"
  | "Detalhes e óticas"
  | "Mota";

export interface WebsiteImageRef {
  src: string;
  width: number;
  height: number;
  alt: string;
}

export interface WebsiteHeroSlide extends WebsiteImageRef {
  id: string;
  title: string;
  finish: string;
  position: string;
  visible: boolean;
}

export interface WebsiteHeroConfig {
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
}

export interface WebsiteServiceConfig {
  id: WebsiteServiceId;
  number: string;
  name: string;
  short: string;
  description: string;
  bullets: string[];
  image: WebsiteImageRef;
  proposalService: WebsiteProposalService;
  relatedCategories: WebsiteProjectCategory[];
  seoDescription: string;
  visible: boolean;
}

export interface WebsiteServicesSectionConfig {
  enabled: boolean;
  eyebrow: string;
  titleLine1: string;
  titleLine2: string;
  descriptionLine1: string;
  descriptionLine2: string;
  ctaLabel: string;
  viewAllLabel: string;
  items: WebsiteServiceConfig[];
}

export interface WebsiteProjectConfig {
  slug: string;
  title: string;
  subtitle: string;
  tag: string;
  image: string;
  width: number;
  height: number;
  alt: string;
  categories: WebsiteProjectCategory[];
  description: string;
  gallery: WebsiteImageRef[];
  wide?: boolean;
  featured?: boolean;
  visible: boolean;
}

export interface WebsiteProjectsSectionConfig {
  enabled: boolean;
  eyebrow: string;
  titleLine1: string;
  titleEmphasis: string;
  descriptionLine1: string;
  descriptionLine2: string;
  viewAllLabel: string;
  portfolioFooterNote: string;
}

export interface WebsiteSpacePhoto extends WebsiteImageRef {
  label: string;
}

export interface WebsitePillar {
  index: string;
  title: string;
  description: string;
}

export interface WebsiteAtelierConfig {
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
}

export interface WebsiteProcessStep {
  index: string;
  title: string;
  description: string;
}

export interface WebsiteProcessConfig {
  enabled: boolean;
  eyebrow: string;
  titleLine1: string;
  titleEmphasis: string;
  descriptionLine1: string;
  descriptionLine2: string;
  steps: WebsiteProcessStep[];
}

export interface WebsiteFaqItem {
  id: string;
  question: string;
  answer: string;
  visible: boolean;
}

export interface WebsiteFaqConfig {
  enabled: boolean;
  eyebrow: string;
  titleLine1: string;
  titleLine2: string;
  descriptionLine1: string;
  descriptionLine2: string;
  homeLimit: number;
  items: WebsiteFaqItem[];
}

export interface WebsiteBusinessHour {
  days: string;
  time: string;
}

export interface WebsiteContactConfig {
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
}

export interface WebsiteFooterConfig {
  tagline: string;
  brandSub: string;
  copyrightLocation: string;
}

export interface WebsiteGeneralConfig {
  siteName: string;
  seoTitle: string;
  seoDescription: string;
}

export interface WebsiteCmsDocument {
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
}

export interface WebsiteCmsAssetSummary {
  id: string;
  filename: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  byteSize: number;
  width: number | null;
  height: number | null;
  altText: string;
  url: string;
  createdAt: string;
}

export interface WebsiteCmsEnvelope {
  document: WebsiteCmsDocument;
  version: number;
  updatedAt: string | null;
}
