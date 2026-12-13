export interface DkpClientOptions { apiKey?: string; baseUrl?: string }
export interface DkpNotarizePayload { title: string; content: string; type?: "news" | "ask" | "show" | "jobs"; url?: string; notarize?: boolean }
export class DkpClient {
  private readonly baseUrl: string
  private readonly apiKey: string
  constructor(options: DkpClientOptions = {}) {
    this.baseUrl = (options.baseUrl || "https://devkernelpulse.org").replace(/\/+$/, "")
    this.apiKey = (options.apiKey || "").trim()
  }
  private async request<T = any>(path: string, init: RequestInit = {}): Promise<{ ok: boolean; status: number; data: T }> {
    const headers: Record<string, string> = { Accept: "application/json", "Content-Type": "application/json", "User-Agent": "DKP-SDK/2.8.0", ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}`, "x-api-key": this.apiKey } : {}), ...((init.headers as Record<string, string>) || {}) }
    const res = await fetch(`${this.baseUrl}${path}`, { ...init, headers })
    const data = (await res.json().catch(() => ({}))) as T
    return { ok: res.ok, status: res.status, data }
  }
  async verifyKey() { return await this.request("/api/tools/verify-key", { method: "POST", body: JSON.stringify({ apiKey: this.apiKey }) }) }
  async runSentinelScan(triggerSource = "dkp-sdk-v2.8") { return await this.request("/api/sentinel/cron", { method: "POST", body: JSON.stringify({ triggerSource }) }) }
  async submitSignal(payload: DkpNotarizePayload) { return await this.request("/api/pulse/submit", { method: "POST", body: JSON.stringify({ type: payload.type || "show", title: payload.title, content: payload.content, url: payload.url, notarize: payload.notarize ?? true }) }) }
}
export function createDkpClient(options: DkpClientOptions = {}) { return new DkpClient(options) }
