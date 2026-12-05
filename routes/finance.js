import express from 'express'
import { readDb, writeDb, publicSettings } from '../data/store.js'
import { hashPassword, checkPassword } from '../middleware/auth.js'
import { crud, str, num, bool } from './crud.js'

export const EXPENSE_CATEGORIES = ['Ingredients', 'Rent', 'Salary', 'Electricity', 'Gas / Fuel', 'Packaging', 'Delivery', 'Marketing', 'Maintenance', 'Other']

export const expenses = crud('expenses', {
  search: ['title', 'category', 'note'],
  filters: ['category'],
  sort: (a, b) => String(b.date || '').localeCompare(String(a.date || '')) || b.id - a.id,
  sanitize(b, existing) {
    const title = str(b.title, existing?.title)
    const amount = num(b.amount, existing?.amount)
    if (!title) return { error: 'Expense title is required.' }
    if (!(amount > 0)) return { error: 'Enter an amount above 0.' }
    return {
      data: {
        title, amount: Math.round(amount),
        category: EXPENSE_CATEGORIES.includes(b.category) ? b.category : existing?.category || 'Other',
        date: str(b.date, existing?.date) || new Date().toISOString().slice(0, 10),
        note: str(b.note, existing?.note), ref: existing?.ref || null,
      },
    }
  },
})

export const coupons = crud('coupons', {
  search: ['code'],
  sanitize(b, existing, db) {
    const code = str(b.code, existing?.code).toUpperCase().replace(/\s+/g, '')
    if (!code) return { error: 'Coupon code is required.' }
    if (db.coupons.some((c) => c.id !== existing?.id && c.code === code)) return { error: 'That coupon code already exists.' }
    const type = b.type === 'flat' ? 'flat' : b.type === 'percent' ? 'percent' : existing?.type || 'percent'
    const value = num(b.value, existing?.value)
    if (!(value > 0) || (type === 'percent' && value > 100)) return { error: 'Enter a valid discount value.' }
    return {
      data: {
        code, type, value, minOrder: Math.max(0, num(b.minOrder, existing?.minOrder || 0)),
        maxDiscount: Math.max(0, num(b.maxDiscount, existing?.maxDiscount || 0)),
        active: bool(b.active, existing?.active ?? true), expiresAt: str(b.expiresAt, existing?.expiresAt),
        usedCount: existing?.usedCount || 0,
        showOnSite: bool(b.showOnSite, existing?.showOnSite ?? true),
        description: str(b.description, existing?.description),
      },
    }
  },
})

/** Pure helper shared with the orders route. Returns { discount } or { error }. */
export function applyCoupon(db, code, subtotal) {
  const c = db.coupons.find((x) => x.code === str(code).toUpperCase())
  if (!c || !c.active) return { error: 'Invalid or inactive coupon code.' }
  if (c.expiresAt && new Date(c.expiresAt + 'T23:59:59') < new Date()) return { error: 'This coupon has expired.' }
  if (subtotal < c.minOrder) return { error: `Add items worth ₹${c.minOrder} or more to use ${c.code}.` }
  let discount = c.type === 'percent' ? Math.round((subtotal * c.value) / 100) : c.value
  if (c.type === 'percent' && c.maxDiscount > 0) discount = Math.min(discount, c.maxDiscount)
  discount = Math.min(discount, subtotal)
  return { coupon: c, discount }
}

const couponLabel = (c) => `${c.type === 'percent' ? `${c.value}% OFF` : `₹${c.value} OFF`}${c.minOrder ? ` on orders above ₹${c.minOrder}` : ''}`

// Public: validate a coupon from the cart
export const couponPublic = express.Router()
// Public: offers shown in the website's promo strip
couponPublic.get('/public', (_req, res) => {
  const now = new Date()
  res.json(
    readDb().coupons
      .filter((c) => c.active && c.showOnSite !== false && (!c.expiresAt || new Date(c.expiresAt + 'T23:59:59') >= now))
      .map((c) => ({ code: c.code, label: couponLabel(c), description: c.description || '' }))
  )
})
couponPublic.post('/validate', (req, res) => {
  const out = applyCoupon(readDb(), req.body?.code, num(req.body?.subtotal))
  if (out.error) return res.status(400).json({ error: out.error })
  res.json({ code: out.coupon.code, discount: out.discount })
})

// Settings
export const settingsPublic = express.Router()
settingsPublic.get('/', (_req, res) => res.json(publicSettings(readDb())))

export const settingsAdmin = express.Router()
settingsAdmin.get('/', (_req, res) => {
  const { authSecret, ...rest } = readDb().settings
  res.json(rest)
})
settingsAdmin.put('/', (req, res) => {
  const db = readDb()
  const b = req.body || {}
  const s = db.settings
  for (const k of ['businessName', 'phone', 'whatsapp', 'email', 'address', 'closedMessage']) {
    if (b[k] !== undefined) s[k] = str(b[k])
  }
  if (b.deliveryFee !== undefined) s.deliveryFee = Math.max(0, num(b.deliveryFee, s.deliveryFee))
  if (b.freeDeliveryMin !== undefined) s.freeDeliveryMin = Math.max(0, num(b.freeDeliveryMin, s.freeDeliveryMin))
  for (const k of ['city', 'state', 'pincode', 'lat', 'lng', 'weekdayOpen', 'weekdayClose', 'sundayOpen', 'sundayClose', 'instagram', 'facebook', 'fssai', 'gstin', 'siteUrl', 'googleBusinessUrl', 'justdialUrl', 'zomatoUrl', 'swiggyUrl']) {
    if (b[k] !== undefined) s[k] = str(b[k])
  }
  // Search Console / Bing verification: keep only the token, even if the whole <meta> tag is pasted
  for (const k of ['googleVerification', 'bingVerification']) {
    if (b[k] !== undefined) s[k] = (str(b[k]).match(/content=["']([^"']+)/)?.[1] || str(b[k])).replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 100)
  }
  if (b.foundedYear !== undefined) s.foundedYear = Math.min(new Date().getFullYear(), Math.max(1900, Math.round(num(b.foundedYear, s.foundedYear))))
  if (b.lowStockAlertDefault !== undefined) s.lowStockAlertDefault = Math.max(0, num(b.lowStockAlertDefault, 5))
  if (b.acceptingOrders !== undefined) s.acceptingOrders = bool(b.acceptingOrders, true)
  if (b.orderWindowEnabled !== undefined) s.orderWindowEnabled = bool(b.orderWindowEnabled, false)
  if (b.topbarText !== undefined) s.topbarText = str(b.topbarText, '').slice(0, 180)
  if (b.showTopbarOffers !== undefined) s.showTopbarOffers = bool(b.showTopbarOffers, true)
  if (b.siteContent && typeof b.siteContent === 'object') {
    const sc = b.siteContent
    const prev = s.siteContent || {}
    s.siteContent = {
      ...prev,
      heroHindi: str(sc.heroHindi, prev.heroHindi).slice(0, 80),
      heroLead: str(sc.heroLead, prev.heroLead).slice(0, 320),
      heroRating: str(sc.heroRating, prev.heroRating || '4.9').slice(0, 10),
      heroOccasions: Array.isArray(sc.heroOccasions) ? sc.heroOccasions.map((x) => str(x)).filter(Boolean).slice(0, 12) : prev.heroOccasions || [],
      marqueeItems: Array.isArray(sc.marqueeItems) ? sc.marqueeItems.map((x) => str(x)).filter(Boolean).slice(0, 16) : prev.marqueeItems || [],
      collectionsEyebrow: str(sc.collectionsEyebrow, prev.collectionsEyebrow).slice(0, 60),
      collectionsTitle: str(sc.collectionsTitle, prev.collectionsTitle).slice(0, 100),
      menuEyebrow: str(sc.menuEyebrow, prev.menuEyebrow).slice(0, 60),
      menuTitle: str(sc.menuTitle, prev.menuTitle).slice(0, 100),
      menuSubtitle: str(sc.menuSubtitle, prev.menuSubtitle).slice(0, 220),
      customTeaserEyebrow: str(sc.customTeaserEyebrow, prev.customTeaserEyebrow).slice(0, 60),
      customTeaserTitle: str(sc.customTeaserTitle, prev.customTeaserTitle).slice(0, 100),
      customTeaserText: str(sc.customTeaserText, prev.customTeaserText).slice(0, 320),
      footerTagline: str(sc.footerTagline, prev.footerTagline).slice(0, 240),
      storyImg1: str(sc.storyImg1, prev.storyImg1).slice(0, 400),
      storyImg2: str(sc.storyImg2, prev.storyImg2).slice(0, 400),
      storyHeadline: str(sc.storyHeadline, prev.storyHeadline).slice(0, 120),
      storyP1: str(sc.storyP1, prev.storyP1).slice(0, 600),
      storyP2: str(sc.storyP2, prev.storyP2).slice(0, 600),
      storyYears: str(sc.storyYears, prev.storyYears || '16+').slice(0, 16),
      statCustomers: Math.max(0, Math.round(num(sc.statCustomers, prev.statCustomers ?? 10000))),
      statRecipes: Math.max(0, Math.round(num(sc.statRecipes, prev.statRecipes ?? 120))),
      statCakes: Math.max(0, Math.round(num(sc.statCakes, prev.statCakes ?? 25000))),
      highlights: Array.isArray(sc.highlights)
        ? sc.highlights.slice(0, 4).map((h) => ({ title: str(h?.title).slice(0, 60), text: str(h?.text).slice(0, 160) }))
        : prev.highlights || [],
      gallery: Array.isArray(sc.gallery)
        ? sc.gallery.map((g) => str(g)).filter(Boolean).slice(0, 12)
        : prev.gallery || [],
    }
  }
  if (b.customStudio && typeof b.customStudio === 'object') {
    const cs = b.customStudio
    s.customStudio = {
      occasions: Array.isArray(cs.occasions) ? cs.occasions.map((x) => str(x)).filter(Boolean).slice(0, 20) : s.customStudio?.occasions || [],
      flavours: Array.isArray(cs.flavours) ? cs.flavours.filter((f) => str(f?.label)).slice(0, 20).map((f) => ({
        id: str(f.id || f.label).toLowerCase().replace(/[^a-z0-9]+/g, ''),
        label: str(f.label).slice(0, 60),
        add: Math.max(0, Math.round(num(f.add, 0))),
      })) : s.customStudio?.flavours || [],
      weights: Array.isArray(cs.weights) ? cs.weights.filter((w) => Number(w?.kg) > 0).slice(0, 10).map((w) => ({
        kg: Number(w.kg),
        base: Math.max(1, Math.round(num(w.base, 500))),
      })) : s.customStudio?.weights || [],
    }
  }
  if (b.orderStartTime !== undefined) s.orderStartTime = str(b.orderStartTime, '07:00').slice(0, 5)
  if (b.orderEndTime !== undefined) s.orderEndTime = str(b.orderEndTime, '22:00').slice(0, 5)
  if (Array.isArray(b.timeRules)) {
    s.timeRules = b.timeRules.slice(0, 12).map((r) => ({
      label: str(r?.label, 'Slot').slice(0, 60),
      from: str(r?.from, '07:00').slice(0, 5),
      to: str(r?.to, '22:00').slice(0, 5),
      waitText: str(r?.waitText, '30–45 mins').slice(0, 80),
      accepting: bool(r?.accepting, true),
    }))
  }
  writeDb(db)
  const { authSecret, ...rest } = s
  res.json(rest)
})
settingsAdmin.post('/password', (req, res) => {
  const { current, next } = req.body || {}
  if (!checkPassword(current)) return res.status(400).json({ error: 'Current password is wrong.' })
  if (String(next || '').length < 6) return res.status(400).json({ error: 'New password must be at least 6 characters.' })
  const db = readDb()
  db.admin = { ...db.admin, passwordHash: hashPassword(next) }
  writeDb(db)
  res.json({ ok: true })
})

// Reports / dashboard
export const reports = express.Router()
reports.get('/summary', (req, res) => {
  const db = readDb()
  const days = Math.min(365, Math.max(1, Number(req.query.days) || 30))
  const since = new Date(); since.setHours(0, 0, 0, 0); since.setDate(since.getDate() - (days - 1))
  const sinceIso = since.toISOString()
  const valid = db.orders.filter((o) => o.status !== 'Cancelled')
  const inRange = valid.filter((o) => o.createdAt >= sinceIso)

  const byDay = {}
  for (let i = 0; i < days; i++) {
    const d = new Date(since); d.setDate(since.getDate() + i)
    byDay[d.toLocaleDateString('en-CA')] = { date: d.toLocaleDateString('en-CA'), revenue: 0, orders: 0 }
  }
  for (const o of inRange) {
    const k = new Date(o.createdAt).toLocaleDateString('en-CA')
    if (byDay[k]) { byDay[k].revenue += o.total; byDay[k].orders += 1 }
  }

  const prod = {}
  const cat = {}
  let cogs = 0
  for (const o of inRange) {
    for (const it of o.items) {
      const p = db.products.find((x) => x.id === Number(it.id))
      const key = it.name
      prod[key] = prod[key] || { name: key, qty: 0, revenue: 0 }
      prod[key].qty += it.qty; prod[key].revenue += it.lineTotal
      const c = p?.cat || 'custom'
      cat[c] = (cat[c] || 0) + it.lineTotal
      cogs += (p?.costPrice || 0) * it.qty
    }
  }

  const exp = db.expenses.filter((e) => e.date >= since.toLocaleDateString('en-CA'))
  const expenseTotal = exp.reduce((s, e) => s + e.amount, 0)
  const expByCat = {}
  exp.forEach((e) => { expByCat[e.category] = (expByCat[e.category] || 0) + e.amount })
  const revenue = inRange.reduce((s, o) => s + o.total, 0)

  const today = new Date().toLocaleDateString('en-CA')
  const todayOrders = valid.filter((o) => new Date(o.createdAt).toLocaleDateString('en-CA') === today)
  const statusCount = {}
  db.orders.forEach((o) => { statusCount[o.status] = (statusCount[o.status] || 0) + 1 })

  res.json({
    days,
    revenue,
    orders: inRange.length,
    avgOrderValue: inRange.length ? Math.round(revenue / inRange.length) : 0,
    expenses: expenseTotal,
    cogs: Math.round(cogs),
    profit: revenue - expenseTotal,
    todayRevenue: todayOrders.reduce((s, o) => s + o.total, 0),
    todayOrders: todayOrders.length,
    pendingOrders: db.orders.filter((o) => o.status === 'Pending').length,
    codToCollect: db.orders.filter((o) => o.status !== 'Cancelled' && o.paymentStatus !== 'Paid').reduce((s, o) => s + o.total, 0),
    salesByDay: Object.values(byDay),
    topProducts: Object.values(prod).sort((a, b) => b.revenue - a.revenue).slice(0, 8),
    salesByCategory: Object.entries(cat).map(([name, revenue]) => ({ name, revenue })),
    expensesByCategory: Object.entries(expByCat).map(([name, amount]) => ({ name, amount })),
    statusCount,
    customers: db.customers.length,
    newCustomers: db.customers.filter((c) => c.createdAt >= sinceIso).length,
    openDeals: db.deals.filter((d) => !['Won', 'Lost'].includes(d.stage)).length,
    pipelineValue: db.deals.filter((d) => !['Won', 'Lost'].includes(d.stage)).reduce((s, d) => s + d.value, 0),
    wonValue: db.deals.filter((d) => d.stage === 'Won').reduce((s, d) => s + d.value, 0),
    lowStock: db.ingredients.filter((i) => i.stock <= i.reorderLevel).map((i) => ({ id: i.id, name: i.name, stock: i.stock, unit: i.unit, reorderLevel: i.reorderLevel })),
    lowStockProducts: db.products.filter((p) => p.stock !== null && p.stock <= 5).map((p) => ({ id: p.id, name: p.name, stock: p.stock })),
    tasksDue: db.tasks.filter((t) => !t.done && t.dueDate && t.dueDate <= today).length,
    inventoryValue: Math.round(db.ingredients.reduce((s, i) => s + i.stock * i.costPerUnit, 0)),
  })
})
