import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { parseIcsText } from './api/importar-google-agenda'
import { processAuthAcesso } from './api/auth-acesso'
import { handleDbRequest } from './api/db'
import { handleWidgetFeed } from './api/widget-feed'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  if (env.DATABASE_URL && !process.env.DATABASE_URL) {
    process.env.DATABASE_URL = env.DATABASE_URL
  }
  if (env.ADMIN_BOOTSTRAP_PASSWORD && !process.env.ADMIN_BOOTSTRAP_PASSWORD) {
    process.env.ADMIN_BOOTSTRAP_PASSWORD = env.ADMIN_BOOTSTRAP_PASSWORD
  }
  for (const key of ['WIDGET_FEED_TOKEN', 'WIDGET_FEED_USER_ID', 'GOOGLE_SYNC_USER_ID'] as const) {
    if (env[key] && !process.env[key]) process.env[key] = env[key]
  }
  if (env.GEMINI_API_KEY && !process.env.GEMINI_API_KEY) {
    process.env.GEMINI_API_KEY = env.GEMINI_API_KEY
  }

  return {
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'local-api-middleware',
      configureServer(server) {
        server.middlewares.use('/api/importar-google-agenda', (req, res, next) => {
          if (req.method !== 'POST') return next()
          let body = ''
          req.on('data', (chunk) => {
            body += chunk
          })
          req.on('end', async () => {
            try {
              const { icsUrl } = JSON.parse(body || '{}')
              if (!icsUrl || typeof icsUrl !== 'string') {
                res.statusCode = 400
                res.end(JSON.stringify({ error: 'URL iCal inválida.' }))
                return
              }
              const r = await fetch(icsUrl)
              if (!r.ok) {
                res.statusCode = 400
                res.end(JSON.stringify({ error: 'Falha ao buscar link .ics.' }))
                return
              }
              const text = await r.text()
              const events = parseIcsText(text)
              res.setHeader('Content-Type', 'application/json')
              res.end(JSON.stringify({ events }))
            } catch {
              res.statusCode = 500
              res.end(JSON.stringify({ error: 'Erro ao processar .ics.' }))
            }
          })
        })
        server.middlewares.use('/api/auth-acesso', (req, res, next) => {
          if (req.method !== 'POST') return next()
          let body = ''
          req.on('data', (chunk) => {
            body += chunk
          })
          req.on('end', () => {
            try {
              const parsed = JSON.parse(body || '{}')
              const result = processAuthAcesso(parsed)
              res.statusCode = result.status
              res.setHeader('Content-Type', 'application/json')
              res.end(JSON.stringify(result.data))
            } catch {
              res.statusCode = 500
              res.end(JSON.stringify({ error: 'Erro interno na autenticação.' }))
            }
          })
        })
        server.middlewares.use('/api/widget-feed', async (req, res, next) => {
          if (req.method !== 'GET') return next()
          try {
            const url = new URL(req.url || '/', 'http://localhost')
            const result = await handleWidgetFeed({
              method: req.method,
              headers: req.headers,
              query: Object.fromEntries(url.searchParams),
            })
            res.statusCode = result.status
            res.setHeader('Content-Type', 'application/json')
            res.setHeader('Cache-Control', 'private, no-store')
            res.end(JSON.stringify(result.data))
          } catch {
            res.statusCode = 500
            res.end(JSON.stringify({ error: 'Erro interno ao gerar o feed.' }))
          }
        })
        server.middlewares.use('/api/db', (req, res, next) => {
          if (req.method !== 'POST') return next()
          let body = ''
          req.on('data', (chunk) => {
            body += chunk
          })
          req.on('end', async () => {
            try {
              const parsed = JSON.parse(body || '{}')
              const result = await handleDbRequest(parsed)
              res.statusCode = result.status
              res.setHeader('Content-Type', 'application/json')
              res.end(JSON.stringify(result.data))
            } catch {
              res.statusCode = 500
              res.end(JSON.stringify({ error: 'Erro interno no banco.' }))
            }
          })
        })
      },
    },
  ],
  }
})
