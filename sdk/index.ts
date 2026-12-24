export interface DkpClientOptions { apiKey?: string; baseUrl?: string; environment?: "production" | "staging" | "local" }
export interface DkpApiResponse<T = any> { ok: boolean; status: number; data: T }
export interface DkpNotarizePayload { title: string; content: string; type?: "news" | "ask" | "show" | "jobs"; url?: string; language?: string; notarize?: boolean }

export class DkpClient {
  private readonly baseUrl: string
  private readonly apiKey: string
  public readonly sentinel: { scan: (payload: { code: string; language?: string; filename?: string; useAi?: boolean; notarize?: boolean }) => Promise<DkpApiResponse>; cronSweep: (triggerSource?: string) => Promise<DkpApiResponse> }
  public readonly vault: { notarize: (payload: { title: string; content: string; language?: string }) => Promise<DkpApiResponse>; verify: (hashOrId: string) => Promise<DkpApiResponse>; verifySafetyProof: (hash: string) => Promise<DkpApiResponse>; getLedger: (limit?: number) => Promise<DkpApiResponse> }
  public readonly blog: { publish: (payload: { title: string; content: string; category?: string; notarize?: boolean }) => Promise<DkpApiResponse>; getPost: (slug: string) => Promise<DkpApiResponse> }
  public readonly ai: { chat: (payload: { model?: string; messages: Array<{ role: string; content: string }> }) => Promise<DkpApiResponse> }
  public readonly openui: { generate: (payload: { model?: string; prompt: string }) => Promise<DkpApiResponse>; notarizeProof: (payload: { title: string; code: string }) => Promise<DkpApiResponse>; bemyAgentWorkspace: () => Promise<DkpApiResponse> }

  constructor(options: DkpClientOptions = {}) {
    const defaultUrl = options.environment === "local" ? "http://localhost:3000" : "https://devkernelpulse.org"
    let u = options.baseUrl || defaultUrl; while (u.endsWith("/")) u = u.slice(0, -1); this.baseUrl = u
    this.apiKey = (options.apiKey || "").trim()
    this.sentinel = {
      scan: (payload) => this.request("/api/tools/sentinel-scan", { method: "POST", body: JSON.stringify({ code: payload.code, language: payload.language, filename: payload.filename, useAi: payload.useAi === true, ...(typeof payload.notarize === "boolean" ? { notarize: payload.notarize } : {}) }) }),
      cronSweep: (triggerSource = "dkp-sdk-v2.8") => this.runSentinelScan(triggerSource)
    }
    this.vault = {
      notarize: (payload) => this.request("/api/user/vault", { method: "POST", body: JSON.stringify({ title: payload.title, code: payload.content, language: payload.language || "typescript", sastStatus: "PASSED" }) }),
      verify: (hashOrId) => this.request(`/api/vault/verify?hash=${encodeURIComponent(hashOrId)}`),
      verifySafetyProof: (hash) => this.request(`/api/vault/verify?hash=${encodeURIComponent(hash)}`),
      getLedger: (limit = 20) => this.request(`/api/vault/ledger?limit=${encodeURIComponent(String(limit))}`)
    }
    this.blog = {
      publish: (payload) => this.request("/api/blog/publish", { method: "POST", body: JSON.stringify(payload) }),
      getPost: (slug) => this.request(`/api/blog/${encodeURIComponent(slug)}`)
    }
    this.ai = {
      chat: (payload) => this.request("/api/ai/chat", { method: "POST", body: JSON.stringify({ model: payload.model || "dkp-coder", messages: payload.messages }) })
    }
    this.openui = {
      generate: (payload) => this.request("/api/v1/openui/generate", { method: "POST", body: JSON.stringify(payload) }),
      notarizeProof: (payload) => this.vault.notarize({ title: payload.title, content: payload.code }),
      bemyAgentWorkspace: () => this.request("/api/v1/openui/workspace")
    }
  }

  public async request<T = any>(path: string, init: RequestInit = {}): Promise<DkpApiResponse<T>> {
    const headers: Record<string, string> = { Accept: "application/json", "Content-Type": "application/json", "User-Agent": "DKP-SDK/2.8.1", ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}`, "x-api-key": this.apiKey } : {}), ...((init.headers as Record<string, string>) || {}) }
    const res = await fetch(`${this.baseUrl}${path}`, { ...init, headers })
    const data = (await res.json().catch(() => ({}))) as T
    return { ok: res.ok, status: res.status, data }
  }

  async verifyKey() { return await this.request("/api/tools/verify-key", { method: "POST", body: JSON.stringify({ apiKey: this.apiKey }) }) }
  async runSentinelScan(triggerSource = "dkp-sdk-v2.8") { return await this.request("/api/sentinel/cron", { method: "POST", body: JSON.stringify({ triggerSource }) }) }
  /** @deprecated Endpoint /api/pulse/submit dismesso in v2.8. */
  async submitSignal(_payload: DkpNotarizePayload): Promise<DkpApiResponse> { return { ok: false, status: 410, data: { error: "Endpoint /api/pulse/submit dismesso: usa /blog o /nodes." } } }
}

export const DKPClient = DkpClient
export function createDkpClient(options: DkpClientOptions = {}) { return new DkpClient(options) }
