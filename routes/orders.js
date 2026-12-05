import express from 'express'
import crypto from 'node:crypto'
import { readDb, writeDb, publicSettings } from '../data/store.js'
import { requireAdmin, isAdminReq } from '../middleware/auth.js'
import { upsertCustomer } from './crm.js'
import { applyCoupon } from './finance.js'
import { digits } from './crud.js'
import { accountFromReq, customerOrderView } from './account.js'

const router = express.Router()

export const ORDER_STATUSES = ['Pending', 'Confirmed', 'Baking', 'Out for Delivery', 'Delivered', 'Cancelled']
const PAYMENT_STATUSES = ['Unpaid', 'Paid']

function restoreStock(db, order) {
  for (const it of order.items) {
    const p = db.products.find((x) => x.id === Number(it.id))
    if (p && p.stock !== null && p.stock !== undefined) p.stock += it.qty
  }
}

// ---------- Public ----------

function currentIstTime() {
  return new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour12: false, hour: '2-digit', minute: '2-digit' })
}

function inTimeRange(now, from, to) {
  if (!from || !to) return false
  if (from <= to) return now >= from && now < to
  return now >= from || now < to // overnight e.g. 22:00 -> 07:00
}

function matchTimeRule(settings) {
  const now = currentIstTime()
  const rules = Array.isArray(settings.timeRules) ? settings.timeRules : []
  return { now, rule: rules.find((r) => inTimeRange(now, r.from, r.to)) || null }
}

const BALOTRA_PINS = new Set(['344022', '344024', '344025'])
const OUTSIDE_CITIES = ['jodhpur', 'jaipur', 'barmer', 'udaipur', 'bikaner', 'ajmer', 'kota', 'pali', 'jaisalmer', 'delhi', 'mumbai', 'pune', 'bangalore', 'bengaluru', 'ahmedabad', 'surat', 'nagaur', 'sirohi', 'jalore', 'gurgaon', 'noida', 'hyderabad', 'chennai', 'kolkata']

export function validateBalotraAddress(addr) {
  const s = String(addr || '').trim()
  if (!s) return 'Delivery address is required.'
  const lower = s.toLowerCase()
  const outsideCity = OUTSIDE_CITIES.find((c) => new RegExp(`\\b${c}\\b`, 'i').test(lower))
  if (outsideCity) {
    return 'Sorry! We currently deliver only in Balotra, Rajasthan. Please enter a Balotra address or choose Pickup from shop.'
  }
  const pins = s.match(/\b\d{6}\b/g) || []
  if (pins.some((p) => !BALOTRA_PINS.has(p))) {
    return 'Sorry! Delivery is available only in Balotra, Rajasthan (PIN 344022 / 344024). Please choose Pickup from shop.'
  }
  return ''
}

const idempotencyCache = new Map() // key -> { order, at }
setInterval(() => {
  const cutoff = Date.now() - 10 * 60_000
  for (const [k, v] of idempotencyCache) if (v.at < cutoff) idempotencyCache.delete(k)
}, 60_000).unref()

// POST /api/orders — Cash on Delivery (COD) only
router.post('/', (req, res) => {
  const idemKey = String(req.get('Idempotency-Key') || req.body?.idempotencyKey || '').trim()
  if (idemKey && idempotencyCache.has(idemKey)) {
    return res.status(200).json(idempotencyCache.get(idemKey).order)
  }
  const { customer, items, notes, couponCode, fulfilment, deliveryDate, preferredTime } = req.body || {}
  const db = readDb()
  const settings = db.settings
  const { now, rule } = matchTimeRule(settings)

  const isStaff = isAdminReq(req)
  const isCounter = isStaff && Boolean(req.body?.counterSale)

  // Staff placing phone / walk-in orders from the admin panel bypass the closed switch
  if (!isStaff) {
    if (!settings.acceptingOrders) {
      return res.status(503).json({ error: settings.closedMessage || 'Orders are currently closed.' })
    }
    if (settings.orderWindowEnabled && !inTimeRange(now, settings.orderStartTime, settings.orderEndTime)) {
      return res.status(503).json({ error: `Online orders are accepted between ${settings.orderStartTime} and ${settings.orderEndTime}.` })
    }
    if (rule && rule.accepting === false) {
      return res.status(503).json({ error: rule.waitText || `Orders are paused during ${rule.label} (${rule.from}–${rule.to}).` })
    }
  }
  const custName = String(customer?.name || '').trim() || (isCounter ? 'Walk-in Customer' : '')
  const custPhone = String(customer?.phone || '').trim()
  if (!custName) {
    return res.status(400).json({ error: 'Customer name is required.' })
  }
  if (!isCounter && digits(custPhone).length < 10) {
    return res.status(400).json({ error: 'Please enter a valid 10-digit phone number.' })
  }
  const pickup = fulfilment === 'Pickup' || isCounter
  if (!pickup) {
    const addrErr = validateBalotraAddress(customer?.address)
    if (addrErr) return res.status(400).json({ error: addrErr })
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Order must contain at least one item.' })
  }

  // Total requested qty per catalog product (the same product can appear on several lines)
  const wanted = new Map()
  const normalizedItems = []
  for (const item of items) {
    const qty = Math.min(100, Math.max(1, Math.round(Number(item.qty) || 1)))
    const isCustom = !item.id || String(item.id).startsWith('custom-')
    const catalogProduct = isCustom ? null : db.products.find((p) => p.id === Number(item.id))
    if (!isCustom && !catalogProduct) {
      return res.status(400).json({ error: `"${item.name || 'An item'}" is no longer on the menu. Please refresh.` })
    }
    if (catalogProduct) {
      if (catalogProduct.available === false) {
        return res.status(400).json({ error: `Sorry, ${catalogProduct.name} is currently unavailable.` })
      }
      wanted.set(catalogProduct.id, (wanted.get(catalogProduct.id) || 0) + qty)
    }
    const unitPrice = catalogProduct ? catalogProduct.price : Math.max(1, Math.round(Number(item.price) || 0))
    normalizedItems.push({
      id: item.id,
      name: catalogProduct ? catalogProduct.name : String(item.name || 'Custom Item').slice(0, 120),
      unit: catalogProduct ? catalogProduct.unit : String(item.unit || 'custom'),
      img: catalogProduct ? catalogProduct.img : item.img || '',
      price: unitPrice,
      qty,
      lineTotal: unitPrice * qty,
      customDetails: item.customDetails || null,
    })
  }
  for (const [pid, qty] of wanted) {
    const p = db.products.find((x) => x.id === pid)
    if (p.stock !== null && p.stock !== undefined && p.stock < qty) {
      return res.status(400).json({
        error: p.stock === 0 ? `Sorry, ${p.name} is sold out.` : `Only ${p.stock} of ${p.name} left in stock.`,
      })
    }
  }

  const subtotal = normalizedItems.reduce((sum, i) => sum + i.lineTotal, 0)
  let discount = 0
  let appliedCoupon = null
  if (couponCode) {
    const out = applyCoupon(db, couponCode, subtotal)
    if (out.error) return res.status(400).json({ error: out.error })
    discount = out.discount
    appliedCoupon = out.coupon
  }
  const afterDiscount = subtotal - discount
  const deliveryFee = pickup || afterDiscount >= settings.freeDeliveryMin ? 0 : settings.deliveryFee
  const total = afterDiscount + deliveryFee

  // Reserve stock
  for (const [pid, qty] of wanted) {
    const p = db.products.find((x) => x.id === pid)
    if (p.stock !== null && p.stock !== undefined) p.stock -= qty
  }
  if (appliedCoupon) appliedCoupon.usedCount = (appliedCoupon.usedCount || 0) + 1

  const cust = digits(custPhone).length >= 10
    ? upsertCustomer(db, {
        name: custName, phone: custPhone, address: pickup ? '' : customer?.address,
        email: customer?.email, source: isCounter ? 'Shop Counter' : 'Website order', status: 'Customer',
      })
    : null

  const orderNumber = `RKB-${db.nextOrderSeq++}`
  const account = accountFromReq(req)
  const reqPayMethod = isStaff && ['Cash', 'UPI', 'COD'].includes(req.body?.paymentMethod) ? req.body.paymentMethod : 'COD'
  const reqPayStatus = isStaff && PAYMENT_STATUSES.includes(req.body?.paymentStatus) ? req.body.paymentStatus : 'Unpaid'
  const reqStatus = isStaff && ORDER_STATUSES.includes(req.body?.status) ? req.body.status : 'Pending'
  const payLabel = reqPayMethod === 'UPI' ? 'Paid at Shop (UPI)' : reqPayMethod === 'Cash' ? 'Paid at Shop (Cash)' : 'Cash on Delivery (COD)'

  const newOrder = {
    id: orderNumber,
    orderNumber,
    // secret that lets this device reopen the receipt forever, even without an account
    receiptKey: crypto.randomBytes(12).toString('hex'),
    accountId: account ? account.id : null,
    customerId: cust ? cust.id : null,
    customer: {
      name: custName,
      phone: custPhone || 'Counter Sale',
      address: isCounter ? 'Shop Counter Sale' : pickup ? 'Self pickup from bakery' : String(customer.address).trim(),
    },
    items: normalizedItems,
    subtotal,
    discount,
    couponCode: appliedCoupon?.code || '',
    deliveryFee,
    total,
    fulfilment: isCounter ? 'Counter' : pickup ? 'Pickup' : 'Delivery',
    deliveryDate: deliveryDate ? String(deliveryDate).slice(0, 10) : '',
    preferredTime: preferredTime ? String(preferredTime).trim().slice(0, 120) : '',
    estimatedWait: isCounter ? '' : (rule?.waitText || ''),
    paymentMethod: reqPayMethod,
    paymentLabel: payLabel,
    paymentStatus: reqPayStatus,
    notes: notes ? String(notes).trim().slice(0, 500) : '',
    internalNotes: '',
    status: reqStatus,
    createdAt: new Date().toISOString(),
  }

  db.orders.unshift(newOrder)
  writeDb(db)
  const view = customerOrderView(newOrder)
  if (idemKey) idempotencyCache.set(idemKey, { order: view, at: Date.now() })
  req.app.get('io')?.emit('order:created', { orderNumber: newOrder.orderNumber, status: newOrder.status, total: newOrder.total })
  res.status(201).json(view)
})

// GET /api/orders/track?orderNumber=RKB-1001  OR  ?name=...&phone=...
router.get('/track', (req, res) => {
  const num = String(req.query.orderNumber || '').trim().toUpperCase()
  const name = String(req.query.name || '').trim().toLowerCase()
  const phone = digits(req.query.phone)
  const db = readDb()

  const serialize = (order) => ({
    orderNumber: order.orderNumber, status: order.status, total: order.total, createdAt: order.createdAt,
    fulfilment: order.fulfilment, deliveryDate: order.deliveryDate, paymentStatus: order.paymentStatus,
    customerName: order.customer?.name,
    items: order.items.map((i) => ({ name: i.name, qty: i.qty })),
  })

  if (num) {
    const order = db.orders.find((o) => o.orderNumber === num && (!phone || digits(o.customer.phone) === phone))
    if (!order) return res.status(404).json({ error: 'No order found with that Order ID.' })
    return res.json(serialize(order))
  }

  if (name && phone) {
    const matches = db.orders.filter(
      (o) => digits(o.customer.phone) === phone && String(o.customer.name || '').toLowerCase().includes(name)
    )
    if (!matches.length) return res.status(404).json({ error: 'No orders found for that name and mobile number.' })
    return res.json({ orders: matches.slice(0, 10).map(serialize) })
  }

  return res.status(400).json({ error: 'Enter an Order ID, or your name and mobile number.' })
})

// GET /api/orders/receipt/RKB-1001?key=...  — full bill for the receipt page (key, or the owning account)
router.get('/receipt/:num', (req, res) => {
  const num = String(req.params.num || '').trim().toUpperCase()
  const order = readDb().orders.find((o) => o.orderNumber === num)
  const acc = accountFromReq(req)
  const key = String(req.query.key || '')
  const ok = order && ((key && order.receiptKey && key.length === order.receiptKey.length
    && crypto.timingSafeEqual(Buffer.from(key), Buffer.from(order.receiptKey))) || (acc && order.accountId === acc.id))
  if (!ok) return res.status(404).json({ error: 'Receipt not found.' })
  res.json(customerOrderView(order))
})

router.get('/settings', (_req, res) => res.json(publicSettings(readDb())))

// ---------- Admin ----------

// GET /api/orders
router.get('/', requireAdmin, (req, res) => {
  const { status, q, payment, from, to } = req.query
  const db = readDb()
  let orders = [...db.orders]

  if (status && status !== 'All') orders = orders.filter((o) => o.status === status)
  if (payment && payment !== 'All') orders = orders.filter((o) => o.paymentStatus === payment)
  if (from) orders = orders.filter((o) => o.createdAt.slice(0, 10) >= from)
  if (to) orders = orders.filter((o) => o.createdAt.slice(0, 10) <= to)
  if (q && String(q).trim()) {
    const term = String(q).trim().toLowerCase()
    orders = orders.filter(
      (o) =>
        o.orderNumber.toLowerCase().includes(term) ||
        o.customer.name.toLowerCase().includes(term) ||
        o.customer.phone.toLowerCase().includes(term)
    )
  }
  res.json(orders)
})

// PATCH /api/orders/:id/status
router.patch('/:id/status', requireAdmin, (req, res) => {
  const { status } = req.body || {}
  if (!ORDER_STATUSES.includes(status)) {
    return res.status(400).json({ error: `Invalid status. Allowed: ${ORDER_STATUSES.join(', ')}` })
  }
  const db = readDb()
  const order = db.orders.find((o) => o.id === req.params.id || o.orderNumber === req.params.id)
  if (!order) return res.status(404).json({ error: 'Order not found.' })

  if (status === 'Cancelled' && order.status !== 'Cancelled') restoreStock(db, order)
  if (order.status === 'Cancelled' && status !== 'Cancelled') {
    // un-cancelling re-reserves stock
    for (const it of order.items) {
      const p = db.products.find((x) => x.id === Number(it.id))
      if (p && p.stock !== null && p.stock !== undefined) p.stock = Math.max(0, p.stock - it.qty)
    }
  }
  order.status = status
  if (status === 'Delivered') { order.paymentStatus = 'Paid'; order.paidAt = order.paidAt || new Date().toISOString() }
  order.updatedAt = new Date().toISOString()
  writeDb(db)
  res.json(order)
})

// PATCH /api/orders/:id — payment status, internal notes, delivery date
router.patch('/:id', requireAdmin, (req, res) => {
  const db = readDb()
  const order = db.orders.find((o) => o.id === req.params.id || o.orderNumber === req.params.id)
  if (!order) return res.status(404).json({ error: 'Order not found.' })
  const { paymentStatus, internalNotes, deliveryDate } = req.body || {}
  if (paymentStatus !== undefined) {
    if (!PAYMENT_STATUSES.includes(paymentStatus)) return res.status(400).json({ error: 'Invalid payment status.' })
    order.paymentStatus = paymentStatus
    order.paidAt = paymentStatus === 'Paid' ? new Date().toISOString() : null
  }
  if (internalNotes !== undefined) order.internalNotes = String(internalNotes).slice(0, 1000)
  if (deliveryDate !== undefined) order.deliveryDate = String(deliveryDate).slice(0, 10)
  order.updatedAt = new Date().toISOString()
  writeDb(db)
  res.json(order)
})

// DELETE /api/orders/:id
router.delete('/:id', requireAdmin, (req, res) => {
  const db = readDb()
  const idx = db.orders.findIndex((o) => o.id === req.params.id || o.orderNumber === req.params.id)
  if (idx === -1) return res.status(404).json({ error: 'Order not found.' })
  const [removed] = db.orders.splice(idx, 1)
  if (removed.status !== 'Cancelled') restoreStock(db, removed)
  writeDb(db)
  res.json({ ok: true, deleted: removed })
})

export default router
