import express from 'express'
import multer from 'multer'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { readDb, writeDb, uniqueSlug } from '../data/store.js'
import { requireAdmin, isAdminReq } from '../middleware/auth.js'

// Cost price is internal; the public API never exposes it
const publicView = (p) => { const { costPrice, ...rest } = p; return rest }

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const UPLOADS_DIR = path.join(__dirname, '..', 'uploads')
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true })
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || '.jpg'
    const safe = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`
    cb(null, safe)
  },
})

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
})

const router = express.Router()

const VALID_CATS = new Set(['cakes', 'pastries', 'breads', 'cookies', 'snacks'])

function parseBool(val, fallback = true) {
  if (typeof val === 'boolean') return val
  if (val === 'true' || val === '1') return true
  if (val === 'false' || val === '0') return false
  return fallback
}

// '' or 'null' means "don't track stock"; otherwise a whole number >= 0
function parseStock(val, fallback) {
  if (val === undefined) return fallback
  if (val === '' || val === null || val === 'null') return null
  const n = Math.round(Number(val))
  return Number.isFinite(n) && n >= 0 ? n : fallback
}

// GET /api/products
router.get('/', (req, res) => {
  const { cat, q } = req.query
  const db = readDb()
  let items = db.products

  if (cat && cat !== 'all') {
    items = items.filter((p) => p.cat === cat)
  }
  if (q && String(q).trim()) {
    const term = String(q).trim().toLowerCase()
    items = items.filter(
      (p) =>
        p.name.toLowerCase().includes(term) ||
        (p.desc && p.desc.toLowerCase().includes(term)) ||
        (p.tag && p.tag.toLowerCase().includes(term))
    )
  }

  res.json(isAdminReq(req) ? items : items.map(publicView))
})

// GET /api/products/by-slug/:slug  (public, used by product pages and share links)
router.get('/by-slug/:slug', (req, res) => {
  const db = readDb()
  const p = db.products.find((x) => x.slug === req.params.slug)
  if (!p || p.available === false) return res.status(404).json({ error: 'Product not found.' })
  res.json(isAdminReq(req) ? p : publicView(p))
})

// POST /api/products
router.post('/', requireAdmin, upload.single('image'), (req, res) => {
  const { name, cat, price, unit, img, tag, eggless, rating, desc, stock, available, costPrice, serves, shelfLife, ingredients, allergens } = req.body

  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'Product name is required.' })
  }
  const numPrice = Number(price)
  if (!Number.isFinite(numPrice) || numPrice <= 0) {
    return res.status(400).json({ error: 'Valid positive price is required.' })
  }
  const category = VALID_CATS.has(cat) ? cat : 'cakes'

  const imageUrl = req.file
    ? `/uploads/${req.file.filename}`
    : (img && String(img).trim()) ||
      'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=800&q=80'

  const db = readDb()
  const newProduct = {
    id: db.nextProductId++,
    name: String(name).trim(),
    cat: category,
    price: Math.round(numPrice),
    unit: (unit && String(unit).trim()) || 'per piece',
    img: imageUrl,
    tag: (tag && String(tag).trim()) || 'Freshly Baked',
    eggless: parseBool(eggless, true),
    rating: Number(rating) > 0 && Number(rating) <= 5 ? Number(rating) : 4.8,
    desc: (desc && String(desc).trim()) || 'Freshly baked at Radhe Krishna Bakery.',
    stock: parseStock(stock, null),
    available: parseBool(available, true),
    costPrice: Math.max(0, Math.round(Number(costPrice) || 0)),
    serves: String(serves || '').trim(),
    shelfLife: String(shelfLife || '').trim(),
    ingredients: String(ingredients || '').trim(),
    allergens: String(allergens || '').trim(),
    slug: uniqueSlug(String(name), new Set(db.products.map((p) => p.slug)), db.nextProductId - 1),
  }

  db.products.unshift(newProduct)
  writeDb(db)

  res.status(201).json(newProduct)
})

// PUT /api/products/:id
router.put('/:id', requireAdmin, upload.single('image'), (req, res) => {
  const id = Number(req.params.id)
  const db = readDb()
  const idx = db.products.findIndex((p) => p.id === id)
  if (idx === -1) {
    return res.status(404).json({ error: 'Product not found.' })
  }

  const existing = db.products[idx]
  const { name, cat, price, unit, img, tag, eggless, rating, desc, stock, available, costPrice, serves, shelfLife, ingredients, allergens } = req.body

  const updated = {
    ...existing,
    name: name !== undefined && String(name).trim() ? String(name).trim() : existing.name,
    cat: cat !== undefined && VALID_CATS.has(cat) ? cat : existing.cat,
    price:
      price !== undefined && Number.isFinite(Number(price)) && Number(price) > 0
        ? Math.round(Number(price))
        : existing.price,
    unit: unit !== undefined && String(unit).trim() ? String(unit).trim() : existing.unit,
    img: req.file
      ? `/uploads/${req.file.filename}`
      : img !== undefined && String(img).trim()
        ? String(img).trim()
        : existing.img,
    tag: tag !== undefined ? String(tag).trim() : existing.tag,
    eggless: eggless !== undefined ? parseBool(eggless, existing.eggless) : existing.eggless,
    rating:
      rating !== undefined && Number(rating) > 0 && Number(rating) <= 5
        ? Number(rating)
        : existing.rating,
    desc: desc !== undefined ? String(desc).trim() : existing.desc,
    stock: stock !== undefined ? parseStock(stock, existing.stock) : existing.stock,
    available: available !== undefined ? parseBool(available, existing.available) : existing.available,
    costPrice:
      costPrice !== undefined ? Math.max(0, Math.round(Number(costPrice) || 0)) : existing.costPrice,
    serves: serves !== undefined ? String(serves).trim() : existing.serves || '',
    shelfLife: shelfLife !== undefined ? String(shelfLife).trim() : existing.shelfLife || '',
    ingredients: ingredients !== undefined ? String(ingredients).trim() : existing.ingredients || '',
    allergens: allergens !== undefined ? String(allergens).trim() : existing.allergens || '',
    slug: existing.slug, // never change: shared links must keep working
  }

  db.products[idx] = updated
  writeDb(db)

  res.json(updated)
})

// DELETE /api/products/:id
router.delete('/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id)
  const db = readDb()
  const idx = db.products.findIndex((p) => p.id === id)
  if (idx === -1) {
    return res.status(404).json({ error: 'Product not found.' })
  }

  const [removed] = db.products.splice(idx, 1)
  writeDb(db)
  res.json({ ok: true, deleted: removed })
})

export default router
