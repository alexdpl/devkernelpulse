// server/routes/auth/github.ts
import { defineEventHandler, sendRedirect } from 'h3'

export default defineEventHandler((event) => {
  return sendRedirect(event, '/api/auth/github', 302)
})
