// server/api/admin/cron-trigger.post.ts
import { runHnTrigger } from './cron/trigger.post'
export default defineEventHandler(runHnTrigger)
