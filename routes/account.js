import express from 'express'
import crypto from 'node:crypto'
import { readDb, writeDb, nextId } from '../data/store.js'
import { hashPassword } from '../middleware/auth.js'
import { str, digits } from './crud.js'
import { ORDER_STATUSES } from './orders.js'

// Customer sessions last a year so a shopper stays signed in on their device.
const TTL_MS = 1000 * 60 * 60 * 24 * 365

const sign = (payload) => crypto.createHmac('sha256', readDb().settings.authSecret).update(payload).digest('hex')

/** Token shape `c:<accountId>:<exp>.<sig>` — cannot be mistaken for an admin token (`<exp>.<sig>`). */
export function issueCustomerToken(id) {
  const payload = `c:${id}:${Date.now() + TTL_MS}`
  return `${payload}.${sign(payload)}`
}

/** Returns the signed-in account for this request, or null. */
export function accountFromReq(req) {
  const header = req.get('authorization') || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  const dot = token.lastIndexOf('.')
  if (dot < 0) return null
  const payload = token.slice(0, dot)
  const sig = token.slice(dot + 1)
  const [kind, id, exp] = payload.split(':')
  if (kind !== 'c' || !(Number(exp) > Date.now())) return null
  const good = sign(payload)
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null
  return readDb().accounts.find((a) => a.id === Number(id)) || null
}

function requireAccount(req, res, next) {
  const acc = accountFromReq(req)
  if (!acc) return res.status(401).json({ error: 'Please log in again.' })
  req.account = acc
  next()
}

const publicAccount = (a) => ({
  id: a.id, name: a.name, phone: a.phone, email: a.email,
  altPhone: a.altPhone || '', birthday: a.birthday || '', anniversary: a.anniversary || '',
  defaultFulfilment: a.defaultFulfilment || 'Delivery', dietaryNote: a.dietaryNote || '',
  addresses: a.addresses || [], wishlist: a.wishlist || [], createdAt: a.createdAt,
})

const verify = (password, stored) => {
  if (!stored?.salt) return false
  const { hash } = hashPassword(password, stored.salt)
  return crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(stored.hash))
}

// Simple brute-force guard: 8 failed logins per phone per 15 minutes.
const attempts = new Map()
const tooMany = (key) => {
  const now = Date.now()
  const list = (attempts.get(key) || []).filter((t) => now - t < 15 * 60 * 1000)
  attempts.set(key, list)
  return list.length >= 8
}
const fail = (key) => attempts.set(key, [...(attempts.get(key) || []), Date.now()])

/** Attach guest orders this device placed (proved by their receipt keys) to the account. */
function claimOrders(db, acc, claims) {
  if (!Array.isArray(claims)) return
  for (const c of claims.slice(0, 200)) {
    const o = db.orders.find((x) => x.orderNumber === String(c?.orderNumber || '') && x.receiptKey && x.receiptKey === String(c?.key || ''))
    if (o && !o.accountId) o.accountId = acc.id
  }
}

const mergeWishlist = (acc, ids) => {
  if (!Array.isArray(ids)) return
  acc.wishlist = [...new Set([...(acc.wishlist || []), ...ids.map(Number).filter(Boolean)])].slice(0, 200)
}

const router = express.Router()

router.post('/signup', (req, res) => {
  const b = req.body || {}
  const name = str(b.name)
  const phone = str(b.phone)
  const email = str(b.email).toLowerCase()
  const password = String(b.password || '')
  if (!name) return res.status(400).json({ error: 'Please enter your name.' })
  if (digits(phone).length < 10) return res.status(400).json({ error: 'Please enter a valid 10-digit phone number.' })
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Please enter a valid email.' })
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' })
  const db = readDb()
  if (db.accounts.some((a) => digits(a.phone) === digits(phone))) {
    return res.status(409).json({ error: 'An account with this phone already exists. Please log in.' })
  }
  const acc = {
    id: nextId(db, 'accounts'), name, phone, email,
    passwordHash: hashPassword(password), addresses: [], wishlist: [], createdAt: new Date().toISOString(),
  }
  mergeWishlist(acc, b.wishlist)
  db.accounts.push(acc)
  claimOrders(db, acc, b.claims)
  writeDb(db)
  res.status(201).json({ token: issueCustomerToken(acc.id), account: publicAccount(acc) })
})

router.post('/login', (req, res) => {
  const b = req.body || {}
  const key = digits(b.phone)
  if (tooMany(key)) return res.status(429).json({ error: 'Too many attempts. Please try again in 15 minutes.' })
  const db = readDb()
  const acc = db.accounts.find((a) => digits(a.phone) === key)
  if (!acc || !verify(String(b.password || ''), acc.passwordHash)) {
    fail(key)
    return res.status(401).json({ error: 'Wrong phone number or password.' })
  }
  attempts.delete(key)
  mergeWishlist(acc, b.wishlist)
  claimOrders(db, acc, b.claims)
  writeDb(db)
  res.json({ token: issueCustomerToken(acc.id), account: publicAccount(acc) })
})

router.get('/me', requireAccount, (req, res) => res.json(publicAccount(req.account)))

router.patch('/me', requireAccount, (req, res) => {
  const b = req.body || {}
  const db = readDb()
  const acc = db.accounts.find((a) => a.id === req.account.id)
  if (b.name !== undefined) {
    if (!str(b.name)) return res.status(400).json({ error: 'Name cannot be empty.' })
    acc.name = str(b.name).slice(0, 80)
  }
  if (b.email !== undefined) {
    const email = str(b.email).toLowerCase()
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Please enter a valid email.' })
    acc.email = email
  }
  if (b.altPhone !== undefined) acc.altPhone = str(b.altPhone).slice(0, 20)
  if (b.birthday !== undefined) acc.birthday = str(b.birthday).slice(0, 10)
  if (b.anniversary !== undefined) acc.anniversary = str(b.anniversary).slice(0, 10)
  if (b.defaultFulfilment !== undefined) acc.defaultFulfilment = b.defaultFulfilment === 'Pickup' ? 'Pickup' : 'Delivery'
  if (b.dietaryNote !== undefined) acc.dietaryNote = str(b.dietaryNote).slice(0, 200)
  if (b.newPassword !== undefined) {
    if (!verify(String(b.currentPassword || ''), acc.passwordHash)) return res.status(400).json({ error: 'Current password is wrong.' })
    if (String(b.newPassword).length < 6) return res.status(400).json({ error: 'New password must be at least 6 characters.' })
    acc.passwordHash = hashPassword(String(b.newPassword))
  }
  writeDb(db)
  res.json(publicAccount(acc))
})

// Replace the whole address book (max 10)
router.put('/addresses', requireAccount, (req, res) => {
  const list = Array.isArray(req.body?.addresses) ? req.body.addresses : null
  if (!list) return res.status(400).json({ error: 'Addresses must be a list.' })
  const clean = list.slice(0, 10).map((a, i) => ({
    id: str(a.id) || crypto.randomBytes(6).toString('hex'),
    label: str(a.label, 'Home').slice(0, 30) || 'Home',
    line: str(a.line).slice(0, 300),
    isDefault: false,
    _i: i,
  })).filter((a) => a.line)
  const def = list.findIndex((a) => a.isDefault)
  clean.forEach((a) => { a.isDefault = a._i === (def >= 0 ? def : 0); delete a._i })
  if (clean.length && !clean.some((a) => a.isDefault)) clean[0].isDefault = true
  const db = readDb()
  const acc = db.accounts.find((a) => a.id === req.account.id)
  acc.addresses = clean
  writeDb(db)
  res.json(publicAccount(acc))
})

router.put('/wishlist', requireAccount, (req, res) => {
  const ids = Array.isArray(req.body?.wishlist) ? req.body.wishlist : []
  const db = readDb()
  const acc = db.accounts.find((a) => a.id === req.account.id)
  acc.wishlist = [...new Set(ids.map(Number).filter(Boolean))].slice(0, 200)
  writeDb(db)
  res.json(publicAccount(acc))
})

export const customerOrderView = (o) => ({
  orderNumber: o.orderNumber, receiptKey: o.receiptKey, status: o.status, statuses: ORDER_STATUSES,
  createdAt: o.createdAt, updatedAt: o.updatedAt, customer: o.customer, items: o.items,
  subtotal: o.subtotal, discount: o.discount, couponCode: o.couponCode, deliveryFee: o.deliveryFee, total: o.total,
  fulfilment: o.fulfilment, deliveryDate: o.deliveryDate, preferredTime: o.preferredTime, estimatedWait: o.estimatedWait,
  paymentLabel: o.paymentLabel, paymentStatus: o.paymentStatus, notes: o.notes,
})

router.get('/orders', requireAccount, (req, res) => {
  const orders = readDb().orders.filter((o) => o.accountId === req.account.id).map(customerOrderView)
  res.json(orders)
})

export default router
