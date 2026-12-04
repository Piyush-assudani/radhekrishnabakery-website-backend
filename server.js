import express from 'express'
import cors from 'cors'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import productsRouter from './routes/products.js'
import ordersRouter from './routes/orders.js'
import { CATEGORIES } from './data/seed.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT) || 5050

const app = express()

app.use(cors())
app.use(express.json())
app.use('/uploads', express.static(path.join(__dirname, 'uploads')))

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'radhe-krishna-bakery-backend', paymentMode: 'COD_ONLY' })
})

app.get('/api/categories', (_req, res) => {
  res.json(CATEGORIES)
})

app.use('/api/products', productsRouter)
app.use('/api/orders', ordersRouter)

app.use((err, _req, res, _next) => {
  console.error(err)
  res.status(500).json({ error: err.message || 'Internal server error' })
})

app.listen(PORT, () => {
  console.log(`Radhe Krishna Bakery backend running at http://localhost:${PORT}`)
})
