// app/utils/dkpMarkdown.ts

const BT = String.fromCharCode(96);
const FENCE = BT + BT + BT;

function normalizeBacktickEntities(raw: string): string {
  return String(raw || '')
    .replace(/&#0*96;|&#x0*60;|&grave;/gi, BT)
    .replace(/[\u2018\u2019\u2032\u2035]/g, "'");
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&(?!(?:amp|lt|gt|quot|#39|#x27);)/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeInlineCodeContent(raw: string): string {
  const leadTick = new RegExp('^' + BT + '+|' + BT + '+$', 'g');
  const cleaned = normalizeBacktickEntities(raw)
    .replace(leadTick, '')
    .replace(/^(?:''|&#39;&#39;|&apos;&apos;|&#x27;&#x27;)+|(?:''|&#39;&#39;|&apos;&apos;|&#x27;&#x27;)+$/gi, '')
    .replace(leadTick, '')
    .trim();

  return cleaned
    .replace(/&(?!(?:amp|lt|gt|quot|#39|#x27);)/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const SAFE_URL_ENTITY_MAP: Record<string, string> = {
  '&amp;': '&',
  '&quot;': '"',
  '&#39;': "'",
  '&#x27;': "'"
};

export function safeUrl(raw: string): string {
  const normalized = String(raw || '')
    .replace(/&(?:amp|quot|#39|#x27);/gi, (entity) => SAFE_URL_ENTITY_MAP[entity.toLowerCase()] || entity)
    .trim();

  if (!normalized || /[\u0000-\u001F\u007F\s]/.test(normalized)) {
    return '#';
  }

  if (/^https?:\/\//i.test(normalized) || /^\/(?![\/\\])/.test(normalized)) {
    return normalized
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  return '#';
}

function parseMarkdownTables(text: string): string {
  const tableRegex = /^[ \t]*(\|.+\|)[ \t]*\r?\n[ \t]*(\|[ \t:|-]*-[ \t:|-]*\|)[ \t]*\r?\n((?:[ \t]*\|.+\|[ \t]*(?:\r?\n|$))+)/gm;

  return text.replace(tableRegex, (_match, headerLine: string, _alignLine: string, bodyBlock: string) => {
    const parseRow = (row: string) =>
      row
        .trim()
        .replace(/^\||\|$/g, '')
        .split('|')
        .map((cell) => cell.trim());

    const headers = parseRow(headerLine);
    const bodyLines = bodyBlock
      .trim()
      .split(/\r?\n/)
      .filter((line) => line.trim().length > 0);

    const thead = '<thead><tr>' + headers.map((h) => '<th>' + h + '</th>').join('') + '</tr></thead>';
    const tbody = '<tbody>' + bodyLines
      .map((line) => {
        const cells = parseRow(line);
        return '<tr>' + headers.map((_, idx) => '<td>' + (cells[idx] ?? '') + '</td>').join('') + '</tr>';
      })
      .join('') + '</tbody>';

    return '<div class="dkp-table-wrapper not-prose"><table class="dkp-table">' + thead + tbody + '</table></div>\n';
  });
}

export function parseDkpMarkdown(contentVal: string): string {
  try {
    if (!contentVal) return '';

    let rawContent = normalizeBacktickEntities(String(contentVal));
    // Decodifica newline escapati solo se l'intero payload proviene serializzato su singola riga
    if (!/\r?\n/.test(rawContent) && /\\n/.test(rawContent)) {
      rawContent = rawContent.replace(/\\n/g, '\n').replace(/\\r/g, '\r');
    }

    let nonce = 'DKP';
    while (rawContent.includes(nonce)) nonce += 'X';
    const codeBlockPrefix = '__' + nonce + '_CB_';
    const inlineCodePrefix = '__' + nonce + '_IC_';
    const tagPrefix = '__' + nonce + '_TG_';

    const codeBlocks: string[] = [];
    const inlineCodes: string[] = [];
    const protectedTags: string[] = [];
    const stashTag = (tagHtml: string): string => {
      const index = protectedTags.length;
      protectedTags.push(tagHtml);
      return tagPrefix + index + '__';
    };

    const pushInlineCode = (rawCode: string): string => {
      const index = inlineCodes.length;
      inlineCodes.push('<code class="dkp-inline-code not-prose">' + escapeInlineCodeContent(rawCode) + '</code>');
      return inlineCodePrefix + index + '__';
    };

    const fencedBlockRegex = new RegExp(FENCE + '([a-zA-Z0-9_+#.-]*)[ \\t]*\\r?\\n([\\s\\S]*?)' + FENCE, 'g');
    const stripOuterTicks = new RegExp('^' + BT + '+|' + BT + '+$', 'g');

    rawContent = rawContent.replace(
      fencedBlockRegex,
      (_match: string, lang: string, code: string) => {
        const index = codeBlocks.length;
        const cleanLang = lang ? lang.replace(/[^a-zA-Z0-9_+#.-]/g, '').toLowerCase() : 'code';
        const languageClass = cleanLang && cleanLang !== 'code' ? 'language-' + cleanLang : 'language-none';
        const languageLabel = '<div class="dkp-code-header"><span>' + (cleanLang || 'code') + '</span><button type="button" class="dkp-copy-btn" data-code-id="code-block-' + index + '" title="Copia codice">&#128203; Copia</button></div>';
        const normalizedCodeBody = String(code || '').replace(/\r?\n$/, '').replace(stripOuterTicks, '');
        const escapedCode = escapeHtml(normalizedCodeBody);

        codeBlocks.push(
          '<div class="dkp-code-wrapper not-prose">' + languageLabel + '<pre class="dkp-code-block ' + languageClass + '"><code id="code-block-' + index + '" class="' + languageClass + '">' + escapedCode + '</code></pre></div>'
        );
        return codeBlockPrefix + index + '__';
      }
    );

    const tripleInlineRegex = new RegExp(FENCE + '([^' + BT + '\\r\\n]+)' + FENCE, 'g');
    const doubleInlineRegex = new RegExp(BT + BT + '([^' + BT + '\\r\\n]+(?:' + BT + '[^' + BT + '\\r\\n]+)*)' + BT + BT, 'g');
    const singleInlineRegex = new RegExp(BT + '([^' + BT + '\\r\\n]+)' + BT, 'g');
    const existingCodeTagRegex = new RegExp('<code\\b[^>]*>' + BT + '*([^<' + BT + ']+?)' + BT + '*<\\/code>', 'gi');

    rawContent = rawContent.replace(tripleInlineRegex, (_m, code: string) => pushInlineCode(code));
    rawContent = rawContent.replace(doubleInlineRegex, (_m, code: string) => pushInlineCode(code));
    rawContent = rawContent.replace(singleInlineRegex, (_m, code: string) => pushInlineCode(code));
    rawContent = rawContent.replace(existingCodeTagRegex, (_m, code: string) => pushInlineCode(code));

    // Normalizza eventuali \n escapati residui solo nella prosa (code block e inline code già protetti)
    rawContent = rawContent.replace(/\\n/g, '\n').replace(/\\r/g, '\r');

    let html = escapeHtml(rawContent);
    html = parseMarkdownTables(html);

    html = html
      .replace(
        /!\[([^\]]*)\]\(([^)]+)\)/g,
        (_m, alt: string, src: string) =>
          stashTag('<img src="' + safeUrl(src) + '" alt="' + alt + '" class="dkp-img" loading="lazy" />')
      )
      .replace(
        /\[([^\]]+)\]\(([^)]+)\)/g,
        (_m, label: string, href: string) =>
          stashTag('<a href="' + safeUrl(href) + '" class="dkp-link" target="_blank" rel="noopener noreferrer">') + label + '</a>'
      );

    // Strutture a livello di riga PRIMA del corsivo inline *...* per evitare collisioni con bullet "* "
    html = html
      .replace(/^# (.*?)\r?$/gm, '<h1 class="dkp-h1">$1</h1>')
      .replace(/^## (.*?)\r?$/gm, '<h2 class="dkp-h2">$1</h2>')
      .replace(/^### (.*?)\r?$/gm, '<h3 class="dkp-h3">$1</h3>')
      .replace(/^#### (.*?)\r?$/gm, '<h4 class="dkp-h4">$1</h4>')
      .replace(/^&gt; (.*?)\r?$/gm, '<blockquote class="dkp-quote">$1</blockquote>')
      .replace(/^---$/gm, '<hr class="dkp-hr" />')
      .replace(/^\s*(?:[-*])\s+(.+)\r?$/gm, '<li class="dkp-li">$1</li>')
      .replace(/^\s*\d+\.\s+(.+)\r?$/gm, '<li class="dkp-li-ordered">$1</li>');

    html = html
      .replace(/((?:<li class="dkp-li">.*<\/li>\n?)+)/g, '<ul class="dkp-ul">$1</ul>\n')
      .replace(/((?:<li class="dkp-li-ordered">.*<\/li>\n?)+)/g, '<ol class="dkp-ol">$1</ol>\n');

    // Formattazione inline (dopo liste/heading)
    html = html
      .replace(/==(.*?)==/g, '<mark class="dkp-highlight">$1</mark>')
      .replace(/\+\+(.*?)\+\+/g, '<u class="dkp-underline">$1</u>')
      .replace(/\*\*([^*]+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*\r\n]+?)\*/g, '<em>$1</em>')
      .replace(/~~(.*?)~~/g, '<del>$1</del>');

    const lines = html.split(/\r?\n/);
    let parsedHtml = '';
    for (const line of lines) {
      const trimmed = line.trim();
      const isStandaloneImgTag = trimmed.startsWith(tagPrefix) && /^__[A-Z]+_TG_(\d+)__$/.test(trimmed) && (protectedTags[Number(trimmed.match(/_TG_(\d+)__$/)?.[1] ?? -1)] || '').startsWith('<img');
      if (
        trimmed.includes(codeBlockPrefix) ||
        isStandaloneImgTag ||
        /^<(h[1-6]|pre|div|table|thead|tbody|tr|th|td|ul|ol|blockquote|hr|li|img)/.test(trimmed) ||
        /^<\/(div|table|thead|tbody|tr|ul|ol|blockquote)>/.test(trimmed)
      ) {
        parsedHtml += line + '\n';
      } else if (trimmed === '') {
        parsedHtml += '<br />\n';
      } else {
        parsedHtml += line + '<br />\n';
      }
    }

    if (protectedTags.length > 0) {
      const tagRe = new RegExp(tagPrefix + '(\\d+)__', 'g');
      parsedHtml = parsedHtml.replace(tagRe, (m, idxStr: string) => protectedTags[Number(idxStr)] ?? m);
    }

    if (inlineCodes.length > 0) {
      const wrapQuotes = new RegExp('(?:' + BT + '|&#39;|&apos;|&#x27;|\'){0,4}' + inlineCodePrefix + '(\\d+)__(?:' + BT + '|&#39;|&apos;|&#x27;|\'){0,4}', 'g');
      parsedHtml = parsedHtml.replace(wrapQuotes, (m, idxStr: string) => inlineCodes[Number(idxStr)] ?? m);
    }

    if (codeBlocks.length > 0) {
      const blockRe = new RegExp(codeBlockPrefix + '(\\d+)__(?:<br \\/>)?', 'g');
      parsedHtml = parsedHtml.replace(blockRe, (m, idxStr: string) => codeBlocks[Number(idxStr)] ?? m);
    }

    const leadCodeQuote = new RegExp('(<code\\b[^>]*>)(?:' + BT + '|&#39;|&apos;|&#x27;|\')+', 'gi');
    const trailCodeQuote = new RegExp('(?:' + BT + '|&#39;|&apos;|&#x27;|\')+(<\\/code>)', 'gi');

    return parsedHtml
      .replace(leadCodeQuote, '$1')
      .replace(trailCodeQuote, '$1')
      .replace(/(<\/h[1-6]>)<br \/>/g, '$1')
      .replace(/(<\/div>)<br \/>/g, '$1')
      .replace(/(<\/ul>)<br \/>/g, '$1')
      .replace(/(<\/ol>)<br \/>/g, '$1')
      .replace(/(<\/blockquote>)<br \/>/g, '$1')
      .replace(/(<hr class="dkp-hr" \/>)<br \/>/g, '$1');
  } catch (err) {
    console.error('[parseDkpMarkdown error]:', err);
    return escapeHtml(String(contentVal || ''));
  }
}