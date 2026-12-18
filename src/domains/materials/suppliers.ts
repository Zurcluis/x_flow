import type { Material, PurchaseOrder } from "./types";
import { isCriticalStock } from "./stock";

export interface SupplierPreset {
  id: string;
  name: string;
  specialty: string;
  description: string;
  brandKeywords: string[];
  defaultRollMeters: number;
  quickProducts: string[];
}

export const CORE_SUPPLIERS: readonly SupplierPreset[] = [
  {
    id: "carlike",
    name: "Carlike",
    specialty: "Vinil Car Wrap",
    description: "Vinil automóvel para mudança de cor e acabamentos especiais.",
    brandKeywords: ["carlike"],
    defaultRollMeters: 18,
    quickProducts: [
      "Carlike Vinil Gloss",
      "Carlike Vinil Satin / Matte",
      "Carlike Vinil Metallic",
    ],
  },
  {
    id: "tech-ppf",
    name: "Tech PPF",
    specialty: "Películas PPF",
    description: "PPF transparente brilho/mate e Color PPF de alta resistência.",
    brandKeywords: ["tech ppf", "techppf", "tech-ppf"],
    defaultRollMeters: 15,
    quickProducts: [
      "Tech PPF Gloss 200µm",
      "Tech PPF Matte / Satin",
      "Tech Color PPF",
    ],
  },
  {
    id: "spandex",
    name: "Spandex",
    specialty: "Oracal & Vinil",
    description: "Distribuidor Oracal — incluindo Oracal Preto Brilhante e série 970RA.",
    brandKeywords: ["spandex", "oracal", "orafol"],
    defaultRollMeters: 25,
    quickProducts: [
      "Oracal 970RA Preto Brilhante",
      "Oracal 651 Preto Brilhante",
      "Oracal 970RA Mate / Satin",
    ],
  },
  {
    id: "sign-film",
    name: "Sign Film",
    specialty: "Material 3M",
    description: "Fornecedor de películas e vinis 3M (série 2080 e acessórios).",
    brandKeywords: ["sign film", "signfilm", "3m"],
    defaultRollMeters: 25,
    quickProducts: [
      "3M 2080 Gloss Black (G12)",
      "3M 2080 Satin Black (S12)",
      "3M 2080 Matte Deep Black (M22)",
    ],
  },
];

export interface SupplierDirectoryEntry {
  id: string;
  name: string;
  specialty: string;
  description: string;
  defaultRollMeters: number;
  quickProducts: string[];
  isCore: boolean;
  materials: Material[];
  criticalCount: number;
  openOrdersCount: number;
  lastPhone?: string;
  lastEmail?: string;
}

function normalize(value: string | undefined | null): string {
  return (value ?? "").trim().toLowerCase();
}

export function matchSupplierPreset(
  supplierOrBrand: string | undefined | null
): SupplierPreset | undefined {
  const target = normalize(supplierOrBrand);
  if (!target) return undefined;
  return CORE_SUPPLIERS.find(
    (preset) =>
      target === preset.name.toLowerCase() ||
      preset.brandKeywords.some((kw) => target.includes(kw))
  );
}

export function resolveSupplierForMaterial(material: Material): string {
  const fromSupplier = matchSupplierPreset(material.supplierName);
  if (fromSupplier) return fromSupplier.name;

  const fromBrand = matchSupplierPreset(material.brand);
  if (fromBrand) return fromBrand.name;

  const fromName = matchSupplierPreset(material.name);
  if (fromName) return fromName.name;

  if (material.supplierName?.trim()) return material.supplierName.trim();
  if (material.type === "ppf_gloss" || material.type === "ppf_matte" || material.type === "color_ppf") {
    return "Tech PPF";
  }
  return material.brand?.trim() || "Distribuidor Oficial";
}

export function resolveSupplierDirectory(
  materials: Material[],
  purchaseOrders: PurchaseOrder[]
): SupplierDirectoryEntry[] {
  const entries = new Map<string, SupplierDirectoryEntry>();

  for (const preset of CORE_SUPPLIERS) {
    entries.set(preset.name.toLowerCase(), {
      id: preset.id,
      name: preset.name,
      specialty: preset.specialty,
      description: preset.description,
      defaultRollMeters: preset.defaultRollMeters,
      quickProducts: preset.quickProducts,
      isCore: true,
      materials: [],
      criticalCount: 0,
      openOrdersCount: 0,
    });
  }

  for (const mat of materials) {
    const resolvedName = resolveSupplierForMaterial(mat);
    const key = resolvedName.toLowerCase();
    let entry = entries.get(key);
    if (!entry) {
      entry = {
        id: `custom-${key.replace(/[^a-z0-9]+/g, "-")}`,
        name: resolvedName,
        specialty: "Fornecedor",
        description: "Fornecedor associado a materiais do catálogo.",
        defaultRollMeters: 15,
        quickProducts: [],
        isCore: false,
        materials: [],
        criticalCount: 0,
        openOrdersCount: 0,
      };
      entries.set(key, entry);
    }
    entry.materials.push(mat);
    if (isCriticalStock(mat.status)) {
      entry.criticalCount += 1;
    }
  }

  for (const order of purchaseOrders) {
    const preset = matchSupplierPreset(order.supplierName);
    const resolvedName = preset?.name ?? (order.supplierName.trim() || "Outro");
    const key = resolvedName.toLowerCase();
    let entry = entries.get(key);
    if (!entry) {
      entry = {
        id: `custom-${key.replace(/[^a-z0-9]+/g, "-")}`,
        name: resolvedName,
        specialty: "Fornecedor",
        description: "Fornecedor registado em encomendas anteriores.",
        defaultRollMeters: order.metersPerRoll || 15,
        quickProducts: [],
        isCore: false,
        materials: [],
        criticalCount: 0,
        openOrdersCount: 0,
      };
      entries.set(key, entry);
    }
    if (order.status === "draft" || order.status === "sent") {
      entry.openOrdersCount += 1;
    }
    if (!entry.lastPhone && order.supplierPhone) {
      entry.lastPhone = order.supplierPhone;
    }
    if (!entry.lastEmail && order.supplierEmail) {
      entry.lastEmail = order.supplierEmail;
    }
  }

  return Array.from(entries.values());
}

export function buildMultiItemSupplierMessage(
  supplierName: string,
  items: Array<{
    orderNumber: string;
    materialName: string;
    quantityRolls: number;
    metersPerRoll: number;
  }>,
  notes?: string
): { whatsappText: string; emailSubject: string; emailBody: string } {
  const totalRolls = items.reduce((acc, item) => acc + item.quantityRolls, 0);
  const lines = items.map((item) => {
    const totalMeters = Math.round(item.quantityRolls * item.metersPerRoll * 100) / 100;
    return `• ${item.materialName}: ${item.quantityRolls} rolo(s) × ${item.metersPerRoll} m (${totalMeters} m) [Ref. ${item.orderNumber}]`;
  });

  const cleanNotes = notes?.trim();
  const emailSubject =
    items.length === 1
      ? `Encomenda ${items[0].orderNumber} — ${items[0].materialName} (${totalRolls} rolo(s))`
      : `Encomenda X-Motion (${items.length} referências · ${totalRolls} rolo(s))`;

  const whatsappText = [
    `Olá ${supplierName}, daqui é a X-Motion (Barcelos).`,
    `Pretendemos encomendar o seguinte material:`,
    ...lines,
    cleanNotes ? `Notas: ${cleanNotes}` : null,
    `Podem confirmar disponibilidade e previsão de entrega? Obrigado.`,
  ]
    .filter(Boolean)
    .join("\n");

  const emailBody = [
    `Bom dia ${supplierName},`,
    "",
    `Daqui é a X-Motion (Barcelos). Gostaríamos de encomendar os seguintes rolos:`,
    "",
    ...lines,
    cleanNotes ? `\nObservações: ${cleanNotes}` : null,
    "",
    `Agradecemos confirmação de disponibilidade e prazo de entrega.`,
    "",
    `Cumprimentos,`,
    `Equipa X-Motion`,
  ]
    .filter((line) => line !== null)
    .join("\n");

  return { whatsappText, emailSubject, emailBody };
}
