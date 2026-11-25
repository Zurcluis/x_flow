import {
  generateImage,
  GenerationError,
  isReady,
  requestSchema,
  type AIEnvironment,
} from "@/lib/generation";
import { isSameOrigin } from "@/lib/request-origin";
import {
  consumeRateLimit,
  extractClientIp,
  verifyTurnstileIfConfigured,
} from "@/lib/anti-bot";

const env = process.env;
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 180;

const limit = 4_300_000;
const PER_IP_MAX = 5;
const PER_IP_WINDOW_MS = 15 * 60 * 1000;
const GLOBAL_MAX = 40;
const GLOBAL_WINDOW_MS = 60 * 60 * 1000;

const reply = (error: string, status: number, extraHeaders?: Record<string, string>) =>
  Response.json(
    { error },
    { status, headers: { "Cache-Control": "no-store", ...extraHeaders } }
  );

export async function POST(request: Request) {
  if (env.AI_STUDIO_ENABLED === "false") {
    return reply("O simulador de IA está temporariamente desativado.", 503);
  }
  if (!isSameOrigin(request)) {
    return reply("Origem da solicitação não permitida.", 403);
  }
  const ip = extractClientIp(request);
  const ipLimit = consumeRateLimit(`generate:ip:${ip}`, PER_IP_MAX, PER_IP_WINDOW_MS);
  if (!ipLimit.allowed) {
    return reply(
      "Demasiadas gerações em pouco tempo. Aguarde alguns minutos e tente novamente.",
      429,
      { "Retry-After": String(ipLimit.retryAfterSeconds) }
    );
  }
  const globalLimit = consumeRateLimit("generate:global", GLOBAL_MAX, GLOBAL_WINDOW_MS);
  if (!globalLimit.allowed) {
    return reply(
      "O simulador atingiu o limite horário de utilização. Tente novamente mais tarde.",
      429,
      { "Retry-After": String(globalLimit.retryAfterSeconds) }
    );
  }
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return reply("Envie a fotografia num formato válido.", 415);
  }
  if (Number(request.headers.get("content-length") || 0) > limit) {
    return reply("A fotografia é demasiado grande. Escolha outra imagem.", 413);
  }
  try {
    const reader = request.body?.getReader();
    if (!reader) return reply("Envie a fotografia do carro.", 400);

    const decoder = new TextDecoder();
    let body = "";
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) {
        await reader.cancel();
        return reply("A fotografia é demasiado grande.", 413);
      }
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();

    let input: unknown;
    try {
      input = JSON.parse(body);
    } catch {
      return reply("Solicitação inválida.", 400);
    }

    const turnstileToken =
      input && typeof input === "object" && !Array.isArray(input)
        ? (input as Record<string, unknown>).turnstileToken
        : undefined;
    const turnstile = await verifyTurnstileIfConfigured(turnstileToken, ip);
    if (!turnstile.ok) {
      return reply(turnstile.error ?? "Verificação anti-bot inválida.", 403);
    }

    const parsed = requestSchema.safeParse(input);
    if (!parsed.success) {
      return reply("Verifique a fotografia e as opções selecionadas.", 400);
    }
    if (!isReady(env as AIEnvironment)) {
      return reply(
        "Configure a sua própria chave de IA no servidor. Consulte CONFIGURACAO.md.",
        503,
      );
    }

    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(180_000)]);
    const image = await generateImage(
      parsed.data.image,
      parsed.data.config,
      env as AIEnvironment,
      fetch,
      signal,
      parsed.data.aspectRatio,
    );
    return Response.json({ image }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof GenerationError) {
      return reply(error.message, error.status);
    }
    if (error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name)) {
      return reply("A geração foi interrompida ou demorou demasiado. Tente novamente.", 504);
    }
    return reply("Não foi possível concluir a edição. Tente novamente.", 502);
  }
}
