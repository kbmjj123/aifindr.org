import { getEnv } from '~/server/utils/env'
import type { DirectorySite } from '~/types/submissionSite'

/** 全量可索引平台的轻量目录，供 /backlink-sites/all 一次性输出内链 */
export default defineEventHandler(async (event): Promise<{ sites: DirectorySite[] }> => {
  const env = getEnv(event)
  const cacheKey = 'submission-sites:directory:indexed'
  const cached = await env.CACHE.get(cacheKey, 'json')
  if (cached) return cached as { sites: DirectorySite[] }

  const { results } = await env.DB.prepare(
    "SELECT slug, name, domain_rating FROM submission_sites WHERE status = 'active' AND indexed = 1 ORDER BY name COLLATE NOCASE ASC"
  ).all<DirectorySite>()

  const response = { sites: results || [] }
  await env.CACHE.put(cacheKey, JSON.stringify(response), { expirationTtl: 3600 })
  return response
})
