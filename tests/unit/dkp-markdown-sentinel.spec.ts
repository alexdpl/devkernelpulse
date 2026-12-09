import { describe, expect, it } from 'vitest'
import { ref } from 'vue'
import { parseDkpMarkdown, safeUrl } from '../../app/utils/dkpMarkdown'
import { sanitizeDkpExcerpt } from '../../app/utils/dkpExcerpt'
import { analyzeTextWithSentinel, useSentinelGrammar } from '../../app/composables/useSentinelGrammar'
import { applySafeGrammarDiffPatch } from '../../app/utils/dkpSafeDiffPatch'

describe('parseDkpMarkdown', () => {
  it('preserves literal \\n inside fenced and inline code blocks', () => {
    const md = [
      'Testo introduttivo',
      '```typescript',
      'const line = "hello\\nworld";',
      'console.log(line.split("\\n"));',
      '```',
      'Usa anche `str.replace("\\n", " ")` inline.'
    ].join('\n')

    const html = parseDkpMarkdown(md)
    expect(html).toContain('const line = &quot;hello\\nworld&quot;;')
    expect(html).toContain('str.replace("\\n", " ")')
    expect(html).toContain('class="language-typescript"')
  })

  it('parses asterisk bullet lists with inline emphasis without breaking list structure', () => {
    const md = [
      '* Primo elemento con *corsivo* interno',
      '* Secondo elemento **grassetto**'
    ].join('\n')

    const html = parseDkpMarkdown(md)
    expect(html).toContain('<ul class="dkp-ul">')
    expect(html).toContain('<li class="dkp-li">Primo elemento con <em>corsivo</em> interno</li>')
    expect(html).toContain('<li class="dkp-li">Secondo elemento <strong>grassetto</strong></li>')
  })

  it('sanitizes unsafe URLs in links and images', () => {
    const validHttps = ['https:', '//devkernelpulse.com/nodes'].join('')
    expect(safeUrl('javascript:alert(1)')).toBe('#')
    expect(safeUrl(validHttps)).toBe(validHttps)
    expect(safeUrl('/blog/pure-sql')).toBe('/blog/pure-sql')
  })
})

describe('useSentinelGrammar & analyzeTextWithSentinel', () => {
  it('ignores padded Markdown tables and shields code blocks from false spacing warnings', () => {
    const md = [
      'Questo testo è pulito e ben formattato per la lettura.',
      '',
      '| Engine      | Latency   |',
      '| ----------- | --------- |',
      '| Pure SQL    | 1.2ms     |',
      '',
      '```sql',
      'SELECT   id,   slug FROM   posts;',
      '```'
    ].join('\n')

    const res = analyzeTextWithSentinel(md)
    expect(res.issues).toEqual([])
  })

  it('detects and fixes duplicate words, missing punctuation space, and unmatched inline backticks with undo callback', () => {
    const content = ref('Questo il il sistema,veloce con `codice non chiuso')
    const snapshots: string[] = []
    const sentinel = useSentinelGrammar(content, (prev) => snapshots.push(prev))

    sentinel.runCheck()
    expect(sentinel.grammarIssues.value.length).toBeGreaterThanOrEqual(3)

    const applied = sentinel.applyAllGrammarFixes()
    expect(applied).toBeGreaterThanOrEqual(3)
    expect(snapshots.length).toBe(1)
    expect(content.value).toContain('Questo il sistema, veloce con `codice non chiuso`')
  })
})

describe('applySafeGrammarDiffPatch', () => {
  it('applies grammatical word fixes while preserving code blocks, tables, and blank lines', () => {
    const original = [
      '## Architettura',
      '',
      'Il sistema gestisce le richieste con alta affidabilita.',
      '',
      '| Modulo | Stato |',
      '| --- | --- |',
      '| Core | OK |',
      '',
      '```ts',
      'const x = 1;',
      '```'
    ].join('\n')

    const suggested = [
      '## Architettura',
      '',
      'Il sistema gestisce le richieste con alta affidabilità.',
      '',
      '| Modulo | Stato |',
      '| --- | --- |',
      '| Core | OK |',
      '',
      '```ts',
      'const x = 1;',
      '```'
    ].join('\n')

    const res = applySafeGrammarDiffPatch(original, suggested)
    expect(res.appliedHunks).toBe(1)
    expect(res.rejectedHunks).toBe(0)
    expect(res.patchedText).toContain('affidabilità.')
    expect(res.patchedText).toContain('| Core | OK |')
    expect(res.patchedText).toContain('const x = 1;')
  })

  it('blocks destructive AI truncation', () => {
    const original = 'Testo originale molto lungo che descrive nel dettaglio tutta la pipeline di notarizzazione SHA-256.'
    const truncated = 'Testo corto.'
    const res = applySafeGrammarDiffPatch(original, truncated)
    expect(res.patchedText).toBe(original)
    expect(res.rejectedHunks).toBeGreaterThan(0)
  })
})

describe('Markdown tables & sanitizeDkpExcerpt', () => {
  it('renders Markdown tables even with trailing whitespace and inline highlights/code', () => {
    const md = [
      '| ==Parametro Release== | ==Valore di Produzione== |   ',
      '| --- | --- |  ',
      '| **Kernel Build** | `v2.7.0-PURE-SQL-NEXT` | '
    ].join('\n')

    const html = parseDkpMarkdown(md)
    expect(html).toContain('<div class="dkp-table-wrapper not-prose"><table class="dkp-table">')
    expect(html).toContain('<th><mark class="dkp-highlight">Parametro Release</mark></th>')
    expect(html).toContain('<td><strong>Kernel Build</strong></td>')
    expect(html).toContain('<code class="dkp-inline-code not-prose">v2.7.0-PURE-SQL-NEXT</code>')
  })

  it('strips ==highlight==, ++underline++, --- separators, and table pipes in feed excerpts', () => {
    const raw = [
      '| ==Parametro Release== | ==Valore di Produzione== |',
      '| --- | --- |',
      '| **Kernel Build** | `v2.7.0-PURE-SQL-NEXT` |',
      'Stack osservabilità DKP ==1.== Tracing ++attivo++'
    ].join('\n')

    const clean = sanitizeDkpExcerpt(raw, 260)
    expect(clean).not.toContain('==')
    expect(clean).not.toContain('++')
    expect(clean).not.toContain('---')
    expect(clean).not.toContain('|')
    expect(clean).toContain('Parametro Release — Valore di Produzione')
    expect(clean).toContain('Kernel Build — v2.7.0-PURE-SQL-NEXT')
  })
})