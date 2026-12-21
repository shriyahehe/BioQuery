import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import express from 'express'
import { createServer, type Server } from 'node:http'

import { createSupabaseAuthMiddleware, createUserRateLimiter } from './security'

let server: Server
let baseUrl: string
let authStatus = 200
let authUser: unknown = { id: 'user-1' }

before(async () => {
  const app = express()
  app.get('/protected', createSupabaseAuthMiddleware({
    supabaseUrl: 'https://supabase.example',
    publishableKey: 'publishable-test-key',
    fetcher: async () => new Response(
      JSON.stringify(authUser),
      { status: authStatus, headers: { 'Content-Type': 'application/json' } },
    ),
  }), (_req, res) => res.json({ userId: res.locals.userId }))

  app.get('/limited', (_req, res, next) => {
    res.locals.userId = 'user-1'
    next()
  }, createUserRateLimiter({ maxRequests: 1, windowMs: 60_000 }), (_req, res) => res.json({ ok: true }))

  server = createServer(app)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  baseUrl = `http://127.0.0.1:${address.port}`
})

after(async () => {
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
})

test('rejects missing bearer tokens without calling Supabase', async () => {
  const response = await fetch(`${baseUrl}/protected`)
  assert.equal(response.status, 401)
  assert.equal(response.headers.get('www-authenticate'), 'Bearer')
})

test('rejects invalid Supabase sessions', async () => {
  authStatus = 401
  const response = await fetch(`${baseUrl}/protected`, {
    headers: { Authorization: 'Bearer invalid-token' },
  })
  assert.equal(response.status, 401)
  authStatus = 200
})

test('accepts a verified user and exposes only the user ID to downstream middleware', async () => {
  authUser = { id: 'verified-user', email: 'researcher@example.test' }
  const response = await fetch(`${baseUrl}/protected`, {
    headers: { Authorization: 'Bearer valid-token' },
  })
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { userId: 'verified-user' })
  authUser = { id: 'user-1' }
})

test('limits AI requests per verified user', async () => {
  const first = await fetch(`${baseUrl}/limited`)
  const second = await fetch(`${baseUrl}/limited`)
  assert.equal(first.status, 200)
  assert.equal(second.status, 429)
  assert.ok(Number(second.headers.get('retry-after')) >= 1)
})
