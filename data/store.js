import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { SEED_PRODUCTS } from './seed.js'
import { DEFAULT_POLICIES } from './policies.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'db.json')

const SEED_SUPPLIERS = [
  { name: 'Sharma Flour Mills', phone: '', email: '', category: 'Flour & Grains', address: '', notes: 'Maida, atta, suji' },
  { name: 'Amul Dairy Depot', phone: '', email: '', category: 'Dairy', address: '', notes: 'Butter, milk, cream, paneer' },
  { name: 'Metro Dry Fruits', phone: '', email: '', category: 'Dry Fruits & Flavours', address: '', notes: 'Nuts, cocoa, essences' },
]

const SEED_INGREDIENTS = [
  ['Maida (Refined Flour)', 'kg', 50, 15, 42, 'Flour & Grains'],
  ['Wheat Atta', 'kg', 30, 10, 38, 'Flour & Grains'],
  ['Sugar', 'kg', 40, 12, 46, 'Sweeteners'],
  ['Butter', 'kg', 20, 8, 520, 'Dairy'],
  ['Fresh Cream', 'ltr', 12, 5, 290, 'Dairy'],
  ['Milk', 'ltr', 40, 15, 56, 'Dairy'],
  ['Cocoa Powder', 'kg', 6, 2, 480, 'Flavours'],
  ['Dark Chocolate', 'kg', 8, 3, 520, 'Flavours'],
  ['Baking Powder', 'kg', 3, 1, 160, 'Leavening'],
  ['Yeast', 'kg', 2, 0.5, 380, 'Leavening'],
  ['Cashew & Pistachio', 'kg', 5, 2, 950, 'Dry Fruits'],
  ['Cake Boxes (1 kg)', 'pcs', 120, 40, 18, 'Packaging'],
].map(([name, unit, stock, reorderLevel, costPerUnit, category]) => ({
  name, unit, stock, reorderLevel, costPerUnit, category, supplierId: null,
}))

function initialDb() {
  return {
    seq: {},
    nextProductId: 13,
    nextOrderSeq: 1001,
    products: SEED_PRODUCTS,
    orders: [],
    customers: [],
    accounts: [],
    deals: [],
    tasks: [],
    ingredients: [],
    suppliers: [],
    stockMoves: [],
    purchases: [],
    expenses: [],
    coupons: [],
    settings: {},
    admin: {},
    seeded: false,
    policies: [],
    reviews: [],
  }
}

const DEFAULT_SETTINGS = {
  businessName: 'Radhe Krishna Bakery',
  phone: '+91 96105 69782',
  whatsapp: '919610569782',
  email: 'hello@radhekrishnabakery.in',
  address: 'Nayapura C Road, Behind Arora Namkeen, Opp. of Khiani Hospital, Balotra, Rajasthan 344022',
  deliveryFee: 40,
  freeDeliveryMin: 499,
  acceptingOrders: true,
  closedMessage: 'We are not taking online orders right now. Please check back soon!',
  topbarText: '🌿 100% Pure Veg · 100% Eggless · Cash on Delivery in Balotra',
  showTopbarOffers: true,
  siteContent: {
    heroHindi: 'राधे कृष्ण बेकरी',
    heroLead: 'Birthday cakes, desi-fusion pastries, breads and cookies from a pure-veg, eggless kitchen in Balotra. Order online and pay cash when it reaches your door.',
    heroRating: '4.9',
    heroOccasions: ['birthday', 'anniversary', 'Janmashtami', 'Diwali', 'Sunday', 'celebration'],
    marqueeItems: ['Celebration Cakes', 'Fresh Breads', 'Eggless Specials', 'Desi Fusion Pastries', 'Cookies & Rusks', 'Hot Puffs', 'Festive Hampers', 'Same-day Delivery'],
    collectionsEyebrow: 'shop by category',
    collectionsTitle: 'What are you craving?',
    menuEyebrow: 'our signatures',
    menuTitle: 'Fresh from the oven',
    menuSubtitle: 'Customer favourites, baked this morning. Tap any treat to see details and share it.',
    customTeaserEyebrow: 'the cake studio',
    customTeaserTitle: 'Your celebration, designed by you.',
    customTeaserText: 'Choose the occasion, flavour, weight and message. Share a reference photo, see the price instantly, and we’ll hand-finish it for your day. 100% eggless.',
    footerTagline: 'Freshly baked happiness for every celebration, every festival and every ordinary morning. Pay by Cash on Delivery.',
    storyImg1: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=1000&q=80',
    storyImg2: 'https://images.unsplash.com/photo-1614707267537-b85aaf00c4b7?auto=format&fit=crop&w=700&q=80',
    storyHeadline: 'A small oven, a big family',
    storyP1: 'What began in 2008 as a tiny neighbourhood oven in Balotra has grown into the place families visit for every birthday, every festival and every lazy Sunday breakfast. We still knead by hand, taste every batch, and believe that good food is a form of seva.',
    storyP2: 'Our kitchen is 100% vegetarian and 100% eggless. Our recipes blend classic baking with the flavours we grew up with — kesar, elaichi, rasmalai and gulkand.',
    storyYears: '16+',
    statCustomers: 10000,
    statRecipes: 120,
    statCakes: 25000,
    highlights: [
      { title: '100% pure veg', text: 'A fully vegetarian kitchen. Every cake is 100% eggless.' },
      { title: 'Baked from 4 AM', text: 'Ovens fire up before sunrise, so it’s fresh by breakfast.' },
      { title: 'Real ingredients', text: 'Butter, fresh cream and no artificial preservatives.' },
      { title: 'Pay on delivery', text: 'Order online and pay cash when it reaches your door.' },
    ],
    gallery: [
      'https://images.unsplash.com/photo-1563729784474-d77dbb933a9e?auto=format&fit=crop&w=700&q=80',
      'https://images.unsplash.com/photo-1569864358642-9d1684040f43?auto=format&fit=crop&w=700&q=80',
      'https://images.unsplash.com/photo-1517433670267-08bbd4be890f?auto=format&fit=crop&w=700&q=80',
      'https://images.unsplash.com/photo-1551024601-bec78aea704b?auto=format&fit=crop&w=700&q=80',
      'https://images.unsplash.com/photo-1571115177098-24ec42ed204d?auto=format&fit=crop&w=700&q=80',
      'https://images.unsplash.com/photo-1599785209707-a456fc1337bb?auto=format&fit=crop&w=700&q=80',
    ],
  },
  customStudio: {
    occasions: ['Birthday', 'Anniversary', 'Wedding', 'Janmashtami', 'Kids Theme', 'Corporate'],
    flavours: [
      { id: 'choco', label: 'Chocolate Truffle', add: 0 },
      { id: 'butterscotch', label: 'Butterscotch', add: 0 },
      { id: 'pineapple', label: 'Pineapple', add: 0 },
      { id: 'redvelvet', label: 'Red Velvet', add: 150 },
      { id: 'rasmalai', label: 'Rasmalai', add: 200 },
      { id: 'biscoff', label: 'Lotus Biscoff', add: 250 },
    ],
    weights: [
      { kg: 0.5, base: 550 },
      { kg: 1, base: 1000 },
      { kg: 1.5, base: 1450 },
      { kg: 2, base: 1900 },
      { kg: 3, base: 2800 },
    ],
  },
  orderWindowEnabled: false,
  orderStartTime: '07:00',
  orderEndTime: '22:00',
  timeRules: [
    { label: 'Morning', from: '07:00', to: '12:00', waitText: '30–40 mins', accepting: true },
    { label: 'Afternoon', from: '12:00', to: '17:00', waitText: '40–50 mins', accepting: true },
    { label: 'Evening Rush', from: '17:00', to: '22:00', waitText: '50–60 mins', accepting: true },
    { label: 'Night (Next Morning)', from: '22:00', to: '07:00', waitText: 'Delivered next morning 8:00 AM', accepting: true },
  ],
  lowStockAlertDefault: 5,
  // SEO / local business
  city: 'Balotra',
  state: 'RJ',
  pincode: '344022',
  lat: '25.8315',
  lng: '72.2422',
  siteUrl: 'https://radhekrishnabakerybalotra.in',
  foundedYear: 2008,
  weekdayOpen: '07:00',
  weekdayClose: '22:30',
  sundayOpen: '08:00',
  sundayClose: '23:00',
  instagram: '',
  facebook: '',
  fssai: 'Applied for / to be updated',
  gstin: '',
  siteUrl: '',
}

/** Fill in any missing collections/keys so older db.json files keep working. */
function migrate(db) {
  const base = initialDb()
  let changed = false
  for (const [k, v] of Object.entries(base)) {
    if (db[k] === undefined) { db[k] = v; changed = true }
  }
  db.settings = { ...DEFAULT_SETTINGS, ...db.settings }
  if (!db.settings.authSecret) {
    db.settings.authSecret = crypto.randomBytes(32).toString('hex')
    changed = true
  }
  if (!db.seeded) {
    db.suppliers = SEED_SUPPLIERS.map((s, i) => ({ id: i + 1, createdAt: new Date().toISOString(), ...s }))
    db.ingredients = SEED_INGREDIENTS.map((s, i) => ({ id: i + 1, createdAt: new Date().toISOString(), ...s }))
    db.coupons = [{
      id: 1, code: 'WELCOME10', type: 'percent', value: 10, minOrder: 300, maxDiscount: 150,
      active: true, expiresAt: '', usedCount: 0, createdAt: new Date().toISOString(),
    }]
    db.seq = { suppliers: 3, ingredients: 12, coupons: 1 }
    db.seeded = true
    changed = true
  }
  // Orders from the old version had no payment/fulfilment info
  for (const o of db.orders) {
    if (!o.paymentStatus) { o.paymentStatus = o.status === 'Delivered' ? 'Paid' : 'Unpaid'; changed = true }
    if (!o.fulfilment) { o.fulfilment = 'Delivery'; changed = true }
    if (o.discount === undefined) { o.discount = 0; changed = true }
    if (!o.receiptKey) { o.receiptKey = crypto.randomBytes(12).toString('hex'); changed = true }
  }
  if (!Array.isArray(db.reviews)) { db.reviews = []; changed = true }
  // Legal pages: add any default policy that is missing (never overwrite admin edits)
  for (const dp of DEFAULT_POLICIES) {
    if (!db.policies.some((x) => x.slug === dp.slug)) {
      db.policies.push({ ...dp, updatedAt: new Date().toISOString() })
      changed = true
    }
  }
  const usedSlugs = new Set(db.products.map((p) => p.slug).filter(Boolean))
  for (const p of db.products) {
    if (!p.slug) { p.slug = uniqueSlug(p.name, usedSlugs, p.id); usedSlugs.add(p.slug); changed = true }
  }
  for (const p of db.products) {
    if (p.available === undefined) { p.available = true; changed = true }
    if (p.stock === undefined) { p.stock = null; changed = true }
    if (p.costPrice === undefined) { p.costPrice = 0; changed = true }
  }
  return changed
}

export function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 70) || 'item'
}

/** A slug that is not in `used`; appends the id when the plain slug is taken. */
export function uniqueSlug(name, used, id) {
  const base = slugify(name)
  if (!used.has(base)) return base
  return `${base}-${id}`
}

let cache = null

function load() {
  if (!fs.existsSync(DB_PATH)) {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true })
    fs.writeFileSync(DB_PATH, JSON.stringify(initialDb(), null, 2), 'utf8')
  }
  const db = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'))
  if (migrate(db)) persist(db)
  return db
}

let lastBackupAt = 0
const BACKUP_DIR = path.join(path.dirname(DB_PATH), 'backups')

function persist(data) {
  const json = JSON.stringify(data, null, 2)
  const tmpPath = `${DB_PATH}.tmp`
  fs.writeFileSync(tmpPath, json, 'utf8')
  fs.renameSync(tmpPath, DB_PATH)

  // Automatic rotating daily backup (throttled to once every 5 minutes)
  const now = Date.now()
  if (now - lastBackupAt > 5 * 60_000) {
    lastBackupAt = now
    try {
      fs.mkdirSync(BACKUP_DIR, { recursive: true })
      const day = new Date().toISOString().slice(0, 10)
      fs.writeFileSync(path.join(BACKUP_DIR, `db-${day}.json`), json, 'utf8')
      const files = fs.readdirSync(BACKUP_DIR).filter((f) => f.startsWith('db-') && f.endsWith('.json')).sort()
      for (const old of files.slice(0, Math.max(0, files.length - 7))) {
        fs.unlinkSync(path.join(BACKUP_DIR, old))
      }
    } catch { /* backup failure never blocks primary write */ }
  }
}

export function readDb() {
  if (!cache) cache = load()
  return cache
}

export function writeDb(data) {
  cache = data
  persist(data)
}

/** Next auto-increment id for a named collection. */
export function nextId(db, name) {
  db.seq[name] = (db.seq[name] || 0) + 1
  return db.seq[name]
}

export const PUBLIC_SETTINGS_KEYS = [
  'businessName', 'phone', 'whatsapp', 'email', 'address',
  'deliveryFee', 'freeDeliveryMin', 'acceptingOrders', 'closedMessage',
  'orderWindowEnabled', 'orderStartTime', 'orderEndTime', 'timeRules',
  'topbarText', 'showTopbarOffers', 'customStudio', 'siteContent',
  'city', 'state', 'pincode', 'lat', 'lng', 'foundedYear',
  'weekdayOpen', 'weekdayClose', 'sundayOpen', 'sundayClose',
  'instagram', 'facebook', 'fssai', 'gstin',
]

export function publicSettings(db) {
  return Object.fromEntries(PUBLIC_SETTINGS_KEYS.map((k) => [k, db.settings[k]]))
}
