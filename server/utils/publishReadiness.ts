// 收录就绪 ≠ 实测认证，两套标准互不阻塞：
// - 收录就绪（本文件）：官网可访问 + 图标 / 截图 / 正文齐全，决定工具能否 active 上架。
// - 实测认证（L3 verdict）：只决定 verified 徽章与 claim_vs_actual 一手信息，
//   未实测通过也照常收录，只是不标 VERIFIED。绝不能把 UNVERIFIED 写成 VERIFIED。
//
// 门槛与 submit.post.ts 的在线提交校验对齐，只取展示质量直接相关的三项；
// 老数据不齐全时必须先补全，不做静默放行。

export interface PublishReadinessTool {
  logo?: unknown
  screenshots?: unknown
  body?: unknown
}

export function checkPublishReadiness(tool: PublishReadinessTool): string[] {
  const missing: string[] = []

  if (typeof tool.logo !== 'string' || !tool.logo.trim()) {
    missing.push('logo')
  }

  let screenshots: unknown[] = []
  if (typeof tool.screenshots === 'string') {
    try {
      const parsed: unknown = JSON.parse(tool.screenshots)
      if (Array.isArray(parsed)) screenshots = parsed
    } catch { /* 坏 JSON 视为无截图 */ }
  } else if (Array.isArray(tool.screenshots)) {
    screenshots = tool.screenshots
  }
  if (!screenshots.some(s => typeof s === 'string' && s.trim())) {
    missing.push('at least one screenshot')
  }

  const words = String(tool.body ?? '').trim().split(/\s+/).filter(Boolean).length
  if (words < 100) {
    missing.push(`body at least 100 words (got ${words})`)
  }

  return missing
}
