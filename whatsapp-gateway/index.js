'use strict'

const express = require('express')
const qrcode = require('qrcode-terminal')
const { create, ev } = require('@open-wa/wa-automate')

const TOKEN = process.env.WHATSAPP_GATEWAY_TOKEN || 'change-me-in-production'
const SESSION_ID = process.env.WHATSAPP_SESSION_ID || 'educon'
const PORT = parseInt(process.env.PORT || '3000', 10)
const BACKEND_URL = (process.env.BACKEND_URL || '').replace(/\/+$/, '')
const HEARTBEAT_MS = 5 * 60 * 1000

let client = null
let ready = false
let latestQr = null
let sending = false

const rateStore = new Map()

const app = express()
app.use(express.json())

function now() { return Date.now() }

function checkRateLimit(phone) {
  const windowMs = 60 * 1000
  const limit = 20
  const entries = rateStore.get(phone) || []
  const recent = entries.filter(t => now() - t < windowMs)
  if (recent.length >= limit) return false
  recent.push(now())
  rateStore.set(phone, recent)
  return true
}

function cleanRateLimit() {
  const cutoff = now() - 120 * 1000
  for (const [k, v] of rateStore.entries()) {
    const kept = v.filter(t => t > cutoff)
    if (kept.length === 0) rateStore.delete(k)
    else rateStore.set(k, kept)
  }
}
setInterval(cleanRateLimit, 60 * 1000)

function randomDelay(min = 2000, max = 5000) {
  return new Promise(r => setTimeout(r, min + Math.random() * (max - min)))
}

async function updateStatus(status, qrCode) {
  if (!BACKEND_URL) return
  try {
    const body = { status, qr_code: qrCode || null }
    const resp = await fetch(BACKEND_URL + '/whatsapp/session', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + TOKEN,
      },
      body: JSON.stringify(body),
    })
    if (!resp.ok) {
      console.log('[gateway] status update returned', resp.status)
    }
  } catch (err) {
    console.log('[gateway] status update failed:', err.message)
  }
}

function heartbeat() {
  if (ready && BACKEND_URL) {
    updateStatus('active')
  }
}
setInterval(heartbeat, HEARTBEAT_MS)

app.get('/health', (_req, res) => {
  res.json({ status: ready ? 'ok' : 'connecting', ready, session_id: SESSION_ID })
})

app.get('/qr', (_req, res) => {
  res.json({ ready, qr: latestQr })
})

app.post('/send', async (req, res) => {
  const auth = req.headers['authorization'] || ''
  if (auth !== 'Bearer ' + TOKEN) {
    return res.status(401).json({ error: 'unauthorized' })
  }
  const { to, message } = req.body || {}
  if (!to || !message) {
    return res.status(400).json({ error: 'to and message are required' })
  }
  if (!client || !ready) {
    return res.status(503).json({ error: 'whatsapp client is not ready yet' })
  }
  if (!checkRateLimit(to)) {
    return res.status(429).json({ error: 'rate limit exceeded for this number' })
  }
  await randomDelay()
  const number = String(to).replace(/\D/g, '')
  try {
    const r = await client.sendText(number + '@c.us', message)
    res.json({ status: 'sent', id: (r && r.id) || null })
  } catch (e) {
    console.error('[gateway] sendText error:', e.message)
    res.status(502).json({ error: String(e.message || e) })
  }
})

app.listen(PORT, () => {
  console.log(`[gateway] listening on ${PORT}`)
  start()
})

function start() {
  console.log('[gateway] starting whatsapp client...')
  create({
    sessionId: SESSION_ID,
    headless: true,
    qrTimeout: 0,
    disableSpins: true,
    cacheEnabled: true,
    chromiumArgs: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
    qrCallback: (qr) => {
      latestQr = qr
      console.log('[gateway] scan this QR with your WhatsApp:')
      qrcode.generate(qr, { small: true })
      void updateStatus('needs_qr', qr)
    },
    disconnectCallback: () => {
      ready = false
      console.log('[gateway] whatsapp disconnected')
      void updateStatus('needs_qr')
    },
    killTimer: 0,
  })
    .then((c) => {
      client = c
      ready = true
      latestQr = null
      console.log('[gateway] whatsapp ready')
      void updateStatus('active')
      c.on(ev.READY, () => { ready = true })
      c.on(ev.DISCONNECTED, () => { ready = false })
    })
    .catch((e) => {
      console.error('[gateway] failed to start client', e)
    })
}