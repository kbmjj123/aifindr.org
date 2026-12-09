import type { Tool } from './tool'

/** 首页聚合响应：四个区块一次返回，避免首页发起多次请求。 */
export interface HomeResponse {
  trending: Tool[]
  featured: Tool[]
  recent: Tool[]
  categoryCounts: Record<string, number>
}
