import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildEnrichedMessage, validateProposal } from "../src/lib/proposal";

const samplePhoto = {
  name: "bmw-m2.jpg",
  mimeType: "image/jpeg" as const,
  dataUrl: "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/",
};

const baseInput = {
  service: "PPF",
  source: "contactos-site",
  vehicle: "BMW M2 (2024)",
  name: "Joao Silva",
  email: "joao@example.pt",
  consent: true,
};

describe("Proposal validation with vehicle photos", () => {
  it("accepts up to 4 valid photos and includes attachment count in enriched message", () => {
    const result = validateProposal({
      ...baseInput,
      photos: [samplePhoto, { ...samplePhoto, name: "traseira.jpg" }],
    });

    assert.equal(result.ok, true);
    if (!result.ok) return;

    assert.equal(result.data.photos?.length, 2);
    const enriched = buildEnrichedMessage(result.data);
    assert.ok(enriched?.includes("Fotografias enviadas para o e-mail: 2"));
  });

  it("rejects more than 4 photos and invalid data URLs", () => {
    const tooMany = validateProposal({
      ...baseInput,
      photos: [samplePhoto, samplePhoto, samplePhoto, samplePhoto, samplePhoto],
    });
    assert.equal(tooMany.ok, false);
    if (!tooMany.ok) {
      assert.ok(tooMany.errors.photos);
    }

    const badMime = validateProposal({
      ...baseInput,
      photos: [
        {
          name: "script.svg",
          mimeType: "image/svg+xml",
          dataUrl: "data:image/svg+xml;base64,PHN2Zy8+",
        },
      ],
    });
    assert.equal(badMime.ok, false);
    if (!badMime.ok) {
      assert.ok(badMime.errors.photos);
    }
  });
});
