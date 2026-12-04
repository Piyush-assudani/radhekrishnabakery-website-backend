import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { SEED_PRODUCTS } from './seed.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DB_PATH = path.join(__dirname, 'db.json')

const INITIAL_DB = {
  nextProductId: 13,
  nextOrderSeq: 1001,
  products: SEED_PRODUCTS,
  orders: [],
}

function ensureDb() {
  if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(DB_PATH, JSON.stringify(INITIAL_DB, null, 2), 'utf8')
  }
}

export function readDb() {
  ensureDb()
  const raw = fs.readFileSync(DB_PATH, 'utf8')
  return JSON.parse(raw)
}

export function writeDb(data) {
  ensureDb()
  const tmpPath = `${DB_PATH}.tmp`
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8')
  fs.renameSync(tmpPath, DB_PATH)
}
