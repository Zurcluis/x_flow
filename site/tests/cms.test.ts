import assert from "node:assert/strict";
import test from "node:test";
import { authorizeRevalidateRequest } from "../src/lib/revalidate-auth";
import {
  defaultWebsiteCmsDocument,
  mergeCmsDocument,
} from "../src/lib/cms";

test("mergeCmsDocument preserves defaults and applies valid overrides", () => {
  const merged = mergeCmsDocument(
    {
      general: { siteName: "X-Motion Test" },
      hero: {
        enabled: false,
        headlineLine1: "Proteção total.",
      },
      projects: [
        {
          slug: "porsche-custom",
          title: "Porsche 911 GT3 RS",
          subtitle: "PPF integral",
          image: "/api/site/assets/asset-123",
          categories: ["PPF"],
          featured: true,
          visible: true,
        },
      ],
    },
    "https://xflow.example.com",
  );

  assert.equal(merged.general.siteName, "X-Motion Test");
  assert.equal(merged.hero.enabled, false);
  assert.equal(merged.hero.headlineLine1, "Proteção total.");
  assert.equal(merged.projects.length, 1);
  assert.equal(
    merged.projects[0].image,
    "https://xflow.example.com/api/site/assets/asset-123",
  );
  assert.equal(merged.services.items.length, defaultWebsiteCmsDocument.services.items.length);
});

test("mergeCmsDocument handles duplicate-free PPF categories from default catalog", () => {
  const opticas = defaultWebsiteCmsDocument.projects.find(
    (p) => p.slug === "ppf-opticas-mercedes",
  );
  const m2 = defaultWebsiteCmsDocument.projects.find(
    (p) => p.slug === "bmw-m2-ppf-carbon",
  );

  assert.ok(opticas);
  assert.ok(m2);
  assert.ok(!opticas.categories.includes("PPF"));
  assert.ok(!m2.categories.includes("PPF"));
  assert.ok(opticas.categories.includes("Personalização"));
  assert.ok(m2.categories.includes("Personalização"));
});

test("authorizeRevalidateRequest enforces XFLOW_SITE_SECRET", () => {
  const missing = authorizeRevalidateRequest(
    new Request("http://localhost/api/revalidate", { method: "POST" }),
    "",
  );
  assert.deepEqual(missing, {
    ok: false,
    status: 503,
    error: "Revalidation secret is not configured.",
  });

  const unauthorized = authorizeRevalidateRequest(
    new Request("http://localhost/api/revalidate", {
      method: "POST",
      headers: { "x-xflow-site-secret": "wrong-secret" },
    }),
    "test-secret-123",
  );
  assert.deepEqual(unauthorized, {
    ok: false,
    status: 401,
    error: "Unauthorized.",
  });

  const authorized = authorizeRevalidateRequest(
    new Request("http://localhost/api/revalidate", {
      method: "POST",
      headers: { "x-xflow-site-secret": "test-secret-123" },
    }),
    "test-secret-123",
  );
  assert.deepEqual(authorized, { ok: true });
});
