import express from 'express'
import { readDb, writeDb } from '../data/store.js'

const router = express.Router()

export const ORDER_STATUSES = [
  'Pending',
  'Confirmed',
  'Baking',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
]

// GET /api/orders
router.get('/', (req, res) => {
  const { status, q } = req.query
  const db = readDb()
  let orders = [...db.orders]

  if (status && status !== 'All') {
    orders = orders.filter((o) => o.status === status)
  }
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

// POST /api/orders — Cash on Delivery (COD) only
router.post('/', (req, res) => {
  const { customer, items, notes } = req.body

  if (!customer || !String(customer.name || '').trim()) {
    return res.status(400).json({ error: 'Customer name is required.' })
  }
  if (!String(customer.phone || '').trim() || String(customer.phone).trim().length < 7) {
    return res.status(400).json({ error: 'Valid phone number is required.' })
  }
  if (!String(customer.address || '').trim()) {
    return res.status(400).json({ error: 'Delivery address is required.' })
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Order must contain at least one item.' })
  }

  const db = readDb()
  const normalizedItems = items.map((item) => {
    const qty = Math.max(1, Math.round(Number(item.qty) || 1))
    // Look up authoritative price for catalog items; allow custom cake items with valid positive price
    const catalogProduct =
      item.id && !String(item.id).startsWith('custom-')
        ? db.products.find((p) => p.id === Number(item.id))
        : null

    const unitPrice = catalogProduct
      ? catalogProduct.price
      : Math.max(1, Math.round(Number(item.price) || 0))

    return {
      id: item.id,
      name: catalogProduct ? catalogProduct.name : String(item.name || 'Custom Item'),
      unit: catalogProduct ? catalogProduct.unit : String(item.unit || 'custom'),
      img: catalogProduct ? catalogProduct.img : item.img || '',
      price: unitPrice,
      qty,
      lineTotal: unitPrice * qty,
      customDetails: item.customDetails || null,
    }
  })

  const subtotal = normalizedItems.reduce((sum, i) => sum + i.lineTotal, 0)
  const deliveryFee = subtotal >= 499 ? 0 : 40
  const total = subtotal + deliveryFee

  const orderNumber = `RKB-${db.nextOrderSeq++}`
  const newOrder = {
    id: orderNumber,
    orderNumber,
    customer: {
      name: String(customer.name).trim(),
      phone: String(customer.phone).trim(),
      address: String(customer.address).trim(),
    },
    items: normalizedItems,
    subtotal,
    deliveryFee,
    total,
    paymentMethod: 'COD',
    paymentLabel: 'Cash on Delivery (COD)',
    notes: notes ? String(notes).trim() : '',
    status: 'Pending',
    createdAt: new Date().toISOString(),
  }

  db.orders.unshift(newOrder)
  writeDb(db)

  res.status(201).json(newOrder)
})

// PATCH /api/orders/:id/status
router.patch('/:id/status', (req, res) => {
  const { id } = req.params
  const { status } = req.body

  if (!ORDER_STATUSES.includes(status)) {
    return res.status(400).json({ error: `Invalid status. Allowed: ${ORDER_STATUSES.join(', ')}` })
  }

  const db = readDb()
  const order = db.orders.find((o) => o.id === id || o.orderNumber === id)
  if (!order) {
    return res.status(404).json({ error: 'Order not found.' })
  }

  order.status = status
  order.updatedAt = new Date().toISOString()
  writeDb(db)

  res.json(order)
})

// DELETE /api/orders/:id
router.delete('/:id', (req, res) => {
  const { id } = req.params
  const db = readDb()
  const idx = db.orders.findIndex((o) => o.id === id || o.orderNumber === id)
  if (idx === -1) {
    return res.status(404).json({ error: 'Order not found.' })
  }

  const [removed] = db.orders.splice(idx, 1)
  writeDb(db)
  res.json({ ok: true, deleted: removed })
})

export default router
