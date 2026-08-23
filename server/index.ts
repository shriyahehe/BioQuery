import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'

dotenv.config()

const app = express()
const PORT = 5000

app.use(cors())
app.use(express.json())

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'BioQuery API',
  })
})

app.listen(PORT, () => {
  console.log(`BioQuery API running on http://localhost:${PORT}`)
})