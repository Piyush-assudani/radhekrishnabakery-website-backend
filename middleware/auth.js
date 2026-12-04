import crypto from 'node:crypto'
import { readDb } from '../data/store.js'

const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 7 // 7 days

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(password), salt, 32).toString('hex')
  return { salt, hash }
}

export function checkPassword(password) {
  const db = readDb()
  const stored = db.admin?.passwordHash
  if (stored) {
    const { hash } = hashPassword(password, stored.salt)
    return crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(stored.hash))
  }
  const expected = process.env.ADMIN_PASSWORD || 'admin123'
  const a = Buffer.from(String(password))
  const b = Buffer.from(expected)
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

function sign(payload) {
  const secret = readDb().settings.authSecret
  return crypto.createHmac('sha256', secret).update(payload).digest('hex')
}

export function issueToken() {
  const exp = String(Date.now() + TOKEN_TTL_MS)
  return `${exp}.${sign(exp)}`
}

export function isAdminReq(req) {
  const header = req.get('authorization') || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  const [exp, sig] = token.split('.')
  if (!exp || !sig || !(Number(exp) > Date.now())) return false
  const good = sign(exp)
  return sig.length === good.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))
}

export function requireAdmin(req, res, next) {
  if (isAdminReq(req)) return next()
  res.status(401).json({ error: 'Please log in to the admin panel.' })
}
