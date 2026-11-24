import { describe, expect, it, beforeAll } from "vitest";
import type { SocialPostRecord } from "@/domains/marketing/types";
import { signBackupToken, verifyBackupToken } from "@/server/marketing/drive-token";
import {
  buildBackupFolderName,
  extensionForMime,
  slugifyTitle,
} from "@/server/marketing/drive-naming";

beforeAll(() => {
  process.env.MARKETING_BACKUP_SECRET = "test-secret-value";
});

describe("drive-token", () => {
  it("assina e verifica um token de media", () => {
    const token = signBackupToken({
      kind: "media",
      orgId: "org-1",
      postId: "post-9",
      index: 2,
    });
    expect(verifyBackupToken(token)).toEqual({
      kind: "media",
      orgId: "org-1",
      postId: "post-9",
      index: 2,
    });
  });

  it("assina e verifica um token de manifesto", () => {
    const token = signBackupToken({ kind: "manifest", orgId: "org-1", postId: "post-9" });
    expect(verifyBackupToken(token)).toEqual({
      kind: "manifest",
      orgId: "org-1",
      postId: "post-9",
    });
  });

  it("rejeita tokens adulterados", () => {
    const token = signBackupToken({ kind: "manifest", orgId: "org-1", postId: "post-9" });
    const tampered = `${token.slice(0, -2)}aa`;
    expect(verifyBackupToken(tampered)).toBeNull();
  });

  it("rejeita tokens malformados", () => {
    expect(verifyBackupToken("sem-assinatura")).toBeNull();
    expect(verifyBackupToken("")).toBeNull();
  });
});

describe("drive-naming", () => {
  it("gera um slug sem acentos e pontuação", () => {
    expect(slugifyTitle("4 zonas que sofrem mais na estrada.")).toBe(
      "4-zonas-que-sofrem-mais-na-estrada"
    );
    expect(slugifyTitle("Óticas, espelhos e zonas baixas")).toBe(
      "oticas-espelhos-e-zonas-baixas"
    );
  });

  it("constrói o nome da pasta com data e título", () => {
    const post = {
      scheduledFor: "2026-12-05",
      createdAt: "2026-12-01T00:00:00.000Z",
      title: "4 zonas que sofrem mais na estrada",
    } as SocialPostRecord;
    expect(buildBackupFolderName(post)).toBe("05-12 4-zonas-que-sofrem-mais-na-estrada");
  });

  it("usa a data de criação quando não há agendamento", () => {
    const post = {
      scheduledFor: null,
      createdAt: "2026-11-20T10:00:00.000Z",
      title: "Muda a cor",
    } as SocialPostRecord;
    expect(buildBackupFolderName(post)).toBe("20-11 muda-a-cor");
  });

  it("mapeia mime types para extensões", () => {
    expect(extensionForMime("image/png")).toBe("png");
    expect(extensionForMime("image/jpeg")).toBe("jpg");
    expect(extensionForMime("image/webp")).toBe("webp");
    expect(extensionForMime("video/mp4")).toBe("mp4");
    expect(extensionForMime("application/octet-stream")).toBe("jpg");
  });
});
