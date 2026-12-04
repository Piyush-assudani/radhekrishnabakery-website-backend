import express from 'express'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { readDb } from '../data/store.js'
import { STATIC_PAGES, pageMeta, injectHtml, llmsTxt, siteUrl, withLabels } from '../lib/seo.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const WEBSITE_DIST = process.env.WEBSITE_DIST || path.join(__dirname, '..', '..', 'website', 'dist')
const ADMIN_DIST = process.env.ADMIN_DIST || path.join(__dirname, '..', '..', 'admin', 'dist')

const xml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// Crawlers that read the site for search and AI answers are explicitly welcome.
const AI_BOTS = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-Web', 'anthropic-ai', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended', 'Bingbot', 'Googlebot', 'DuckDuckBot', 'CCBot', 'cohere-ai', 'Amazonbot', 'Bytespider']

export function mountSeo(app) {
  app.get('/robots.txt', (req, res) => {
    const base = siteUrl(req, readDb())
    const rules = ['/admin/', '/api/', '/track-order']
    const lines = [
      '# robots.txt', `# Site: ${base}`, '',
      'User-agent: *', 'Allow: /', ...rules.map((r) => `Disallow: ${r}`), '',
      ...AI_BOTS.flatMap((b) => [`User-agent: ${b}`, 'Allow: /', ...rules.map((r) => `Disallow: ${r}`), '']),
      `Sitemap: ${base}/sitemap.xml`, `# LLM-readable summary: ${base}/llms.txt`, '',
    ]
    res.type('text/plain').send(lines.join('\n'))
  })

  app.get('/sitemap.xml', (req, res) => {
    const db = readDb()
    const base = siteUrl(req, db)
    const day = (d) => (d ? String(d).slice(0, 10) : new Date().toISOString().slice(0, 10))
    const urls = [
      ...STATIC_PAGES.map((p) => ({ loc: `${base}${p.path}`, priority: p.priority, changefreq: p.changefreq, lastmod: day() })),
      ...Object.keys({ cakes: 1, pastries: 1, breads: 1, cookies: 1, snacks: 1 }).map((c) => ({ loc: `${base}/menu?cat=${c}`, priority: 0.7, changefreq: 'daily', lastmod: day() })),
      ...db.policies.map((p) => ({ loc: `${base}/policy/${p.slug}`, priority: 0.3, changefreq: 'yearly', lastmod: day(p.updatedAt) })),
      ...db.products.filter((p) => p.available !== false).map((p) => ({
        loc: `${base}/product/${p.slug}`, priority: 0.8, changefreq: 'weekly', lastmod: day(p.updatedAt),
        image: /^https?:/.test(p.img) ? p.img : `${base}${p.img}`, imageTitle: p.name,
      })),
    ]
    const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls.map((u) => `  <url>\n    <loc>${xml(u.loc)}</loc>\n    <lastmod>${u.lastmod}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority.toFixed(1)}</priority>${u.image ? `\n    <image:image><image:loc>${xml(u.image)}</image:loc><image:title>${xml(u.imageTitle)}</image:title></image:image>` : ''}\n  </url>`).join('\n')}\n</urlset>\n`
    res.type('application/xml').send(body)
  })

  app.get('/llms.txt', (req, res) => { const db = readDb(); res.type('text/plain; charset=utf-8').send(llmsTxt(db, siteUrl(req, db))) })
  app.get('/llms-full.txt', (req, res) => { const db = readDb(); res.type('text/plain; charset=utf-8').send(llmsTxt(db, siteUrl(req, db), true)) })

  app.get('/manifest.webmanifest', (_req, res) => {
    const s = readDb().settings
    res.type('application/manifest+json').json({
      name: s.businessName, short_name: s.businessName.split(' ').slice(0, 2).join(' '), description: 'Fresh cakes, pastries and custom cakes. Cash on Delivery.',
      start_url: '/', scope: '/', display: 'standalone', background_color: '#fbf6ee', theme_color: '#7a3e1d', lang: 'en-IN',
      icons: [{ src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }],
    })
  })

  // ---- Admin panel (built with base /admin/) ----
  if (fs.existsSync(path.join(ADMIN_DIST, 'index.html'))) {
    app.use('/admin', (req, res, next) => { res.set('X-Robots-Tag', 'noindex, nofollow'); next() })
    app.use('/admin', express.static(ADMIN_DIST, { index: false, maxAge: '1y', setHeaders: (r, f) => f.endsWith('.html') && r.set('Cache-Control', 'no-cache') }))
    app.get(['/admin', '/admin/*'], (_req, res) => res.sendFile(path.join(ADMIN_DIST, 'index.html')))
  }

  // ---- Public website with server-side meta + crawler-visible HTML ----
  const indexFile = path.join(WEBSITE_DIST, 'index.html')
  if (!fs.existsSync(indexFile)) {
    console.log(`Website build not found at ${WEBSITE_DIST} — run "npm run build" in /website to serve it from this server.`)
    return
  }
  app.use(express.static(WEBSITE_DIST, { index: false, maxAge: '30d', setHeaders: (r, f) => { if (f.endsWith('.html')) r.set('Cache-Control', 'no-cache'); else if (!f.includes(`${path.sep}assets${path.sep}`)) r.set('Cache-Control', 'public, max-age=3600') } }))

  let tpl = { mtime: 0, html: '' }
  const template = () => {
    const m = fs.statSync(indexFile).mtimeMs
    if (m !== tpl.mtime) tpl = { mtime: m, html: fs.readFileSync(indexFile, 'utf8') }
    return tpl.html
  }

  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/') || /\.[a-z0-9]{2,5}$/i.test(req.path)) return next()
    const db = readDb()
    const base = siteUrl(req, db)
    const meta = pageMeta(decodeURI(req.path), req.query, db, base)
    const html = injectHtml(template(), meta, base, withLabels(db.settings))
    res.status(meta.status).set({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=0, must-revalidate', ...(meta.noindex ? { 'X-Robots-Tag': 'noindex' } : {}) }).send(html)
  })
}
