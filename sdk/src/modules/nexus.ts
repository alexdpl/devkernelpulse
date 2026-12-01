// sdk/src/modules/nexus.ts
import type { DKPClient } from '../client.js';

export interface NexusExecuteOptions {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  url: string;
  headers?: Record<string, string>;
  body?: Record<string, any> | string;
  blockOnHighRisk?: boolean;
}

export interface SentinelMonitorReport {
  url: string;
  healthy: boolean;
  status: number;
  latencyMs: number;
  sentinelScore: number;
  findingsCount: number;
  checkedAt: string;
}

export class NexusModule {
  constructor(private client: DKPClient) {}

  async send(options: NexusExecuteOptions) {
    return this.client.request<any>('/nexus/execute', {
      method: 'POST',
      body: JSON.stringify({
        ...options,
        body: typeof options.body === 'object' && options.body !== null
          ? JSON.stringify(options.body)
          : options.body
      })
    });
  }

  async generateOpenApi(options: NexusExecuteOptions) {
    const res = await this.send(options);
    return res?.openApiSpec || null;
  }

  async autoHeal(options: NexusExecuteOptions) {
    const res = await this.send(options);
    return res?.autoHealing || null;
  }

  async getWorkspace() {
    return this.client.request<any>('/nexus/workspaces');
  }

  async saveWorkspace(payload: { name?: string; collection?: any[]; encryptedEnv?: string }) {
    return this.client.request<any>('/nexus/workspaces', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  async monitorCheck(targetUrl: string, headers: Record<string, string> = {}): Promise<SentinelMonitorReport> {
    const res = await this.send({
      method: 'GET',
      url: targetUrl,
      headers,
      blockOnHighRisk: true
    });

    return {
      url: targetUrl,
      healthy: Boolean(res?.success && !res?.blockedBySentinel),
      status: Number(res?.response?.status || 0),
      latencyMs: Number(res?.response?.latencyMs || 0),
      sentinelScore: Number(res?.sentinel?.riskScore ?? 100),
      findingsCount: Array.isArray(res?.sentinel?.findings) ? res.sentinel.findings.length : 0,
      checkedAt: new Date().toISOString()
    };
  }

  watch(targetUrl: string, intervalMs: number, onReport: (report: SentinelMonitorReport) => void): () => void {
    const run = async () => {
      const report = await this.monitorCheck(targetUrl);
      onReport(report);
    };
    run();
    const timer = setInterval(run, Math.max(5000, intervalMs));
    return () => clearInterval(timer);
  }
}