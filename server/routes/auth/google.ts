// server/routes/auth/google.ts
import { defineEventHandler, sendRedirect } from 'h3'

export default defineEventHandler((event) => {
  return sendRedirect(event, '/api/auth/google', 302)
})
