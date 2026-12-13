import { serve } from '@hono/node-server'
import { createApp } from '@/app'

const app = createApp()

if (import.meta.env.PROD) {
  serve({ fetch: app.fetch, port: 3000 })
}

export default app
