import type { Metadata } from "next";
import { PageIntro } from "@/components/page-intro";
import { PortfolioSection } from "@/components/portfolio-section";
import { ReelsSection } from "@/components/reels-section";
import { getWebsiteCms } from "@/lib/cms";

export const metadata: Metadata = {
  title: "Projetos",
  description:
    "Uma seleção de trabalhos realizados pela X-Motion em Barcelos: PPF, Car Wrap, Color PPF e personalização.",
  alternates: {
    canonical: "/projetos",
  },
  openGraph: {
    url: "/projetos",
    title: "Projetos | X-Motion",
    description:
      "Uma seleção de trabalhos realizados pela X-Motion em Barcelos.",
  },
};

export default async function ProjetosPage() {
  const cms = await getWebsiteCms();

  return (
    <main id="conteudo">
      <PageIntro
        eyebrow={cms.projectsSection.eyebrow}
        title={
          <>
            {cms.projectsSection.titleLine1}
            <br />
            <em>{cms.projectsSection.titleEmphasis}</em>
          </>
        }
        description={`${cms.projectsSection.descriptionLine1} ${cms.projectsSection.descriptionLine2}`}
      />
      <PortfolioSection
        showHeading={false}
        showAllLink={false}
        projects={cms.projects}
        section={cms.projectsSection}
        instagramUrl={cms.contact.instagramUrl}
      />
      <ReelsSection instagramUrl={cms.contact.instagramUrl} />
    </main>
  );
}
