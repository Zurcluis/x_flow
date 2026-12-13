import type { BodyType } from "@/domains/vehicles/types";

/**
 * Catálogo de peças/painéis do Time Book por tipo de carroçaria.
 * Os códigos são estáveis (guardados na base de dados); os nomes são pt-PT.
 */

export type DiagramKind = "car" | "motorcycle" | "generic";

/** Variação da silhueta de carro (comprimento do tejadilho, portas, mala). */
export type CarShape = "sedan" | "coupe" | "hatch" | "cabrio";

export type PanelSide = "left" | "right" | "center";

export type PanelSection =
  | "body"
  | "general"
  | "chrome_delete"
  | "exterior_details"
  | "interior";

export interface PanelDef {
  code: string;
  label: string;
  side: PanelSide;
  /** Secção visual no diagrama/lista. */
  section?: PanelSection;
  /** Opcional (ex.: cerâmico final, remoção de vinil, chrome delete, interiores). */
  optional?: boolean;
}

export interface PanelLayout {
  kind: DiagramKind;
  carShape?: CarShape;
  panels: PanelDef[];
}

const SIDE_LABEL_M: Record<"left" | "right", string> = { left: "esq.", right: "dir." };

function sidePanels(side: "left" | "right", withRearDoor: boolean): PanelDef[] {
  const s = SIDE_LABEL_M[side];
  const panels: PanelDef[] = [
    { code: `fender_front_${side}`, label: `Guarda-lamas dianteiro ${s}`, side },
    { code: `door_front_${side}`, label: `Porta dianteira ${s}`, side },
  ];
  if (withRearDoor) {
    panels.push({ code: `door_rear_${side}`, label: `Porta traseira ${s}`, side });
  }
  panels.push(
    { code: `quarter_${side}`, label: `Guarda-lamas traseiro ${s}`, side },
    { code: `rocker_${side}`, label: `Embaladeira ${s}`, side },
    { code: `mirror_${side}`, label: `Espelho retrovisor ${s}`, side },
    { code: `roof_arch_${side}`, label: `Arco do tejadilho ${s}`, side },
    {
      code: `door_handles_${side}`,
      label: `Puxadores e cavidades ${s}`,
      side,
      section: "exterior_details",
      optional: true,
    },
    {
      code: `door_sills_${side}`,
      label: `Soleiras das portas ${s}`,
      side,
      section: "exterior_details",
      optional: true,
    },
    {
      code: `pillars_${side}`,
      label: `Pilares e frisos inclinados ${s}`,
      side,
      section: "exterior_details",
      optional: true,
    }
  );
  return panels;
}

const GENERAL_VEHICLE_PANELS: PanelDef[] = [
  { code: "full_wash", label: "Lavagem total da viatura", side: "center", section: "general" },
  {
    code: "vinyl_removal",
    label: "Remoção de vinil",
    side: "center",
    section: "general",
    optional: true,
  },
  {
    code: "ceramic_coating",
    label: "Cerâmico (final)",
    side: "center",
    section: "general",
    optional: true,
  },
];

const CHROME_DELETE_PANELS: PanelDef[] = [
  {
    code: "chrome_window_trim",
    label: "Frisos das janelas",
    side: "center",
    section: "chrome_delete",
    optional: true,
  },
  {
    code: "chrome_rockers",
    label: "Embaladeiras",
    side: "center",
    section: "chrome_delete",
    optional: true,
  },
  {
    code: "chrome_grille",
    label: "Grelha + frisos superiores",
    side: "center",
    section: "chrome_delete",
    optional: true,
  },
  {
    code: "chrome_front_bumper",
    label: "Frisos do para-choques dianteiro",
    side: "center",
    section: "chrome_delete",
    optional: true,
  },
  {
    code: "chrome_door_handles",
    label: "Puxadores",
    side: "center",
    section: "chrome_delete",
    optional: true,
  },
  {
    code: "chrome_rear_bumper",
    label: "Frisos do para-choques traseiro",
    side: "center",
    section: "chrome_delete",
    optional: true,
  },
  {
    code: "chrome_roof_rails",
    label: "Barras / frisos de tejadilho",
    side: "center",
    section: "chrome_delete",
    optional: true,
  },
  {
    code: "chrome_emblems_trim",
    label: "Emblemas e frisos traseiros",
    side: "center",
    section: "chrome_delete",
    optional: true,
  },
];

const INTERIOR_PANELS: PanelDef[] = [
  {
    code: "interior_piano_black",
    label: "Detalhes preto / Black Piano (PPF)",
    side: "center",
    section: "interior",
    optional: true,
  },
  {
    code: "interior_console",
    label: "Consola central (PPF / Wrap)",
    side: "center",
    section: "interior",
    optional: true,
  },
  {
    code: "interior_dashboard_trim",
    label: "Frisos do tablier",
    side: "center",
    section: "interior",
    optional: true,
  },
  {
    code: "interior_door_trims",
    label: "Frisos das portas (interior)",
    side: "center",
    section: "interior",
    optional: true,
  },
  {
    code: "interior_screen_ppf",
    label: "Ecrãs / display (PPF)",
    side: "center",
    section: "interior",
    optional: true,
  },
];

function carPanels(shape: CarShape): PanelDef[] {
  const withRearDoor = shape === "sedan" || shape === "hatch";
  const center: PanelDef[] = [
    { code: "front_bumper", label: "Para-choques dianteiro", side: "center" },
    { code: "hood", label: "Capô", side: "center" },
  ];
  if (shape !== "cabrio") {
    center.push({ code: "roof", label: "Tejadilho", side: "center" });
  }
  center.push(
    shape === "hatch"
      ? { code: "tailgate", label: "Porta da bagageira", side: "center" }
      : { code: "trunk", label: "Tampa da mala", side: "center" },
    { code: "rear_bumper", label: "Para-choques traseiro", side: "center" }
  );
  return [
    ...center,
    ...sidePanels("left", withRearDoor),
    ...sidePanels("right", withRearDoor),
    ...GENERAL_VEHICLE_PANELS,
    ...CHROME_DELETE_PANELS,
    ...INTERIOR_PANELS,
  ];
}

function motorcyclePanels(): PanelDef[] {
  return [
    { code: "front_fender", label: "Guarda-lamas dianteiro", side: "center" },
    { code: "fairing_front", label: "Carenagem frontal", side: "center" },
    { code: "fuel_tank", label: "Depósito", side: "center" },
    { code: "belly_pan", label: "Quilha", side: "center" },
    { code: "tail", label: "Cauda / traseira", side: "center" },
    { code: "rear_fender", label: "Guarda-lamas traseiro", side: "center" },
    { code: "fairing_left", label: "Carenagem lateral esq.", side: "left" },
    { code: "side_cover_left", label: "Tampa lateral esq.", side: "left" },
    { code: "fairing_right", label: "Carenagem lateral dir.", side: "right" },
    { code: "side_cover_right", label: "Tampa lateral dir.", side: "right" },
    ...GENERAL_VEHICLE_PANELS,
  ];
}

const GENERIC_PANELS: PanelDef[] = [
  { code: "full_item", label: "Peça completa", side: "center" },
  ...GENERAL_VEHICLE_PANELS,
];

export function carShapeFor(bodyType: BodyType | string): CarShape | null {
  switch (bodyType) {
    case "sedan":
      return "sedan";
    case "coupe":
      return "coupe";
    case "cabrio":
      return "cabrio";
    case "suv":
    case "hatchback":
    case "wagon":
    case "van":
    case "truck":
    case "motorhome":
      return "hatch";
    default:
      return null;
  }
}

export function getPanelLayout(bodyType: BodyType | string): PanelLayout {
  if (bodyType === "motorcycle") {
    return { kind: "motorcycle", panels: motorcyclePanels() };
  }
  const shape = carShapeFor(bodyType);
  if (shape) {
    return { kind: "car", carShape: shape, panels: carPanels(shape) };
  }
  return { kind: "generic", panels: GENERIC_PANELS };
}

export function isPanelCodeForBodyType(bodyType: BodyType | string, code: string): boolean {
  return getPanelLayout(bodyType).panels.some((panel) => panel.code === code);
}

const ALL_LABELS: Map<string, string> = (() => {
  const map = new Map<string, string>();
  const layouts: PanelDef[][] = [
    carPanels("sedan"),
    carPanels("hatch"),
    motorcyclePanels(),
    GENERIC_PANELS,
  ];
  for (const panels of layouts) {
    for (const panel of panels) map.set(panel.code, panel.label);
  }
  return map;
})();

export function panelLabel(code: string): string {
  return ALL_LABELS.get(code) ?? code;
}

/** Ordem de apresentação estável (para tabelas de benchmark). */
export function panelOrder(code: string): number {
  const order = [...ALL_LABELS.keys()].indexOf(code);
  return order === -1 ? Number.MAX_SAFE_INTEGER : order;
}
