import express from 'express'
import { readDb, writeDb, nextId } from '../data/store.js'
import { crud, str, num, bool, digits } from './crud.js'

export const CUSTOMER_STATUSES = ['Lead', 'Customer', 'VIP', 'Inactive']
export const DEAL_STAGES = ['New', 'Contacted', 'Quoted', 'Negotiation', 'Won', 'Lost']
export const DEAL_TYPES = ['Bulk Order', 'Corporate', 'Wedding', 'Birthday / Party', 'Custom Cake', 'Festival Hamper', 'Other']

/** Find a customer by phone or create one. Used by checkout and website enquiries. */
export function upsertCustomer(db, { name, phone, email, address, source, status }) {
  const key = digits(phone)
  let c = key ? db.customers.find((x) => digits(x.phone) === key) : null
  if (!c) {
    c = {
      id: nextId(db, 'customers'), name: str(name, 'Guest'), phone: str(phone), email: str(email),
      address: str(address), birthday: '', anniversary: '', tags: [], status: status || 'Customer',
      source: str(source, 'Website'), notes: '', createdAt: new Date().toISOString(),
    }
    db.customers.unshift(c)
  } else {
    if (email && !c.email) c.email = str(email)
    if (address) c.address = str(address)
    if (name && (!c.name || c.name === 'Guest')) c.name = str(name)
    if (status === 'Customer' && c.status === 'Lead') c.status = 'Customer'
  }
  return c
}

function customerStats(c, db) {
  const key = digits(c.phone)
  const orders = db.orders.filter((o) => key && digits(o.customer?.phone) === key && o.status !== 'Cancelled')
  const spent = orders.reduce((s, o) => s + o.total, 0)
  const last = orders.map((o) => o.createdAt).sort().pop() || null
  return {
    ...c,
    ordersCount: orders.length,
    totalSpent: spent,
    lastOrderAt: last,
    openDeals: db.deals.filter((d) => d.customerId === c.id && !['Won', 'Lost'].includes(d.stage)).length,
  }
}

const customers = crud('customers', {
  search: ['name', 'phone', 'email', 'address'],
  filters: ['status'],
  decorate: customerStats,
  sanitize(b, existing, db) {
    const name = str(b.name, existing?.name)
    if (!name) return { error: 'Customer name is required.' }
    const phone = str(b.phone, existing?.phone)
    if (phone) {
      const dup = db.customers.find((c) => c.id !== existing?.id && digits(c.phone) === digits(phone))
      if (dup) return { error: `A customer with this phone already exists (${dup.name}).` }
    }
    const status = CUSTOMER_STATUSES.includes(b.status) ? b.status : existing?.status || 'Customer'
    const tags = Array.isArray(b.tags)
      ? b.tags.map((t) => str(t)).filter(Boolean)
      : typeof b.tags === 'string'
        ? b.tags.split(',').map((t) => t.trim()).filter(Boolean)
        : existing?.tags || []
    return {
      data: {
        name, phone, email: str(b.email, existing?.email), address: str(b.address, existing?.address),
        birthday: str(b.birthday, existing?.birthday), anniversary: str(b.anniversary, existing?.anniversary),
        notes: str(b.notes, existing?.notes), source: str(b.source, existing?.source || 'Manual'),
        status, tags,
      },
    }
  },
})

// Customer detail: profile + order history + deals + tasks
customers.get('/:id/profile', (req, res) => {
  const db = readDb()
  const c = db.customers.find((x) => String(x.id) === req.params.id)
  if (!c) return res.status(404).json({ error: 'Not found.' })
  const key = digits(c.phone)
  res.json({
    customer: customerStats(c, db),
    orders: db.orders.filter((o) => key && digits(o.customer?.phone) === key),
    deals: db.deals.filter((d) => d.customerId === c.id),
    tasks: db.tasks.filter((t) => t.customerId === c.id),
  })
})

const deals = crud('deals', {
  search: ['title', 'contactName', 'phone', 'email', 'notes'],
  filters: ['stage', 'type'],
  sanitize(b, existing, db) {
    const title = str(b.title, existing?.title)
    if (!title) return { error: 'Deal title is required.' }
    const stage = DEAL_STAGES.includes(b.stage) ? b.stage : existing?.stage || 'New'
    const customerId = b.customerId !== undefined ? (b.customerId ? Number(b.customerId) : null) : existing?.customerId ?? null
    const cust = customerId ? db.customers.find((c) => c.id === customerId) : null
    const data = {
      title,
      customerId,
      contactName: str(b.contactName, existing?.contactName || cust?.name),
      phone: str(b.phone, existing?.phone || cust?.phone),
      email: str(b.email, existing?.email || cust?.email),
      type: DEAL_TYPES.includes(b.type) ? b.type : existing?.type || 'Other',
      value: Math.max(0, num(b.value, existing?.value || 0)),
      stage,
      expectedDate: str(b.expectedDate, existing?.expectedDate),
      source: str(b.source, existing?.source || 'Manual'),
      notes: str(b.notes, existing?.notes),
      lostReason: stage === 'Lost' ? str(b.lostReason, existing?.lostReason) : '',
      activities: existing?.activities || [],
    }
    if (existing && existing.stage !== stage) {
      data.activities = [
        { at: new Date().toISOString(), text: `Stage changed: ${existing.stage} → ${stage}` },
        ...data.activities,
      ]
    }
    if (stage === 'Won' && existing?.stage !== 'Won') data.wonAt = new Date().toISOString()
    return { data }
  },
})

deals.post('/:id/activity', (req, res) => {
  const db = readDb()
  const d = db.deals.find((x) => String(x.id) === req.params.id)
  if (!d) return res.status(404).json({ error: 'Not found.' })
  const text = str(req.body?.text)
  if (!text) return res.status(400).json({ error: 'Note text is required.' })
  d.activities = [{ at: new Date().toISOString(), text }, ...(d.activities || [])]
  writeDb(db)
  res.json(d)
})

const tasks = crud('tasks', {
  search: ['title', 'notes'],
  sort: (a, b) => Number(a.done) - Number(b.done) || String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999')),
  sanitize(b, existing, db) {
    const title = str(b.title, existing?.title)
    if (!title) return { error: 'Task title is required.' }
    return {
      data: {
        title, notes: str(b.notes, existing?.notes), dueDate: str(b.dueDate, existing?.dueDate),
        priority: ['Low', 'Medium', 'High'].includes(b.priority) ? b.priority : existing?.priority || 'Medium',
        done: bool(b.done, existing?.done || false),
        customerId: b.customerId !== undefined ? (b.customerId ? Number(b.customerId) : null) : existing?.customerId ?? null,
        dealId: b.dealId !== undefined ? (b.dealId ? Number(b.dealId) : null) : existing?.dealId ?? null,
      },
    }
  },
})

export { customers, deals, tasks }
