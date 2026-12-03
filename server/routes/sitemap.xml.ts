// server/routes/sitemap.xml.ts
import { defineEventHandler, setResponseHeader } from 'h3'
import {
  DKP_CANONICAL_ORIGIN,
  DKP_STATIC_ROUTES,
  escapeXml,
  fetchIndexableDkpContent
} from '~~/server/utils/dkpSeoEngine'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Content-Type', 'application/xml; charset=utf-8')
  setResponseHeader(event, 'Cache-Control', 'public, max-age=900, s-maxage=900')

  const nowIso = new Date().toISOString()
  const urls: string[] = []

  // 1. Route statiche verificate (core, docs, tools, community, legal)
  for (const r of DKP_STATIC_ROUTES) {
    const loc = `${DKP_CANONICAL_ORIGIN}${r.path || '/'}`
    urls.push(
      `  <url><loc>${escapeXml(loc)}</loc><lastmod>${nowIso}</lastmod><changefreq>${r.changefreq}</changefreq><priority>${r.priority}</priority></url>`
    )
  }

  // 2. Contenuti dinamici da NeonDB
  const { posts, nodes, threads, stories } = await fetchIndexableDkpContent()

  for (const post of posts) {
    urls.push(
      `  <url><loc>${escapeXml(post.url)}</loc><lastmod>${escapeXml(post.updatedAt)}</lastmod><changefreq>daily</changefreq><priority>0.9</priority></url>`
    )
  }

  for (const node of nodes) {
    urls.push(
      `  <url><loc>${escapeXml(node.url)}</loc><lastmod>${escapeXml(node.updatedAt)}</lastmod><changefreq>daily</changefreq><priority>0.85</priority></url>`
    )
  }

  for (const thread of threads) {
    urls.push(
      `  <url><loc>${escapeXml(thread.url)}</loc><lastmod>${escapeXml(thread.updatedAt)}</lastmod><changefreq>daily</changefreq><priority>0.8</priority></url>`
    )
  }

  for (const story of stories) {
    urls.push(
      `  <url><loc>${escapeXml(story.url)}</loc><lastmod>${escapeXml(story.updatedAt)}</lastmod><changefreq>weekly</changefreq><priority>0.75</priority></url>`
    )
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>`
})