// app/utils/sanitizeBlogHtml.ts
import sanitizeHtml from 'sanitize-html'

export function safeVideoEmbedUrl(raw: string): string | null {
  const normalized = String(raw || '').replace(/&amp;/g, '&').trim()
  if (/^https:\/\/(?:www\.youtube\.com\/embed\/|www\.youtube-nocookie\.com\/embed\/|player\.vimeo\.com\/video\/)[a-zA-Z0-9_-]+(?:\?[a-zA-Z0-9_=&%-]*)?$/.test(normalized)) {
    return normalized
  }
  return null
}

function resolveSanitizer(): typeof sanitizeHtml | null {
  const fn = typeof sanitizeHtml === 'function' ? sanitizeHtml : (sanitizeHtml as any)?.default
  return typeof fn === 'function' ? fn : null
}

export interface SanitizeBlogHtmlOptions {
  downgradeH1ToH2?: boolean
}

export function sanitizeBlogHtml(
  rawHtml: string | null | undefined,
  options: SanitizeBlogHtmlOptions = {}
): string {
  if (!rawHtml || typeof rawHtml !== 'string') return ''
  const fn = resolveSanitizer()
  if (!fn) return ''

  const downgradeH1 = Boolean(options.downgradeH1ToH2)

  return fn(rawHtml, {
    allowedTags: [
      'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'p', 'br', 'hr',
      'strong', 'b', 'em', 'i', 'u', 's', 'del', 'mark',
      'ul', 'ol', 'li',
      'blockquote', 'code', 'pre',
      'a', 'img',
      'table', 'thead', 'tbody', 'tr', 'th', 'td',
      'div', 'span', 'button',
      'iframe'
    ],
    allowedAttributes: {
      a: ['href', 'title', 'rel', 'target', 'class'],
      h1: ['class'],
      h2: ['class'],
      h3: ['class'],
      h4: ['class'],
      h5: ['class'],
      h6: ['class'],
      p: ['class'],
      hr: ['class'],
      mark: ['class'],
      u: ['class'],
      s: ['class'],
      del: ['class'],
      strong: ['class'],
      em: ['class'],
      blockquote: ['class'],
      ul: ['class'],
      ol: ['class'],
      li: ['class'],
      img: ['src', 'alt', 'title', 'class', 'loading', 'width', 'height'],
      button: ['type', 'class', 'data-code-id', 'title'],
      code: ['id', 'class'],
      pre: ['class'],
      div: ['class', 'id'],
      span: ['class'],
      table: ['class'],
      th: ['align', 'colspan', 'rowspan'],
      td: ['align', 'colspan', 'rowspan'],
      iframe: ['src', 'title', 'loading', 'referrerpolicy', 'frameborder', 'allow', 'allowfullscreen', 'width', 'height', 'class']
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedSchemesAppliedToAttributes: ['href', 'src'],
    allowProtocolRelative: false,
    allowedIframeHostnames: ['www.youtube.com', 'www.youtube-nocookie.com', 'player.vimeo.com'],
    disallowedTagsMode: 'discard',
    exclusiveFilter: (frame) => frame.tag === 'iframe' && !safeVideoEmbedUrl(String(frame.attribs?.src || '')),
    transformTags: {
      ...(downgradeH1
        ? {
            h1: (_tagName, attribs) => ({
              tagName: 'h2',
              attribs: { ...attribs }
            })
          }
        : {}),
      a: (_tagName, attribs) => {
        const href = String(attribs.href || '')
        const isExternal = /^https?:\/\//i.test(href)
        return {
          tagName: 'a',
          attribs: isExternal
            ? { ...attribs, target: '_blank', rel: 'noopener noreferrer' }
            : { ...attribs }
        }
      }
    }
  })
}
