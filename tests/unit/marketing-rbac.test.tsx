import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { updateSocialPostAction } from "@/app/actions/marketing";
import { MarketingView } from "@/app/marketing/MarketingView";
import { navSectionsForRole } from "@/components/xflow/Sidebar";
import { buildDecember2026SeedPosts } from "@/domains/marketing/december-seed";
import type { SocialPostRecord } from "@/domains/marketing/types";

vi.mock("next/navigation", () => ({
  usePathname: () => "/marketing",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/components/xflow/marketing/studio-canvas", () => ({
  renderStudioDocumentToCanvas: vi.fn(async () => undefined),
  exportStudioDocumentDataUrl: vi.fn(async () => ({
    dataUrl: "data:image/webp;base64,UklGRkYAAABXRUJQVlA4WAoAAAAQAAAAAAAAAAAAQUxQSAwAAAARBxAR/Q9ERP8DAABWUDggGAAAABABAJ0BKgEAAQAAAD4hf//73v9///+AA==",
    mimeType: "image/webp",
  })),
}));

vi.mock("@/app/actions/marketing", () => ({
  syncMarketingInstagramAction: vi.fn(),
  updateSimulatedProfileAction: vi.fn(),
  createSocialPostAction: vi.fn(),
  updateSocialPostAction: vi.fn(),
  deleteSocialPostAction: vi.fn(),
  moveSocialPostGridOrderAction: vi.fn(),
  importDecemberPlanAction: vi.fn(),
  draftSocialPostAiAction: vi.fn(),
}));

describe("marketing RBAC and view", () => {
  it("shows Marketing (/marketing) to admin and workshop_manager, and hides it from technician", () => {
    const adminHrefs = navSectionsForRole("admin").flatMap((s) => s.items.map((i) => i.href));
    const managerHrefs = navSectionsForRole("workshop_manager").flatMap((s) =>
      s.items.map((i) => i.href)
    );
    const techHrefs = navSectionsForRole("technician").flatMap((s) => s.items.map((i) => i.href));

    expect(adminHrefs).toContain("/marketing");
    expect(managerHrefs).toContain("/marketing");
    expect(techHrefs).not.toContain("/marketing");
  });

  it("renders MarketingView simulator, calendar tab, and profile header", () => {
    render(
      <MarketingView
        initialProfile={{
          id: "prof-1",
          organizationId: "org-1",
          externalAccountId: "ig-acc-1",
          username: "x_motion.wrap",
          displayName: "X-MOTION",
          biography: "X-Motion",
          websiteUrl: "https://x-flow-b8rt.vercel.app/ig",
          profilePictureUrl: null,
          followersCount: 2718,
          followsCount: 162,
          mediaCount: 156,
          simulatedName: "X-Motion | PPF & Car Wrap Barcelos",
          simulatedBio: "PPF, Car Wrap e Color PPF em Barcelos.",
          simulatedWebsite: "https://x-flow-b8rt.vercel.app/ig",
          highlights: [{ id: "h1", title: "Avaliar", subtitle: "Proposta" }],
          lastSyncedAt: "2026-11-17T13:00:00Z",
          lastError: null,
        }}
        initialPublishedPosts={[
          {
            id: "pub-1",
            organizationId: "org-1",
            externalMediaId: "17884957617615064",
            mediaType: "VIDEO",
            mediaProductType: "REELS",
            caption: "Chevrolet Corvette transformação",
            mediaUrl: null,
            thumbnailUrl: null,
            children: [],
            permalink: "https://www.instagram.com/reel/DcwQXA7R_rO/",
            likeCount: 50,
            commentsCount: 3,
            isPinned: false,
            publishedAt: "2026-09-01T18:00:06Z",
            syncedAt: "2026-11-17T13:00:00Z",
          },
        ]}
        initialPlannedPosts={[]}
        vehicles={[]}
        aiEnabled={true}
        autoSyncNeeded={false}
      />
    );

    expect(screen.getByText("Marketing e Simulador Instagram")).toBeInTheDocument();
    expect(screen.getByText("x_motion.wrap")).toBeInTheDocument();
    expect(screen.getByText(/2[\s.]?718/)).toBeInTheDocument();
    expect(screen.getByText("Carregar Plano Dezembro (26)")).toBeInTheDocument();
    expect(screen.getByText("Stories (0)")).toBeInTheDocument();
    expect(screen.getByText("Calendário Mensal")).toBeInTheDocument();
  });

  it("renders Stories preview section (9:16) and calendar Stories filter/thumbnails for December plan", () => {
    const seededPosts: SocialPostRecord[] = buildDecember2026SeedPosts().map((item, idx) => ({
      ...item,
      id: `seed-${idx}`,
      organizationId: "org1",
      vehicleLabel: null,
      createdAt: "2026-11-28T10:00:00Z",
      updatedAt: "2026-11-28T10:00:00Z",
    }));

    render(
      <MarketingView
        initialProfile={{
          id: "p1",
          organizationId: "org1",
          externalAccountId: "ig-acc-1",
          username: "x_motion.wrap",
          displayName: "X-Motion",
          biography: "",
          websiteUrl: "https://x-flow-b8rt.vercel.app/ig",
          followersCount: 2718,
          followsCount: 150,
          mediaCount: 94,
          profilePictureUrl: null,
          simulatedName: "X-Motion | PPF & Car Wrap Barcelos",
          simulatedBio: "PPF, Car Wrap e Color PPF em Barcelos.",
          simulatedWebsite: "https://x-flow-b8rt.vercel.app/ig",
          highlights: [],
          lastSyncedAt: "2026-11-28T10:00:00Z",
          lastError: null,
        }}
        initialPublishedPosts={[]}
        initialPlannedPosts={seededPosts}
        vehicles={[]}
        aiEnabled={false}
        autoSyncNeeded={false}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Stories \(15\)/i }));
    expect(screen.getByText("Sequência de Stories (15)")).toBeInTheDocument();
    expect(screen.getByText(/Com imagem 9:16 \(11\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Vídeo por captar \(4\)/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Guias zona segura IG/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Calendário Mensal/i }));
    expect(screen.getByText(/11 c\/ img/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Só Stories" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Estúdio Visual/i }));
    expect(screen.getByRole("button", { name: /Guardar no X-Flow/i })).toBeInTheDocument();
    expect(screen.getByText(/Conteúdos já criados/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Story 01 · PPF vs Wrap \(Escuro\)/i }));
    expect(screen.getByText(/carregado para edição/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Peças/i }));
    expect(screen.getByRole("button", { name: /Placa X-Motion/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Placa X-Motion/i }));
    expect(screen.getAllByText(/Placa X-Motion/i).length).toBeGreaterThanOrEqual(2);
    fireEvent.click(screen.getByRole("button", { name: "Fundo e Degradê" }));
    expect(screen.getByText("Degradê superior")).toBeInTheDocument();
    expect(screen.getByText("Degradê inferior")).toBeInTheDocument();

    // Switching tabs away and returning to Estúdio Visual keeps edits in place
    fireEvent.click(screen.getByRole("button", { name: /Stories \(15\)/i }));
    expect(screen.getByText("Sequência de Stories (15)")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Estúdio Visual/i }));
    expect(screen.getByText("Degradê superior")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Repor original/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Camadas/i }));
    expect(screen.getAllByText(/Placa X-Motion/i).length).toBeGreaterThanOrEqual(1);
  });

  it("auto-saves edits without clicking Guardar no X-Flow and preserves them when switching recipes", async () => {
    window.localStorage.clear();
    const seededPosts: SocialPostRecord[] = buildDecember2026SeedPosts().map((item, idx) => ({
      ...item,
      id: `seed-auto-${idx}`,
      organizationId: "org1",
      vehicleLabel: null,
      createdAt: "2026-11-28T10:00:00Z",
      updatedAt: "2026-11-28T10:00:00Z",
    }));

    const updateMock = vi.mocked(updateSocialPostAction);
    updateMock.mockImplementation(async (postId, input) => {
      const target = seededPosts.find((p) => p.id === postId)!;
      const updated: SocialPostRecord = {
        ...target,
        ...(input as Partial<SocialPostRecord>),
        updatedAt: "2026-12-06T18:30:00Z",
      };
      return { ok: true, post: updated };
    });

    render(
      <MarketingView
        initialProfile={{
          id: "p1",
          organizationId: "org1",
          externalAccountId: "ig-acc-1",
          username: "x_motion.wrap",
          displayName: "X-Motion",
          biography: "",
          websiteUrl: "https://x-flow-b8rt.vercel.app/ig",
          followersCount: 2718,
          followsCount: 150,
          mediaCount: 94,
          profilePictureUrl: null,
          simulatedName: "X-Motion | PPF & Car Wrap Barcelos",
          simulatedBio: "PPF, Car Wrap e Color PPF em Barcelos.",
          simulatedWebsite: "https://x-flow-b8rt.vercel.app/ig",
          highlights: [],
          lastSyncedAt: "2026-11-28T10:00:00Z",
          lastError: null,
        }}
        initialPublishedPosts={[]}
        initialPlannedPosts={seededPosts}
        vehicles={[]}
        aiEnabled={false}
        autoSyncNeeded={false}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Estúdio Visual/i }));
    fireEvent.click(screen.getByRole("button", { name: /Story 01 · PPF vs Wrap \(Escuro\)/i }));

    // Edit by adding X-Motion plate layer
    fireEvent.click(screen.getByRole("button", { name: /Peças/i }));
    fireEvent.click(screen.getByRole("button", { name: /Placa X-Motion/i }));

    // Immediately switch to another content item in Modelos BEFORE manual click -> flushes auto-save automatically
    fireEvent.click(screen.getByRole("button", { name: /Modelos/i }));
    fireEvent.click(screen.getByRole("button", { name: /C1 · 01 Muda a cor/i }));

    await waitFor(() => {
      expect(updateMock).toHaveBeenCalled();
    });

    // Switch back to Story 01 and confirm our edited layer is still there
    fireEvent.click(screen.getByRole("button", { name: /Story 01 · PPF vs Wrap \(Escuro\)/i }));
    fireEvent.click(screen.getByRole("button", { name: /Camadas/i }));
    expect(screen.getAllByText(/Placa X-Motion/i).length).toBeGreaterThanOrEqual(1);
  });
});
