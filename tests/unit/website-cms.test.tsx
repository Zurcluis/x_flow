import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WebsiteAdminView } from "@/app/website/WebsiteAdminView";
import { navSectionsForRole } from "@/components/xflow/Sidebar";
import { DEFAULT_WEBSITE_CMS_DOCUMENT } from "@/domains/website-cms/defaults";
import {
  isValidImageSrc,
  sanitizeSlug,
  validateAndNormalizeCmsDocument,
  WebsiteCmsValidationError,
} from "@/domains/website-cms/validation";
import { resolveAssetUrlsForOrigin } from "@/server/website-cms/repository";

vi.mock("next/navigation", () => ({
  usePathname: () => "/website",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/app/actions/website-cms", () => ({
  saveWebsiteCmsAction: vi.fn(),
  resetWebsiteCmsAction: vi.fn(),
  uploadWebsiteCmsAssetAction: vi.fn(),
  deleteWebsiteCmsAssetAction: vi.fn(),
}));

describe("website CMS domain, RBAC and admin view", () => {
  it("shows Gestor do Site (/website) to admin and workshop_manager, and hides it from technician", () => {
    const adminHrefs = navSectionsForRole("admin").flatMap((s) => s.items.map((i) => i.href));
    const managerHrefs = navSectionsForRole("workshop_manager").flatMap((s) =>
      s.items.map((i) => i.href),
    );
    const techHrefs = navSectionsForRole("technician").flatMap((s) => s.items.map((i) => i.href));

    expect(adminHrefs).toContain("/website");
    expect(managerHrefs).toContain("/website");
    expect(techHrefs).not.toContain("/website");
  });

  it("validates allowed image sources and rejects unsafe schemes", () => {
    expect(isValidImageSrc("/images/hero/lambo.webp")).toBe(true);
    expect(isValidImageSrc("/api/site/assets/abc-123")).toBe(true);
    expect(isValidImageSrc("https://cdn.example.com/photo.webp")).toBe(true);
    expect(isValidImageSrc("javascript:alert(1)")).toBe(false);
    expect(isValidImageSrc("/images/../secret")).toBe(false);
    expect(sanitizeSlug("BMW M3 — Nardo Grey!")).toBe("bmw-m3-nardo-grey");
  });

  it("normalizes partial CMS updates and rejects non-object payloads", () => {
    expect(() => validateAndNormalizeCmsDocument(null, DEFAULT_WEBSITE_CMS_DOCUMENT)).toThrow(
      WebsiteCmsValidationError,
    );

    const normalized = validateAndNormalizeCmsDocument(
      {
        ...DEFAULT_WEBSITE_CMS_DOCUMENT,
        hero: {
          ...DEFAULT_WEBSITE_CMS_DOCUMENT.hero,
          enabled: false,
          headlineEmphasis: "proteção.",
        },
        projects: [
          {
            slug: "taycan-verde",
            title: "Porsche Taycan",
            subtitle: "Color PPF Verde",
            tag: "Color PPF",
            image: "/api/site/assets/11111111-1111-1111-1111-111111111111",
            width: 1600,
            height: 1680,
            alt: "Porsche Taycan verde",
            categories: ["Color PPF"],
            description: "Trabalho personalizado.",
            gallery: [],
            featured: true,
            visible: true,
          },
        ],
      },
      DEFAULT_WEBSITE_CMS_DOCUMENT,
    );

    expect(normalized.hero.enabled).toBe(false);
    expect(normalized.hero.headlineEmphasis).toBe("proteção.");
    expect(normalized.projects).toHaveLength(1);
    expect(normalized.projects[0].gallery).toHaveLength(1);

    const absolutized = resolveAssetUrlsForOrigin(normalized, "https://app.xmotion.pt");
    expect(absolutized.projects[0].image).toBe(
      "https://app.xmotion.pt/api/site/assets/11111111-1111-1111-1111-111111111111",
    );
  });

  it("renders WebsiteAdminView tabs and allows switching to Projetos", () => {
    render(
      <WebsiteAdminView
        initialEnvelope={{
          document: DEFAULT_WEBSITE_CMS_DOCUMENT,
          version: 2,
          updatedAt: "2026-11-28T15:00:00.000Z",
        }}
        initialAssets={[]}
        siteBaseUrl="http://localhost:3001"
      />,
    );

    expect(screen.getByText("Gestor do Site X-Motion")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Guardar e Publicar/i })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /^Projetos/i }));
    expect(screen.getByRole("button", { name: /Novo projeto/i })).toBeTruthy();
  });
});
