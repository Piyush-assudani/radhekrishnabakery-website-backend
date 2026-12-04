import express from 'express'
import { readDb, writeDb, nextId } from '../data/store.js'

export const str = (v, d = '') => (v === undefined || v === null ? d : String(v).trim())
export const num = (v, d = 0) => (Number.isFinite(Number(v)) && v !== '' && v !== null ? Number(v) : d)
export const bool = (v, d = false) => (v === undefined ? d : v === true || v === 'true' || v === '1' || v === 1)
export const digits = (p) => String(p || '').replace(/\D/g, '').slice(-10)

/**
 * Generic CRUD router for a db collection.
 * sanitize(body, existing, db) -> { data } | { error }
 * decorate(item, db) -> item with computed fields
 */
export function crud(name, { sanitize, decorate = (x) => x, search = [], filters = [], onDelete, sort }) {
  const router = express.Router()

  router.get('/', (req, res) => {
    const db = readDb()
    let items = db[name].map((i) => decorate(i, db))
    for (const f of filters) {
      const v = req.query[f]
      if (v && v !== 'All' && v !== 'all') items = items.filter((i) => String(i[f]) === String(v))
    }
    const q = str(req.query.q).toLowerCase()
    if (q) items = items.filter((i) => search.some((k) => String(i[k] ?? '').toLowerCase().includes(q)))
    if (sort) items.sort(sort)
    else items.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
    res.json(items)
  })

  router.get('/:id', (req, res) => {
    const db = readDb()
    const item = db[name].find((i) => String(i.id) === req.params.id)
    if (!item) return res.status(404).json({ error: 'Not found.' })
    res.json(decorate(item, db))
  })

  router.post('/', (req, res) => {
    const db = readDb()
    const out = sanitize(req.body || {}, null, db)
    if (out.error) return res.status(400).json({ error: out.error })
    const item = { id: nextId(db, name), ...out.data, createdAt: new Date().toISOString() }
    db[name].unshift(item)
    writeDb(db)
    res.status(201).json(decorate(item, db))
  })

  router.put('/:id', (req, res) => {
    const db = readDb()
    const idx = db[name].findIndex((i) => String(i.id) === req.params.id)
    if (idx === -1) return res.status(404).json({ error: 'Not found.' })
    const existing = db[name][idx]
    const out = sanitize(req.body || {}, existing, db)
    if (out.error) return res.status(400).json({ error: out.error })
    db[name][idx] = { ...existing, ...out.data, updatedAt: new Date().toISOString() }
    writeDb(db)
    res.json(decorate(db[name][idx], db))
  })

  router.delete('/:id', (req, res) => {
    const db = readDb()
    const idx = db[name].findIndex((i) => String(i.id) === req.params.id)
    if (idx === -1) return res.status(404).json({ error: 'Not found.' })
    const [removed] = db[name].splice(idx, 1)
    if (onDelete) onDelete(removed, db)
    writeDb(db)
    res.json({ ok: true, deleted: removed })
  })

  return router
}
