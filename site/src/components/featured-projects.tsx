import { ArrowUpRight, Plus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import {
  defaultWebsiteCmsDocument,
  type WebsiteProjectConfig,
  type WebsiteProjectsSectionConfig,
} from "@/lib/cms";

type FeaturedProjectsProps = {
  section?: WebsiteProjectsSectionConfig;
  projects?: WebsiteProjectConfig[];
};

export function FeaturedProjects({
  section = defaultWebsiteCmsDocument.projectsSection,
  projects = defaultWebsiteCmsDocument.projects,
}: FeaturedProjectsProps) {
  if (!section.enabled) return null;

  const visibleProjects = projects.filter((p) => p.visible);
  const featured = visibleProjects.filter((p) => p.featured);
  const list = (featured.length > 0 ? featured : visibleProjects.slice(0, 6)).slice(0, 9);

  return (
    <section id="projetos" className="portfolio section-pad">
      <div className="section-heading">
        <div>
          <span className="eyebrow">{section.eyebrow}</span>
          <h2>
            {section.titleLine1}
            <br />
            <em>{section.titleEmphasis}</em>
          </h2>
        </div>
        <p>
          {section.descriptionLine1}
          <br />
          {section.descriptionLine2}
        </p>
      </div>
      <div className="project-grid">
        {list.map((project) => (
          <Link
            key={project.slug}
            href={`/projetos/${project.slug}`}
            className="project-card"
          >
            <div className="project-image">
              <Image
                src={project.image}
                alt={project.alt}
                width={project.width}
                height={project.height}
                quality={90}
                sizes="(max-width: 560px) 100vw, (max-width: 800px) 50vw, 33vw"
                style={{ objectFit: "cover" }}
              />
              <span className="project-open">
                <ArrowUpRight size={22} aria-hidden="true" />
              </span>
              <span className="project-tag">{project.tag}</span>
            </div>
            <div className="project-text">
              <h3>{project.title}</h3>
              <p>{project.subtitle}</p>
            </div>
          </Link>
        ))}
      </div>
      <Link href="/projetos" className="button outline load-more">
        {section.viewAllLabel}
        <Plus size={17} aria-hidden="true" />
      </Link>
    </section>
  );
}
