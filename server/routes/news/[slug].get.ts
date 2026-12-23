import { defineEventHandler, setResponseHeader, setResponseStatus } from 'h3'

export default defineEventHandler((event) => {
  setResponseStatus(event, 410, 'Gone')
  setResponseHeader(event, 'Content-Type', 'text/html; charset=utf-8')
  setResponseHeader(event, 'X-Robots-Tag', 'noindex, nofollow')
  setResponseHeader(event, 'Cache-Control', 'public, max-age=86400')
  return `<!doctype html>
<html lang="it">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="robots" content="noindex,nofollow">
  <title>Contenuto rimosso (410) — DevKernelPulse</title>
  <style>
    body{margin:0;background:#020617;color:#e2e8f0;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:24px}
    main{max-width:560px;border:1px solid #1e293b;border-radius:16px;padding:32px;background:#0f172a}
    h1{margin:0 0 12px;font-size:22px;color:#f8fafc}
    p{margin:0 0 20px;line-height:1.6;color:#94a3b8;font-size:14px}
    nav{display:flex;flex-wrap:wrap;gap:10px}
    a{padding:8px 14px;border-radius:10px;border:1px solid #334155;color:#38bdf8;text-decoration:none;font-size:13px}
    a:hover{border-color:#38bdf8}
  </style>
</head>
<body>
  <main>
    <h1>410 — Sezione rimossa</h1>
    <p>L'archivio notizie stile Hacker News è stato dismesso. DevKernelPulse è ora focalizzato su Developer Tools, Blog editoriale, Nodes Forum, Bounties ($PULSE) e Tech Jobs.</p>
    <nav>
      <a href="/tools">Tools</a>
      <a href="/blog">Blog</a>
      <a href="/nodes">Nodes</a>
      <a href="/bounties">Bounties</a>
      <a href="/jobs">Jobs</a>
    </nav>
  </main>
</body>
</html>`
})
