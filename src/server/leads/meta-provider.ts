import { parseMcpSsePayload } from "@/server/inbox/providers/composio";
import type { MetaFieldEntry } from "@/domains/leads/rules";

const GRAPH_BASE_URL = "https://graph.facebook.com/v26.0";
const COMPOSIO_MCP_URL = "https://connect.composio.dev/mcp";
const REQUEST_TIMEOUT_MS = 25_000;

export interface MetaRawLead {
  id: string;
  createdTime?: string;
  adId?: string;
  adName?: string;
  adsetName?: string;
  campaignName?: string;
  formId?: string;
  platform?: string;
  fieldData: MetaFieldEntry[];
}

export interface MetaLeadProvider {
  readonly mode: "meta_graph" | "composio" | "none";
  isConfigured(): boolean;
  listFormLeads(formId: string, limit?: number): Promise<MetaRawLead[]>;
  fetchLeadById(leadgenId: string): Promise<MetaRawLead | null>;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function extractLeadRows(payload: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(payload)) {
    return payload.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"));
  }
  const obj = asRecord(payload);
  if (Array.isArray(obj.data)) {
    return obj.data.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"));
  }
  const nested = asRecord(obj.data);
  if (Array.isArray(nested.data)) {
    return nested.data.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"));
  }
  return [];
}

function mapRawLead(raw: Record<string, unknown>, fallbackFormId?: string): MetaRawLead | null {
  const id = typeof raw.id === "string" ? raw.id.trim() : "";
  if (!id) return null;

  const rawFields = Array.isArray(raw.field_data) ? raw.field_data : [];
  const fieldData: MetaFieldEntry[] = rawFields.map((entry) => {
    const rec = asRecord(entry);
    const values = Array.isArray(rec.values)
      ? rec.values.map((v) => (v == null ? null : String(v)))
      : [];
    return {
      name: rec.name == null ? null : String(rec.name),
      values,
    };
  });

  return {
    id,
    createdTime: typeof raw.created_time === "string" ? raw.created_time : undefined,
    adId: typeof raw.ad_id === "string" ? raw.ad_id : undefined,
    adName: typeof raw.ad_name === "string" ? raw.ad_name : undefined,
    adsetName: typeof raw.adset_name === "string" ? raw.adset_name : undefined,
    campaignName: typeof raw.campaign_name === "string" ? raw.campaign_name : undefined,
    formId: typeof raw.form_id === "string" ? raw.form_id : fallbackFormId,
    platform: typeof raw.platform === "string" ? raw.platform : undefined,
    fieldData,
  };
}

class DirectMetaGraphLeadProvider implements MetaLeadProvider {
  readonly mode = "meta_graph" as const;

  constructor(private readonly accessToken: string) {}

  isConfigured(): boolean {
    return Boolean(this.accessToken);
  }

  private async graphGet(path: string): Promise<Record<string, unknown>> {
    const url = `${GRAPH_BASE_URL}/${path.replace(/^\//, "")}`;
    const res = await fetch(url, {
      method: "GET",
      headers: {
        authorization: `Bearer ${this.accessToken}`,
        accept: "application/json",
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      const errObj = asRecord(json.error);
      throw new Error(
        typeof errObj.message === "string"
          ? `Meta Graph API (${res.status}): ${errObj.message}`
          : `Meta Graph API falhou (${res.status}).`
      );
    }
    return json;
  }

  async listFormLeads(formId: string, limit = 100): Promise<MetaRawLead[]> {
    const safeId = encodeURIComponent(formId.trim());
    const fields =
      "id,created_time,ad_id,ad_name,adset_name,campaign_name,form_id,platform,field_data";
    const json = await this.graphGet(`${safeId}/leads?fields=${fields}&limit=${limit}`);
    return extractLeadRows(json)
      .map((row) => mapRawLead(row, formId))
      .filter((item): item is MetaRawLead => item !== null);
  }

  async fetchLeadById(leadgenId: string): Promise<MetaRawLead | null> {
    const safeId = encodeURIComponent(leadgenId.trim());
    const fields =
      "id,created_time,ad_id,ad_name,adset_name,campaign_name,form_id,platform,field_data";
    const json = await this.graphGet(`${safeId}?fields=${fields}`);
    return mapRawLead(json);
  }
}

class ComposioMetaLeadProvider implements MetaLeadProvider {
  readonly mode = "composio" as const;
  private cachedAccountId: string | null = null;

  constructor(
    private readonly apiKey: string,
    private readonly configuredAccountId?: string
  ) {}

  isConfigured(): boolean {
    return Boolean(this.apiKey);
  }

  private async callMcpTool(
    toolName: string,
    argumentsPayload: Record<string, unknown>
  ): Promise<Record<string, unknown>> {
    const res = await fetch(COMPOSIO_MCP_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "x-consumer-api-key": this.apiKey,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: Date.now(),
        method: "tools/call",
        params: {
          name: toolName,
          arguments: argumentsPayload,
        },
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!res.ok) {
      throw new Error(`Falha HTTP ${res.status} ao contactar Composio.`);
    }

    const body = await res.text();
    return parseMcpSsePayload(body);
  }

  private async resolveAccountId(): Promise<string> {
    if (this.configuredAccountId) return this.configuredAccountId;
    if (this.cachedAccountId) return this.cachedAccountId;

    const payload = await this.callMcpTool("COMPOSIO_MANAGE_CONNECTIONS", {
      toolkits: [{ name: "metaads", action: "list" }],
    });

    const data = asRecord(payload.data);
    const results = asRecord(data.results);
    const metaads = asRecord(results.metaads);
    const accounts = Array.isArray(metaads.accounts)
      ? metaads.accounts.map((a) => asRecord(a))
      : [];
    const active = accounts.filter(
      (a) => String(a.status ?? "").toLowerCase() === "active"
    );

    const chosen = active.find((a) => a.is_default === true) ?? active[0];
    if (!chosen || typeof chosen.id !== "string") {
      throw new Error("Nenhuma conta Meta Ads ativa encontrada no Composio.");
    }

    this.cachedAccountId = chosen.id;
    return chosen.id;
  }

  async listFormLeads(formId: string, limit = 100): Promise<MetaRawLead[]> {
    const account = await this.resolveAccountId();
    const payload = await this.callMcpTool("COMPOSIO_MULTI_EXECUTE_TOOL", {
      sync_response_to_workbench: false,
      tools: [
        {
          tool_slug: "METAADS_LIST_LEADS",
          account,
          arguments: {
            source_object_id: formId,
            fields: [
              "id",
              "created_time",
              "ad_id",
              "ad_name",
              "adset_name",
              "campaign_name",
              "form_id",
              "platform",
              "field_data",
            ],
            limit,
          },
        },
      ],
    });

    const dataRoot = asRecord(payload.data);
    const results = Array.isArray(dataRoot.results)
      ? dataRoot.results.map((r) => asRecord(r))
      : [];
    const first = results[0];
    const response = asRecord(first?.response);
    if (!first || response.successful !== true) {
      const errMsg =
        (typeof response.error === "string" && response.error) ||
        (typeof first?.error === "string" && first.error) ||
        "Erro ao listar leads no Composio.";
      throw new Error(errMsg);
    }

    return extractLeadRows(response.data)
      .map((row) => mapRawLead(row, formId))
      .filter((item): item is MetaRawLead => item !== null);
  }

  async fetchLeadById(leadgenId: string): Promise<MetaRawLead | null> {
    const safeId = encodeURIComponent(leadgenId.trim());
    const fields =
      "id,created_time,ad_id,ad_name,adset_name,campaign_name,form_id,platform,field_data";
    const payload = await this.callMcpTool("COMPOSIO_PROXY_EXECUTE", {
      toolkit_slug: "metaads",
      method: "GET",
      endpoint: `${GRAPH_BASE_URL}/${safeId}?fields=${fields}`,
    });

    const root = asRecord(payload);
    const outerData = asRecord(root.data);
    const innerData = outerData.data ?? outerData;
    return mapRawLead(asRecord(innerData));
  }
}

class UnconfiguredMetaLeadProvider implements MetaLeadProvider {
  readonly mode = "none" as const;

  isConfigured(): boolean {
    return false;
  }

  async listFormLeads(): Promise<MetaRawLead[]> {
    return [];
  }

  async fetchLeadById(): Promise<MetaRawLead | null> {
    return null;
  }
}

export function resolveMetaLeadProvider(): MetaLeadProvider {
  const directToken =
    process.env.META_LEADS_ACCESS_TOKEN?.trim() ||
    process.env.META_SYSTEM_USER_TOKEN?.trim();
  if (directToken) {
    return new DirectMetaGraphLeadProvider(directToken);
  }

  const composioKey = process.env.COMPOSIO_API_KEY?.trim();
  if (composioKey) {
    const accountId = process.env.COMPOSIO_METAADS_ACCOUNT_ID?.trim();
    return new ComposioMetaLeadProvider(composioKey, accountId);
  }

  return new UnconfiguredMetaLeadProvider();
}
