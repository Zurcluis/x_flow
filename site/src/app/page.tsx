import type { Metadata } from "next";
import { AtelierSection } from "@/components/atelier-section";
import { FAQSection } from "@/components/faq-section";
import { FeaturedProjects } from "@/components/featured-projects";
import { Hero } from "@/components/hero";
import { HomeContactCta } from "@/components/home-contact-cta";
import { HomeServices } from "@/components/home-services";
import { ProcessSection } from "@/components/process-section";
import { ReelsSection } from "@/components/reels-section";
import { getWebsiteCms } from "@/lib/cms";

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
  },
};

export default async function HomePage() {
  const cms = await getWebsiteCms();

  return (
    <main id="conteudo">
      <Hero config={cms.hero} />
      <HomeServices config={cms.services} />
      <FeaturedProjects section={cms.projectsSection} projects={cms.projects} />
      <ReelsSection instagramUrl={cms.contact.instagramUrl} />
      <AtelierSection
        config={cms.atelier}
        teaser
        ctaHref="/sobre"
        ctaLabel={cms.atelier.ctaLabel}
      />
      <ProcessSection config={cms.process} />
      <FAQSection config={cms.faq} limit={cms.faq.homeLimit} />
      <HomeContactCta contact={cms.contact} />
    </main>
  );
}
