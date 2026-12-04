import express from 'express'
import { readDb, writeDb, nextId } from '../data/store.js'
import { crud, str, num } from './crud.js'

export function logMove(db, { ingredientId, type, qty, note, ref }) {
  db.stockMoves.unshift({
    id: nextId(db, 'stockMoves'), ingredientId, type, qty, note: str(note), ref: ref || null,
    createdAt: new Date().toISOString(),
  })
  if (db.stockMoves.length > 2000) db.stockMoves.length = 2000
}

const decorateIngredient = (i, db) => {
  const sup = db.suppliers.find((s) => s.id === i.supplierId)
  return {
    ...i,
    supplierName: sup?.name || '',
    stockValue: Math.round(i.stock * i.costPerUnit),
    status: i.stock <= 0 ? 'Out of stock' : i.stock <= i.reorderLevel ? 'Low stock' : 'In stock',
  }
}

export const ingredients = crud('ingredients', {
  search: ['name', 'category'],
  filters: ['category'],
  sort: (a, b) => a.name.localeCompare(b.name),
  decorate: decorateIngredient,
  sanitize(b, existing) {
    const name = str(b.name, existing?.name)
    if (!name) return { error: 'Ingredient name is required.' }
    return {
      data: {
        name, unit: str(b.unit, existing?.unit || 'kg'), category: str(b.category, existing?.category || 'General'),
        // stock itself is changed through /adjust so every change is logged; allow initial value on create
        stock: existing ? existing.stock : Math.max(0, num(b.stock, 0)),
        reorderLevel: Math.max(0, num(b.reorderLevel, existing?.reorderLevel ?? 5)),
        costPerUnit: Math.max(0, num(b.costPerUnit, existing?.costPerUnit ?? 0)),
        supplierId: b.supplierId !== undefined ? (b.supplierId ? Number(b.supplierId) : null) : existing?.supplierId ?? null,
      },
    }
  },
})

ingredients.post('/:id/adjust', (req, res) => {
  const db = readDb()
  const ing = db.ingredients.find((i) => String(i.id) === req.params.id)
  if (!ing) return res.status(404).json({ error: 'Not found.' })
  const type = str(req.body?.type)
  const qty = num(req.body?.qty, NaN)
  if (!['in', 'out', 'waste', 'set'].includes(type)) return res.status(400).json({ error: 'Invalid adjustment type.' })
  if (!Number.isFinite(qty) || qty < 0 || (type !== 'set' && qty === 0)) {
    return res.status(400).json({ error: 'Enter a valid quantity.' })
  }
  const before = ing.stock
  if (type === 'in') ing.stock = before + qty
  else if (type === 'set') ing.stock = qty
  else ing.stock = Math.max(0, before - qty)
  ing.stock = Math.round(ing.stock * 1000) / 1000
  logMove(db, { ingredientId: ing.id, type, qty: type === 'set' ? ing.stock - before : qty, note: req.body?.note })
  writeDb(db)
  res.json(decorateIngredient(ing, db))
})

export const suppliers = crud('suppliers', {
  search: ['name', 'phone', 'category'],
  sort: (a, b) => a.name.localeCompare(b.name),
  decorate: (s, db) => ({
    ...s,
    ingredientsCount: db.ingredients.filter((i) => i.supplierId === s.id).length,
    totalPurchased: db.purchases.filter((p) => p.supplierId === s.id).reduce((t, p) => t + p.total, 0),
  }),
  sanitize(b, existing) {
    const name = str(b.name, existing?.name)
    if (!name) return { error: 'Supplier name is required.' }
    return {
      data: {
        name, phone: str(b.phone, existing?.phone), email: str(b.email, existing?.email),
        category: str(b.category, existing?.category), address: str(b.address, existing?.address),
        notes: str(b.notes, existing?.notes),
      },
    }
  },
  onDelete(s, db) {
    db.ingredients.forEach((i) => { if (i.supplierId === s.id) i.supplierId = null })
  },
})

export const movements = express.Router()
movements.get('/', (req, res) => {
  const db = readDb()
  let list = db.stockMoves
  if (req.query.ingredientId) list = list.filter((m) => String(m.ingredientId) === req.query.ingredientId)
  res.json(
    list.slice(0, 300).map((m) => ({
      ...m, ingredientName: db.ingredients.find((i) => i.id === m.ingredientId)?.name || '(deleted)',
      unit: db.ingredients.find((i) => i.id === m.ingredientId)?.unit || '',
    }))
  )
})

// Purchases: receiving stock from a supplier. Increases stock, logs movements, creates an expense.
export const purchases = express.Router()
purchases.get('/', (_req, res) => {
  const db = readDb()
  res.json(db.purchases.map((p) => ({ ...p, supplierName: db.suppliers.find((s) => s.id === p.supplierId)?.name || 'Other' })))
})
purchases.post('/', (req, res) => {
  const db = readDb()
  const { supplierId, items, note, date } = req.body || {}
  if (!Array.isArray(items) || !items.length) return res.status(400).json({ error: 'Add at least one item.' })
  const lines = []
  for (const it of items) {
    const ing = db.ingredients.find((i) => i.id === Number(it.ingredientId))
    const qty = num(it.qty)
    const unitCost = Math.max(0, num(it.unitCost, ing?.costPerUnit || 0))
    if (!ing || qty <= 0) return res.status(400).json({ error: 'Each line needs an ingredient and a quantity above 0.' })
    lines.push({ ing, qty, unitCost })
  }
  const total = Math.round(lines.reduce((s, l) => s + l.qty * l.unitCost, 0))
  const purchase = {
    id: nextId(db, 'purchases'),
    supplierId: supplierId ? Number(supplierId) : null,
    items: lines.map((l) => ({ ingredientId: l.ing.id, name: l.ing.name, unit: l.ing.unit, qty: l.qty, unitCost: l.unitCost })),
    total, note: str(note), date: str(date) || new Date().toISOString().slice(0, 10),
    createdAt: new Date().toISOString(),
  }
  for (const l of lines) {
    l.ing.stock = Math.round((l.ing.stock + l.qty) * 1000) / 1000
    if (l.unitCost > 0) l.ing.costPerUnit = l.unitCost // keep latest cost
    logMove(db, { ingredientId: l.ing.id, type: 'in', qty: l.qty, note: `Purchase #${purchase.id}`, ref: `purchase:${purchase.id}` })
  }
  db.purchases.unshift(purchase)
  db.expenses.unshift({
    id: nextId(db, 'expenses'), title: `Stock purchase #${purchase.id}`, category: 'Ingredients', amount: total,
    date: purchase.date, note: str(note), ref: `purchase:${purchase.id}`, createdAt: new Date().toISOString(),
  })
  writeDb(db)
  res.status(201).json(purchase)
})
