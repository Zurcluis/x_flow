import { describe, expect, it } from "vitest";
import {
  getPanelLayout,
  isPanelCodeForBodyType,
  panelLabel,
} from "@/domains/timebook/panels";

describe("timebook panel catalog", () => {
  it("uses a car layout with rear doors for sedans", () => {
    const layout = getPanelLayout("sedan");
    expect(layout.kind).toBe("car");
    expect(layout.carShape).toBe("sedan");
    const codes = layout.panels.map((panel) => panel.code);
    expect(codes).toContain("door_rear_left");
    expect(codes).toContain("trunk");
    expect(codes).toContain("roof");
  });

  it("uses two-door layout for coupés (e.g. Mustang)", () => {
    const codes = getPanelLayout("coupe").panels.map((panel) => panel.code);
    expect(codes).toContain("door_front_right");
    expect(codes).not.toContain("door_rear_right");
  });

  it("uses tailgate for SUVs and no roof for cabrios", () => {
    expect(getPanelLayout("suv").panels.map((p) => p.code)).toContain("tailgate");
    expect(getPanelLayout("cabrio").panels.map((p) => p.code)).not.toContain("roof");
  });

  it("uses a motorcycle layout", () => {
    const layout = getPanelLayout("motorcycle");
    expect(layout.kind).toBe("motorcycle");
    expect(layout.panels.map((p) => p.code)).toContain("fuel_tank");
  });

  it("falls back to a single item plus general services for objects", () => {
    const layout = getPanelLayout("helmet");
    expect(layout.kind).toBe("generic");
    expect(layout.panels.map((p) => p.code)).toEqual([
      "full_item",
      "full_wash",
      "vinyl_removal",
      "ceramic_coating",
    ]);
  });

  it("includes full wash, optional vinyl removal, ceramic, chrome delete and interior on cars", () => {
    const layout = getPanelLayout("coupe");
    expect(layout.panels.some((p) => p.code === "full_wash" && !p.optional)).toBe(true);
    expect(layout.panels.some((p) => p.code === "vinyl_removal" && p.optional)).toBe(true);
    expect(layout.panels.some((p) => p.code === "ceramic_coating" && p.optional)).toBe(true);
    expect(isPanelCodeForBodyType("coupe", "chrome_window_trim")).toBe(true);
    expect(isPanelCodeForBodyType("coupe", "chrome_rockers")).toBe(true);
    expect(isPanelCodeForBodyType("coupe", "chrome_front_bumper")).toBe(true);
    expect(isPanelCodeForBodyType("coupe", "chrome_door_handles")).toBe(true);
    expect(isPanelCodeForBodyType("coupe", "chrome_rear_bumper")).toBe(true);
    expect(isPanelCodeForBodyType("coupe", "interior_piano_black")).toBe(true);
    expect(isPanelCodeForBodyType("coupe", "interior_screen_ppf")).toBe(true);
    expect(panelLabel("chrome_grille")).toBe("Grelha + frisos superiores");
  });

  it("validates panel codes per body type and exposes labels", () => {
    expect(isPanelCodeForBodyType("coupe", "hood")).toBe(true);
    expect(isPanelCodeForBodyType("coupe", "roof_arch_left")).toBe(true);
    expect(isPanelCodeForBodyType("coupe", "door_handles_left")).toBe(true);
    expect(isPanelCodeForBodyType("coupe", "door_sills_left")).toBe(true);
    expect(isPanelCodeForBodyType("coupe", "mirror_right")).toBe(true);
    expect(isPanelCodeForBodyType("coupe", "door_rear_left")).toBe(false);
    expect(isPanelCodeForBodyType("motorcycle", "hood")).toBe(false);
    expect(panelLabel("mirror_left")).toBe("Espelho retrovisor esq.");
    expect(panelLabel("door_handles_right")).toBe("Puxadores e cavidades dir.");
    expect(panelLabel("door_sills_left")).toBe("Soleiras das portas esq.");
    expect(panelLabel("unknown_code")).toBe("unknown_code");
  });
});
