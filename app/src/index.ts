import { existsSync } from 'node:fs'
import process from 'node:process'
import { serve } from '@hono/node-server'
import type { Hono } from 'hono'
import { createApp } from '@/app'

if (existsSync('.env')) {
  process.loadEnvFile('.env')
}

const app: Hono = createApp()

if (import.meta.env.PROD) {
  serve({ fetch: app.fetch, port: 3000 })
}

export default app
