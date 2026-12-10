import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { validateMediaItems } from "@/domains/marketing/rules";
import {
  STUDIO_CANVAS_PRESETS,
  STUDIO_TEMPLATES,
  createLicensePlateLayer,
  createStudioDocumentFromMedia,
  duplicateStudioLayer,
  reorderStudioLayer,
  resizeStudioDocumentPreset,
  snapLayerPosition,
} from "@/domains/marketing/studio";
import {
  ALL_EXISTING_CONTENT_RECIPES,
  STUDIO_BASE_PHOTOS,
  findSavedSlideForRecipe,
  resolveExistingContentStudioDoc,
} from "@/domains/marketing/studio-presets";
import type { SocialPostRecord } from "@/domains/marketing/types";

describe("marketing image studio domain", () => {
  it("builds valid X-Motion presets for both 9:16 stories and 4:5 feed posts", () => {
    const storyTpl = STUDIO_TEMPLATES.find((t) => t.id === "story-dark-teaser");
    const feedTpl = STUDIO_TEMPLATES.find((t) => t.id === "feed-carousel-cover");
    expect(storyTpl).toBeDefined();
    expect(feedTpl).toBeDefined();

    const storyDoc = storyTpl!.build({ imageSrc: "/conteudos/_base/amg-gt63.webp" });
    expect(storyDoc.width).toBe(1080);
    expect(storyDoc.height).toBe(1920);
    expect(storyDoc.background.topGradient.enabled).toBe(true);
    expect(storyDoc.background.bottomGradient.enabled).toBe(true);
    expect(storyDoc.layers.some((l) => l.type === "image" && l.src.includes("/logo/"))).toBe(true);

    const feedDoc = feedTpl!.build();
    expect(feedDoc.width).toBe(1080);
    expect(feedDoc.height).toBe(1350);
  });

  it("resizes document layers proportionally when switching between 9:16 and 4:5", () => {
    const doc = createStudioDocumentFromMedia({
      src: "/conteudos/_base/m4-areia.webp",
      format: "story",
      title: "Teste resize",
    });
    expect(doc.width).toBe(STUDIO_CANVAS_PRESETS.story.width);
    expect(doc.height).toBe(STUDIO_CANVAS_PRESETS.story.height);

    const feed = resizeStudioDocumentPreset(doc, "feed");
    expect(feed.width).toBe(1080);
    expect(feed.height).toBe(1350);
    expect(feed.layers[0].width).toBe(1080);
    expect(feed.layers[0].height).toBe(1350);
  });

  it("reorders, duplicates, and snaps layers accurately to center and safe margins", () => {
    const base = STUDIO_TEMPLATES[0].build();
    const firstId = base.layers[0].id;
    const secondId = base.layers[1].id;

    const moved = reorderStudioLayer(base.layers, firstId, "up");
    expect(moved[1].id).toBe(firstId);
    expect(moved[0].id).toBe(secondId);

    const { layers: withCopy, duplicatedId } = duplicateStudioLayer(moved, firstId);
    expect(duplicatedId).toBeTruthy();
    expect(withCopy).toHaveLength(base.layers.length + 1);

    const plate = createLicensePlateLayer(1080, 1920);
    expect(plate.shapeKind).toBe("plate");

    const snappedCenter = snapLayerPosition(395, 214, 280, 66, 1080, 1920);
    expect(snappedCenter.x).toBe(400);
    expect(snappedCenter.y).toBe(210);
    expect(snappedCenter.guides.length).toBe(2);
  });

  it("reconstructs editable layer recipes for all existing created content and validates studioDoc", () => {
    for (const asset of STUDIO_BASE_PHOTOS) {
      const fullPath = path.join(process.cwd(), "public", asset.src.replace(/^\//, ""));
      expect(fs.existsSync(fullPath), `Missing base photo ${asset.src}`).toBe(true);
    }

    expect(ALL_EXISTING_CONTENT_RECIPES.length).toBeGreaterThanOrEqual(40);

    const carouselDoc = resolveExistingContentStudioDoc(
      "/conteudos/carrossel-01-car-wrap/01-mudar-de-cor.png"
    );
    expect(carouselDoc).not.toBeNull();
    expect(carouselDoc?.preset).toBe("feed");
    expect(carouselDoc?.layers.some((l) => l.type === "text" && l.text.includes("Muda a cor"))).toBe(true);
    expect(carouselDoc?.layers.some((l) => l.type === "image" && l.src === "/conteudos/_base/m4-areia.webp")).toBe(true);

    const storyDoc = resolveExistingContentStudioDoc(
      "/conteudos/stories-dezembro/01-ppf-vs-wrap.png"
    );
    expect(storyDoc?.preset).toBe("story");
    expect(storyDoc?.layers.some((l) => l.type === "text")).toBe(true);

    const feedTransition1 = resolveExistingContentStudioDoc(
      "/conteudos/post-08-novo-capitulo/01-algo-esta-a-mudar.png"
    );
    expect(feedTransition1?.preset).toBe("feed");
    expect(feedTransition1?.width).toBe(1080);
    expect(feedTransition1?.height).toBe(1350);
    expect(feedTransition1?.sourceRecipeId).toBe("transicao-post-01-mosaico");

    const feedTransition2 = resolveExistingContentStudioDoc(
      "/conteudos/post-08-novo-capitulo/02-quarta-19h.png"
    );
    expect(feedTransition2?.preset).toBe("feed");
    expect(feedTransition2?.sourceRecipeId).toBe("transicao-post-02-espatula");

    const saved = validateMediaItems([
      {
        id: "slide-edited",
        dataUrl: "/conteudos/carrossel-01-car-wrap/01-mudar-de-cor.png",
        mimeType: "image/png",
        alt: "Editado",
        studioDoc: carouselDoc,
      },
    ]);
    expect(saved[0].studioDoc?.width).toBe(1080);
    expect(saved[0].studioDoc?.height).toBe(1350);
    expect(saved[0].studioDoc?.sourceRecipeId).toBe("c1-01");
  });

  it("matches previously edited recipes by sourceRecipeId even after dataUrl becomes base64", () => {
    const recipe = ALL_EXISTING_CONTENT_RECIPES.find((r) => r.id === "s01-dark")!;
    const editedDoc = recipe.build();
    editedDoc.layers.push(createLicensePlateLayer(1080, 1920));

    const fakePosts: SocialPostRecord[] = [
      {
        id: "post-story-1",
        organizationId: "org-1",
        vehicleId: null,
        vehicleLabel: null,
        title: "Story 01",
        format: "story",
        pillar: "process",
        status: "ready",
        scheduledFor: "2026-12-03",
        scheduledTime: "19:00",
        gridOrder: 1,
        isPinned: false,
        hook: "",
        caption: "",
        scriptNotes: "",
        cta: "",
        ownerConsent: true,
        publishedPermalink: null,
        mediaItems: [
          {
            id: "slide-1",
            dataUrl: "data:image/webp;base64,AAAABBBBCCCC",
            mimeType: "image/webp",
            alt: "Story editado",
            studioDoc: editedDoc,
          },
        ],
        createdAt: "2026-12-01T10:00:00Z",
        updatedAt: "2026-12-01T10:05:00Z",
      },
    ];

    const found = findSavedSlideForRecipe(fakePosts, recipe);
    expect(found).not.toBeNull();
    expect(found?.post.id).toBe("post-story-1");
    expect(found?.slideIndex).toBe(0);
    expect(found?.mediaItem.studioDoc?.layers.some((l) => l.type === "shape" && l.shapeKind === "plate")).toBe(true);
  });
});
