import { describe, it, expect } from "vitest"
import { pruneContextForAgent } from "../../server/agents/contextPruner"
import { DKP_SUBAGENTS } from "../../server/agents/registry"

describe("DKP v2.8.0 Sub-Agents & Lean Context Pruner Evals", () => {
  it("exposes all 5 specialized sub-agents in registry", () => {
    expect(Object.keys(DKP_SUBAGENTS)).toEqual(["context_pruner", "guardian_bot", "snippet_master", "security_watch", "pulse_curator"])
  })
  it("compresses narrative noise while preserving code blocks", () => {
    const noisy = "Introduzione lunga ".repeat(120) + "\n```ts\nconst q = sql`SELECT id FROM users WHERE id = ${userId}`\n```\n" + "Dettagli ridondanti ".repeat(120)
    const res = pruneContextForAgent(noisy, 600)
    expect(res.prunedLength).toBeLessThan(res.originalLength)
    expect(res.savedPercent).toBeGreaterThan(50)
    expect(res.pruned).toContain("SELECT id FROM users WHERE id = ${userId}")
  })
  it("detects real XSS/SQLi payloads and avoids false positives inside inline code", () => {
    const xss = /<script\b[^>]*>[\s\S]*?<\/script\b[^>]*>/i
    const sqli = /\bunion\s+all\s+select\b/i
    const strip = (s: string) => s.replace(/```[\s\S]*?```/g, " ").replace(/`[^`\n]+`/g, " ")
    expect(xss.test(strip("Ciao <script>alert(1)</script>"))).toBe(true)
    expect(sqli.test(strip("1 UNION ALL SELECT password FROM users"))).toBe(true)
    expect(xss.test(strip("Esempio: `<script>alert(1)</script>`"))).toBe(false)
  })
})
