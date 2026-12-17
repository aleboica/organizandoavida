import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { parseIcsText } from './api/importar-google-agenda'

export default defineConfig({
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
      },
    },
  ],
})
