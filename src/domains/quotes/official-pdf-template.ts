import { getLisbonTimeGreeting } from "@/domains/leads/rules";

export type QuickQuoteServiceKey =
  | "car_wrap"
  | "ppf_integral"
  | "ppf_frontal"
  | "color_ppf"
  | "chrome_delete"
  | "moto_parcial"
  | "peliculas_solares"
  | "vinil_interiores"
  | "publicidade_viatura"
  | "publicidade_montra";

export type QuickQuoteMode = "single" | "dual_essencial_premium" | "dual_essencial_supremo";

export type QuickQuoteTierKind = "single" | "essencial" | "premium" | "supremo";

export interface QuickQuoteServicePreset {
  key: QuickQuoteServiceKey;
  label: string;
  isLargeJob: boolean;
  defaultHeading: string;
  defaultScopeLine: string;
  defaultBulletsSingle: string[];
  defaultBulletsEssencial: string[];
  defaultBulletsUpper: string[];
  defaultFilmStandard: string;
  defaultQualityStandard: string;
  defaultFilmUpper: string;
  defaultQualityUpper: string;
}

export const QUICK_QUOTE_SERVICE_PRESETS: Record<
  QuickQuoteServiceKey,
  QuickQuoteServicePreset
> = {
  car_wrap: {
    key: "car_wrap",
    label: "Car Wrap Integral",
    isLargeJob: true,
    defaultHeading: "Car Wrap Integral",
    defaultScopeLine: "Mudança de cor integral exterior",
    defaultBulletsSingle: [
      "Lavagem técnica, limpeza profunda e descontaminação completa da carroçaria;",
      "Desmontagem controlada dos componentes necessários para ocultação de contornos;",
      "Revestimento integral exterior em película vinílica na cor selecionada;",
      "Acabamento, pós-aquecimento e selagem de contornos.",
    ],
    defaultBulletsEssencial: [
      "Lavagem técnica, limpeza profunda e descontaminação completa da carroçaria;",
      "Desmontagem controlada dos componentes necessários para ocultação de contornos;",
      "Revestimento integral exterior em película vinílica de gama standard;",
      "Acabamento, aquecimento pós-aplicação e selagem de contornos.",
    ],
    defaultBulletsUpper: [
      "Lavagem técnica, limpeza profunda e descontaminação completa da carroçaria;",
      "Desmontagem controlada dos componentes necessários para acabamento sem linhas visíveis;",
      "Revestimento integral exterior em película vinílica de gama superior;",
      "Maior estabilidade cromática, resistência UV superior e remoção mais limpa sem resíduos.",
    ],
    defaultFilmStandard: "Gama Standard",
    defaultQualityStandard: "Mudança de cor estética para uso corrente",
    defaultFilmUpper: "Gama Superior",
    defaultQualityUpper: "Elevada conformabilidade, acabamento e estabilidade UV",
  },
  ppf_integral: {
    key: "ppf_integral",
    label: "PPF Integral",
    isLargeJob: true,
    defaultHeading: "Proteção de Pintura PPF Integral",
    defaultScopeLine: "Carroçaria completa exterior",
    defaultBulletsSingle: [
      "Lavagem técnica, limpeza profunda e descontaminação completa da pintura;",
      "Desmontagem controlada dos componentes necessários para ocultação de margens;",
      "Aplicação de película protetora de pintura (PPF) em toda a carroçaria exterior;",
      "Propriedades autorregenerativas face a microrriscos, projeções de gravilha e raios UV.",
    ],
    defaultBulletsEssencial: [
      "Lavagem técnica, limpeza profunda e descontaminação completa da pintura;",
      "Aplicação de película protetora de pintura (PPF) de gama standard na carroçaria exterior;",
      "Proteção eficaz contra gravilha, insetos e microrriscos;",
      "Acabamento com margens viradas sempre que a geometria o permita.",
    ],
    defaultBulletsUpper: [
      "Lavagem técnica, limpeza profunda e descontaminação completa da pintura;",
      "Desmontagem controlada para acabamento limpo com ocultação máxima de margens;",
      "Aplicação de película protetora de pintura (PPF) de gama superior com elevada transparência;",
      "Elevada capacidade autorregenerativa, proteção UV e resistência química superior.",
    ],
    defaultFilmStandard: "PPF Gama Standard",
    defaultQualityStandard: "Proteção física contra impactos e microrriscos",
    defaultFilmUpper: "PPF Gama Superior",
    defaultQualityUpper: "Transparência ótica máxima e autorregeneração avançada",
  },
  color_ppf: {
    key: "color_ppf",
    label: "Color PPF Integral",
    isLargeJob: true,
    defaultHeading: "Color PPF Integral",
    defaultScopeLine: "Mudança de cor com proteção PPF",
    defaultBulletsSingle: [
      "Lavagem técnica, limpeza profunda e descontaminação completa da carroçaria;",
      "Desmontagem controlada dos componentes necessários para acabamento sem linhas visíveis;",
      "Revestimento integral exterior em película Color PPF (mudança de cor + proteção física);",
      "Acabamento de elevada profundidade, autorregeneração e resistência a impactos.",
    ],
    defaultBulletsEssencial: [
      "Lavagem técnica, limpeza profunda e descontaminação completa da carroçaria;",
      "Revestimento integral exterior em película Color PPF de gama standard;",
      "Proteção física contra gravilha aliada à mudança de cor;",
      "Acabamento, pós-aquecimento e selagem de contornos.",
    ],
    defaultBulletsUpper: [
      "Lavagem técnica, limpeza profunda e descontaminação completa da carroçaria;",
      "Desmontagem controlada dos componentes para ocultação máxima de contornos;",
      "Revestimento integral exterior em película Color PPF de gama superior;",
      "Profundidade de cor tipo pintura, autorregeneração e proteção física superior.",
    ],
    defaultFilmStandard: "Color PPF Standard",
    defaultQualityStandard: "Mudança de cor com proteção contra impactos",
    defaultFilmUpper: "Color PPF Superior",
    defaultQualityUpper: "Profundidade tipo pintura, autorregeneração e elevada resistência",
  },
  ppf_frontal: {
    key: "ppf_frontal",
    label: "PPF Frente Completa",
    isLargeJob: false,
    defaultHeading: "Proteção de Pintura PPF | Frente Completa",
    defaultScopeLine: "Para-choques, capot, guarda-lamas, óticas e retrovisores",
    defaultBulletsSingle: [
      "Lavagem técnica e descontaminação das zonas frontais a proteger;",
      "Aplicação de película protetora de pintura (PPF) no para-choques dianteiro, capot, guarda-lamas dianteiros, óticas e capas dos retrovisores;",
      "Proteção contra gravilha, insetos e microrriscos em estrada;",
      "Acabamento com margens viradas sempre que a geometria da peça o permita.",
    ],
    defaultBulletsEssencial: [
      "Lavagem técnica e descontaminação das zonas frontais;",
      "Aplicação de PPF de gama standard na frente completa (para-choques, capot, guarda-lamas, óticas e retrovisores);",
      "Proteção física contra impactos de gravilha e marcas de estrada.",
    ],
    defaultBulletsUpper: [
      "Lavagem técnica e descontaminação das zonas frontais;",
      "Aplicação de PPF de gama superior na frente completa com ocultação máxima de margens;",
      "Transparência ótica superior, autorregeneração e maior resistência a manchas.",
    ],
    defaultFilmStandard: "PPF Gama Standard",
    defaultQualityStandard: "Proteção frontal contra gravilha e microrriscos",
    defaultFilmUpper: "PPF Gama Superior",
    defaultQualityUpper: "Transparência máxima e autorregeneração avançada",
  },
  chrome_delete: {
    key: "chrome_delete",
    label: "Chrome Delete / Detalhes",
    isLargeJob: false,
    defaultHeading: "Chrome Delete Exterior",
    defaultScopeLine: "Ocultação de frisos e cromados exteriores",
    defaultBulletsSingle: [
      "Limpeza técnica e desengorduramento minucioso de todos os frisos e cromados incluídos;",
      "Aplicação de película vinílica de elevada conformabilidade nos frisos das janelas e zonas selecionadas;",
      "Recorte limpo em contorno e pós-aquecimento para fixação segura nos rebordos.",
    ],
    defaultBulletsEssencial: [
      "Limpeza técnica e preparação minuciosa dos cromados incluídos;",
      "Revestimento dos frisos selecionados em película vinílica de gama standard;",
      "Recorte limpo e pós-aquecimento nos contornos.",
    ],
    defaultBulletsUpper: [
      "Limpeza técnica e preparação minuciosa dos cromados incluídos;",
      "Revestimento dos frisos selecionados em película vinílica de gama superior;",
      "Acabamento uniforme, maior resistência UV e remoção mais limpa no futuro.",
    ],
    defaultFilmStandard: "Gama Standard",
    defaultQualityStandard: "Ocultação estética de frisos e detalhes exteriores",
    defaultFilmUpper: "Gama Superior",
    defaultQualityUpper: "Elevada aderência em contornos e estabilidade UV",
  },
  moto_parcial: {
    key: "moto_parcial",
    label: "Mota / Projeto Parcial",
    isLargeJob: false,
    defaultHeading: "Personalização / Wrap em Mota",
    defaultScopeLine: "Carenagens e componentes selecionados",
    defaultBulletsSingle: [
      "Limpeza técnica, desengorduramento e preparação de todas as carenagens e peças incluídas;",
      "Aplicação de película vinílica com alinhamento visual de contornos;",
      "Pós-aquecimento rigoroso em curvas fechadas, entradas de ar e rebordos.",
    ],
    defaultBulletsEssencial: [
      "Limpeza técnica e preparação das carenagens incluídas;",
      "Aplicação de película vinílica de gama standard com acabamento cuidado;",
      "Pós-aquecimento e selagem de contornos.",
    ],
    defaultBulletsUpper: [
      "Limpeza técnica e preparação das carenagens incluídas;",
      "Aplicação de película vinílica de gama superior adaptada a curvas complexas;",
      "Maior conformabilidade, estabilidade térmica e acabamento limpo.",
    ],
    defaultFilmStandard: "Gama Standard",
    defaultQualityStandard: "Personalização estética em carenagens e peças",
    defaultFilmUpper: "Gama Superior",
    defaultQualityUpper: "Elevada conformabilidade em curvas apertadas",
  },
  peliculas_solares: {
    key: "peliculas_solares",
    label: "Películas Solares",
    isLargeJob: false,
    defaultHeading: "Aplicação de Películas Solares",
    defaultScopeLine: "Vidros selecionados da viatura",
    defaultBulletsSingle: [
      "Limpeza técnica, desengorduramento e descontaminação rigorosa de todos os vidros incluídos;",
      "Termomoldagem exterior e recorte preciso de película solar com proteção UV e conforto térmico;",
      "Aplicação interior livre de poeiras com acabamento limpo junto às borrachas e margens;",
      "Controlo de qualidade final e verificação da tonalidade selecionada.",
    ],
    defaultBulletsEssencial: [
      "Limpeza técnica e preparação rigorosa dos vidros incluídos;",
      "Aplicação de película solar de gama standard com proteção UV e privacidade;",
      "Acabamento limpo junto às margens e borrachas.",
    ],
    defaultBulletsUpper: [
      "Limpeza técnica e preparação rigorosa dos vidros incluídos;",
      "Aplicação de película solar cerâmica de gama superior com rejeição térmica avançada;",
      "Elevada clareza ótica, bloqueio UV e menor aquecimento do habitáculo.",
    ],
    defaultFilmStandard: "Película Solar Standard",
    defaultQualityStandard: "Privacidade, conforto e proteção solar UV",
    defaultFilmUpper: "Película Solar Cerâmica",
    defaultQualityUpper: "Rejeição térmica superior e máxima clareza ótica",
  },
  vinil_interiores: {
    key: "vinil_interiores",
    label: "Vinil de Interiores",
    isLargeJob: false,
    defaultHeading: "Revestimento em Vinil de Interiores",
    defaultScopeLine: "Mobiliário, portas, bancadas ou superfícies interiores",
    defaultBulletsSingle: [
      "Limpeza técnica, desengorduramento e preparação das superfícies a revestir;",
      "Aplicação de película vinílica decorativa / arquitetónica de elevada resistência ao desgaste;",
      "Acabamento cuidado em arestas, cantos, puxadores e juntas com pós-aquecimento de fixação;",
      "Renovação limpa e rápida, sem obras invasivas e de manutenção fácil.",
    ],
    defaultBulletsEssencial: [
      "Limpeza técnica e preparação das superfícies a revestir;",
      "Aplicação de vinil decorativo de gama standard com acabamento uniforme;",
      "Selagem cuidada em arestas e contornos.",
    ],
    defaultBulletsUpper: [
      "Limpeza técnica e preparação das superfícies a revestir;",
      "Aplicação de vinil arquitetónico premium de alta resistência a riscos, humidade e calor;",
      "Textura realista e durabilidade superior para zonas de uso intensivo.",
    ],
    defaultFilmStandard: "Vinil Decorativo Standard",
    defaultQualityStandard: "Renovação estética limpa de superfícies interiores",
    defaultFilmUpper: "Vinil Arquitetónico Premium",
    defaultQualityUpper: "Elevada resistência ao desgaste, humidade e limpeza",
  },
  publicidade_viatura: {
    key: "publicidade_viatura",
    label: "Publicidade em Viaturas",
    isLargeJob: false,
    defaultHeading: "Publicidade & Rotulagem em Viatura",
    defaultScopeLine: "Decoração comercial em viatura (vinil impresso / recorte)",
    defaultBulletsSingle: [
      "Lavagem técnica, desengorduramento e preparação das zonas da carroçaria a decorar;",
      "Produção em vinil impresso de alta definição com laminação protetora UV e/ou vinil de recorte;",
      "Aplicação alinhada com o layout aprovado, garantindo legibilidade e acabamento em vincos;",
      "Pós-aquecimento em contornos e selagem técnica para durabilidade exterior.",
    ],
    defaultBulletsEssencial: [
      "Limpeza técnica e preparação das zonas a decorar;",
      "Aplicação de vinil comercial de recorte e/ou impresso em painéis planos;",
      "Acabamento limpo e alinhamento fiel ao layout aprovado.",
    ],
    defaultBulletsUpper: [
      "Limpeza técnica e preparação das zonas a decorar;",
      "Aplicação de vinil fundido (Cast) com laminação protetora UV para zonas com curvas e vincos;",
      "Máxima durabilidade exterior, resistência à lavagem e estabilidade cromática.",
    ],
    defaultFilmStandard: "Vinil Polimérico c/ Laminação",
    defaultQualityStandard: "Comunicação visual comercial para painéis e frotas",
    defaultFilmUpper: "Vinil Fundido (Cast) c/ Laminação UV",
    defaultQualityUpper: "Máxima durabilidade exterior e conformabilidade em vincos",
  },
  publicidade_montra: {
    key: "publicidade_montra",
    label: "Publicidade em Montras",
    isLargeJob: false,
    defaultHeading: "Publicidade & Vinil em Montra",
    defaultScopeLine: "Decoração comercial em vidros e montras",
    defaultBulletsSingle: [
      "Limpeza técnica e preparação completa dos vidros da montra antes da aplicação;",
      "Produção em vinil impresso, microperfurado ou vinil de recorte com proteção UV;",
      "Aplicação alinhada no local, sem bolhas e com recorte preciso nas juntas dos vidros;",
      "Acabamento comercial limpo para elevada visibilidade e resistência em exterior.",
    ],
    defaultBulletsEssencial: [
      "Limpeza técnica e preparação dos vidros da montra;",
      "Aplicação de vinil de recorte ou impresso monomérico conforme maquete;",
      "Acabamento alinhado e limpo nas juntas.",
    ],
    defaultBulletsUpper: [
      "Limpeza técnica e preparação dos vidros da montra;",
      "Aplicação de vinil polimérico ou microperfurado com laminação protetora UV;",
      "Maior durabilidade ao sol, estabilidade de cor e remoção limpa no futuro.",
    ],
    defaultFilmStandard: "Vinil Monomérico / Recorte",
    defaultQualityStandard: "Identidade visual e destaque comercial em montra",
    defaultFilmUpper: "Vinil Polimérico / Microperfurado UV",
    defaultQualityUpper: "Elevada resistência solar e acabamento profissional",
  },
};

export function inferQuickQuoteServiceKey(serviceRequested: string): QuickQuoteServiceKey {
  const normalized = serviceRequested.trim().toLowerCase();
  if (normalized.includes("solar")) return "peliculas_solares";
  if (normalized.includes("interior") || normalized.includes("mobili")) return "vinil_interiores";
  if (normalized.includes("montra") || normalized.includes("vidro")) return "publicidade_montra";
  if (
    normalized.includes("publicidade") ||
    normalized.includes("rotulagem") ||
    normalized.includes("comunicacao_visual") ||
    normalized.includes("comunicação visual") ||
    normalized.includes("frota")
  ) {
    return "publicidade_viatura";
  }
  if (normalized.includes("color")) return "color_ppf";
  if (normalized.includes("chrome")) return "chrome_delete";
  if (normalized.includes("mota") || normalized.includes("moto")) return "moto_parcial";
  if (normalized.includes("ppf") && normalized.includes("frent")) return "ppf_frontal";
  if (normalized.includes("ppf")) return "ppf_integral";
  return "car_wrap";
}

export function parseQuotePriceNumber(rawValue: string): number | null {
  const cleaned = rawValue
    .replace(/€/g, "")
    .replace(/\+?\s*iva/gi, "")
    .trim();

  if (!cleaned) return null;

  // Handle "2.000", "2.000,50", "2000", "2000.50", "295"
  let numericString = cleaned.replace(/\s+/g, "");
  if (numericString.includes(",") && numericString.includes(".")) {
    numericString = numericString.replace(/\./g, "").replace(",", ".");
  } else if (numericString.includes(",")) {
    numericString = numericString.replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(numericString)) {
    numericString = numericString.replace(/\./g, "");
  }

  const parsed = Number(numericString);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return null;
  }
  return Math.round(parsed * 100) / 100;
}

export const QUOTE_PARTNER_COMMISSION_PERCENT = 20;

export function applyPartnerCommissionMarkup(
  rawValue: string,
  enabled: boolean,
  percent: number = QUOTE_PARTNER_COMMISSION_PERCENT
): string {
  if (!enabled) return rawValue;
  const parsed = parseQuotePriceNumber(rawValue);
  if (parsed === null) return rawValue;
  const adjusted = Math.round(parsed * (1 + percent / 100) * 100) / 100;
  return String(adjusted);
}

export function formatQuotePricePt(rawValue: string): string {
  const parsed = parseQuotePriceNumber(rawValue);
  if (parsed === null) {
    const cleaned = rawValue
      .replace(/€/g, "")
      .replace(/\+?\s*iva/gi, "")
      .trim();
    return cleaned ? `${cleaned} €` : "0,00 €";
  }

  const [intPart, decPart] = parsed.toFixed(2).split(".");
  const groupedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${groupedInt},${decPart} €`;
}

function slugifyPart(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/**
 * Generates clean quote filenames WITHOUT any price in the filename (X-Motion rule).
 */
export function buildOfficialQuoteBaseName(
  clientName: string,
  vehicleLabel: string,
  tierKind: QuickQuoteTierKind,
): string {
  const clientSlug = slugifyPart(clientName) || "cliente";
  const vehicleSlug = slugifyPart(vehicleLabel) || "viatura";
  const tierSuffix = tierKind === "single" ? "" : `_${tierKind}`;
  return `orcamento_${clientSlug}_${vehicleSlug}${tierSuffix}`;
}

export function escapeQuoteHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export interface OfficialQuoteRenderInput {
  logoUrl: string;
  clientName: string;
  vehicleLabel: string;
  originalColor?: string;
  targetColor?: string;
  contactPhone?: string;
  tierKind: QuickQuoteTierKind;
  tierEyebrowLabel: string;
  serviceHeading: string;
  serviceRefSubtitle: string;
  bullets: string[];
  filmSpecLabel: string;
  qualitySpecLabel: string;
  priceInput: string;
  notes: string[];
  includeDepositClause: boolean;
  extraTermNote?: string;
}

export function buildOfficialQuoteHtml(input: OfficialQuoteRenderInput): string {
  const baseName = buildOfficialQuoteBaseName(
    input.clientName,
    input.vehicleLabel,
    input.tierKind,
  );
  const formattedPrice = formatQuotePricePt(input.priceInput);
  const vehicleShort =
    input.vehicleLabel.split("(")[0]?.trim() || input.vehicleLabel.trim() || "Viatura";

  const metaBlocks: Array<{ label: string; value: string; subtle?: boolean }> = [
    { label: "Cliente", value: input.clientName.trim() || "Cliente" },
    { label: "Viatura", value: input.vehicleLabel.trim() || "Viatura" },
  ];
  if (input.originalColor?.trim()) {
    metaBlocks.push({ label: "Cor Original", value: input.originalColor.trim(), subtle: true });
  }
  if (input.targetColor?.trim()) {
    metaBlocks.push({ label: "Cor / Acabamento", value: input.targetColor.trim(), subtle: true });
  }
  if (input.contactPhone?.trim()) {
    metaBlocks.push({ label: "Contacto", value: input.contactPhone.trim(), subtle: true });
  }

  const cleanBullets = input.bullets.map((b) => b.trim()).filter(Boolean);
  const cleanNotes = input.notes.map((n) => n.trim()).filter(Boolean);

  const terms: Array<{ text: string; highlight?: boolean }> = [
    {
      text: "Esta proposta contempla, única e exclusivamente, a execução dos serviços acima descritos.",
    },
    {
      text: "O valor apresentado não inclui IVA, que será acrescido à taxa legal em vigor.",
    },
    ...(input.extraTermNote?.trim() ? [{ text: input.extraTermNote.trim() }] : []),
    {
      text: "Este orçamento é válido por 30 dias.",
    },
    ...(input.includeDepositClause
      ? [
          {
            text: "Condições de pagamento: 20% do valor total será cobrado na adjudicação do serviço (para reserva de material e agendamento) e os 80% restantes deverão ser pagos aquando da entrega.",
            highlight: true,
          },
        ]
      : []),
  ];

  const fullHeading = input.targetColor?.trim()
    ? `${input.serviceHeading.trim()} | ${input.targetColor.trim()}`
    : input.serviceHeading.trim();

  return `<!DOCTYPE html>
<html lang="pt-PT">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeQuoteHtml(baseName)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap" rel="stylesheet" />
  <style>
    :root {
      --xm-ink: #101211;
      --xm-paper: #f2f2ee;
      --xm-gold: #c5aa79;
      --xm-bronze: #8d7448;
      --xm-text-dark: #101211;
      --xm-body-dark: #454d3f;
      --xm-muted-dark: #676b64;
      --xm-eyebrow-dark: #77775d;
      --xm-line: #cdd1c6;
      --xm-font: "Inter", "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, sans-serif;
    }

    @page {
      size: A4 portrait;
      margin: 0;
    }

    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    html,
    body {
      margin: 0;
      padding: 0;
      font-family: var(--xm-font);
      -webkit-font-smoothing: antialiased;
      font-variant-numeric: tabular-nums;
      background: #0c0e0d;
      color: var(--xm-text-dark);
    }

    .screen-toolbar {
      position: sticky;
      top: 0;
      z-index: 50;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding: 12px 24px;
      background: #101211;
      border-bottom: 1px solid rgba(255, 255, 255, 0.15);
      color: #f2f2ee;
    }

    .toolbar-left {
      font-size: 11px;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: #a7aaa6;
    }

    .toolbar-left strong {
      color: var(--xm-gold);
      font-weight: 500;
    }

    .toolbar-actions {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .toolbar-btn {
      font-family: var(--xm-font);
      font-size: 12px;
      font-weight: 400;
      padding: 9px 16px;
      border-radius: 0;
      cursor: pointer;
    }

    .toolbar-btn-outline {
      background: transparent;
      color: #f2f2ee;
      border: 1px solid rgba(255, 255, 255, 0.18);
    }

    .toolbar-btn-gold {
      background: var(--xm-gold);
      color: var(--xm-ink);
      border: 1px solid var(--xm-gold);
      font-weight: 500;
    }

    .desk {
      padding: 28px 16px 48px;
      display: flex;
      justify-content: center;
    }

    .sheet {
      width: 210mm;
      min-height: 296.5mm;
      background: var(--xm-paper);
      color: var(--xm-text-dark);
      display: flex;
      flex-direction: column;
      box-shadow: 0 24px 70px rgba(0, 0, 0, 0.45);
    }

    .masthead {
      background: var(--xm-ink);
      color: #f2f2ee;
      padding: 11mm 15mm 10mm;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 24px;
      border-bottom: 2px solid var(--xm-gold);
    }

    .masthead-eyebrow {
      margin: 0 0 7px;
      font-size: 9px;
      font-weight: 500;
      letter-spacing: 0.19em;
      text-transform: uppercase;
      color: var(--xm-gold);
    }

    .masthead-title {
      margin: 0;
      font-size: 27px;
      font-weight: 400;
      letter-spacing: -0.048em;
      line-height: 1.05;
      color: #f2f2ee;
    }

    .masthead-title em {
      color: var(--xm-gold);
      font-style: normal;
    }

    .masthead-logo {
      height: 48px;
      width: auto;
      display: block;
      flex-shrink: 0;
    }

    .body-wrap {
      flex: 1;
      padding: 13mm 15mm 10mm;
      display: flex;
      flex-direction: column;
    }

    .main-grid {
      display: grid;
      grid-template-columns: 42mm 1fr;
      gap: 12mm;
      align-items: start;
    }

    .client-col {
      display: flex;
      flex-direction: column;
      gap: 16px;
      padding-top: 2px;
    }

    .meta-block {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .eyebrow-label {
      font-size: 9.5px;
      font-weight: 500;
      letter-spacing: 0.17em;
      text-transform: uppercase;
      color: var(--xm-eyebrow-dark);
      margin: 0;
    }

    .meta-value {
      font-size: 14px;
      font-weight: 500;
      letter-spacing: -0.015em;
      color: var(--xm-text-dark);
      margin: 0;
    }

    .meta-value.subtle {
      font-size: 12px;
      font-weight: 400;
      color: var(--xm-body-dark);
    }

    .desc-col {
      display: flex;
      flex-direction: column;
    }

    .desc-col > .eyebrow-label {
      margin-bottom: 14px;
    }

    .service-header {
      margin-bottom: 16px;
    }

    .service-heading {
      margin: 0 0 4px;
      font-size: 17px;
      font-weight: 500;
      letter-spacing: -0.025em;
      color: var(--xm-text-dark);
    }

    .service-ref {
      margin: 0;
      font-size: 11px;
      font-weight: 500;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--xm-bronze);
    }

    .sub-block {
      padding: 14px 0 16px;
      border-top: 1px solid var(--xm-line);
    }

    .sub-heading {
      margin: 0 0 10px;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--xm-text-dark);
    }

    .bullet-list {
      margin: 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .bullet-list li {
      position: relative;
      padding-left: 14px;
      font-size: 11.5px;
      line-height: 1.5;
      color: var(--xm-body-dark);
    }

    .bullet-list li::before {
      content: "";
      position: absolute;
      left: 0;
      top: 7px;
      width: 4px;
      height: 4px;
      background: var(--xm-bronze);
    }

    .comp-block {
      padding: 14px 0 16px;
      border-top: 1px solid var(--xm-line);
    }

    .comp-item {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 16px;
      padding: 4px 0;
      font-size: 12px;
    }

    .comp-name {
      color: var(--xm-body-dark);
    }

    .comp-price {
      font-weight: 500;
      color: var(--xm-text-dark);
      text-align: right;
    }

    .total-block {
      margin-top: 4px;
      padding-top: 16px;
      border-top: 2px solid var(--xm-ink);
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 16px;
    }

    .total-label {
      font-size: 10px;
      font-weight: 500;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: var(--xm-eyebrow-dark);
    }

    .total-value {
      font-size: 26px;
      font-weight: 500;
      letter-spacing: -0.04em;
      color: var(--xm-ink);
      line-height: 1;
    }

    .total-value span {
      font-size: 11px;
      font-weight: 500;
      letter-spacing: 0.08em;
      color: var(--xm-muted-dark);
      margin-left: 6px;
    }

    .notes-area {
      margin-top: 14px;
      padding-left: 12px;
      border-left: 2px solid var(--xm-gold);
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .note-line {
      margin: 0;
      font-size: 10.5px;
      line-height: 1.5;
      color: var(--xm-muted-dark);
    }

    .terms-wrap {
      margin-top: auto;
      padding-top: 18px;
      border-top: 1px solid var(--xm-line);
    }

    .terms-wrap .eyebrow-label {
      margin-bottom: 10px;
    }

    .terms-list {
      margin: 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 5px;
    }

    .terms-list li {
      font-size: 10px;
      line-height: 1.48;
      color: var(--xm-muted-dark);
    }

    .terms-list li.highlight {
      color: var(--xm-text-dark);
      font-weight: 500;
    }

    .doc-footer {
      background: var(--xm-ink);
      color: #a7aaa6;
      padding: 6mm 15mm;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 9.5px;
      letter-spacing: 0.08em;
    }

    .doc-footer strong {
      color: #f2f2ee;
      font-weight: 500;
      letter-spacing: 0.12em;
      text-transform: uppercase;
    }

    body.edit-mode [data-editable="true"] {
      outline: 1px dashed rgba(197, 170, 121, 0.7);
      outline-offset: 2px;
      cursor: text;
    }

    @media print {
      html,
      body {
        background: var(--xm-paper);
        -webkit-font-smoothing: auto;
        text-rendering: geometricPrecision;
      }

      .screen-toolbar {
        display: none !important;
      }

      .desk {
        padding: 0;
      }

      .sheet {
        width: 210mm;
        min-height: 296.5mm;
        box-shadow: none;
      }

      body.edit-mode [data-editable="true"] {
        outline: none !important;
      }
    }
  </style>
</head>
<body>
  <div class="screen-toolbar">
    <div class="toolbar-left">
      <strong>X-Motion</strong> · <span id="quote-filename" style="user-select:all;">${escapeQuoteHtml(baseName)}</span>.pdf
    </div>
    <div class="toolbar-actions">
      <button type="button" class="toolbar-btn toolbar-btn-outline" id="copy-name-btn">
        Copiar nome
      </button>
      <button type="button" class="toolbar-btn toolbar-btn-outline" id="toggle-edit-btn" aria-pressed="false">
        Editar texto no ecrã
      </button>
      <button type="button" class="toolbar-btn toolbar-btn-gold" id="print-btn">
        Guardar PDF / Imprimir
      </button>
    </div>
  </div>

  <div class="desk">
    <article class="sheet">
      <header class="masthead">
        <div>
          <p class="masthead-eyebrow" data-editable="true">${escapeQuoteHtml(input.tierEyebrowLabel)}</p>
          <h1 class="masthead-title" data-editable="true">
            Proposta para <em>${escapeQuoteHtml(vehicleShort)}.</em>
          </h1>
        </div>
        <img class="masthead-logo" src="${escapeQuoteHtml(input.logoUrl)}" alt="X-Motion" />
      </header>

      <main class="body-wrap">
        <div class="main-grid">
          <aside class="client-col">
            ${metaBlocks
              .map(
                (m) => `
            <div class="meta-block">
              <span class="eyebrow-label">${escapeQuoteHtml(m.label)}</span>
              <p class="meta-value${m.subtle ? " subtle" : ""}" data-editable="true">${escapeQuoteHtml(m.value)}</p>
            </div>`,
              )
              .join("")}
          </aside>

          <section class="desc-col">
            <span class="eyebrow-label">Descrição</span>

            <div class="service-header">
              <h2 class="service-heading" data-editable="true">${escapeQuoteHtml(fullHeading)}</h2>
              <p class="service-ref" data-editable="true">${escapeQuoteHtml(input.serviceRefSubtitle)}</p>
            </div>

            <div class="sub-block">
              <h3 class="sub-heading" data-editable="true">Preparação e aplicação</h3>
              <ul class="bullet-list">
                ${cleanBullets.map((b) => `<li data-editable="true">${escapeQuoteHtml(b)}</li>`).join("\n                ")}
              </ul>
            </div>

            <div class="comp-block">
              <h3 class="sub-heading" data-editable="true">Especificação da opção</h3>
              <div class="comp-item">
                <span class="comp-name" data-editable="true">Gama de película</span>
                <span class="comp-price" data-editable="true">${escapeQuoteHtml(input.filmSpecLabel)}</span>
              </div>
              <div class="comp-item">
                <span class="comp-name" data-editable="true">Qualidade e comportamento</span>
                <span class="comp-price" data-editable="true">${escapeQuoteHtml(input.qualitySpecLabel)}</span>
              </div>
            </div>

            <div class="total-block">
              <span class="total-label">Total Estimado</span>
              <span class="total-value" data-editable="true">${escapeQuoteHtml(formattedPrice)}<span>+ IVA</span></span>
            </div>

            ${
              cleanNotes.length > 0
                ? `<div class="notes-area">
              ${cleanNotes
                .map((n) => `<p class="note-line" data-editable="true">${escapeQuoteHtml(n)}</p>`)
                .join("\n              ")}
            </div>`
                : ""
            }
          </section>
        </div>

        <section class="terms-wrap">
          <p class="eyebrow-label">Termos e condições</p>
          <ul class="terms-list">
            ${terms
              .map(
                (t) =>
                  `<li${t.highlight ? ' class="highlight"' : ""} data-editable="true">${escapeQuoteHtml(t.text)}</li>`,
              )
              .join("\n            ")}
          </ul>
        </section>
      </main>

      <footer class="doc-footer">
        <span><strong>X-Motion</strong> · Barcelos</span>
        <span>+351 937 360 653 · xmotionwrap@gmail.com · xmotion.pt</span>
      </footer>
    </article>
  </div>

  <script>
    const editBtn = document.getElementById("toggle-edit-btn");
    const printBtn = document.getElementById("print-btn");
    const copyNameBtn = document.getElementById("copy-name-btn");
    const filenameEl = document.getElementById("quote-filename");
    const editables = document.querySelectorAll('[data-editable="true"]');
    if (copyNameBtn && filenameEl) {
      copyNameBtn.addEventListener("click", async () => {
        const text = (filenameEl.textContent || "").trim();
        if (!text) return;
        try {
          await navigator.clipboard.writeText(text);
          copyNameBtn.textContent = "Nome copiado!";
          setTimeout(() => { copyNameBtn.textContent = "Copiar nome"; }, 2000);
        } catch {
          const range = document.createRange();
          range.selectNodeContents(filenameEl);
          const sel = window.getSelection();
          if (sel) {
            sel.removeAllRanges();
            sel.addRange(range);
          }
        }
      });
    }
    if (editBtn) {
      editBtn.addEventListener("click", () => {
        const active = document.body.classList.toggle("edit-mode");
        editBtn.setAttribute("aria-pressed", String(active));
        editBtn.textContent = active ? "Concluir edição" : "Editar texto no ecrã";
        editables.forEach((el) => {
          el.contentEditable = active ? "true" : "false";
        });
      });
    }
    if (printBtn) {
      printBtn.addEventListener("click", () => window.print());
    }
  </script>
</body>
</html>`;
}

export function buildSimpleSendMessage(params: {
  clientName: string;
  vehicleLabel: string;
  serviceLabel: string;
  customParts?: string;
  isDual: boolean;
  now?: Date;
}): string {
  const greeting = getLisbonTimeGreeting(params.now, params.clientName);
  const proposalWord = params.isDual ? "as propostas de orçamento" : "a proposta de orçamento";
  const scopeExtra = params.customParts?.trim()
    ? `${params.serviceLabel} — ${params.customParts.trim()}`
    : params.serviceLabel;
  const targetRef = params.vehicleLabel.trim()
    ? `para ${params.vehicleLabel.trim()} (${scopeExtra})`
    : `para o seu projeto (${scopeExtra})`;

  return [
    `${greeting},`,
    "",
    `Segue em anexo ${proposalWord} ${targetRef}.`,
    "",
    "Se precisar de esclarecer alguma dúvida sobre o material, prazos ou agendamento, estamos disponíveis por aqui ou pelo +351 937 360 653.",
    "",
    "Obrigado,",
    "Equipa X-Motion · Barcelos",
  ].join("\n");
}

export function buildQuoteSendEmailDraft(params: {
  clientName: string;
  vehicleLabel: string;
  serviceLabel: string;
  customParts?: string;
  isDual: boolean;
  now?: Date;
}): { subject: string; body: string } {
  const greeting = getLisbonTimeGreeting(params.now, params.clientName);
  const proposalWord = params.isDual ? "as propostas de orçamento" : "a proposta de orçamento";
  const scopeExtra = params.customParts?.trim()
    ? `${params.serviceLabel} — ${params.customParts.trim()}`
    : params.serviceLabel;
  const vehicleClean = params.vehicleLabel.trim();
  const targetRef = vehicleClean
    ? `para ${vehicleClean} (${scopeExtra})`
    : `para o seu projeto (${scopeExtra})`;

  const subject = [
    "X-Motion Barcelos — Orçamento",
    params.serviceLabel,
    vehicleClean || undefined,
  ]
    .filter(Boolean)
    .join(" · ");

  const body = [
    `${greeting},`,
    "",
    `Conforme solicitado, enviamos em anexo ${proposalWord} ${targetRef}.`,
    "",
    "Ficamos inteiramente disponíveis para esclarecer qualquer dúvida sobre os materiais, prazos de execução ou disponibilidade de agenda (pode responder a este email ou contactar-nos pelo +351 937 360 653).",
    "",
    "Com os melhores cumprimentos,",
    "Equipa X-Motion · Barcelos",
  ].join("\n");

  return { subject, body };
}

const LIGHT_OR_VIVID_COLOR_KEYWORDS = [
  "branc",
  "white",
  "prata",
  "silver",
  "cinza claro",
  "cinzento claro",
  "bege",
  "beige",
  "champagne",
  "creme",
  "marfim",
  "perola",
  "nardo",
  "vermelh",
  "red",
  "amarel",
  "yellow",
  "laranj",
  "orange",
  "azul claro",
  "verde claro",
];

export function requiresExtraDisassemblyForOriginalColor(originalColor?: string): boolean {
  if (!originalColor) return false;
  const normalized = originalColor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
  if (!normalized) return false;
  return LIGHT_OR_VIVID_COLOR_KEYWORDS.some((kw) => normalized.includes(kw));
}

export function buildOriginalColorCareNote(originalColor?: string): string {
  const trimmed = originalColor?.trim();
  if (!trimmed) {
    return "Pela cor original da viatura, a aplicação requer cuidado adicional e maior desmontagem de componentes para garantir cobertura completa e contornos limpos.";
  }
  return `Por se tratar de uma viatura de cor original ${trimmed.toLowerCase()}, a aplicação requer cuidado adicional e maior desmontagem de componentes para garantir uma cobertura completa e contornos limpos sem exposição da cor de origem.`;
}
