import express from 'express'
import { readDb, writeDb } from '../data/store.js'
import { requireAdmin } from '../middleware/auth.js'
import { renderMarkdown } from '../lib/markdown.js'
import { str } from './crud.js'

/** Replace {{tokens}} with values from Settings. */
export function fillTokens(text, settings) {
  const vars = {
    ...settings,
    city: settings.city || 'our city',
    fssai: settings.fssai || 'to be updated',
    email: settings.email, phone: settings.phone, address: settings.address,
  }
  return String(text).replace(/\{\{(\w+)\}\}/g, (_m, k) => (vars[k] !== undefined && vars[k] !== '' ? vars[k] : ''))
}

export function renderPolicy(policy, settings) {
  const body = fillTokens(policy.body, settings)
  return { slug: policy.slug, title: policy.title, summary: policy.summary, updatedAt: policy.updatedAt, body, html: renderMarkdown(body) }
}

export const policiesPublic = express.Router()
policiesPublic.get('/', (_req, res) => {
  res.json(readDb().policies.map(({ slug, title, summary, updatedAt }) => ({ slug, title, summary, updatedAt })))
})
policiesPublic.get('/:slug', (req, res) => {
  const db = readDb()
  const p = db.policies.find((x) => x.slug === req.params.slug)
  if (!p) return res.status(404).json({ error: 'Policy not found.' })
  res.json(renderPolicy(p, db.settings))
})

export const policiesAdmin = express.Router()
policiesAdmin.use(requireAdmin)
policiesAdmin.get('/', (_req, res) => res.json(readDb().policies))
policiesAdmin.put('/:slug', (req, res) => {
  const db = readDb()
  const p = db.policies.find((x) => x.slug === req.params.slug)
  if (!p) return res.status(404).json({ error: 'Policy not found.' })
  const body = str(req.body?.body)
  const title = str(req.body?.title, p.title)
  if (!body) return res.status(400).json({ error: 'Policy text cannot be empty.' })
  p.title = title
  p.summary = str(req.body?.summary, p.summary)
  p.body = body
  p.updatedAt = new Date().toISOString()
  writeDb(db)
  res.json(p)
})
