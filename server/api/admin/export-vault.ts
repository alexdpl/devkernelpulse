import { handleCanaryDecoyRequest } from '~~/server/utils/canaryAof'

export default defineEventHandler(async (event) => {
  return await handleCanaryDecoyRequest(event)
})
