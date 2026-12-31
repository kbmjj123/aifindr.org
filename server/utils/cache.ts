import type { CloudflareEnv } from './env'

/** KV 缓存仅作 best-effort 优化：Workers Free 每天 1,000 次写入/删除额度，
 *  超限会让 get/put/delete 抛错。任何缓存异常都必须静默回退到 D1 直查，绝不影响响应。 */

const DEFAULT_TTL = 86400 // 24h：近静态数据无需 6h 重写，降低固定 key 的每日重写次数
const CIRCUIT_COOLDOWN_MS = 60_000 // 连续失败后 60s 内跳过 KV 读写，避免被阻止期间每请求重试
const FAILURE_THRESHOLD = 3         // 连续失败达阈值才熔断，避免偶发「同 key 每秒 1 次写」冲突误伤全站缓存

// isolate 级状态：同一 Worker isolate 内跨请求共享，多个 isolate 各自独立
let kvUnavailableUntil = 0
let consecutiveFailures = 0

function isCircuitOpen(): boolean {
  return Date.now() < kvUnavailableUntil
}

function recordSuccess(): void {
  consecutiveFailures = 0
}

function recordFailure(): void {
  consecutiveFailures++
  if (consecutiveFailures >= FAILURE_THRESHOLD) {
    kvUnavailableUntil = Date.now() + CIRCUIT_COOLDOWN_MS
    consecutiveFailures = 0
  }
}

export async function cacheGet<T>(env: CloudflareEnv, key: string): Promise<T | null> {
  if (isCircuitOpen()) return null
  try {
    const value = await env.CACHE.get(key, 'json') as T | null
    recordSuccess()
    return value
  } catch {
    recordFailure()
    return null
  }
}

export async function cachePut(env: CloudflareEnv, key: string, value: unknown, ttl = DEFAULT_TTL): Promise<void> {
  if (isCircuitOpen()) return
  try {
    await env.CACHE.put(key, JSON.stringify(value), { expirationTtl: ttl })
    recordSuccess()
  } catch {
    // 额度耗尽时跳过缓存并累计失败，不影响主流程
    recordFailure()
  }
}

export async function cacheDelete(env: CloudflareEnv, key: string): Promise<void> {
  // 删除不受熔断限制：admin 变更需尽量让 KV 失效，避免 24h TTL 内残留旧值
  try {
    await env.CACHE.delete(key)
    recordSuccess()
  } catch {
    recordFailure()
  }
}
