import { getEnv } from '~/server/utils/env'
import { cacheGet, cachePut } from '~/server/utils/cache'
import type { DirectorySite } from '~/types/submissionSite'

/** 全量可索引平台的轻量目录，供 /backlink-sites/all 一次性输出内链 */
export default defineEventHandler(async (event): Promise<{ sites: DirectorySite[] }> => {
  const env = getEnv(event)
  const cacheKey = 'submission-sites:directory:indexed'
  const cached = await cacheGet<{ sites: DirectorySite[] }>(env, cacheKey)
  if (cached) return cached

  const { results } = await env.DB.prepare(
    "SELECT slug, name, domain_rating FROM submission_sites WHERE status = 'active' AND indexed = 1 ORDER BY name COLLATE NOCASE ASC"
  ).all<DirectorySite>()

  const response = { sites: results || [] }
  await cachePut(env, cacheKey, response)
  return response
})
