"use client";

import { ArrowUpRight, Plus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { InstagramIcon } from "@/components/brand-icons";
import {
  defaultWebsiteCmsDocument,
  type WebsiteProjectConfig,
  type WebsiteProjectsSectionConfig,
} from "@/lib/cms";
import {
  projectFilters,
  type ProjectCategory,
  type ProjectFilter,
} from "@/lib/projects";

const URL_CHANGE_EVENT = "xmotion:urlchange";

function subscribeToSearch(callback: () => void) {
  window.addEventListener("popstate", callback);
  window.addEventListener(URL_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("popstate", callback);
    window.removeEventListener(URL_CHANGE_EVENT, callback);
  };
}

function getSearchSnapshot() {
  return window.location.search;
}

function getServerSearchSnapshot() {
  return "";
}

type PortfolioSectionProps = {
  showHeading?: boolean;
  showAllLink?: boolean;
  eagerFirst?: boolean;
  projects?: WebsiteProjectConfig[];
  section?: WebsiteProjectsSectionConfig;
  instagramUrl?: string;
};

export function PortfolioSection({
  showHeading = true,
  showAllLink = true,
  eagerFirst = false,
  projects: cmsProjects = defaultWebsiteCmsDocument.projects,
  section = defaultWebsiteCmsDocument.projectsSection,
  instagramUrl = defaultWebsiteCmsDocument.contact.instagramUrl,
}: PortfolioSectionProps) {
  const activeProjects = cmsProjects.filter((p) => p.visible);
  const search = useSyncExternalStore(
    subscribeToSearch,
    getSearchSnapshot,
    getServerSearchSnapshot,
  );
  const rawFilter = new URLSearchParams(search).get("filtro");
  const filter: ProjectFilter =
    (rawFilter &&
      projectFilters.find((item) => item.toLowerCase() === rawFilter.trim().toLowerCase())) ||
    "Todos";

  function selectFilter(next: ProjectFilter) {
    const url = new URL(window.location.href);
    if (next === "Todos") {
      url.searchParams.delete("filtro");
    } else {
      url.searchParams.set("filtro", next);
    }
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    window.dispatchEvent(new Event(URL_CHANGE_EVENT));
  }

  const visibleProjects =
    filter === "Todos"
      ? activeProjects
      : activeProjects.filter((project) => project.categories.includes(filter as ProjectCategory));

  return (
    <section id="projetos" className="portfolio section-pad">
      {showHeading ? (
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
      ) : null}
      <div className="filter-bar" role="group" aria-label="Filtrar projetos">
        {projectFilters.map((item) => (
          <button
            key={item}
            type="button"
            className={filter === item ? "active" : undefined}
            aria-pressed={filter === item}
            onClick={() => selectFilter(item)}
          >
            {item}
          </button>
        ))}
        <span>{String(visibleProjects.length).padStart(2, "0")} PROJETOS</span>
      </div>
      <div className="project-grid">
        {visibleProjects.map((project, projectIndex) => (
          <Link
            key={project.slug}
            href={`/projetos/${project.slug}`}
            className={`project-card${project.wide ? " wide" : ""}`}
          >
            <div className="project-image">
              <Image
                src={project.image}
                alt={project.alt}
                width={project.width}
                height={project.height}
                quality={90}
                sizes={
                  project.wide
                    ? "(max-width: 800px) 100vw, 90vw"
                    : "(max-width: 560px) 100vw, (max-width: 800px) 50vw, 33vw"
                }
                loading={eagerFirst && projectIndex === 0 ? "eager" : undefined}
                fetchPriority={eagerFirst && projectIndex === 0 ? "high" : "auto"}
                style={{ objectFit: "cover" }}
              />
              <span className="project-open" aria-hidden="true">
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
      {showAllLink ? (
        <Link href="/projetos" className="button outline load-more">
          {section.viewAllLabel}
          <Plus size={17} aria-hidden="true" />
        </Link>
      ) : null}
      <div className="portfolio-footer">
        <span>{section.portfolioFooterNote}</span>
        <a href={instagramUrl} target="_blank" rel="noopener noreferrer">
          Mais no Instagram <InstagramIcon size={17} />
        </a>
      </div>
    </section>
  );
}
