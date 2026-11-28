import { sanitizeSlug } from "@/domains/website-cms/validation";
import type { WebsiteProjectCategory } from "@/domains/website-cms/types";
import { isGeminiConfigured } from "@/server/ai/gemini";

const API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const AI_TIMEOUT_MS = 18_000;

export interface GenerateWebsiteProjectCopyInput {
  vehicle: string;
  finishOrColor?: string;
  categories: WebsiteProjectCategory[];
  notes?: string;
  existingSlugs?: string[];
}

export interface GeneratedWebsiteProjectCopy {
  title: string;
  subtitle: string;
  tag: string;
  slug: string;
  alt: string;
  description: string;
  source: "gemini" | "fallback";
}

const PROJECT_COPY_SCHEMA = {
  type: "OBJECT",
  properties: {
    title: {
      type: "STRING",
      description:
        "Nome limpo da viatura ou trabalho sem palavras extra (ex.: 'Porsche Taycan', 'BMW M3 Touring', 'SEAT Leon Cupra').",
    },
    subtitle: {
      type: "STRING",
      description:
        "Linha curta abaixo do título com cor/acabamento e/ou serviço principal (máx. 55 caracteres, ex.: 'Azul-violeta', 'Preto mate · Full PPF e interior', 'Teto em PPF Carbon').",
    },
    tag: {
      type: "STRING",
      description:
        "Etiqueta curta em maiúsculas para o cartão (ex.: 'PPF', 'CAR WRAP', 'COLOR PPF', 'PERSONALIZAÇÃO', 'MOTA', 'ESPECIAIS').",
    },
    alt: {
      type: "STRING",
      description:
        "Texto alternativo fotográfico descritivo em pt-PT sem marca de água e sem repetir 'fotografia de' (máx. 140 caracteres).",
    },
    description: {
      type: "STRING",
      description:
        "Copy editorial completa do projeto com 1 a 2 frases em pt-PT, tom sóbrio, direto e técnico da X-Motion em Barcelos (máx. 260 caracteres).",
    },
  },
  required: ["title", "subtitle", "tag", "alt", "description"],
};

function makeUniqueSlug(baseRaw: string, existingSlugs: string[]): string {
  const base = sanitizeSlug(baseRaw) || `projeto-${Date.now().toString(36)}`;
  const existing = new Set(existingSlugs.map((s) => s.toLowerCase()));
  if (!existing.has(base)) return base;
  let n = 2;
  while (existing.has(`${base}-${n}`) && n < 200) {
    n += 1;
  }
  return `${base}-${n}`;
}

function defaultTagForCategories(categories: WebsiteProjectCategory[]): string {
  const first = categories[0] ?? "PPF";
  return first.toUpperCase();
}

export function buildDeterministicProjectCopy(
  input: GenerateWebsiteProjectCopyInput
): GeneratedWebsiteProjectCopy {
  const vehicle = input.vehicle.trim() || "Projeto X-Motion";
  const finish = input.finishOrColor?.trim();
  const categories = input.categories.length > 0 ? input.categories : (["PPF"] as WebsiteProjectCategory[]);
  const primaryCategory = categories[0];
  const tag = defaultTagForCategories(categories);

  let subtitle = finish || primaryCategory;
  if (primaryCategory === "PPF" && !finish?.toLowerCase().includes("ppf")) {
    subtitle = finish ? `${finish} · Proteção PPF` : "Proteção PPF";
  } else if (primaryCategory === "Color PPF" && !finish?.toLowerCase().includes("ppf")) {
    subtitle = finish ? `${finish} · Color PPF` : "Color PPF";
  } else if (primaryCategory === "Car Wrap" && !finish) {
    subtitle = "Car Wrap integral";
  } else if (primaryCategory === "Personalização" && !finish) {
    subtitle = "Detalhes e aplicação personalizada";
  }

  let description: string;
  if (categories.includes("PPF")) {
    description = `Proteção PPF aplicada no ${vehicle}${finish ? ` (${finish.toLowerCase()})` : ""}, com preparação rigorosa e atenção aos contornos para preservar a pintura original no uso diário.`;
  } else if (categories.includes("Color PPF")) {
    description = `Película Color PPF aplicada no ${vehicle}${finish ? ` em ${finish.toLowerCase()}` : ""}, unindo nova presença estética e proteção física num acabamento limpo e uniforme.`;
  } else if (categories.includes("Car Wrap")) {
    description = `Mudança de cor aplicada no ${vehicle}${finish ? ` em ${finish.toLowerCase()}` : ""}, com atenção aos contornos, às grelhas e às zonas de acabamento no nosso espaço em Barcelos.`;
  } else {
    description = `Trabalho de ${categories.join(" e ").toLowerCase()} executado no ${vehicle}${finish ? ` (${finish.toLowerCase()})` : ""}, com foco no encaixe, nos detalhes e na leitura limpa do conjunto.`;
  }

  if (input.notes?.trim()) {
    const cleanNote = input.notes.trim().replace(/\.+$/, "");
    description = `${description.replace(/\.$/, "")}. ${cleanNote}.`.slice(0, 320);
  }

  const alt = `${vehicle}${finish ? ` em ${finish.toLowerCase()}` : ""}, trabalho realizado no espaço X-Motion em Barcelos`;
  const slugSeed = finish ? `${vehicle}-${finish}` : vehicle;

  return {
    title: vehicle.slice(0, 90),
    subtitle: subtitle.slice(0, 90),
    tag: tag.slice(0, 40),
    slug: makeUniqueSlug(slugSeed, input.existingSlugs ?? []),
    alt: alt.slice(0, 180),
    description: description.slice(0, 340),
    source: "fallback",
  };
}

export async function generateWebsiteProjectCopy(
  input: GenerateWebsiteProjectCopyInput
): Promise<GeneratedWebsiteProjectCopy> {
  const fallback = buildDeterministicProjectCopy(input);
  if (!isGeminiConfigured()) return fallback;

  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return fallback;

  const model = process.env.GEMINI_TEXT_MODEL?.trim() || "gemini-3.1-flash-lite";
  const systemInstruction = `És o redator editorial do portfólio do site oficial da X-Motion (Barcelos, Portugal), especialista em PPF, Color PPF, Car Wrap, Chrome Delete e detalhes automóvel.

Regras obrigatórias da marca X-Motion:
- Escreve exclusivamente em português europeu (pt-PT).
- ZERO emojis em qualquer campo.
- NUNCA uses as palavras "atelier" ou "ateliê". Usa "o nosso espaço" ou "espaço X-Motion".
- Nunca menciones preços, orçamentos exatos, marcas comerciais não fornecidas ou garantias sem fonte.
- Sem superlativos exagerados nem frases promocionais cliches ("incrível", "espetacular", "perfeito", "imperdível").
- Tom sóbrio, direto, elegante e técnico, fiel a estes exemplos reais já publicados no site:
  1) Título: "BMW M3" | Subtítulo: "Azul-violeta" | Tag: "CAR WRAP" | Descrição: "Uma mudança de cor profunda, com brilho e reflexos que valorizam as linhas do M3. O resultado foi pensado para o carro e para o uso real."
  2) Título: "Ferrari 458 Speciale" | Subtítulo: "Proteção PPF" | Tag: "PPF" | Descrição: "Proteção PPF aplicada com atenção às zonas expostas e aos contornos da carroçaria. O brilho original mantém-se, com uma camada de cuidado adicional."
  3) Título: "BMW M4" | Subtítulo: "Areia clara" | Tag: "CAR WRAP" | Descrição: "Um tom quente e um acabamento uniforme, com atenção aos contornos, às grelhas e aos detalhes da carroçaria."
  4) Título: "Proteção PPF em Óticas" | Subtítulo: "Óticas dianteiras · Mercedes-AMG" | Tag: "PERSONALIZAÇÃO" | Descrição: "Proteção dedicada em óticas dianteiras contra picadas de gravilha e desgaste diário, preservando a transparência e o aspeto de origem."`;

  const prompt = [
    "Gera os textos finais de um novo projeto para o portfólio do site X-Motion:",
    `Viatura / Trabalho: ${input.vehicle}`,
    `Categorias selecionadas: ${input.categories.join(", ") || "PPF"}`,
    input.finishOrColor ? `Cor / Acabamento / Zona: ${input.finishOrColor}` : null,
    input.notes ? `Notas adicionais da equipa: ${input.notes}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  try {
    const res = await fetch(`${API_BASE}/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": key,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.35,
          maxOutputTokens: 500,
          responseMimeType: "application/json",
          responseSchema: PROJECT_COPY_SCHEMA,
        },
      }),
      signal: AbortSignal.timeout(AI_TIMEOUT_MS),
      cache: "no-store",
    });

    if (!res.ok) return fallback;

    const payload = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return fallback;

    const parsed = JSON.parse(rawText) as {
      title?: string;
      subtitle?: string;
      tag?: string;
      alt?: string;
      description?: string;
    };

    const clean = (val: unknown, def: string, maxLen: number) =>
      typeof val === "string" && val.trim().length > 0 ? val.trim().slice(0, maxLen) : def;

    const title = clean(parsed.title, fallback.title, 90);
    const subtitle = clean(parsed.subtitle, fallback.subtitle, 90);
    const tag = clean(parsed.tag, fallback.tag, 40).toUpperCase();
    const alt = clean(parsed.alt, fallback.alt, 180);
    const description = clean(parsed.description, fallback.description, 340);

    return {
      title,
      subtitle,
      tag,
      slug: makeUniqueSlug(
        input.finishOrColor ? `${title}-${input.finishOrColor}` : title,
        input.existingSlugs ?? []
      ),
      alt,
      description,
      source: "gemini",
    };
  } catch {
    return fallback;
  }
}
