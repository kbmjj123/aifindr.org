import type { CloudflareEnv } from './env'

/** KV 缓存仅作 best-effort 优化：Workers Free 每天 1,000 次写入/删除额度，
 *  超限会让 get/put/delete 抛错。任何缓存异常都必须静默回退到 D1 直查，绝不影响响应。 */

const DEFAULT_TTL = 21600 // 6h，降低固定 key 的每日重写次数

export async function cacheGet<T>(env: CloudflareEnv, key: string): Promise<T | null> {
  try {
    return await env.CACHE.get(key, 'json') as T | null
  } catch {
    return null
  }
}

export async function cachePut(env: CloudflareEnv, key: string, value: unknown, ttl = DEFAULT_TTL): Promise<void> {
  try {
    await env.CACHE.put(key, JSON.stringify(value), { expirationTtl: ttl })
  } catch {
    // 额度耗尽时跳过缓存，不影响主流程
  }
}

export async function cacheDelete(env: CloudflareEnv, key: string): Promise<void> {
  try {
    await env.CACHE.delete(key)
  } catch {
    // 同上
  }
}
