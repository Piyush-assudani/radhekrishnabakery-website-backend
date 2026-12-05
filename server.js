import http from 'node:http'
import express from 'express'
import cors from 'cors'
import compression from 'compression'
import { Server as SocketServer } from 'socket.io'
import multer from 'multer'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import productsRouter from './routes/products.js'
import ordersRouter from './routes/orders.js'
import accountRouter from './routes/account.js'
import { customers, deals, tasks, upsertCustomer, DEAL_STAGES, DEAL_TYPES, CUSTOMER_STATUSES } from './routes/crm.js'
import { ingredients, suppliers, movements, purchases } from './routes/inventory.js'
import { expenses, coupons, couponPublic, settingsPublic, settingsAdmin, reports, EXPENSE_CATEGORIES } from './routes/finance.js'
import { CATEGORIES } from './data/seed.js'
import { policiesPublic, policiesAdmin } from './routes/policies.js'
import { mountSeo, seoPage, seoFile } from './routes/seo.js'
import { buildFaq, buildAbout } from './data/content.js'
import { withLabels } from './lib/seo.js'
import { readDb, writeDb, nextId } from './data/store.js'
import { requireAdmin, checkPassword, issueToken } from './middleware/auth.js'
import { rateLimit } from './middleware/rateLimit.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT) || 5050
const UPLOADS_DIR = path.join(__dirname, 'uploads')
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true })

const customCakeUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg'
      cb(null, `custom-${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`)
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith('image/')) cb(null, true)
    else cb(new Error('Please upload an image file (JPG, PNG, or WebP).'))
  },
})

const app = express()
app.set('trust proxy', true)
app.disable('x-powered-by')
app.use(compression())
app.use((_req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  })
  next()
})

const ALLOWED_ORIGINS = new Set([
  'https://radhekrishnabakerybalotra.in',
  'https://www.radhekrishnabakerybalotra.in',
  'https://admin.radhekrishnabakerybalotra.in',
  'https://radhekrishnabakery.pages.dev',
  'https://radhekrishnabakeryadmin.pages.dev',
  'https://bakery.piyushassudani.in',
  ...(process.env.CORS_ORIGINS ? process.env.CORS_ORIGINS.split(',').map((s) => s.trim()) : []),
])
const corsOptions = {
  origin(origin, cb) {
    if (!origin || ALLOWED_ORIGINS.has(origin) || /^http:\/\/localhost(:\d+)?$/.test(origin) || /^https:\/\/[a-z0-9-]+\.radhekrishnabakery(admin)?\.pages\.dev$/.test(origin)) {
      return cb(null, true)
    }
    return cb(new Error('Origin not allowed by CORS'))
  },
  credentials: true,
}

app.use(cors(corsOptions))
app.use(express.json({ limit: '1mb' }))
// Edge SEO lookups for the website (cheap, cached reads) are not counted against visitors' limits
app.get('/api/seo/page', seoPage)
app.get('/api/seo/file/:name', seoFile)
app.use('/api', rateLimit({ windowMs: 60_000, max: 180, prefix: 'api' }))
app.use('/api/admin/login', rateLimit({ windowMs: 60_000, max: 15, prefix: 'admin-login' }))
app.use('/api/account/login', rateLimit({ windowMs: 60_000, max: 20, prefix: 'cust-login' }))
app.use('/api/account/signup', rateLimit({ windowMs: 60_000, max: 15, prefix: 'cust-signup' }))
app.use('/api/orders', (req, res, next) => (req.method === 'POST' ? rateLimit({ windowMs: 60_000, max: 20, prefix: 'orders' })(req, res, next) : next()))
app.use('/uploads', express.static(path.join(__dirname, 'uploads'), { maxAge: '30d' }))

// ---------- Public ----------
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'radhe-krishna-bakery-backend', paymentMode: 'COD_ONLY' })
})
app.get('/api/categories', (_req, res) => res.json(CATEGORIES))
app.use('/api/settings', settingsPublic)
app.use('/api/coupons', couponPublic)
app.get('/api/content', (_req, res) => {
  const s = withLabels(readDb().settings)
  res.json({ faq: buildFaq(s), about: buildAbout(s) })
})
app.use('/api/policies', policiesPublic)
app.use('/api/products', productsRouter) // GET public; writes protected inside
app.use('/api/orders', ordersRouter) // POST + /track public; rest protected inside
app.use('/api/account', accountRouter) // customer sign-up / login / profile / order history

app.get('/api/reviews', (_req, res) => {
  res.json((readDb().reviews || []).filter((r) => !r.hidden).map(({ hidden, reply, ...r }) => (reply ? { ...r, reply } : r)))
})

app.post('/api/reviews', rateLimit({ windowMs: 60_000, max: 10, prefix: 'reviews' }), (req, res) => {
  const b = req.body || {}
  const name = String(b.name || '').trim().slice(0, 60)
  const role = String(b.role || 'Balotra customer').trim().slice(0, 60)
  const text = String(b.text || '').trim().slice(0, 400)
  const rating = Math.min(5, Math.max(1, Math.round(Number(b.rating) || 5)))
  if (!name) return res.status(400).json({ error: 'Please enter your name.' })
  if (text.length < 10) return res.status(400).json({ error: 'Please write at least 10 characters for your review.' })
  const db = readDb()
  const review = {
    id: nextId(db, 'reviews'),
    name,
    role: role || 'Balotra customer',
    text,
    rating,
    createdAt: new Date().toISOString(),
  }
  db.reviews.unshift(review)
  writeDb(db)
  res.status(201).json(review)
})
app.post('/api/uploads/custom-cake', customCakeUpload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Please select an image to upload.' })
  res.status(201).json({ url: `/uploads/${req.file.filename}` })
})

// Website contact / bulk-order enquiry -> creates a CRM lead + a deal in the "New" stage
app.post('/api/enquiries', (req, res) => {
  const b = req.body || {}
  const name = String(b.name || '').trim()
  const phone = String(b.phone || '').trim()
  const message = String(b.message || '').trim()
  if (!name) return res.status(400).json({ error: 'Please enter your name.' })
  if (phone.replace(/\D/g, '').length < 10) return res.status(400).json({ error: 'Please enter a valid 10-digit phone number.' })
  if (!message) return res.status(400).json({ error: 'Please tell us what you need.' })
  const db = readDb()
  const cust = upsertCustomer(db, { name, phone, email: b.email, source: 'Website enquiry', status: 'Lead' })
  const type = DEAL_TYPES.includes(b.type) ? b.type : 'Other'
  const deal = {
    id: nextId(db, 'deals'), title: `${type} enquiry — ${name}`, customerId: cust.id, contactName: name, phone,
    email: String(b.email || '').trim(), type, value: 0, stage: 'New', expectedDate: String(b.date || '').slice(0, 10),
    source: 'Website', notes: message.slice(0, 1000), lostReason: '',
    activities: [{ at: new Date().toISOString(), text: 'Enquiry received from website' }],
    createdAt: new Date().toISOString(),
  }
  db.deals.unshift(deal)
  writeDb(db)
  res.status(201).json({ ok: true })
})

// ---------- Admin ----------
app.post('/api/admin/login', (req, res) => {
  if (!checkPassword(req.body?.password ?? '')) return res.status(401).json({ error: 'Wrong password.' })
  res.json({ token: issueToken() })
})

const admin = express.Router()
admin.use(requireAdmin)
admin.get('/me', (_req, res) => res.json({ ok: true }))
admin.get('/meta', (_req, res) =>
  res.json({ dealStages: DEAL_STAGES, dealTypes: DEAL_TYPES, customerStatuses: CUSTOMER_STATUSES, expenseCategories: EXPENSE_CATEGORIES })
)
admin.use('/customers', customers)
admin.use('/deals', deals)
admin.use('/tasks', tasks)
admin.use('/ingredients', ingredients)
admin.use('/suppliers', suppliers)
admin.use('/stock-moves', movements)
admin.use('/purchases', purchases)
admin.use('/expenses', expenses)
admin.use('/coupons', coupons)
admin.use('/settings', settingsAdmin)
admin.use('/reports', reports)
admin.use('/policies', policiesAdmin)
admin.post('/uploads', customCakeUpload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Please select an image to upload.' })
  res.status(201).json({ url: `/uploads/${req.file.filename}` })
})
admin.get('/reviews', (_req, res) => res.json(readDb().reviews || []))
admin.patch('/reviews/:id', (req, res) => {
  const db = readDb()
  const r = (db.reviews || []).find((x) => x.id === Number(req.params.id))
  if (!r) return res.status(404).json({ error: 'Review not found.' })
  const b = req.body || {}
  if (b.hidden !== undefined) r.hidden = !!b.hidden
  if (b.reply !== undefined) r.reply = String(b.reply).trim().slice(0, 400)
  if (b.name !== undefined && String(b.name).trim()) r.name = String(b.name).trim().slice(0, 60)
  if (b.role !== undefined) r.role = String(b.role).trim().slice(0, 60) || 'Balotra customer'
  if (b.text !== undefined && String(b.text).trim().length >= 5) r.text = String(b.text).trim().slice(0, 400)
  if (b.rating !== undefined) r.rating = Math.min(5, Math.max(1, Math.round(Number(b.rating) || 5)))
  writeDb(db)
  res.json(r)
})
admin.delete('/reviews/:id', (req, res) => {
  const db = readDb()
  const id = Number(req.params.id)
  const idx = (db.reviews || []).findIndex((r) => r.id === id)
  if (idx === -1) return res.status(404).json({ error: 'Review not found.' })
  db.reviews.splice(idx, 1)
  writeDb(db)
  res.json({ ok: true })
})
app.use('/api/admin', admin)

app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }))

mountSeo(app) // robots.txt, sitemap.xml, llms.txt, manifest, admin + website with SEO meta

app.use((err, _req, res, _next) => {
  console.error(err)
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' })
})

const server = http.createServer(app)
const io = new SocketServer(server, { cors: corsOptions })
app.set('io', io)

process.on('uncaughtException', (err) => console.error('[uncaughtException]', err))
process.on('unhandledRejection', (err) => console.error('[unhandledRejection]', err))

server.listen(PORT, () => {
  console.log(`Radhe Krishna Bakery backend running at http://localhost:${PORT}`)
  if (!process.env.ADMIN_PASSWORD) console.log('Admin login password: admin123 (set ADMIN_PASSWORD or change it in Settings)')
})
