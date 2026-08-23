'use strict'

const express = require('express')
const qrcode = require('qrcode-terminal')
const { create, ev } = require('@open-wa/wa-automate')

const TOKEN = process.env.WHATSAPP_GATEWAY_TOKEN || 'change-me-in-production'
const SESSION_ID = process.env.WHATSAPP_SESSION_ID || 'educon'
const PORT = parseInt(process.env.PORT || '3000', 10)

let client = null
let ready = false
let latestQr = null
let readyListeners = []

const app = express()
app.use(express.json())

app.get('/health', (_req, res) => {
  res.json({ status: ready ? 'ok' : 'connecting', ready })
})

app.get('/qr', (_req, res) => {
  res.json({ ready, qr: latestQr })
})

app.post('/send', (req, res) => {
  const auth = req.headers['authorization'] || ''
  if (auth !== `Bearer ${TOKEN}`) {
    return res.status(401).json({ error: 'unauthorized' })
  }
  const { to, message } = req.body || {}
  if (!to || !message) {
    return res.status(400).json({ error: 'to and message are required' })
  }
  if (!client || !ready) {
    return res.status(503).json({ error: 'whatsapp client is not ready yet' })
  }
  const number = String(to).replace(/\D/g, '')
  client
    .sendText(`${number}@c.us`, message)
    .then((r) => res.json({ status: 'sent', id: (r && r.id) || null }))
    .catch((e) => res.status(502).json({ error: String((e && e.message) || e) }))
})

app.listen(PORT, () => {
  console.log(`[gateway] listening on ${PORT}`)
  start()
})

function registerReadyPromise() {
  return new Promise((resolve) => {
    if (ready && client) return resolve()
    readyListeners.push(resolve)
  })
}

function start() {
  console.log('[gateway] starting whatsapp client...')
  create({
    sessionId: SESSION_ID,
    headless: true,
    qrTimeout: 0,
    disableSpins: true,
    cacheenabled: true,
    chromiumArgs: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
    qrCallback: (qr) => {
      latestQr = qr
      console.log('[gateway] scan this QR with your WhatsApp (open /qr or read logs):')
      qrcode.generate(qr, { small: true })
    },
    disconnectCallback: () => {
      ready = false
      console.log('[gateway] whatsapp disconnected')
    },
    killTimer: 0,
  })
    .then((c) => {
      client = c
      ready = true
      latestQr = null
      console.log('[gateway] whatsapp ready')
      c.on(ev.READY, () => {
        ready = true
      })
      c.on(ev.DISCONNECTED, () => {
        ready = false
      })
      readyListeners.forEach((resolve) => resolve())
      readyListeners = []
    })
    .catch((e) => {
      console.error('[gateway] failed to start client', e)
    })
}

// Keep a reference so linters don't complain about the helper being unused
// in environments where it is not awaited.
void registerReadyPromise
