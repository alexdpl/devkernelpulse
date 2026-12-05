// server/api/admin/cron-trigger.get.ts
import { runHnTrigger } from './cron/trigger.post'
export default defineEventHandler(runHnTrigger)
